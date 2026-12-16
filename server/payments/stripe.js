// Stripe Checkout (hosted page). Test mode as long as the key starts with sk_test_.
// Note: Georgia is not on Stripe's list of supported seller countries (see README).
import Stripe from 'stripe';
import { config } from '../config.js';

let client;
const stripe = () => (client ||= new Stripe(config.stripe.secretKey));

export const stripeProvider = {
  id: 'stripe',
  label: 'Card via Stripe',
  enabled: () => !!config.stripe.secretKey,
  async start(order) {
    const session = await stripe().checkout.sessions.create({
      mode: 'payment',
      customer_email: order.email,
      client_reference_id: order.id,
      metadata: { orderId: order.id },
      line_items: [{ quantity: 1, price_data: { currency: order.currency.toLowerCase(), unit_amount: order.amount_cents, product_data: { name: order.product_name } } }],
      success_url: `${config.baseUrl}/success.html?order=${order.id}`,
      cancel_url: `${config.baseUrl}/checkout.html?product=${encodeURIComponent(order.product_id)}&cancelled=1`,
    });
    return { providerRef: session.id, redirectUrl: session.url };
  },
  // Ask Stripe directly whether the order is paid (used on the success page, so it works without the webhook too).
  async check(order) {
    if (!order.provider_ref) return null;
    const s = await stripe().checkout.sessions.retrieve(order.provider_ref);
    return s.payment_status === 'paid' && s.amount_total === order.amount_cents && s.currency === order.currency.toLowerCase();
  },
  // Webhook: Stripe calls /api/webhooks/stripe. The raw body is needed to check the signature.
  parseWebhook(rawBody, signature) {
    const event = stripe().webhooks.constructEvent(rawBody, signature, config.stripe.webhookSecret);
    if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return null;
    const s = event.data.object;
    if (s.payment_status !== 'paid') return null;
    return { orderId: s.metadata?.orderId, providerRef: s.id, amount: s.amount_total, currency: s.currency };
  },
};
