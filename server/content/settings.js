// Site-wide choices the owner can change. Secrets stay in the server environment.
const env = (key, fallback) => process.env[key]?.trim() || fallback;

const defaults = {
  social: () => ({
    preply: true,
    youtube: 'https://www.youtube.com/@lifeatplay',
    linkedin: 'https://www.linkedin.com/in/elizbar-tvildiani/',
    tiktok: env('TIKTOK_URL', 'https://www.tiktok.com/'),
    instagram: env('INSTAGRAM_URL', 'https://www.instagram.com/'),
    facebook: '',
  }),
  featured: () => ({ id: 'psychology-of-decisions' }),
  legal: () => ({ draft: true }),
  intro: () => ({
    en: { youtube: 'RQTh7gay-bo' },
    ka: null,
    chapters: [
      [0, { en: 'Life on autopilot', ka: 'ცხოვრება ავტოპილოტზე' }],
      [40, { en: 'Following through', ka: 'სიტყვიდან საქმემდე' }],
      [90, { en: 'The trial session', ka: 'საცდელი შეხვედრა' }],
    ],
  }),
};

let saved = new Map();
export function loadSettings(db) {
  saved = new Map(
    db.prepare('SELECT key, value FROM site_settings').all().map(({ key, value }) => [key, JSON.parse(value)])
  );
}
export const setting = (key) => ({ ...defaults[key](), ...saved.get(key) });

export const readSetting = (db, key) => {
  const row = db.prepare('SELECT value FROM site_settings WHERE key = ?').get(key);
  return row ? JSON.parse(row.value) : null;
};
export function writeSetting(db, key, value) {
  db.prepare(`INSERT INTO site_settings(key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, JSON.stringify(value));
}

export function httpsUrl(value) {
  if (typeof value !== 'string' || value.length > 500) return null;
  const text = value.trim();
  if (!text) return '';
  // Quotes, spaces and angle brackets have no place in a link that we print.
  if (/[\s"'<>\\]/.test(text) || !URL.canParse(text)) return null;
  const url = new URL(text);
  return url.protocol === 'https:' && !url.username && !url.password ? text : null;
}

// Accepts the links people actually copy, and a bare ID.
export function videoId(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const youtube = text.match(/^(?:https:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?:[?&#/]|$)/);
  if (youtube) return { youtube: youtube[1] };
  const vimeo = text.match(/^(?:https:\/\/)?(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{6,12})(?:[?#/]|$)/);
  if (vimeo) return { vimeo: vimeo[1] };
  if (/^[\w-]{11}$/.test(text)) return { youtube: text };
  return undefined;
}
export const videoLink = (clip) =>
  !clip ? '' : clip.vimeo ? 'https://vimeo.com/' + clip.vimeo : 'https://youtu.be/' + clip.youtube;
