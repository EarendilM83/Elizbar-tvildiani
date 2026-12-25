import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Every sentence on the site is written in the code as an English and Georgian pair.
// The pair itself is the key, so a saved edit applies wherever that pair is shown.
// site-texts.json lists all pairs for the back office. Rebuild it with `npm run texts`.
export const registry = JSON.parse(readFileSync(new URL('./site-texts.json', import.meta.url), 'utf8'));

const join = (en, ka) => en + '\u0000' + ka;
export const textId = (en, ka) => createHash('sha256').update(join(en, ka)).digest('hex').slice(0, 14);
const known = new Map(registry.map((item) => [item.id, item]));
export const textById = (id) => known.get(id);

let overrides = new Map();
let recorder = null;

export function translator(lang) {
  const side = lang === 'ka' ? 'ka' : 'en';
  return (en, ka, values) => {
    const key = join(en, ka);
    recorder?.add(key);
    let text = overrides.get(key)?.[side];
    if (text === undefined) text = side === 'ka' ? ka : en;
    return values ? text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all) : text;
  };
}

// List the texts that a synchronous page render uses, in the order they appear.
export function recordTexts(render) {
  recorder = new Set();
  try {
    render();
    return [...recorder].map((key) => textId(...key.split('\u0000'))).filter((id) => known.has(id));
  } finally {
    recorder = null;
  }
}

// A few headings carry a coloured phrase or a line break. The owner sees [brackets] and a
// new line instead of tags.
export const editable = (text) =>
  text
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<span>(.*?)<\/span>/g, '[$1]')
    .replaceAll('&nbsp;', '\u00a0')
    .replaceAll('&amp;', '&')
    .trim();
const markup = (text) => /<span>|<br/.test(text);

// Saved text never contains < > or straight quotes, so it is safe in a sentence, an
// attribute and JSON alike. Straight quotes become the typographic ones of each language.
export function cleanText(value, lang, { max = 4000, lines = true } = {}) {
  if (typeof value !== 'string') return { error: 'type' };
  let text = value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, ' ').trim();
  if (!lines) text = text.replace(/\s*\n\s*/g, ' ');
  if (text.length > max) return { error: 'long' };
  if (/[<>]/.test(text)) return { error: 'brackets' };
  const open = lang === 'ka' ? '„' : '“';
  const close = lang === 'ka' ? '“' : '”';
  text = text.replace(/(^|[\s([{„“—–-])"/g, '$1' + open).replaceAll('"', close).replaceAll("'", '’');
  return { text };
}
const inert = (text) => String(text).replace(/[<>"]/g, '');

function compile(item, lang, plain) {
  // Some pairs are glued to a number or a date. Keep the space that the code relies on.
  const [, before, after] = item[lang].match(/^(\s*)[^]*?(\s*)$/);
  const safe = before + inert(plain) + after;
  if (!markup(item.en) && !markup(item.ka)) return safe;
  return safe.replace(/\[([^\]]*)\]/g, '<span>$1</span>').replaceAll('\n', '<br>');
}

const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) || [])].sort().join();

export function checkText(item, lang, value) {
  const result = cleanText(value, lang);
  if (result.error) return result;
  if (!result.text) return { error: 'empty' };
  if (placeholders(result.text) !== placeholders(item[lang])) return { error: 'placeholder' };
  return result;
}

export function loadTexts(db) {
  overrides = new Map();
  for (const row of db.prepare('SELECT id, en, ka FROM site_texts').all()) {
    const item = known.get(row.id);
    if (!item) continue; // The original sentence was removed from the code. Keep the row for reference.
    const value = {};
    for (const lang of ['en', 'ka']) if (row[lang] != null) value[lang] = compile(item, lang, row[lang]);
    overrides.set(join(item.en, item.ka), value);
  }
}

export const savedTexts = (db) =>
  new Map(db.prepare('SELECT id, en, ka, updated_at FROM site_texts').all().map((row) => [row.id, row]));

// Browser scripts carry the same pairs. Send them only the edited ones they use.
export function browserTexts(lang) {
  const side = lang === 'ka' ? 'ka' : 'en';
  const edited = {};
  for (const item of registry) {
    const text = item.browser && overrides.get(join(item.en, item.ka))?.[side];
    if (text !== undefined && text !== false) edited[item.en + '|' + item.ka] = text;
  }
  return edited;
}
