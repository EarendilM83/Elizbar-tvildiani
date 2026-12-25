import { cleanText } from './texts.js';
import { readSetting, writeSetting } from './settings.js';

const l = (en, ka) => ({ en, ka });
const none = () => l('', '');

// Types the owner can choose for a new question.
export const fieldTypes = ['text', 'textarea', 'email', 'phone', 'number', 'date', 'select', 'checkbox'];

// `locked` fields keep the site working. Their words and position can change, but they
// can't be hidden, made optional or removed. `system` fields have built-in behaviour.
const field = (id, type, label, more = {}) => ({
  id, type, label, placeholder: none(), help: none(), options: [], required: false, enabled: true, ...more,
});
const defaults = {
  signup: {
    google: true,
    fields: [
      field('name', 'text', l('Full name', 'სახელი და გვარი'), { system: true, required: true }),
      field('email', 'email', l('Email address', 'ელფოსტა'), {
        system: true, locked: true, required: true, placeholder: l('you@example.com', 'you@example.com'),
      }),
      field('password', 'password', l('Password', 'პაროლი'), {
        system: true, locked: true, required: true, help: l('At least 8 characters', 'მინიმუმ 8 სიმბოლო'),
      }),
      field('newsletter', 'checkbox', l(
        'Email me about new webinars, offers and unfinished bookings.',
        'მსურს მივიღო სიახლეები ვებინარებზე, შეთავაზებებსა და დაუსრულებელ ჯავშნებზე.'
      ), { system: true }),
    ],
  },
  signin: {
    google: true,
    fields: [
      field('email', 'email', l('Email address', 'ელფოსტა'), {
        system: true, locked: true, required: true, placeholder: l('you@example.com', 'you@example.com'),
      }),
      field('password', 'password', l('Password', 'პაროლი'), { system: true, locked: true, required: true }),
      field('remember', 'checkbox', l('Keep me signed in', 'დამიმახსოვრე ამ მოწყობილობაზე'), { system: true, enabled: false }),
    ],
  },
  checkout: {
    fields: [
      field('email', 'email', l('Email address', 'ელფოსტა'), { system: true, locked: true, required: true }),
      field('name', 'text', l('Full name', 'სახელი და გვარი'), { system: true, enabled: false }),
      field('phone', 'phone', l('Phone number', 'ტელეფონის ნომერი'), { enabled: false }),
      field('country', 'text', l('Country', 'ქვეყანა'), { enabled: false }),
      field('note', 'textarea', l('What would you like to work on?', 'რაზე გსურს მუშაობა?'), { enabled: false }),
      field('newsletter', 'checkbox', l(
        'Send webinar updates, offers and checkout reminders.',
        'მინდა ვებინარების სიახლეები, შეთავაზებები და შეხსენებები.'
      ), { system: true }),
    ],
  },
};
export const formIds = Object.keys(defaults);
export const customFields = (fields) => fields.filter((f) => f.enabled && !f.system);

// Whatever is stored, the fields that people need to get in are always there.
export function getForm(db, id) {
  const base = structuredClone(defaults[id]);
  const saved = readSetting(db, 'form:' + id);
  if (!saved) return base;
  const fields = saved.fields.map((f) => {
    const original = base.fields.find((item) => item.id === f.id && item.system);
    if (!original) return { ...f, system: false, locked: false };
    return {
      ...original, label: f.label, placeholder: f.placeholder, help: f.help,
      ...(original.locked ? {} : { enabled: f.enabled, required: f.required && f.id === 'name' }),
    };
  });
  for (const original of base.fields)
    if (original.system && !fields.some((f) => f.id === original.id)) fields.push(original);
  return { ...base, ...(base.google === undefined ? {} : { google: saved.google !== false }), fields };
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);

export function saveForm(db, id, body) {
  const base = defaults[id];
  if (!base || !Array.isArray(body?.fields) || body.fields.length > 30) return { error: 'form' };
  const seen = new Set();
  const fields = [];
  for (const [index, raw] of body.fields.entries()) {
    const system = base.fields.find((f) => f.id === raw?.id && f.system);
    const type = system ? system.type : raw?.type;
    if (!system && !fieldTypes.includes(type)) return { error: 'type', index };
    const item = { type, enabled: raw.enabled !== false, required: raw.required === true };
    for (const key of ['label', 'placeholder', 'help']) {
      item[key] = {};
      for (const lang of ['en', 'ka']) {
        const { text, error } = cleanText(raw[key]?.[lang] ?? '', lang, { max: key === 'label' ? 300 : 200, lines: false });
        if (error) return { error, index, key, lang };
        item[key][lang] = text;
      }
    }
    if (!item.label.en) return { error: 'empty', index, key: 'label', lang: 'en' };
    // A field without a Georgian label would confuse Georgian visitors. Show the English one.
    item.options = [];
    if (type === 'select') {
      const options = Array.isArray(raw.options) ? raw.options.slice(0, 40) : [];
      for (const option of options) {
        const en = cleanText(option?.en ?? '', 'en', { max: 120, lines: false });
        const ka = cleanText(option?.ka ?? '', 'ka', { max: 120, lines: false });
        if (en.error || ka.error) return { error: en.error || ka.error, index, key: 'options' };
        if (en.text) item.options.push({ en: en.text, ka: ka.text });
      }
      if (item.options.length < 2) return { error: 'options', index, key: 'options' };
      if (new Set(item.options.map((o) => o.en)).size !== item.options.length) return { error: 'same', index, key: 'options' };
    }
    // Keep the ID of an existing question so earlier answers stay connected to it.
    let name = system ? system.id : /^[a-z0-9-]{1,40}$/.test(raw.id || '') ? raw.id : slug(item.label.en) || 'question';
    if (!system && base.fields.some((f) => f.id === name && f.system)) name = 'question-' + name;
    const stem = name;
    for (let n = 2; seen.has(name); n++) name = stem + '-' + n;
    seen.add(name);
    fields.push({ id: name, ...item });
  }
  writeSetting(db, 'form:' + id, { google: body.google !== false, fields });
  return { form: getForm(db, id) };
}

export function resetForm(db, id) {
  db.prepare('DELETE FROM site_settings WHERE key = ?').run('form:' + id);
  return getForm(db, id);
}

export const fieldText = (value, lang) => value?.[lang] || value?.en || '';

export function saveAnswers(db, kind, ownerId, answers) {
  const put = db.prepare(`INSERT INTO form_answers(kind, owner_id, field, label, value) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kind, owner_id, field) DO UPDATE SET label = excluded.label, value = excluded.value`);
  const drop = db.prepare('DELETE FROM form_answers WHERE kind = ? AND owner_id = ? AND field = ?');
  for (const { field: name, label, value } of answers)
    if (value) put.run(kind, String(ownerId), name, label, value);
    else drop.run(kind, String(ownerId), name);
}
export const readAnswers = (db, kind, ownerId) =>
  db.prepare('SELECT field, label, value FROM form_answers WHERE kind = ? AND owner_id = ? ORDER BY rowid').all(kind, String(ownerId));

// Someone who signed up with Google, or before a question was added, may still owe an answer.
export function missingAnswers(db, userId) {
  const given = new Set(readAnswers(db, 'user', userId).map((a) => a.field));
  return customFields(getForm(db, 'signup').fields).filter((f) => f.required && !given.has(f.id));
}
