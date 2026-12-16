// What can be bought.
// - Fixed products live in STATIC_PRODUCTS below.
// - Webinars, masterclasses and modules come from the back office (webinars table):
//   a webinar is for sale when it is published, its status is "on_sale" and its price is above 0.
// PRICES ARE PLACEHOLDERS for testing: Elizbar has not set real prices yet.
import { isBuyable } from './cms.js';

export const STATIC_PRODUCTS = [
  {
    id: 'session-60',
    kind: 'session',
    name: 'One-hour individual session',
    description: 'Personal online session focused on self-understanding, clarity and direction.',
    priceCents: 4000, // PLACEHOLDER
  },
];

export function getProduct(db, id) {
  const s = STATIC_PRODUCTS.find((p) => p.id === id);
  if (s) return s;
  const m = /^webinar-(\d+)$/.exec(String(id));
  if (!m) return null;
  const w = db.prepare('SELECT * FROM webinars WHERE id = ?').get(Number(m[1]));
  if (!isBuyable(w)) return null;
  return { id, kind: w.kind, name: w.title, description: w.description, priceCents: w.price_cents, webinarId: w.id };
}

export function listProducts(db) {
  const webinars = db.prepare("SELECT * FROM webinars WHERE published = 1 AND status = 'on_sale' AND price_cents > 0 ORDER BY sort, id").all()
    .map((w) => ({ id: `webinar-${w.id}`, kind: w.kind, name: w.title, description: w.description, priceCents: w.price_cents, startsAt: w.starts_at }));
  return [...STATIC_PRODUCTS, ...webinars];
}
