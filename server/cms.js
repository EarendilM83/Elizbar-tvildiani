// Back-office content model. Every entity Elizbar edits is described here once;
// the database tables, the admin API and the generic admin page are all built from this list.
// To add a field: add it here and restart (new columns are added automatically).

export const ENTITIES = {
  banners: {
    label: 'Banners',
    fields: {
      title: { type: 'text', required: true },
      text: { type: 'textarea' },
      link_label: { type: 'text' },
      link_url: { type: 'url' },
      image_url: { type: 'url' },
      starts_at: { type: 'datetime', help: 'Leave empty to show right away' },
      ends_at: { type: 'datetime', help: 'Leave empty to keep showing' },
      sort: { type: 'int', default: 0 },
      active: { type: 'bool', default: 1 },
    },
    list: ['title', 'active', 'starts_at', 'ends_at'],
  },
  pages: {
    label: 'Pages',
    fields: {
      slug: { type: 'slug', required: true, unique: true, help: 'Address of the page, e.g. about' },
      title: { type: 'text', required: true },
      body: { type: 'textarea', help: 'Markdown' },
      seo_description: { type: 'text' },
      published: { type: 'bool', default: 0 },
    },
    list: ['slug', 'title', 'published'],
  },
  posts: {
    label: 'News',
    fields: {
      slug: { type: 'slug', required: true, unique: true },
      title: { type: 'text', required: true },
      excerpt: { type: 'textarea' },
      body: { type: 'textarea', help: 'Markdown' },
      blocks: { type: 'blocks', help: 'Optional extra blocks: text, video, image' },
      cover_url: { type: 'url' },
      published_at: { type: 'datetime' },
      published: { type: 'bool', default: 0 },
    },
    list: ['title', 'published', 'published_at'],
  },
  webinars: {
    label: 'Webinars and shop',
    fields: {
      slug: { type: 'slug', required: true, unique: true },
      title: { type: 'text', required: true },
      kind: { type: 'select', options: ['masterclass', 'module', 'webinar', 'free_webinar'], default: 'webinar' },
      group_name: { type: 'text', help: 'Catalogue group, e.g. Understanding yourself' },
      description: { type: 'textarea' },
      starts_at: { type: 'datetime', help: 'Empty = date not announced yet' },
      duration_min: { type: 'int', default: 90 },
      price_cents: { type: 'money', default: 0, help: 'Price in cents. 0 = free' },
      capacity: { type: 'int', help: 'Empty = no limit' },
      blocks: { type: 'blocks', help: 'Page content: text, video and image blocks' },
      meeting_url: { type: 'url', private: true, help: 'Only buyers see this (in their account and calendar file)' },
      status: { type: 'select', options: ['in_development', 'next_up', 'open_for_interest', 'on_sale', 'sold_out', 'past'], default: 'in_development' },
      published: { type: 'bool', default: 0 },
      sort: { type: 'int', default: 0 },
    },
    list: ['title', 'kind', 'status', 'price_cents', 'starts_at', 'published'],
  },
};

// Site-wide settings: one value per key (brand colours, fonts, texts).
export const SETTINGS = {
  site_title: { type: 'text', default: 'Elizbar' },
  tagline: { type: 'text', default: 'Applied psychology and philosophy education' },
  color_background: { type: 'color', default: '#03101F' },
  color_text: { type: 'color', default: '#F4EEE2' },
  color_primary: { type: 'color', default: '#0A4D63' },
  color_accent: { type: 'color', default: '#FF8F6B' },
  font_heading: { type: 'text', default: 'Bricolage Grotesque', help: 'Google Fonts name' },
  font_body: { type: 'text', default: 'Newsreader', help: 'Google Fonts name' },
  preply_url: { type: 'url', default: 'https://preply.com/en/tutor/321554' },
};

const SQL_TYPE = { int: 'INTEGER', money: 'INTEGER', bool: 'INTEGER' };

export function createCmsTables(db) {
  for (const [name, ent] of Object.entries(ENTITIES)) {
    db.exec(`CREATE TABLE IF NOT EXISTS ${name} (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    const have = new Set(db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name));
    for (const [col, f] of Object.entries(ent.fields)) {
      if (!have.has(col)) db.exec(`ALTER TABLE ${name} ADD COLUMN ${col} ${SQL_TYPE[f.type] || 'TEXT'}`);
      if (f.unique) db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ${name}_${col}_u ON ${name}(${col})`);
    }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT)`);
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const URL_RE = /^https?:\/\/\S+$/i;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

// Turn incoming JSON into clean column values, or throw { field, message }.
export function cleanValues(fields, input, { partial = false } = {}) {
  const out = {};
  for (const [col, f] of Object.entries(fields)) {
    if (!(col in input)) {
      if (partial) continue;
      if (f.required) throw { field: col, message: `${col} is required` };
      if (f.default !== undefined) out[col] = f.default;
      continue;
    }
    let v = input[col];
    if (v === '' || v === undefined) v = null;
    if (v === null) {
      if (f.required) throw { field: col, message: `${col} is required` };
      out[col] = f.type === 'bool' ? 0 : null; continue;
    }
    switch (f.type) {
      case 'int': case 'money':
        v = Number(v); if (!Number.isInteger(v) || v < 0) throw { field: col, message: `${col} must be a whole number` }; break;
      case 'bool': v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0; break;
      case 'slug': v = String(v).trim().toLowerCase(); if (!SLUG_RE.test(v)) throw { field: col, message: 'Use lowercase letters, numbers and dashes' }; break;
      case 'url': v = String(v).trim(); if (!URL_RE.test(v)) throw { field: col, message: 'Must start with http:// or https://' }; break;
      case 'color': v = String(v).trim(); if (!COLOR_RE.test(v)) throw { field: col, message: 'Use a colour like #FF8F6B' }; break;
      case 'datetime': { const d = new Date(v); if (isNaN(d)) throw { field: col, message: 'Not a valid date' }; v = d.toISOString(); break; }
      case 'blocks': v = JSON.stringify(cleanBlocks(v)); break;
      case 'select': v = String(v); if (!f.options.includes(v)) throw { field: col, message: `Choose one of: ${f.options.join(', ')}` }; break;
      default: v = String(v).slice(0, 100000);
    }
    out[col] = v;
  }
  return out;
}

// Page-builder blocks. Text is Markdown (the page shows it with HTML escaped),
// video is a YouTube or Vimeo link (turned into an embed), image is a picture link.
export const BLOCK_TYPES = ['text', 'video', 'image'];
export function cleanBlocks(v) {
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { throw { field: 'blocks', message: 'Blocks must be a list' }; } }
  if (!Array.isArray(v)) throw { field: 'blocks', message: 'Blocks must be a list' };
  if (v.length > 100) throw { field: 'blocks', message: 'Too many blocks' };
  return v.map((b, i) => {
    const type = b?.type;
    if (!BLOCK_TYPES.includes(type)) throw { field: 'blocks', message: `Block ${i + 1}: unknown type` };
    if (type === 'text') return { type, text: String(b.text || '').slice(0, 50000) };
    const url = String(b.url || '').trim();
    if (!URL_RE.test(url)) throw { field: 'blocks', message: `Block ${i + 1}: link must start with https://` };
    if (type === 'video') { const embed = videoEmbedUrl(url); if (!embed) throw { field: 'blocks', message: `Block ${i + 1}: use a YouTube or Vimeo link` }; return { type, url, embed, caption: String(b.caption || '').slice(0, 300) }; }
    return { type, url, alt: String(b.alt || '').slice(0, 300), caption: String(b.caption || '').slice(0, 300) };
  });
}
export function videoEmbedUrl(url) {
  let m = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/.exec(url);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return null;
}
const parseBlocks = (row) => { if (row && typeof row.blocks === 'string') { try { row.blocks = JSON.parse(row.blocks); } catch { row.blocks = []; } } return row; };

export function cmsRoutes(app, db, { requireAdmin }) {
  // --- admin: schema, CRUD for every entity, settings ---
  app.get('/api/admin/schema', requireAdmin, (_req, res) => res.json({ entities: ENTITIES, settings: SETTINGS }));

  for (const [name, ent] of Object.entries(ENTITIES)) {
    const cols = Object.keys(ent.fields);
    app.get(`/api/admin/${name}`, requireAdmin, (_req, res) => res.json({ items: db.prepare(`SELECT * FROM ${name} ORDER BY id DESC`).all() }));
    app.get(`/api/admin/${name}/:id`, requireAdmin, (req, res) => {
      const row = db.prepare(`SELECT * FROM ${name} WHERE id = ?`).get(Number(req.params.id));
      row ? res.json({ item: row }) : res.status(404).json({ error: 'not_found' });
    });
    app.post(`/api/admin/${name}`, requireAdmin, (req, res) => {
      try {
        const v = cleanValues(ent.fields, req.body || {});
        const keys = Object.keys(v);
        const r = db.prepare(`INSERT INTO ${name} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => v[k]));
        res.status(201).json({ item: db.prepare(`SELECT * FROM ${name} WHERE id = ?`).get(Number(r.lastInsertRowid)) });
      } catch (e) { sendErr(res, e); }
    });
    app.put(`/api/admin/${name}/:id`, requireAdmin, (req, res) => {
      try {
        const v = cleanValues(ent.fields, req.body || {}, { partial: true });
        const keys = Object.keys(v).filter((k) => cols.includes(k));
        if (keys.length) db.prepare(`UPDATE ${name} SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => v[k]), Number(req.params.id));
        const row = db.prepare(`SELECT * FROM ${name} WHERE id = ?`).get(Number(req.params.id));
        row ? res.json({ item: row }) : res.status(404).json({ error: 'not_found' });
      } catch (e) { sendErr(res, e); }
    });
    app.delete(`/api/admin/${name}/:id`, requireAdmin, (req, res) => {
      db.prepare(`DELETE FROM ${name} WHERE id = ?`).run(Number(req.params.id));
      res.json({ ok: true });
    });
  }

  app.get('/api/admin/settings', requireAdmin, (_req, res) => res.json({ settings: getSettings(db) }));
  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    try {
      const v = cleanValues(SETTINGS, req.body || {}, { partial: true });
      const up = db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [k, val] of Object.entries(v)) up.run(k, val == null ? null : String(val));
      res.json({ settings: getSettings(db) });
    } catch (e) { sendErr(res, e); }
  });

  // --- public content API (what the new UI reads) ---
  const nowIso = () => new Date().toISOString();
  const strip = (ent, row) => { const o = { ...row }; for (const [c, f] of Object.entries(ent.fields)) if (f.private) delete o[c]; return o; };
  app.get('/api/content/settings', (_req, res) => res.json({ settings: getSettings(db) }));
  app.get('/api/content/banners', (_req, res) => {
    const t = nowIso();
    res.json({ items: db.prepare(`SELECT * FROM banners WHERE active = 1 AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) ORDER BY sort, id`).all(t, t) });
  });
  app.get('/api/content/pages/:slug', (req, res) => {
    const row = db.prepare('SELECT * FROM pages WHERE slug = ? AND published = 1').get(req.params.slug);
    row ? res.json({ item: row }) : res.status(404).json({ error: 'not_found' });
  });
  app.get('/api/content/posts', (_req, res) => res.json({ items: db.prepare(`SELECT id, slug, title, excerpt, cover_url, published_at FROM posts WHERE published = 1 ORDER BY published_at DESC, id DESC`).all() }));
  app.get('/api/content/posts/:slug', (req, res) => {
    const row = parseBlocks(db.prepare('SELECT * FROM posts WHERE slug = ? AND published = 1').get(req.params.slug));
    row ? res.json({ item: row }) : res.status(404).json({ error: 'not_found' });
  });
  app.get('/api/content/webinars', (_req, res) => res.json({
    items: db.prepare('SELECT * FROM webinars WHERE published = 1 ORDER BY sort, starts_at, id').all().map((r) => ({ ...strip(ENTITIES.webinars, parseBlocks(r)), productId: `webinar-${r.id}`, buyable: isBuyable(r) })),
  }));
  app.get('/api/content/webinars/:slug', (req, res) => {
    const r = parseBlocks(db.prepare('SELECT * FROM webinars WHERE slug = ? AND published = 1').get(req.params.slug));
    r ? res.json({ item: { ...strip(ENTITIES.webinars, r), productId: `webinar-${r.id}`, buyable: isBuyable(r) } }) : res.status(404).json({ error: 'not_found' });
  });
}

export const isBuyable = (w) => !!w && w.published === 1 && w.status === 'on_sale' && w.price_cents > 0;

export function getSettings(db) {
  const out = {};
  for (const [k, f] of Object.entries(SETTINGS)) out[k] = f.default ?? null;
  for (const { key, value } of db.prepare('SELECT key, value FROM site_settings').all()) if (key in SETTINGS) out[key] = value;
  return out;
}

function sendErr(res, e) {
  if (e && e.field) return res.status(400).json({ error: 'invalid', field: e.field, message: e.message });
  if (/UNIQUE/.test(e?.message)) return res.status(409).json({ error: 'duplicate', message: 'That slug is already used' });
  console.error(e); res.status(500).json({ error: 'server_error' });
}

// First run: fill the shop with the masterclass and topics from the current site copy.
// Prices are placeholders and nothing is published until Elizbar checks it.
export function seedCms(db) {
  if (db.prepare('SELECT COUNT(*) n FROM webinars').get().n > 0) return;
  const ins = db.prepare('INSERT INTO webinars (slug, title, kind, group_name, description, duration_min, price_cents, status, published, sort) VALUES (?,?,?,?,?,?,?,?,?,?)');
  const rows = [
    ['what-do-i-really-want', 'What Do I Really Want?', 'masterclass', 'Masterclasses', 'Understand your desires, discover what may be keeping you stuck, and find a clearer direction in life.', 120, 2500, 'on_sale', 1, 0],
    ['free-live-webinar', 'Free live webinar', 'free_webinar', 'Free live webinars', 'An introductory group session, so you can experience the teaching before you buy a ticket.', 60, 0, 'open_for_interest', 1, 1],
    ['goal-setting-and-strategy', 'Goal-setting and strategy', 'module', 'Understanding yourself', 'Clarify goals and develop strategies for pursuing them.', 90, 2000, 'on_sale', 1, 10],
    ['self-sabotage', 'Self-sabotage', 'module', 'Understanding yourself', 'Self-sabotage as a defensive pattern, and ways of changing it.', 90, 0, 'in_development', 1, 11],
    ['procrastination', 'Procrastination and internal resistance', 'module', 'Understanding yourself', 'Understand what prevents action.', 90, 0, 'in_development', 1, 12],
    ['identity-transformation', 'Identity transformation', 'module', 'Understanding yourself', 'Changes in identity and resistance to change.', 90, 0, 'in_development', 1, 13],
    ['imagination-and-visualization', 'Imagination and visualization', 'module', 'Understanding yourself', 'Their role in creativity and identity change.', 90, 0, 'in_development', 1, 14],
    ['overcoming-inner-censorship', 'Overcoming inner censorship', 'module', 'Understanding yourself', 'Visibility, publishing, and the barriers to sharing your work.', 90, 0, 'in_development', 1, 15],
    ['fear-of-criticism', 'Fear of criticism and judgment', 'module', 'Understanding yourself', 'Understand and respond to the fear of being judged.', 90, 0, 'in_development', 1, 16],
    ['conflict-resolution', 'Conflict resolution', 'module', 'You and other people', 'Understand and navigate tension, disagreement and interpersonal conflict.', 90, 2000, 'on_sale', 1, 20],
    ['why-conflict-arises', 'Why conflict arises', 'module', 'You and other people', 'Triggers, emotions and identity in disagreements.', 90, 0, 'in_development', 1, 21],
    ['human-behavior', 'Human behavior', 'module', 'You and other people', 'Needs, emotions, identity, behavior and environment.', 90, 0, 'in_development', 1, 22],
    ['ethical-influence', 'Ethical influence', 'module', 'You and other people', 'Influence and interpersonal behavior, with ethical boundaries.', 90, 0, 'in_development', 1, 23],
    ['power-of-speech', 'The power of speech', 'module', 'You and other people', 'Articulating ideas and the power of language.', 90, 0, 'in_development', 1, 24],
    ['leadership', 'Leadership', 'module', 'You and other people', 'Leadership education, adapted for adults.', 90, 0, 'in_development', 1, 25],
    ['perception-and-reality', 'Perception and layers of reality', 'module', 'How we see reality', 'How people perceive and interpret reality.', 90, 0, 'in_development', 1, 30],
    ['society-discipline-carnival', 'Society, discipline and carnival', 'module', 'How we see reality', 'How social organization shapes perception and identity.', 90, 0, 'in_development', 1, 31],
    ['movie-decoding', 'Movie decoding and symbolism', 'module', 'How we see reality', 'Films, characters and symbols in live discussion.', 90, 0, 'in_development', 1, 32],
  ];
  for (const r of rows) ins.run(...r);
}
