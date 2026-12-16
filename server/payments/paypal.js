// PayPal Orders v2, redirect flow. Sandbox unless PAYPAL_ENV=live.
import { config } from '../config.js';

async function token() {
  const r = await fetch(`${config.paypal.apiBase}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: 'Basic ' + Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error(`PayPal auth failed ${r.status}`);
  return (await r.json()).access_token;
}
async function call(path, body) {
  const r = await fetch(`${config.paypal.apiBase}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`PayPal ${path} failed ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

export const paypalProvider = {
  id: 'paypal',
  label: 'PayPal',
  enabled: () => !!(config.paypal.clientId && config.paypal.clientSecret),
  async start(order) {
    const data = await call('/v2/checkout/orders', {
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: order.id, custom_id: order.id, description: order.product_name.slice(0, 120), amount: { currency_code: order.currency, value: (order.amount_cents / 100).toFixed(2) } }],
      payment_source: { paypal: { experience_context: {
        user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING',
        return_url: `${config.baseUrl}/api/paypal/return?order=${order.id}`,
        cancel_url: `${config.baseUrl}/checkout.html?product=${encodeURIComponent(order.product_id)}&cancelled=1`,
      } } },
    });
    const link = data.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve');
    return { providerRef: data.id, redirectUrl: link?.href };
  },
  // Called when the buyer comes back from PayPal: capture the money and check the amount.
  async capture(order) {
    const data = await call(`/v2/checkout/orders/${order.provider_ref}/capture`);
    const cap = data.purchase_units?.[0]?.payments?.captures?.[0];
    return data.status === 'COMPLETED' && cap?.status === 'COMPLETED'
      && Math.round(Number(cap.amount.value) * 100) === order.amount_cents && cap.amount.currency_code === order.currency;
  },
};
