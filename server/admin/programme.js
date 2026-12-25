import { allModules, allSessions, anyModule, anySession, isBuiltIn } from '../catalog.js';
import { cleanText } from '../content/texts.js';
import { imageExists } from '../content/media.js';
import { httpsUrl, videoId, videoLink } from '../content/settings.js';
import { getEventHighlights, highlightMeta, highlightValues, setEventHighlight } from '../event-highlights.js';
import { cover, money } from '../ui.js';
import { enrolled } from './sales.js';
import { chapters, dateTime, emptyState, esc, field, icon, input, link, lozenge, message, pair, picturePair, saveBar, say, toggle } from './ui.js';

const tbilisi = (iso) => {
  const local = new Date(Date.parse(iso) + 4 * 3600000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
};
const endOf = (s) => Date.parse(s.startsAt) + s.durationMin * 60000;
const badgeOptions = (lang, selected) => {
  const t = say(lang);
  return ['none', ...highlightValues].map((value) =>
    `<option value="${value}" ${value === selected ? 'selected' : ''}>${esc(highlightMeta(value, lang)?.label || t('None', 'არცერთი'))}</option>`).join('');
};

function webinarList(req, db) {
  const { lang } = req;
  const t = say(lang);
  const people = enrolled(db);
  const view = ['past', 'hidden'].includes(req.query.view) ? req.query.view : 'upcoming';
  const groups = {
    upcoming: allSessions.filter((s) => s.visible && endOf(s) > Date.now()),
    past: allSessions.filter((s) => s.visible && endOf(s) <= Date.now()).reverse(),
    hidden: allSessions.filter((s) => !s.visible),
  };
  const names = { upcoming: t('Upcoming', 'მომავალი'), past: t('Past', 'ჩატარებული'), hidden: t('Hidden', 'დამალული') };
  const shown = groups[view];
  const body = `<nav class="tabs" aria-label="${t('Filter webinars', 'ვებინარების ფილტრი')}">${Object.entries(groups).map(([id, list]) => `<a href="/admin/webinars${id === 'upcoming' ? '' : '?view=' + id}" ${id === view ? 'aria-current="true"' : ''}>${names[id]} <span class="badge">${list.length}</span></a>`).join('')}</nav>
    ${shown.length ? `<div class="table-wrap"><table class="table events"><thead><tr><th>${t('Webinar', 'ვებინარი')}</th><th>${t('Date, Tbilisi time', 'თარიღი, თბილისის დრო')}</th><th>${t('Part of', 'მოდული')}</th><th class="number">${t('Enrolled', 'მონაწილე')}</th><th class="number">${t('Price', 'ფასი')}</th></tr></thead><tbody>
      ${shown.map((s) => `<tr><td><span class="with-image"><img src="${esc(cover(s, lang))}" alt="" loading="lazy"><span><a class="row-link" href="/admin/webinars/${s.id}">${esc(s.title.en)}</a><small lang="ka">${esc(s.title.ka)}</small></span></span></td>
        <td>${esc(dateTime(s.startsAt, lang))}</td><td>${s.moduleId ? esc(anyModule(s.moduleId)?.title[lang] || '') : `<span class="subtle">${t('Standalone', 'ცალკეული')}</span>`}</td><td class="number">${people.get(s.id) || 0}</td><td class="number">${money(s.priceCents)}</td></tr>`).join('')}</tbody></table></div>`
      : emptyState('video', t('Nothing here', 'სია ცარიელია'), t('Webinars you add will be listed by date.', 'დამატებული ვებინარები თარიღის მიხედვით გამოჩნდება.'), link('/admin/webinars/new', t('New webinar', 'ახალი ვებინარი'), 'plus', 'primary'))}`;
  return { title: t('Webinars', 'ვებინარები'), current: '/admin/webinars', body, actions: link('/admin/webinars/new', t('New webinar', 'ახალი ვებინარი'), 'plus', 'primary') };
}

function moduleList(req) {
  const { lang } = req;
  const t = say(lang);
  const body = `<div class="tiles">${allModules.map((m) => `<a class="card tile" href="/admin/modules/${m.id}"><img src="${esc(cover(m, lang))}" alt="" loading="lazy"><div><h2>${esc(m.title.en)}</h2><p lang="ka">${esc(m.title.ka)}</p>
      <span class="tile-meta">${!m.visible ? lozenge(t('Hidden', 'დამალული')) : m.sessionIds.length ? lozenge(t('On the site', 'საიტზეა'), 'success') : lozenge(t('Needs a webinar', 'ვებინარი აკლია'), 'warning')}<span>${m.sessionIds.length} ${t('webinars', 'ვებინარი')}</span><span>${money(m.priceCents)}</span></span></div></a>`).join('')}</div>`;
  return {
    title: t('Modules', 'მოდულები'), current: '/admin/modules', body,
    lead: t('A module groups several webinars. Its price is the sum of their prices.', 'მოდული რამდენიმე ვებინარს აერთიანებს. მისი ფასი მათი ფასების ჯამია.'),
    actions: link('/admin/modules/new', t('New module', 'ახალი მოდული'), 'plus', 'primary'),
  };
}

function editor(req, db, item, kind) {
  const { lang } = req;
  const t = say(lang);
  const isNew = !item;
  const webinar = kind === 'webinar';
  item ||= { visible: true, title: {}, description: {}, durationMin: 90, art: (allSessions.length % 12) + 1 };
  // An empty Georgian side is shown empty here, although the site falls back to English.
  const own = (value) => value && { en: value.en, ka: value.ka === value.en && /[a-z]/i.test(value.en) && !/[ა-ჰ]/.test(value.en) ? '' : value.ka };
  const links = (!isNew && db.prepare('SELECT * FROM webinar_links WHERE id = ?').get(item.id)) || {};
  const people = isNew ? 0 : enrolled(db).get(item.id) || 0;
  const when = item.startsAt && tbilisi(item.startsAt);
  const highlight = isNew ? 'none' : getEventHighlights(db).get(item.id) || 'none';
  const base = webinar ? '/admin/webinars' : '/admin/modules';
  const removable = !isNew && !isBuiltIn(item.id) && !hasOrders(db, item);
  const hidden = t('Buyers keep their access when something is hidden.', 'დამალვის შემდეგ მყიდველებს წვდომა უნარჩუნდებათ.');
  const body = `${people && webinar ? message('information', people === 1 ? t('1 person has paid for this webinar', 'ეს ვებინარი 1 ადამიანმა შეიძინა') : t(`${people} people have paid for this webinar`, `ეს ვებინარი ${people} ადამიანმა შეიძინა`), t('They are not told automatically if you change the date or time.', 'თარიღის ან დროის შეცვლისას მათ ავტომატური შეტყობინება არ მისდით.')) : ''}
    <form class="editor" data-save="${isNew ? 'POST' : 'PUT'}" data-url="/admin/api/${webinar ? 'webinars' : 'modules'}${isNew ? '' : '/' + item.id}" data-next="${base}/">
      <div class="stack">
        <section class="card"><header><h2>${t('Words', 'ტექსტი')}</h2><span class="subtle">${t('English is shown wherever Georgian is empty.', 'თუ ქართული ცარიელია, გამოჩნდება ინგლისური.')}</span></header>
          ${pair('title', t('Title', 'სათაური'), own(item.title), { required: true, max: 120 })}
          ${pair('description', t('Short description', 'მოკლე აღწერა'), own(item.description), { lines: 3, required: true, max: 600 })}
          ${webinar ? pair('question', t('Opening question', 'მთავარი კითხვა'), own(item.question), { lines: 2, required: true, max: 300, help: t('The heading on the webinar page.', 'ვებინარის გვერდის ქვესათაური.') }) +
            pair('exercise', t('What people will practise', 'რას ივარჯიშებენ მონაწილეები'), own(item.exercise), { lines: 2, required: true, max: 400 }) : ''}
          ${pair('audience', t('Who it’s for', 'ვისთვისაა'), own(item.audience), { lines: 2, max: 600, help: t('Leave empty to use the general text.', 'ცარიელი ველის შემთხვევაში გამოჩნდება საერთო ტექსტი.') })}
        </section>
        <section class="card"><header><h2>${t('Cover picture', 'ყდის სურათი')}</h2></header>${picturePair('image', item.image, `/media/${item.art}.webp`, lang)}</section>
        <section class="card"><header><h2>${t('Video', 'ვიდეო')}</h2><span class="subtle">${t('Leave empty to show your introduction video.', 'ცარიელი ველის შემთხვევაში გამოჩნდება გაცნობითი ვიდეო.')}</span></header>
          ${pair('video', t('YouTube or Vimeo link', 'YouTube-ის ან Vimeo-ს ბმული'), { en: videoLink(item.video?.en), ka: videoLink(item.video?.ka) }, { max: 300 })}
          ${chapters(item.video?.chapters, lang)}</section>
      </div>
      <div class="stack side">
        <section class="card">${toggle('visible', t('Show on the website', 'საიტზე ჩვენება'), item.visible, { help: hidden })}</section>
        ${webinar ? `<section class="card"><header><h2>${t('When and how much', 'დრო და ფასი')}</h2></header>
          <div class="field-row">${field(t('Date', 'თარიღი'), input('date', when?.date, 'type="date" required'), { required: true, id: 'date' })}
            ${field(t('Time in Tbilisi', 'თბილისის დრო'), input('time', when?.time || '19:00', 'type="time" required'), { required: true, id: 'time' })}</div>
          <div class="field-row">${field(t('Length in minutes', 'ხანგრძლივობა, წუთი'), input('durationMin', item.durationMin, 'type="number" min="15" max="600" step="5" required data-type="number"'), { required: true, id: 'durationMin' })}
            ${field(t('Price in US dollars', 'ფასი დოლარში'), input('price', item.priceCents ? (item.priceCents / 100).toFixed(item.priceCents % 100 ? 2 : 0) : '', 'inputmode="decimal" required placeholder="29"'), { required: true, id: 'price' })}</div>
          ${field(t('Part of a module', 'მოდული'), `<span class="select"><select class="textfield" name="moduleId" id="moduleId" data-type="nullable"><option value="">${t('No, it stands alone', 'არა, ცალკეულია')}</option>${allModules.map((m) => `<option value="${m.id}" ${m.id === item.moduleId ? 'selected' : ''}>${esc(m.title[lang])}</option>`).join('')}</select>${icon('chevron-down', 16)}</span>`, { id: 'moduleId' })}
        </section>` : ''}
        <section class="card">${field(t('Badge', 'ნიშანი'), `<span class="select"><select class="textfield" name="highlight" id="highlight">${badgeOptions(lang, highlight)}</select>${icon('chevron-down', 16)}</span>`, { id: 'highlight', help: t('Use a badge only when it’s true.', 'ნიშანი გამოიყენეთ მხოლოდ მაშინ, როცა სიმართლეს შეესაბამება.') })}</section>
        <section class="card"><header><h2>${icon('lock', 16)} ${t('Private links', 'დახურული ბმულები')}</h2></header>
          <p class="subtle">${webinar ? t('Only people who paid see these.', 'ამ ბმულებს მხოლოდ მყიდველები ხედავენ.') : t('Used by every webinar in the module without its own link.', 'მოქმედებს მოდულის ყველა ვებინარზე, რომელსაც საკუთარი ბმული არ აქვს.')}</p>
          ${field(t('Meeting', 'შეხვედრა'), input('links.meeting', links.meeting, 'type="url" placeholder="https://"'), { id: 'links-meeting' })}
          ${field(t('Telegram group', 'Telegram ჯგუფი'), input('links.telegram', links.telegram, 'type="url" placeholder="https://"'), { id: 'links-telegram' })}
          ${field(t('Materials folder', 'მასალების საქაღალდე'), input('links.materials', links.materials, 'type="url" placeholder="https://"'), { id: 'links-materials', help: t('Opens 48 hours after the webinar ends.', 'გაიხსნება ვებინარის დასრულებიდან 48 საათში.') })}</section>
        ${isNew ? `<section class="card">${field(t('Web address', 'ვებმისამართი'), input('id', '', 'pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="60" data-slug'), { id: 'id', help: t('Filled in from the English title. It can’t be changed later.', 'ივსება ინგლისური სათაურიდან. მოგვიანებით ვეღარ შეიცვლება.') })}</section>`
          : `<section class="card quiet"><small>${t('Web address', 'ვებმისამართი')}</small><code>/${webinar ? 'webinars' : 'modules'}/${item.id}</code>${removable ? `<button type="button" class="button danger-text" data-delete="/admin/api/${webinar ? 'webinars' : 'modules'}/${item.id}" data-next="${base}">${icon('trash-2', 16)}<span>${t('Delete', 'წაშლა')}</span></button>` : ''}</section>`}
      </div>${saveBar(t)}</form>`;
  return {
    title: isNew ? (webinar ? t('New webinar', 'ახალი ვებინარი') : t('New module', 'ახალი მოდული')) : item.title[lang],
    current: base, crumbs: [[webinar ? t('Webinars', 'ვებინარები') : t('Modules', 'მოდულები'), base]], body,
    actions: !isNew && item.visible ? link(`/${webinar ? 'webinars' : 'modules'}/${item.id}`, t('See it on the site', 'საიტზე ნახვა'), 'external-link') : '',
  };
}

const hasOrders = (db, item) =>
  item.sessionIds
    ? allSessions.some((s) => s.moduleId === item.id)
    : !!db.prepare('SELECT 1 FROM order_sessions WHERE session_id = ?').get(item.id);

function badges(req, db) {
  const { lang } = req;
  const t = say(lang);
  const highlights = getEventHighlights(db);
  const row = (item) => {
    const selected = highlights.get(item.id) || 'none';
    return `<div class="badge-row" data-event="${esc(item.id)}"><img src="${esc(cover(item, lang))}" alt="" width="72" height="40" loading="lazy">
      <div><strong>${esc(item.title[lang])}</strong><small>${item.startsAt ? esc(dateTime(item.startsAt, lang)) : ''}</small></div>
      <span class="select" data-value="${selected}"><select class="textfield" name="highlight" aria-label="${t('Badge for', 'ნიშანი')} · ${esc(item.title[lang])}">${badgeOptions(lang, selected)}</select>${icon('chevron-down', 16)}</span><span role="status"></span></div>`;
  };
  const body = `<section class="card flush"><header><h2>${t('Webinars', 'ვებინარები')}</h2></header>${allSessions.map(row).join('')}</section>
    <section class="card flush"><header><h2>${t('Modules', 'მოდულები')}</h2></header>${allModules.map(row).join('')}</section>`;
  return {
    title: t('Badges', 'ნიშნები'), current: '/admin/events', body,
    lead: t('A flame appears on the cover. People see the reason when they point at it or tap it. Changes save by themselves.', 'ყდაზე ალი გამოჩნდება. მიზეზს ადამიანი კურსორის მიტანით ან შეხებით ნახავს. არჩევანი ავტომატურად ინახება.'),
  };
}

function bilingual(raw, key, { max, required, lines = false }) {
  const value = {};
  for (const lang of ['en', 'ka']) {
    const { text, error } = cleanText(raw?.[key]?.[lang] ?? '', lang, { max, lines });
    if (error) return { error, field: key };
    value[lang] = text;
  }
  if (required && !value.en) return { error: 'empty', field: key };
  return { value: value.en || value.ka ? value : null };
}

export function readChapters(raw) {
  if (!Array.isArray(raw)) return { value: [] };
  const list = [];
  for (const row of raw.slice(0, 40)) {
    const time = String(row?.time || '').match(/^(\d{1,3}):([0-5]\d)$/);
    const text = bilingual({ text: row }, 'text', { max: 120 });
    if (text.error || (!time && text.value)) return { error: text.error || 'number', field: 'chapters' };
    if (time && text.value) list.push([Number(time[1]) * 60 + Number(time[2]), { en: text.value.en || text.value.ka, ka: text.value.ka || text.value.en }]);
  }
  return { value: list.sort((a, b) => a[0] - b[0]) };
}
export function readVideo(raw, list) {
  const en = videoId(raw?.en);
  const ka = videoId(raw?.ka);
  if (en === undefined || ka === undefined) return { error: 'video', field: 'video' };
  const found = readChapters(list);
  if (found.error) return found;
  return { value: en || ka ? { en: en || ka, ka: en ? ka : null, chapters: found.value } : null };
}
export function readImages(db, raw) {
  const value = {};
  for (const lang of ['en', 'ka']) {
    const name = raw?.[lang] || null;
    if (name && !imageExists(db, name)) return { error: 'image', field: 'image' };
    value[lang] = name;
  }
  return { value: value.en || value.ka ? value : null };
}

export function saveLinks(db, id, raw) {
  const value = {};
  for (const key of ['meeting', 'telegram', 'materials']) {
    const url = httpsUrl(raw?.[key] ?? '');
    if (url === null) return { error: 'url', field: 'links.' + key };
    value[key] = url || null;
  }
  return {
    commit: () => db.prepare(`INSERT INTO webinar_links(id, meeting, telegram, materials) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET meeting = excluded.meeting, telegram = excluded.telegram, materials = excluded.materials`)
      .run(id, value.meeting, value.telegram, value.materials),
  };
}

function readItem(db, raw, previous, webinar) {
  const item = { visible: raw?.visible !== false, art: previous?.art ?? (allSessions.length % 12) + 1 };
  const fields = [['title', 120, true], ['description', 600, true, true], ...(webinar ? [['question', 300, true], ['exercise', 400, true]] : []), ['audience', 600, false, true]];
  for (const [key, max, required, lines] of fields) {
    const { value, error, field: name } = bilingual(raw, key, { max, required, lines });
    if (error) return { error, field: name };
    if (value) item[key] = value;
  }
  const video = readVideo(raw.video, raw.chapters);
  if (video.error) return video;
  item.video = video.value;
  const image = readImages(db, raw.image);
  if (image.error) return image;
  item.image = image.value;
  if (!webinar) return { item };
  const day = /^\d{4}-\d\d-\d\d$/.test(raw.date || '') && /^\d\d:\d\d$/.test(raw.time || '') ? new Date(`${raw.date}T${raw.time}:00+04:00`) : null;
  // new Date() rolls 31 February over to March. Refuse it instead.
  if (!day || Number.isNaN(day.getTime()) || tbilisi(day.toISOString()).date !== raw.date) return { error: 'date', field: 'date' };
  item.startsAt = day.toISOString();
  item.durationMin = Number(raw.durationMin);
  if (!Number.isInteger(item.durationMin) || item.durationMin < 15 || item.durationMin > 600) return { error: 'number', field: 'durationMin' };
  const price = String(raw.price ?? '').trim().replace(',', '.');
  item.priceCents = /^\d{1,5}(\.\d{1,2})?$/.test(price) ? Math.round(Number(price) * 100) : 0;
  if (item.priceCents < 100) return { error: 'number', field: 'price' };
  item.moduleId = raw.moduleId || null;
  if (item.moduleId && !anyModule(item.moduleId)) return { error: 'invalid', field: 'moduleId' };
  return { item };
}

export function programmePages(app, db, { show, saved, fail }) {
  const kinds = [
    ['webinars', 'webinars', 'webinar', anySession, webinarList],
    ['modules', 'learning_modules', 'module', anyModule, moduleList],
  ];
  for (const [path, table, kind, find, list] of kinds) {
    const webinar = kind === 'webinar';
    app.get('/admin/' + path, (req, res) => show(req, res, list(req, db)));
    app.get(`/admin/${path}/new`, (req, res) => show(req, res, editor(req, db, null, kind)));
    app.get(`/admin/${path}/:id`, (req, res, next) => {
      const item = find(req.params.id);
      return item ? show(req, res, editor(req, db, item, kind)) : next();
    });

    const store = (req, res, id, previous) => {
      const { item, ...problem } = readItem(db, req.body || {}, previous, webinar);
      if (!item) return fail(req, res, problem);
      const links = saveLinks(db, id, req.body.links);
      if (links.error) return fail(req, res, links);
      const highlight = req.body.highlight ?? 'none';
      if (highlight !== 'none' && !highlightValues.includes(highlight)) return fail(req, res, { error: 'invalid' });
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(`INSERT INTO ${table}(id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`).run(id, JSON.stringify(item));
        links.commit();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      saved(req, kind, item.title.en);
      setEventHighlight(db, id, highlight);
      res.status(previous ? 200 : 201).json({ ok: true, id });
    };
    app.post('/admin/api/' + path, (req, res) => {
      const title = String(req.body?.title?.en || '');
      const id = String(req.body?.id || '').trim() || title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
      if (!title.trim()) return fail(req, res, { error: 'empty', field: 'title' });
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 60 || ['new', 'selection', 'single'].includes(id)) return fail(req, res, { error: 'slug', field: 'id' });
      // Orders remember this address for good, so a past one is never reused.
      if (anySession(id) || anyModule(id) || db.prepare('SELECT 1 FROM order_sessions WHERE session_id = ?').get(id)) return fail(req, res, { error: 'taken', field: 'id' }, 409);
      store(req, res, id);
    });
    app.put(`/admin/api/${path}/:id`, (req, res) => {
      const item = find(req.params.id);
      return item ? store(req, res, item.id, item) : fail(req, res, { error: 'invalid' }, 404);
    });
    app.delete(`/admin/api/${path}/:id`, (req, res) => {
      const item = find(req.params.id);
      if (!item) return fail(req, res, { error: 'invalid' }, 404);
      if (isBuiltIn(item.id) || hasOrders(db, item)) return fail(req, res, { error: 'sold' }, 409);
      db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(item.id);
      db.prepare('DELETE FROM webinar_links WHERE id = ?').run(item.id);
      db.prepare('DELETE FROM event_highlights WHERE event_id = ?').run(item.id);
      saved(req, kind, item.title.en);
      res.json({ ok: true });
    });
  }

  app.get('/admin/events', (req, res) => show(req, res, badges(req, db)));
  app.patch('/admin/events/:id', (req, res) => {
    const { id } = req.params;
    const highlight = req.body?.highlight;
    if (!setEventHighlight(db, id, highlight)) return res.status(400).json({ error: 'invalid_event_highlight' });
    const item = anySession(id) || anyModule(id);
    saved(req, 'badge', item.title.en);
    res.json({ id, highlight });
  });
}
