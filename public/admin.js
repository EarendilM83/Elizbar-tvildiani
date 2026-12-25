const georgian = document.documentElement.lang === 'ka';
const t = (en, ka) => (georgian ? ka : en);
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Build elements from data. Text is always text, never HTML.
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && !['list', 'type'].includes(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child != null && child !== false));
  return el;
}

// ---- Messages
function flag(text, look = 'success', action) {
  const box = h('div', { className: 'flag ' + look, role: look === 'danger' ? 'alert' : 'status' }, h('i'), h('span', {}, text));
  if (action) box.append(h('a', { href: action[1] }, action[0]));
  const close = () => { box.classList.add('leaving'); setTimeout(() => box.remove(), 180); };
  box.append(h('button', { type: 'button', ariaLabel: t('Close', 'დახურვა'), onclick: close }, '×'));
  $('.flags').replaceChildren(box);
  if (look !== 'danger') setTimeout(close, 5000);
}

async function request(url, body, method = 'POST') {
  const raw = body instanceof Blob;
  const response = await fetch(url, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': raw ? body.type : 'application/json' },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  if (response.status === 401) {
    location.assign('/signin?next=' + encodeURIComponent(location.pathname + location.search));
    throw new Error();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.message || t('That didn’t work. Try again.', 'ვერ მოხერხდა. სცადეთ ხელახლა.')), data);
  return data;
}

// ---- Page frame
const nav = $('#side-nav');
const navToggle = $('.nav-toggle');
navToggle.addEventListener('click', () => navToggle.setAttribute('aria-expanded', String(nav.classList.toggle('open'))));
document.addEventListener('click', (e) => {
  for (const menu of $$('details.menu[open]')) if (!menu.contains(e.target)) menu.open = false;
  if (nav.classList.contains('open') && !nav.contains(e.target) && !navToggle.contains(e.target)) navToggle.click();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const menu of $$('details.menu[open]')) { menu.open = false; $('summary', menu).focus(); }
  if (nav.classList.contains('open')) { navToggle.click(); navToggle.focus(); }
});
$('[data-theme-toggle]').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('admin-theme', theme); } catch { /* Private mode. */ }
});
$('[data-signout]').addEventListener('click', async () => {
  await request('/api/auth/signout', {});
  location.replace('/');
});

// ---- Unsaved work
let dirty = false;
function markDirty(form, value = true, text) {
  dirty = value;
  const bar = $('.save-bar', form);
  bar?.classList.toggle('dirty', value);
  if (bar) $('.save-state', bar).textContent = text ?? (value ? t('You have unsaved changes', 'გაქვთ შეუნახავი ცვლილებები') : '');
}
window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    const form = $('form:has(.save-bar)');
    if (form) { e.preventDefault(); form.requestSubmit(); }
  }
});

function clearErrors(root) {
  for (const el of $$('.error', root)) el.hidden = true;
  for (const el of $$('[aria-invalid]', root)) el.removeAttribute('aria-invalid');
}
function showError(input, message) {
  let block = input?.closest('.field-block, .text-row, .field-item');
  while (block && !$('.error', block)) block = block.parentElement.closest('.field-block, .text-row, .field-item');
  const note = block && $('.error', block);
  if (note) { note.textContent = message; note.hidden = false; }
  if (!input) return;
  input.setAttribute('aria-invalid', 'true');
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
async function saving(form, work) {
  const button = $('.save-bar [type=submit]', form);
  if (button.disabled) return;
  button.disabled = true;
  button.classList.add('loading');
  clearErrors(form);
  try {
    await work();
  } catch (error) {
    if (error.message) flag(error.message, 'danger');
    return error;
  } finally {
    button.disabled = false;
    button.classList.remove('loading');
  }
}

// ---- Ordinary forms: field names with dots become nested values
function collect(form) {
  const data = {};
  for (const input of $$('[name]', form)) {
    const { type } = input.dataset;
    let value = input.value;
    if (type === 'boolean') value = input.checked;
    if (type === 'number') value = Number(value);
    if (type === 'nullable') value = value || null;
    const path = input.name.split('.');
    let target = data;
    while (path.length > 1) target = target[path.shift()] ??= {};
    target[path[0]] = value;
  }
  const list = $('[data-chapters]', form);
  if (list) data.chapters = $$('[data-chapter]', $('[data-chapter-list]', list))
    .map((row) => ({ time: $('[data-time]', row).value.trim(), en: $('[data-en]', row).value, ka: $('[data-ka]', row).value }))
    .filter((row) => row.time || row.en || row.ka);
  return data;
}
for (const form of $$('form[data-save]')) {
  form.addEventListener('input', () => markDirty(form));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = await saving(form, async () => {
      const result = await request(form.dataset.url, collect(form), form.dataset.save);
      markDirty(form, false, t('Saved', 'შენახულია'));
      if (form.dataset.save === 'POST') return location.assign(form.dataset.next + result.id + '?created=1');
      flag(t('Saved. It’s live on the site.', 'შენახულია და საიტზე უკვე ჩანს.'));
    });
    if (error?.field) showError(form.elements[error.field] || form.elements[error.field + '.en'] || $('[data-chapters] input', form), error.message);
  });
}
if (new URLSearchParams(location.search).has('created')) {
  flag(t('Added to the site.', 'საიტს დაემატა.'));
  history.replaceState(null, '', location.pathname);
}
const slug = $('[data-slug]');
if (slug) {
  let own = false;
  slug.addEventListener('input', () => { own = !!slug.value; });
  $('[name="title.en"]').addEventListener('input', (e) => {
    if (!own) slug.value = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
  });
}
for (const button of $$('[data-delete]')) button.addEventListener('click', async () => {
  if (!(await ask(t('Delete this for good?', 'სამუდამოდ წავშალოთ?'), t('It disappears from the site. This can’t be undone.', 'საიტიდან გაქრება. ამ მოქმედებას ვერ გააუქმებთ.'), t('Delete', 'წაშლა'), true))) return;
  try {
    await request(button.dataset.delete, undefined, 'DELETE');
    dirty = false;
    location.assign(button.dataset.next);
  } catch (error) { flag(error.message, 'danger'); }
});

function ask(title, text, action, danger = false) {
  return new Promise((resolve) => {
    const close = (value) => { dialog.close(); dialog.remove(); resolve(value); };
    const dialog = h('dialog', { className: 'modal' }, h('h2', {}, title), h('p', {}, text),
      h('div', { className: 'button-row end' },
        h('button', { type: 'button', className: 'button subtle', onclick: () => close(false) }, t('Cancel', 'გაუქმება')),
        h('button', { type: 'button', className: 'button ' + (danger ? 'danger' : 'primary'), value: 'yes', onclick: () => close(true) }, action)));
    dialog.addEventListener('cancel', () => close(false));
    document.body.append(dialog);
    dialog.showModal();
  });
}

// ---- Chapters
for (const box of $$('[data-chapters]')) {
  const form = box.closest('form');
  $('[data-add-chapter]', box).addEventListener('click', () => {
    const row = $('template', box).content.firstElementChild.cloneNode(true);
    $('[data-chapter-list]', box).append(row);
    $('input', row).focus();
  });
  box.addEventListener('click', (e) => {
    const button = e.target.closest('[data-remove-chapter]');
    if (button) { button.closest('[data-chapter]').remove(); markDirty(form); }
  });
}

// ---- Pictures
// Shrink large photos in the browser. This also drops the location that phones store in them.
async function prepare(file) {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error(t('Use a JPG, PNG, WebP or GIF picture.', 'გამოიყენეთ JPG, PNG, WebP ან GIF სურათი.'));
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
  // Safari may hand back a PNG when it can't write WebP. The server accepts both.
  return blob || file;
}
function picture(box) {
  const input = $('input[type=hidden]', box);
  const image = $('img', box);
  const note = $('.picture-note', box);
  const pair = box.closest('.picture-pair');
  const english = () => $('[data-side=en] input[type=hidden]', pair).value;
  box.refresh = () => {
    const inherited = box.dataset.side === 'ka' ? english() : '';
    const name = input.value || inherited;
    image.src = name ? '/uploads/' + name : box.dataset.fallback;
    box.classList.toggle('own', !!input.value);
    note.textContent = input.value ? note.dataset.own : box.dataset.side === 'ka' ? note.dataset.inherited : note.dataset.original;
    $('[data-clear]', box).hidden = !input.value;
  };
  const changed = () => {
    $$('[data-picture]', pair).forEach((other) => other.refresh());
    markDirty(box.closest('form'));
  };
  async function upload(file) {
    if (!file) return;
    box.classList.add('busy');
    try {
      const result = await request('/admin/api/images', await prepare(file));
      input.value = result.name;
      changed();
    } catch (error) {
      flag(error.message || t('This picture can’t be read.', 'სურათი ვერ იკითხება.'), 'danger');
    } finally {
      box.classList.remove('busy');
    }
  }
  $('[data-upload]', box).addEventListener('click', () => {
    const picker = h('input', { accept: 'image/jpeg,image/png,image/webp,image/gif', onchange: () => upload(picker.files[0]) });
    picker.type = 'file';
    picker.click();
  });
  $('[data-clear]', box).addEventListener('click', () => { input.value = ''; changed(); });
  for (const type of ['dragenter', 'dragover']) box.addEventListener(type, (e) => { e.preventDefault(); box.classList.add('over'); });
  for (const type of ['dragleave', 'drop']) box.addEventListener(type, () => box.classList.remove('over'));
  box.addEventListener('drop', (e) => { e.preventDefault(); upload(e.dataTransfer.files[0]); });
}
const pictures = $$('[data-picture]');
pictures.forEach(picture);
pictures.forEach((box) => box.refresh());

// ---- Live page preview
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
class Preview {
  constructor(pane) {
    this.pane = pane;
    this.frame = $('iframe', pane);
    this.stage = $('.preview-stage', pane);
    this.lang = 'en';
    this.size = matchMedia('(max-width: 700px)').matches ? 'phone' : 'desktop';
    pane.addEventListener('click', (e) => {
      const { previewLang, previewSize } = e.target.closest('button')?.dataset || {};
      if (previewLang) { this.lang = previewLang; this.load(); }
      if (previewSize) { this.size = previewSize; this.fit(); }
      this.press();
    });
    new ResizeObserver(() => this.fit()).observe(this.stage);
    this.frame.addEventListener('load', () => this.ready());
    this.press();
    this.load();
  }
  press() {
    for (const button of $$('button', this.pane))
      button.setAttribute('aria-pressed', String([this.lang, this.size].includes(button.dataset.previewLang || button.dataset.previewSize)));
  }
  load() {
    const url = new URL(this.pane.dataset.preview, location.origin);
    url.searchParams.set('preview', '1');
    url.searchParams.set('lang', this.lang);
    this.scroll = this.doc?.scrollingElement?.scrollTop;
    this.frame.src = url.pathname + url.search + url.hash;
  }
  get doc() { return this.frame.contentDocument; }
  fit() {
    const width = this.size === 'phone' ? 390 : 1280;
    const scale = Math.min(1, this.stage.clientWidth / width);
    Object.assign(this.frame.style, { width: width + 'px', height: this.stage.clientHeight / scale + 'px', transform: `scale(${scale})`, left: Math.max(0, (this.stage.clientWidth - width * scale) / 2) + 'px' });
  }
  ready() {
    const { doc } = this;
    if (!doc?.body || doc.URL === 'about:blank') return;
    doc.head.append(Object.assign(doc.createElement('style'), {
      textContent: '[data-found]{outline:3px solid #4688EC!important;outline-offset:4px;border-radius:4px} body.pick *{cursor:pointer!important}',
    }));
    // The preview is for looking. Nothing in it can be sent, bought or followed.
    for (const type of ['click', 'submit', 'auxclick']) doc.addEventListener(type, (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (type === 'click') this.onpick?.(e.target);
    }, true);
    if (this.onpick) doc.body.classList.add('pick');
    if (this.scroll) doc.scrollingElement.scrollTop = this.scroll;
    this.onready?.();
  }
  // Text nodes that show exactly this sentence.
  nodes(text) {
    const wanted = tidy(text);
    if (!wanted || !this.doc?.body) return [];
    const walker = this.doc.createTreeWalker(this.doc.body, NodeFilter.SHOW_TEXT);
    const found = [];
    while (walker.nextNode()) if (tidy(walker.currentNode.data) === wanted) found.push(walker.currentNode);
    return found;
  }
  mark(element) {
    for (const el of this.doc.querySelectorAll('[data-found]')) el.removeAttribute('data-found');
    if (!element) return;
    element.setAttribute('data-found', '');
    element.scrollIntoView({ block: 'center' });
  }
}
const pane = $('[data-preview]');
const preview = pane && new Preview(pane);

// ---- Texts
const texts = $('form[data-texts]');
if (texts) {
  const boxes = $$('[data-text]', texts);
  const plain = (text) => tidy(text.replace(/[[\]]/g, ''));
  const grow = (box) => { box.style.height = 'auto'; box.style.height = box.scrollHeight + 2 + 'px'; };
  const changed = () => boxes.filter((box) => box.value !== box.dataset.saved);
  let live = null;
  const update = () => {
    const rows = new Set(changed().map((box) => box.closest('.text-row'))).size;
    markDirty(texts, rows > 0, rows ? t(`${rows} changed`, `შეცვლილია ${rows}`) : '');
  };
  for (const box of boxes) {
    grow(box);
    box.addEventListener('focus', () => {
      if (!preview) return;
      if (preview.lang !== box.dataset.text) {
        preview.lang = box.dataset.text;
        preview.press();
        preview.onready = () => { preview.onready = null; find(box); };
        preview.load();
      } else find(box);
    });
    box.addEventListener('input', () => {
      grow(box);
      if (live?.box === box) for (const node of live.nodes) node.data = box.value;
      update();
    });
  }
  function find(box) {
    const nodes = preview.nodes(box.value).length ? preview.nodes(box.value) : preview.nodes(box.dataset.saved);
    live = { box, nodes };
    const element = nodes[0]?.parentElement ||
      [...preview.doc.querySelectorAll('h1,h2,h3,p,a,button,span')].find((el) => tidy(el.textContent) === plain(box.dataset.saved));
    preview.mark(element);
  }
  if (preview) preview.onpick = (target) => {
    const mine = boxes.filter((box) => box.dataset.text === preview.lang && box.value.trim());
    let match;
    for (let el = target, n = 0; el && n < 4 && !match; el = el.parentElement, n++) {
      const shown = [tidy(el.textContent || ''), el.getAttribute?.('aria-label'), el.getAttribute?.('placeholder')].filter(Boolean);
      match = mine.find((box) => shown.includes(plain(box.value)));
    }
    const inside = tidy(target.textContent || '');
    match ||= mine.filter((box) => box.value.length > 3 && inside.length < 600 && inside.includes(plain(box.value))).sort((a, b) => b.value.length - a.value.length)[0];
    preview.mark(target);
    if (match) {
      match.focus({ preventScroll: true });
      match.closest('.text-row').scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (inside && inside.length < 200)
      flag(t('This one is edited in another place.', 'ეს ტექსტი სხვა ადგილას იცვლება.'), 'information', [t('Find it', 'მოძებნა'), '/admin/texts?q=' + encodeURIComponent(inside.slice(0, 80))]);
  };
  texts.addEventListener('click', (e) => {
    const button = e.target.closest('[data-restore]');
    if (!button) return;
    for (const box of $$('[data-text]', button.closest('.text-row'))) { box.value = box.dataset.original; grow(box); }
    update();
    flag(t('Original text is back. Save to publish it.', 'საწყისი ტექსტი დაბრუნდა. გამოსაქვეყნებლად შეინახეთ.'), 'information');
  });
  texts.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rows = [...new Set(changed().map((box) => box.closest('.text-row')))];
    if (!rows.length) return flag(t('Nothing has changed.', 'ცვლილება არ არის.'), 'information');
    const items = rows.map((row) => ({ id: row.dataset.id, ...Object.fromEntries($$('[data-text]', row).map((box) => [box.dataset.text, box.value])) }));
    const error = await saving(texts, async () => {
      const result = await request('/admin/api/texts', { items });
      for (const item of result.items) {
        const row = $(`.text-row[data-id="${item.id}"]`, texts);
        row.classList.toggle('edited', item.edited);
        $('[data-restore]', row).hidden = !item.edited;
        for (const box of $$('[data-text]', row)) { box.value = box.dataset.saved = item[box.dataset.text]; grow(box); }
      }
      update();
      preview?.load();
      flag(t('Saved. It’s live on the site.', 'შენახულია და საიტზე უკვე ჩანს.'));
    });
    if (error?.id) showError($(`.text-row[data-id="${error.id}"] [data-text="${error.lang}"]`, texts), error.message);
  });
}

// ---- Form fields
const builder = $('form[data-form]');
if (builder) {
  const id = builder.dataset.form;
  const types = JSON.parse(builder.dataset.types);
  const choices = JSON.parse(builder.dataset.choices);
  const list = $('.field-list', builder);
  const icon = (name) => $(`[data-icon="${name}"]`, $('[data-icons]', builder).content).firstElementChild.cloneNode(true);
  let fields = JSON.parse(builder.dataset.fields);
  let open = null;
  let dragged = null;
  const side = (value, lang, label, set, max) => h('div', { className: 'pair-side' }, h('span', { className: 'lang-tag' }, lang.toUpperCase()),
    h('input', { className: 'textfield', lang, value: value[lang], maxLength: max, ariaLabel: label + ' · ' + (lang === 'ka' ? 'ქართული' : 'English'), oninput: (e) => { value[lang] = e.target.value; set?.(); markDirty(builder); } }));
  const pair = (label, value, set, max = 200) => h('div', { className: 'field-block wide pair' }, h('span', { className: 'pair-label' }, label),
    h('div', { className: 'pair-grid' }, side(value, 'en', label, set, max), side(value, 'ka', label, set, max)));
  const toggle = (label, on, set, disabled) => h('label', { className: 'toggle-row' }, h('span', { className: 'toggle' },
    h('input', { type: 'checkbox', role: 'switch', checked: on, disabled, onchange: (e) => { set(e.target.checked); markDirty(builder); } }), h('i', { ariaHidden: 'true' }, icon('check'), icon('x'))), h('span', { className: 'toggle-text' }, label));

  function move(from, to) {
    if (to < 0 || to >= fields.length || from === to) return;
    fields.splice(to, 0, ...fields.splice(from, 1));
    markDirty(builder);
    draw();
  }
  function options(field) {
    const box = h('div', { className: 'field-block wide' }, h('span', { className: 'pair-label' }, t('Answers to choose from', 'პასუხების სია')));
    field.options.forEach((option, n) => box.append(h('div', { className: 'option-row' }, side(option, 'en', t('Answer', 'პასუხი') + ' ' + (n + 1), null, 120), side(option, 'ka', t('Answer', 'პასუხი') + ' ' + (n + 1), null, 120),
      h('button', { type: 'button', className: 'button subtle icon-only', ariaLabel: t('Remove answer', 'პასუხის წაშლა'), onclick: () => { field.options.splice(n, 1); markDirty(builder); draw(); } }, icon('x')))));
    box.append(h('button', { type: 'button', className: 'button subtle compact', onclick: () => { field.options.push({ en: '', ka: '' }); draw(); $$('.option-row', list).at(-1)?.querySelector('input').focus(); } }, icon('plus'), t('Add an answer', 'პასუხის დამატება')));
    return box;
  }
  function details(field, index) {
    const box = h('div', { className: 'field-details', id: 'field-' + index }, pair(t('Name', 'სახელი'), field.label, () => {
      $('.field-name', list.children[index]).textContent = field.label[georgian ? 'ka' : 'en'] || field.label.en || t('New field', 'ახალი ველი');
    }, 300));
    if (!['checkbox', 'date'].includes(field.type)) box.append(pair(t('Example inside the field', 'მაგალითი ველში'), field.placeholder));
    box.append(pair(t('Hint below the field', 'მინიშნება ველის ქვემოთ'), field.help));
    if (!field.system) {
      const select = h('select', { className: 'textfield', id: 'type-' + index, onchange: (e) => { field.type = e.target.value; if (field.type === 'select' && field.options.length < 2) field.options = [{ en: '', ka: '' }, { en: '', ka: '' }]; markDirty(builder); draw(); } },
        choices.map((type) => h('option', { value: type, selected: type === field.type }, types[type])));
      box.append(h('div', { className: 'field-block' }, h('label', { htmlFor: 'type-' + index }, t('Kind of answer', 'პასუხის ტიპი')), h('span', { className: 'select' }, select, icon('chevron-down'))));
      if (field.type === 'select') box.append(options(field));
    }
    if (!field.locked && (!field.system || field.id === 'name'))
      box.append(toggle(t('Must be filled in', 'სავალდებულოა'), field.required, (on) => { field.required = on; draw(); }));
    if (!field.system) box.append(h('button', { type: 'button', className: 'button danger-text', onclick: () => { fields.splice(index, 1); open = null; markDirty(builder); draw(); } }, icon('trash-2'), t('Remove field', 'ველის წაშლა')));
    return box;
  }
  function draw() {
    const focus = document.activeElement?.closest('.field-item') && document.activeElement.dataset.key;
    const active = fields.indexOf(open);
    list.replaceChildren(...fields.map((field, index) => {
      const name = field.label[georgian ? 'ka' : 'en'] || field.label.en || t('New field', 'ახალი ველი');
      const item = h('li', { className: `field-item${field.enabled ? '' : ' off'}${index === active ? ' open' : ''}` });
      const grip = h('span', { className: 'grip', draggable: true, title: t('Drag to move', 'გადაათრიეთ') }, icon('grip-vertical'));
      grip.addEventListener('dragstart', (e) => { dragged = index; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(index)); e.dataTransfer.setDragImage(item, 12, 20); item.classList.add('dragging'); });
      grip.addEventListener('dragend', () => { dragged = null; draw(); });
      item.addEventListener('dragover', (e) => {
        if (dragged === null) return;
        e.preventDefault();
        const box = item.getBoundingClientRect();
        item.dataset.drop = e.clientY < box.top + box.height / 2 ? 'before' : 'after';
      });
      item.addEventListener('dragleave', () => delete item.dataset.drop);
      item.addEventListener('drop', (e) => {
        if (dragged === null) return;
        e.preventDefault();
        const target = index + (item.dataset.drop === 'after' ? 1 : 0);
        const from = dragged;
        dragged = null;
        move(from, target > from ? target - 1 : target);
        draw();
      });
      item.append(h('div', { className: 'field-head' }, grip,
        h('button', { type: 'button', className: 'field-open', ariaExpanded: String(index === active), 'data-key': index + 'open', onclick: () => { open = open === field ? null : field; draw(); } },
          h('strong', { className: 'field-name' }, name), h('small', {}, types[field.type] + (field.required ? ' · ' + t('required', 'სავალდებულო') : ''))),
        h('button', { type: 'button', className: 'button subtle icon-only', disabled: index === 0, ariaLabel: t('Move up', 'ზემოთ') + ' · ' + name, 'data-key': index - 1 + 'up', onclick: () => move(index, index - 1) }, icon('arrow-up')),
        h('button', { type: 'button', className: 'button subtle icon-only', disabled: index === fields.length - 1, ariaLabel: t('Move down', 'ქვემოთ') + ' · ' + name, 'data-key': index + 1 + 'down', onclick: () => move(index, index + 1) }, icon('arrow-down')),
        field.locked ? h('span', { className: 'always', title: t('This field is always shown', 'ეს ველი ყოველთვის ჩანს') }, icon('lock'))
          : toggle(h('span', { className: 'hidden' }, t('Show', 'ჩვენება') + ' · ' + name), field.enabled, (on) => { field.enabled = on; draw(); })),
        ...(index === active ? [details(field, index)] : []), h('small', { className: 'error', hidden: true }));
      return item;
    }));
    if (focus) $(`[data-key="${CSS.escape(focus)}"]`, list)?.focus();
  }
  $('[data-add-field]', builder)?.addEventListener('click', () => {
    open = { id: '', type: 'text', label: { en: '', ka: '' }, placeholder: { en: '', ka: '' }, help: { en: '', ka: '' }, options: [], required: false, enabled: true, system: false, locked: false };
    fields.push(open);
    markDirty(builder);
    draw();
    $('.field-item.open .textfield', list).focus();
  });
  $('[data-reset-form]', builder).addEventListener('click', async () => {
    if (!(await ask(t('Bring back the original form?', 'დავაბრუნოთ საწყისი ფორმა?'), t('Your own fields leave the form. Answers people already gave are kept.', 'თქვენი ველები ფორმიდან წაიშლება. უკვე გაცემული პასუხები შენარჩუნდება.'), t('Bring it back', 'დაბრუნება')))) return;
    try {
      const result = await request('/admin/api/forms/' + id, undefined, 'DELETE');
      done(result);
    } catch (error) { flag(error.message, 'danger'); }
  });
  function done(result) {
    fields = result.fields;
    open = null;
    if (builder.elements.google) builder.elements.google.checked = result.google;
    draw();
    markDirty(builder, false, t('Saved', 'შენახულია'));
    preview.load();
    flag(t('Saved. The form on the site has changed.', 'შენახულია. ფორმა საიტზე შეიცვალა.'));
  }
  builder.elements.google?.addEventListener('change', () => markDirty(builder));
  builder.addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = await saving(builder, async () => done(await request('/admin/api/forms/' + id, { fields, google: builder.elements.google?.checked }, 'PUT')));
    if (error?.index !== undefined) {
      open = fields[error.index];
      draw();
      showError($('.textfield', list.children[error.index]), error.message);
    }
  });
  draw();
}

// ---- Emails
const mail = $('form[data-email]');
if (mail) {
  const url = '/admin/api/emails/' + mail.dataset.email;
  const pane = $('.email-preview');
  let lang = 'en';
  let last = null;
  let timer;
  const values = () => {
    const raw = collect(mail);
    return { lang, ...Object.fromEntries(['en', 'ka'].map((side) => [side, Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, value[side]]))])) };
  };
  const failed = (error) => error?.part && showError(mail.elements[error.part + '.' + error.lang], error.message);
  async function show() {
    try {
      const result = await request(url + '/preview', values());
      $('[data-email-subject]', pane).textContent = result.subject;
      $('iframe', pane).srcdoc = result.html;
      clearErrors(mail);
    } catch (error) {
      const note = mail.elements[error.part + '.' + error.lang]?.closest('.field-block').querySelector('.error');
      if (note) { note.textContent = error.message; note.hidden = false; }
    }
  }
  pane.addEventListener('click', (e) => {
    const side = e.target.closest('button')?.dataset.previewLang;
    if (!side) return;
    lang = side;
    for (const button of $$('[data-preview-lang]', pane)) button.setAttribute('aria-pressed', String(button.dataset.previewLang === lang));
    show();
  });
  mail.addEventListener('focusin', (e) => { if (e.target.lang && /^body/.test(e.target.name)) last = e.target; });
  for (const chip of $$('[data-insert]', mail)) chip.addEventListener('click', () => {
    const box = last || mail.elements['body.' + lang];
    box.setRangeText(chip.dataset.insert, box.selectionStart, box.selectionEnd, 'end');
    box.focus();
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  mail.addEventListener('input', () => { markDirty(mail); clearTimeout(timer); timer = setTimeout(show, 350); });
  mail.addEventListener('submit', async (e) => {
    e.preventDefault();
    failed(await saving(mail, async () => {
      await request(url, values(), 'PUT');
      markDirty(mail, false, t('Saved', 'შენახულია'));
      flag(t('Saved. The next email uses these words.', 'შენახულია. შემდეგი წერილი ამ ტექსტით გაიგზავნება.'));
    }));
  });
  $('[data-test-email]', mail)?.addEventListener('click', async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      const result = await request(url + '/test', values());
      flag(result.local ? t('Saved on this computer in data/mail/latest.html, because Brevo isn’t connected yet.', 'წერილი შენახულია ფაილში data/mail/latest.html, რადგან Brevo ჯერ არ არის დაკავშირებული.') : t('Sent to ', 'გაიგზავნა მისამართზე ') + result.to, result.local ? 'information' : 'success');
    } catch (error) { flag(error.message, 'danger'); failed(error); } finally { button.disabled = false; }
  });
  $('[data-reset-email]', mail)?.addEventListener('click', async () => {
    if (!(await ask(t('Bring back the original email?', 'დავაბრუნოთ საწყისი წერილი?'), t('Your version is replaced in both languages.', 'თქვენი ვერსია ორივე ენაზე შეიცვლება.'), t('Bring it back', 'დაბრუნება')))) return;
    try { await request(url, undefined, 'DELETE'); dirty = false; location.reload(); } catch (error) { flag(error.message, 'danger'); }
  });
  show();
}

const brevo = $('[data-brevo]');
if (brevo) {
  const set = (key, ok) => $(`[data-check=${key}]`, brevo).classList.toggle('done', !!ok);
  request('/admin/api/brevo', undefined, 'GET').then((state) => {
    set('key', state.key && state.error !== 'key');
    set('sender', state.sender);
    set('list', state.list);
    const ready = state.key && !state.error && state.sender;
    const label = !state.key ? t('Not connected', 'არ არის დაკავშირებული') : state.error ? t('Needs attention', 'საჭიროებს ყურადღებას') : ready ? t('Connected', 'დაკავშირებულია') : t('Almost ready', 'თითქმის მზადაა');
    $('[data-brevo-state]', brevo).replaceChildren(h('span', { className: 'lozenge ' + (ready ? 'success' : state.key ? 'warning' : 'neutral') }, label));
    const note = state.error === 'key' ? t('Brevo refused the key, or this server’s address is not on the allowed list in Brevo.', 'Brevo-მ გასაღები არ მიიღო, ან სერვერის მისამართი Brevo-ს დაშვებულ სიაში არ არის.')
      : state.error ? t('Brevo didn’t answer. Try again in a minute.', 'Brevo არ პასუხობს. სცადეთ ერთ წუთში.')
        : state.key && !state.sender ? t('Confirm the sender address in Brevo, under Senders.', 'დაადასტურეთ გამგზავნის მისამართი Brevo-ში, Senders განყოფილებაში.')
          : state.list === false ? t('The newsletter list number doesn’t exist in Brevo.', 'სიახლეების სიის ეს ნომერი Brevo-ში არ არსებობს.') : null;
    if (note) $('[data-brevo-note]', brevo).textContent = note;
  }).catch(() => {});
  $('[data-sync]', brevo).addEventListener('click', async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      const { sent } = await request('/admin/api/brevo/sync', {});
      flag(t(`${sent} subscribers are in Brevo.`, `Brevo-ში გადატანილია ${sent} გამომწერი.`));
    } catch (error) { flag(error.message, 'danger'); } finally { button.disabled = false; }
  });
}

// ---- Badges save on their own
for (const row of $$('[data-event]')) {
  const select = $('select', row);
  const picker = $('.select', row);
  const feedback = $('[role=status]', row);
  let dismiss;
  select.addEventListener('change', async () => {
    clearTimeout(dismiss);
    const previous = picker.dataset.value;
    picker.dataset.value = select.value;
    select.disabled = true;
    feedback.textContent = t('Saving…', 'ინახება…');
    try {
      await request('/admin/events/' + encodeURIComponent(row.dataset.event), { highlight: select.value }, 'PATCH');
      feedback.textContent = t('Saved', 'შენახულია');
      dismiss = setTimeout(() => { feedback.textContent = ''; }, 2500);
    } catch {
      select.value = picker.dataset.value = previous;
      feedback.textContent = t('Couldn’t save. Try again.', 'ვერ შეინახა. სცადეთ ხელახლა.');
    } finally {
      select.disabled = false;
      select.focus({ preventScroll: true });
    }
  });
}

// ---- Reviewing a USDT payment
for (const form of $$('[data-review]')) form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const paid = e.submitter.value === 'mark-paid';
  const agreed = paid
    ? await ask(t('Confirm this payment?', 'დავადასტუროთ გადახდა?'), t('The buyer gets access and a receipt right away. Have you checked the sender, the address and the amount?', 'მყიდველი მაშინვე მიიღებს წვდომას და ქვითარს. შეამოწმეთ გამგზავნი, მისამართი და თანხა?'), t('Confirm payment', 'გადახდის დადასტურება'))
    : await ask(t('Cancel this order?', 'გავაუქმოთ შეკვეთა?'), t('The buyer will not get access. This doesn’t send money back.', 'მყიდველი წვდომას ვერ მიიღებს. თანხა ავტომატურად არ დაბრუნდება.'), t('Cancel order', 'შეკვეთის გაუქმება'), true);
  if (!agreed) return;
  try {
    await request(`/api/admin/orders/${encodeURIComponent(form.dataset.review)}/${e.submitter.value}`, {});
    location.reload();
  } catch (error) { flag(error.message, 'danger'); }
});
