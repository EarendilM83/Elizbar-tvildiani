import { config } from '../config.js';
import { esc, icon } from '../ui.js';

export { esc, icon };
export const say = (lang) => (en, ka) => (lang === 'ka' ? ka : en);
export const languages = ['en', 'ka'];
export const languageName = { en: 'English', ka: 'ქართული' };
export const json = (value) => esc(JSON.stringify(value));

export function dateTime(value, lang, options = { dateStyle: 'medium', timeStyle: 'short' }) {
  const date = new Date(typeof value === 'string' && / /.test(value) ? value.replace(' ', 'T') + 'Z' : value);
  return new Intl.DateTimeFormat(lang === 'ka' ? 'ka-GE' : 'en-GB', { timeZone: 'Asia/Tbilisi', ...options }).format(date);
}
export const dateOnly = (value, lang) => dateTime(value, lang, { dateStyle: 'medium' });

export const lozenge = (text, look = 'neutral') => `<span class="lozenge ${look}">${esc(text)}</span>`;
export const badge = (count, look = '') => `<span class="badge ${look}">${count > 99 ? '99+' : count}</span>`;
export const link = (href, text, glyph, look = '') =>
  `<a class="button ${look}" href="${esc(href)}">${glyph ? icon(glyph, 16) : ''}<span>${text}</span></a>`;

export function message(look, title, text = '', actions = '') {
  const glyph = { information: 'info', warning: 'triangle-alert', success: 'circle-check', danger: 'octagon-alert' }[look];
  return `<div class="section-message ${look}">${icon(glyph, 20)}<div><strong>${title}</strong>${text ? `<p>${text}</p>` : ''}${actions}</div></div>`;
}
export function emptyState(glyph, title, text, action = '') {
  return `<div class="empty-state"><span class="empty-icon">${icon(glyph, 28)}</span><h2>${title}</h2><p>${text}</p>${action}</div>`;
}
export function toggle(name, label, on, { help = '', disabled = false, attrs = '' } = {}) {
  return `<label class="toggle-row"><span class="toggle"><input type="checkbox" role="switch" name="${name}" data-type="boolean" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''} ${attrs}>
    <i aria-hidden="true">${icon('check', 12)}${icon('x', 12)}</i></span><span class="toggle-text">${label}${help ? `<small>${help}</small>` : ''}</span></label>`;
}
export function field(label, control, { help = '', required = false, wide = false, id = '' } = {}) {
  return `<div class="field-block ${wide ? 'wide' : ''}"><label ${id ? `for="${id}"` : ''}>${label}${required ? '<b class="required" aria-hidden="true">*</b>' : ''}</label>
    ${control}${help ? `<small class="help">${help}</small>` : ''}<small class="error" hidden></small></div>`;
}
export function input(name, value = '', attrs = '') {
  return `<input class="textfield" name="${name}" id="${name.replaceAll('.', '-')}" value="${esc(value)}" ${attrs}>`;
}

// English and Georgian side by side. Every bilingual value in the back office uses this.
export function pair(name, label, value, { lines = 0, required = false, help = '', max = 1000, attrs = '' } = {}) {
  const box = (lang) => {
    const id = `${name}-${lang}`.replaceAll('.', '-');
    const common = `id="${id}" name="${name}.${lang}" lang="${lang}" maxlength="${max}" aria-label="${label} · ${languageName[lang]}" ${required && lang === 'en' ? 'required' : ''} ${attrs}`;
    return `<div class="pair-side"><span class="lang-tag">${lang.toUpperCase()}</span>${
      lines
        ? `<textarea class="textfield" rows="${lines}" ${common}>${esc(value?.[lang] || '')}</textarea>`
        : `<input class="textfield" value="${esc(value?.[lang] || '')}" ${common}>`
    }</div>`;
  };
  return `<div class="field-block wide pair"><span class="pair-label">${label}${required ? '<b class="required" aria-hidden="true">*</b>' : ''}</span>
    <div class="pair-grid">${languages.map(box).join('')}</div>${help ? `<small class="help">${help}</small>` : ''}<small class="error" hidden></small></div>`;
}

// A picture for each language. The hidden inputs hold the uploaded file names.
export function picturePair(name, value, fallback, lang, { ratio = '16 / 9', contain = false } = {}) {
  const t = say(lang);
  return `<div class="picture-pair">${languages
    .map((side) => {
      const own = value?.[side];
      const inherited = side === 'ka' && value?.en ? '/uploads/' + value.en : fallback;
      return `<figure class="picture ${own ? 'own' : ''}" data-picture data-fallback="${esc(fallback)}" data-side="${side}">
        <div class="picture-frame ${contain ? 'contain' : ''}" style="aspect-ratio:${ratio}"><img src="${esc(own ? '/uploads/' + own : inherited)}" alt="" loading="lazy">
          <span class="picture-drop">${icon('upload', 20)}${t('Drop a picture here', 'ჩააგდეთ სურათი აქ')}</span></div>
        <figcaption><span class="lang-tag">${side.toUpperCase()}</span><span class="picture-note" data-own="${t('Your picture', 'თქვენი სურათი')}"
          data-original="${t('Original', 'საწყისი სურათი')}" data-inherited="${t('Same as English', 'იგივე, რაც ინგლისურში')}"></span>
          <button type="button" class="button subtle compact" data-upload>${icon('image-up', 16)}<span>${t('Replace', 'შეცვლა')}</span></button>
          <button type="button" class="button subtle compact icon-only" data-clear aria-label="${t('Remove your picture', 'თქვენი სურათის მოხსნა')}">${icon('undo-2', 16)}</button>
        </figcaption><input type="hidden" name="${name}.${side}" value="${esc(own || '')}" data-type="nullable"></figure>`;
    })
    .join('')}</div>`;
}

export function chapters(list, lang) {
  const t = say(lang);
  const row = ([seconds, title] = ['', {}]) => `<div class="chapter-row" data-chapter>
      <input class="textfield" data-time value="${seconds === '' ? '' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')}" placeholder="0:00" pattern="\\d{1,3}:[0-5]\\d" aria-label="${t('Start time', 'დაწყების დრო')}">
      <input class="textfield" lang="en" data-en value="${esc(title.en || '')}" placeholder="English" aria-label="${t('Chapter', 'თავი')} · English" maxlength="120">
      <input class="textfield" lang="ka" data-ka value="${esc(title.ka || '')}" placeholder="ქართული" aria-label="${t('Chapter', 'თავი')} · ქართული" maxlength="120">
      <button type="button" class="button subtle icon-only" data-remove-chapter aria-label="${t('Remove chapter', 'თავის წაშლა')}">${icon('trash-2', 16)}</button></div>`;
  return `<div class="field-block wide" data-chapters><span class="pair-label">${t('Chapters', 'თავები')}</span>
    <div data-chapter-list>${(list || []).map(row).join('')}</div><template>${row()}</template>
    <button type="button" class="button subtle compact" data-add-chapter>${icon('plus', 16)}<span>${t('Add chapter', 'თავის დამატება')}</span></button></div>`;
}

export function saveBar(t, extra = '') {
  return `<div class="save-bar"><span class="save-state" role="status"></span>${extra}
    <button type="submit" class="button primary">${t('Save changes', 'შენახვა')}</button></div>`;
}

export function previewPane(path, lang, { sides = true } = {}) {
  const t = say(lang);
  return `<aside class="preview" data-preview="${esc(path)}"><div class="preview-bar">
      <strong>${t('Preview', 'ნახვა')}</strong>
      ${sides ? `<div class="segmented" role="group" aria-label="${t('Preview language', 'ენა')}">${languages.map((side) => `<button type="button" data-preview-lang="${side}" aria-pressed="${side === 'en'}">${side.toUpperCase()}</button>`).join('')}</div>` : ''}
      <div class="segmented" role="group" aria-label="${t('Screen size', 'ეკრანის ზომა')}">
        <button type="button" data-preview-size="desktop" aria-pressed="true" aria-label="${t('Computer', 'კომპიუტერი')}">${icon('monitor', 16)}</button>
        <button type="button" data-preview-size="phone" aria-pressed="false" aria-label="${t('Phone', 'ტელეფონი')}">${icon('smartphone', 16)}</button></div>
    </div><div class="preview-stage"><iframe title="${t('Page preview', 'გვერდის ნახვა')}"></iframe></div></aside>`;
}

function navigation(t, current, counts) {
  const item = (href, glyph, label, count) =>
    `<a href="${href}" ${current === href ? 'aria-current="page"' : ''}>${icon(glyph, 18)}<span>${label}</span>${count ? badge(count, 'warning') : ''}</a>`;
  return `<nav class="side-nav" id="side-nav" aria-label="${t('Back office', 'მართვის პანელი')}">
    ${item('/admin', 'house', t('Overview', 'მიმოხილვა'))}
    <h2>${t('Sales', 'გაყიდვები')}</h2>
    ${item('/admin/orders', 'receipt-text', t('Orders', 'შეკვეთები'), counts.review)}
    ${item('/admin/customers', 'users', t('Customers', 'მომხმარებლები'))}
    <h2>${t('Programme', 'პროგრამა')}</h2>
    ${item('/admin/webinars', 'video', t('Webinars', 'ვებინარები'))}
    ${item('/admin/modules', 'layers', t('Modules', 'მოდულები'))}
    ${item('/admin/events', 'flame', t('Badges', 'ნიშნები'))}
    <h2>${t('Website', 'ვებსაიტი')}</h2>
    ${item('/admin/texts', 'languages', t('Texts', 'ტექსტები'))}
    ${item('/admin/media', 'images', t('Pictures and video', 'სურათები და ვიდეო'))}
    ${item('/admin/forms', 'list-checks', t('Forms', 'ფორმები'))}
    ${item('/admin/emails', 'mail', t('Emails', 'წერილები'))}
    ${item('/admin/settings', 'settings', t('Settings', 'პარამეტრები'))}
  </nav>`;
}

export function shell(req, { title, current, body, crumbs = [], actions = '', lead = '', counts = {}, wide = false }) {
  const t = say(req.lang);
  const { name, email } = req.user;
  const initials = (name || email).trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase();
  const languageUrl = (side) => {
    const query = new URLSearchParams(req.originalUrl.split('?')[1]);
    query.set('lang', side);
    return esc(req.path + '?' + query);
  };
  return `<!doctype html><html lang="${req.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · ${t('Back office', 'მართვის პანელი')}</title><meta name="robots" content="noindex,nofollow">
  <link rel="icon" href="/symbol.svg"><script src="/admin-theme.js"></script>
  <link rel="stylesheet" href="/admin-tokens.css"><link rel="stylesheet" href="/admin.css"><script src="/admin.js" type="module"></script></head>
  <body><a class="skip" href="#main">${t('Skip to content', 'შინაარსზე გადასვლა')}</a>
  <header class="top-nav">
    <button type="button" class="button subtle icon-only nav-toggle" aria-controls="side-nav" aria-expanded="false" aria-label="${t('Menu', 'მენიუ')}">${icon('panel-left', 18)}</button>
    <a class="product" href="/admin"><span class="product-mark"><img src="/symbol.svg" alt="" width="20" height="20"></span><span>Elizbar</span></a>
    <form class="global-search" action="/admin/texts" role="search">${icon('search', 16)}
      <input type="search" name="q" placeholder="${t('Search any text on the site', 'მოძებნეთ ტექსტი საიტზე')}" aria-label="${t('Search any text on the site', 'მოძებნეთ ტექსტი საიტზე')}"></form>
    <div class="top-actions">
      <a class="button primary create" href="/admin/webinars/new">${icon('plus', 16)}<span>${t('New webinar', 'ახალი ვებინარი')}</span></a>
      <a class="button subtle icon-only" href="/" target="_blank" rel="noopener" aria-label="${t('Open the website', 'ვებსაიტის გახსნა')}" title="${t('Open the website', 'ვებსაიტის გახსნა')}">${icon('external-link', 18)}</a>
      <button type="button" class="button subtle icon-only" data-theme-toggle aria-label="${t('Light or dark', 'ღია ან მუქი')}" title="${t('Light or dark', 'ღია ან მუქი')}">${icon('moon', 18)}</button>
      <details class="menu"><summary aria-label="${t('Your account', 'თქვენი ანგარიში')}"><span class="avatar">${esc(initials)}</span></summary>
        <div class="popup"><p><strong>${esc(name || email)}</strong><small>${esc(email)}</small></p>
          <div class="menu-lang">${languages.map((side) => `<a href="${languageUrl(side)}" lang="${side}" ${side === req.lang ? 'aria-current="true"' : ''}>${languageName[side]}</a>`).join('')}</div>
          <a href="/account/profile">${icon('user', 16)}${t('Profile and password', 'პროფილი და პაროლი')}</a>
          <button type="button" data-signout>${icon('log-out', 16)}${t('Sign out', 'გასვლა')}</button></div></details>
    </div></header>
  <div class="frame">${navigation(t, current, counts)}
    <main id="main" class="${wide ? 'wide-page' : ''}">
      ${crumbs.length ? `<nav class="breadcrumbs" aria-label="${t('Breadcrumbs', 'ნავიგაცია')}">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a>`).join('<i>/</i>')}<i>/</i></nav>` : ''}
      <div class="page-header"><div><h1>${esc(title)}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div><div class="page-actions">${actions}</div></div>
      ${body}
    </main></div>
  <div class="flags" role="region" aria-live="polite" aria-label="${t('Messages', 'შეტყობინებები')}"></div>
  ${config.production ? '' : `<span class="environment">${t('Local version', 'ლოკალური ვერსია')}</span>`}</body></html>`;
}
