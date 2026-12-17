import { config } from '../config.js';

async function token() {
  const r = await fetch(`${config.paypal.apiBase}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      authorization:
        'Basic ' + Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString('base64'),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`PayPal auth failed ${r.status}`);
  return (await r.json()).access_token;
}

async function call(path, body, requestId) {
  const r = await fetch(`${config.paypal.apiBase}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${await token()}`,
      'content-type': 'application/json',
      ...(requestId ? { 'PayPal-Request-Id': requestId, Prefer: 'return=representation' } : {}),
    },
    body,
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const error = new Error(`PayPal ${path} failed ${r.status}`);
    if (r.status === 422) error.issue = (await r.json().catch(() => null))?.details?.[0]?.issue;
    throw error;
  }
  return r.json();
}

function matches(order, data) {
  const unit = data.purchase_units?.[0];
  const cap = unit?.payments?.captures?.[0];
  const value = cap?.amount?.value;
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) return false;
  const [whole, fraction = ''] = value.split('.');
  return (
    data.id === order.provider_ref &&
    data.status === 'COMPLETED' &&
    unit?.reference_id === order.id &&
    cap?.status === 'COMPLETED' &&
    cap.amount?.currency_code === order.currency &&
    Number(whole + fraction.padEnd(2, '0')) === order.amount_cents
  );
}

export const paypalProvider = {
  id: 'paypal',
  label: 'PayPal',
  enabled: () =>
    !!(config.paypal.clientId && config.paypal.clientSecret) &&
    (!config.production || config.paypal.apiBase === 'https://api-m.paypal.com'),
  async start(order) {
    const data = await call(
      '/v2/checkout/orders',
      JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: order.id,
            custom_id: order.id,
            description: order.product_name.slice(0, 120),
            amount: { currency_code: order.currency, value: (order.amount_cents / 100).toFixed(2) },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              user_action: 'PAY_NOW',
              shipping_preference: 'NO_SHIPPING',
              return_url: `${config.baseUrl}/api/paypal/return?order=${order.id}`,
              cancel_url: `${config.baseUrl}/account/history`,
            },
          },
        },
      }),
      'create-' + order.id
    );
    const link = data.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve');
    if (!data.id || !link?.href) throw new Error('Missing PayPal approval link');
    return { providerRef: data.id, redirectUrl: link.href };
  },
  async check(order) {
    return matches(order, await call(`/v2/checkout/orders/${order.provider_ref}`));
  },
  async capture(order) {
    try {
      const data = await call(`/v2/checkout/orders/${order.provider_ref}/capture`, '{}', 'capture-' + order.id);
      return matches(order, data);
    } catch (err) {
      if (err.issue === 'ORDER_ALREADY_CAPTURED') return this.check(order);
      // An explicit decline allows a new checkout. Network failures stay
      // pending until a provider lookup resolves the original transaction.
      if (
        [
          'INSTRUMENT_DECLINED',
          'PAYMENT_DENIED',
          'PAYER_CANNOT_PAY',
          'ORDER_NOT_APPROVED',
          'MAX_NUMBER_OF_PAYMENT_ATTEMPTS_EXCEEDED',
        ].includes(err.issue)
      )
        err.declined = true;
      throw err;
    }
  },
  async verifyWebhook(req) {
    const fields = {
      transmission_id: req.get('paypal-transmission-id'),
      transmission_time: req.get('paypal-transmission-time'),
      cert_url: req.get('paypal-cert-url'),
      auth_algo: req.get('paypal-auth-algo'),
      transmission_sig: req.get('paypal-transmission-sig'),
      webhook_id: process.env.PAYPAL_WEBHOOK_ID,
    };
    if (!Object.values(fields).every(Boolean) || !Buffer.isBuffer(req.body)) return null;
    const raw = req.body.toString('utf8');
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return null;
    }
    // PayPal verifies the exact bytes of the event, including whitespace.
    const body = `${JSON.stringify(fields).slice(0, -1)},"webhook_event":${raw}}`;
    const result = await call('/v1/notifications/verify-webhook-signature', body);
    return result.verification_status === 'SUCCESS' ? event : null;
  },
};
