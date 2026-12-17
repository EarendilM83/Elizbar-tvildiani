import { config } from './config.js';
import { byId, groupFor } from './catalog.js';

const badges = new Map([
  ['popular', {
    en: ['Popular', 'Students are signing up quickly.'],
    ka: ['პოპულარული', 'ბევრი სტუდენტი იწერება.'],
  }],
  ['choice', {
    en: ['People’s Choice', 'Recommended by past students.'],
    ka: ['ხალხის რჩეული', 'ყოფილი მონაწილეები გირჩევენ.'],
  }],
  ['new', {
    en: ['New', 'Just added to the schedule.'],
    ka: ['ახალი', 'განრიგს ახლახან დაემატა.'],
  }],
  ['bestseller', {
    en: ['Bestseller', 'One of our most booked events.'],
    ka: ['ბესტსელერი', 'ერთ-ერთი ყველაზე გაყიდვადი ღონისძიებაა.'],
  }],
  ['limited', {
    en: ['Limited spots', 'Only a few places are left.'],
    ka: ['ადგილები შეზღუდულია', 'დარჩენილია რამდენიმე ადგილი.'],
  }],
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
  const [label, reason] = lang === 'ka' ? badge.ka : badge.en;
  return { label, reason };
}

export function getEventHighlights(db) {
  const result = new Map(config.production ? [] : preview);
  for (const { event_id, highlight } of db.prepare('SELECT event_id, highlight FROM event_highlights').all()) {
    if (!byId(event_id) && !groupFor(event_id)) continue;
    if (highlight === 'none') result.delete(event_id);
    else if (badges.has(highlight)) result.set(event_id, highlight);
  }
  return result;
}

export function setEventHighlight(db, id, value) {
  if (!byId(id) && !groupFor(id)) return false;
  if (value !== 'none' && !badges.has(value)) return false;
  // Keep an explicit "none" so a cleared preview badge stays cleared on restart.
  db.prepare(`INSERT INTO event_highlights (event_id, highlight) VALUES (?, ?)
    ON CONFLICT(event_id) DO UPDATE SET highlight = excluded.highlight`).run(id, value);
  return true;
}
