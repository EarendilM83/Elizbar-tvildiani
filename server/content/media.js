import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, writeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { config } from '../config.js';

const l = (en, ka) => ({ en, ka });

// Every picture outside the webinars and modules. Their covers are edited with each webinar.
export const mediaSlots = [
  {
    id: 'home-welcome', file: '/media/mind.webp', page: 'home', width: 1402, height: 1122, animated: true,
    label: l('Home page, first slide', 'მთავარი გვერდი, პირველი სლაიდი'),
  },
  {
    id: 'home-featured', file: '/media/v2/athena/poster.webp', page: 'home', width: 1280, height: 1024, animated: true,
    label: l('Home page, featured webinar slide', 'მთავარი გვერდი, რჩეული ვებინარის სლაიდი'),
  },
  {
    id: 'portrait', file: '/media/elizbar.jpg', page: 'about', width: 1280, height: 720,
    label: l('Video cover and About page portrait', 'ვიდეოს ყდა და პორტრეტი „ჩემ შესახებ“ გვერდზე'),
  },
  {
    id: 'newsletter', file: '/media/newsletter.webp', page: 'newsletter', width: 720, height: 480,
    label: l('Newsletter sign-up picture', 'სიახლეების გამოწერის სურათი'),
  },
  {
    id: 'signin', file: '/media/mind.webp', page: 'signin', width: 1402, height: 1122,
    label: l('Sign-in and registration picture', 'შესვლისა და რეგისტრაციის სურათი'),
  },
  {
    id: 'share', file: '/media/mind.webp', page: 'other', width: 1200, height: 630,
    label: l('Picture shown when a link is shared', 'სურათი ბმულის გაზიარებისას'),
  },
  {
    id: 'logo', file: '/symbol.svg', page: 'header', width: 128, height: 128,
    label: l('Logo and browser icon', 'ლოგო და ბრაუზერის ხატულა'),
  },
];
export const slotById = (id) => mediaSlots.find((slot) => slot.id === id);

export const uploadName = /^[a-f0-9]{24}\.(?:jpg|png|webp|gif)$/;
export const uploadUrl = (name) => '/uploads/' + name;
export const uploadsDir = () =>
  resolve(config.databasePath === ':memory:' ? 'data/uploads' : join(dirname(config.databasePath), 'uploads'));

let chosen = new Map();
export function loadMedia(db) {
  chosen = new Map(db.prepare('SELECT slot, en, ka FROM site_media').all().map((row) => [row.slot, row]));
}

// Georgian pages use the English picture until they get their own.
export function media(id, lang) {
  const row = chosen.get(id);
  const name = (lang === 'ka' && row?.ka) || row?.en || null;
  const own = name && uploadName.test(name);
  return { src: own ? uploadUrl(name) : slotById(id).file, custom: !!own };
}
export const savedMedia = (id) => chosen.get(id) || { en: null, ka: null };
export function itemImage(item, lang) {
  const name = (lang === 'ka' && item.image?.ka) || item.image?.en;
  return name && uploadName.test(name) ? uploadUrl(name) : null;
}

// Read the type and size from the bytes. The name and declared type prove nothing.
// SVG is refused because it can carry scripts.
export function inspectImage(data) {
  if (data.length > 26 && data.readUInt32BE(0) === 0x89504e47 && data.toString('latin1', 12, 16) === 'IHDR')
    return { ext: 'png', type: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  if (data.length > 12 && /^GIF8[79]a$/.test(data.toString('latin1', 0, 6)))
    return { ext: 'gif', type: 'image/gif', width: data.readUInt16LE(6), height: data.readUInt16LE(8) };
  if (data.length > 30 && data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    const kind = data.toString('latin1', 12, 16);
    const size = { ext: 'webp', type: 'image/webp' };
    if (kind === 'VP8X') return { ...size, width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { ...size, width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const bits = data.readUInt32LE(21);
      return { ...size, width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
    }
    return null;
  }
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    let at = 2;
    while (at + 9 < data.length) {
      if (data[at] !== 0xff) return null;
      const marker = data[at + 1];
      if (marker === 0xff) { at++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { ext: 'jpg', type: 'image/jpeg', width: data.readUInt16BE(at + 7), height: data.readUInt16BE(at + 5) };
      at += 2 + data.readUInt16BE(at + 2);
    }
  }
  return null;
}

export function storeImage(db, data, label = '') {
  const info = Buffer.isBuffer(data) && inspectImage(data);
  if (!info || info.width < 16 || info.height < 16 || info.width > 8000 || info.height > 8000) return null;
  const name = createHash('sha256').update(data).digest('hex').slice(0, 24) + '.' + info.ext;
  const dir = uploadsDir();
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  if (!existsSync(path)) {
    const file = openSync(path, 'wx', 0o644);
    try { writeSync(file, data); } finally { closeSync(file); }
  }
  db.prepare(`INSERT INTO media_files(name, width, height, bytes, label) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(name) DO NOTHING`).run(name, info.width, info.height, data.length, label);
  return { name, url: uploadUrl(name), width: info.width, height: info.height, bytes: data.length };
}
export const imageExists = (db, name) =>
  typeof name === 'string' && uploadName.test(name) && !!db.prepare('SELECT 1 FROM media_files WHERE name = ?').get(name);
export const listImages = (db) => db.prepare('SELECT * FROM media_files ORDER BY rowid DESC').all();
