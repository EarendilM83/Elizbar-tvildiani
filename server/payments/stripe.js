import Stripe from 'stripe';
import { config } from '../config.js';

let client;
const stripe = () => (client ||= new Stripe(config.stripe.secretKey, { timeout: 12000, maxNetworkRetries: 1 }));

export const stripeProvider = {
  id: 'stripe',
  label: 'Card via Stripe',
  enabled: () =>
    !!config.stripe.secretKey &&
    (!config.production || (/^[sr]k_live_/.test(config.stripe.secretKey) && !!config.stripe.webhookSecret)),
  async start(order) {
    const session = await stripe().checkout.sessions.create(
      {
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: order.email,
        client_reference_id: order.id,
        metadata: { orderId: order.id },
        line_items: order.items.map(({ title, priceCents }) => ({
          quantity: 1,
          price_data: {
            currency: order.currency.toLowerCase(),
            unit_amount: priceCents,
            product_data: { name: title[order.lang] },
          },
        })),
        success_url: `${config.baseUrl}/success?order=${order.id}`,
        cancel_url: `${config.baseUrl}/account/history`,
      },
      { idempotencyKey: order.id }
    );
    if (!session.id || !session.url) throw new Error('Missing checkout session');
    return { providerRef: session.id, redirectUrl: session.url };
  },
  matches(order, session) {
    return (
      session.mode === 'payment' &&
      session.payment_status === 'paid' &&
      !!order.provider_ref &&
      session.livemode === /^[sr]k_live_/.test(config.stripe.secretKey) &&
      session.id === order.provider_ref &&
      session.metadata?.orderId === order.id &&
      session.amount_total === order.amount_cents &&
      session.currency === order.currency.toLowerCase()
    );
  },
  async check(order) {
    return this.matches(order, await stripe().checkout.sessions.retrieve(order.provider_ref));
  },
  // Closing the original hosted session prevents two active, payable copies of a cart.
  // An expiration race can also mean that payment just completed.
  async close(order) {
    const sessions = stripe().checkout.sessions;
    let session;
    try {
      session = await sessions.expire(order.provider_ref);
    } catch {
      session = await sessions.retrieve(order.provider_ref);
    }
    if (this.matches(order, session)) return 'paid';
    return session.id === order.provider_ref && session.status === 'expired' ? 'expired' : 'unknown';
  },
  parseWebhook(rawBody, signature) {
    const event = stripe().webhooks.constructEvent(rawBody, signature, config.stripe.webhookSecret);
    if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded')
      return null;
    return event.data.object;
  },
};
