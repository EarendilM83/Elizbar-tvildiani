import { config } from './config.js';
import { anySession, anyModule } from './catalog.js';
import { translator } from './content/texts.js';

const l = (en, ka) => [en, ka];
const badges = new Map([
  ['popular', [
    l('Popular', 'პოპულარული'),
    l('Students are signing up quickly.', 'ბევრი სტუდენტი იწერება.'),
  ]],
  ['choice', [
    l('People’s Choice', 'ხალხის რჩეული'),
    l('Recommended by past students.', 'ყოფილი მონაწილეები გირჩევენ.'),
  ]],
  ['new', [
    l('New', 'ახალი'),
    l('Just added to the schedule.', 'განრიგს ახლახან დაემატა.'),
  ]],
  ['bestseller', [
    l('Bestseller', 'ბესტსელერი'),
    l('One of our most booked events.', 'ერთ-ერთი ყველაზე გაყიდვადი ღონისძიებაა.'),
  ]],
  ['limited', [
    l('Limited spots', 'ადგილები შეზღუდულია'),
    l('Only a few places are left.', 'დარჩენილია რამდენიმე ადგილი.'),
  ]],
]);
export const highlightValues = [...badges.keys()];

// Examples never enter the database or appear by default in production.
const preview = [
  ['difficult-conversations', 'popular'],
  ['psychology-of-decisions', 'choice'],
];

export function highlightMeta(value, lang) {
  const badge = badges.get(value);
  if (!badge) return null;
  const t = translator(lang);
  const [label, reason] = badge.map(([en, ka]) => t(en, ka));
  return { label, reason };
}

export function getEventHighlights(db) {
  const result = new Map(config.production ? [] : preview);
  for (const { event_id, highlight } of db.prepare('SELECT event_id, highlight FROM event_highlights').all()) {
    if (!anySession(event_id) && !anyModule(event_id)) continue;
    if (highlight === 'none') result.delete(event_id);
    else if (badges.has(highlight)) result.set(event_id, highlight);
  }
  return result;
}

export function setEventHighlight(db, id, value) {
  if (!anySession(id) && !anyModule(id)) return false;
  if (value !== 'none' && !badges.has(value)) return false;
  // Keep an explicit "none" so a cleared preview badge stays cleared on restart.
  db.prepare(`INSERT INTO event_highlights (event_id, highlight) VALUES (?, ?)
    ON CONFLICT(event_id) DO UPDATE SET highlight = excluded.highlight`).run(id, value);
  return true;
}
