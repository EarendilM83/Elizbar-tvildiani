import { config } from '../config.js';
import { requireAdmin } from '../auth.js';
import { allModules, allSessions, sessions } from '../catalog.js';
import { checkText, editable, registry, savedTexts, textById } from '../content/texts.js';
import { mediaSlots, savedMedia, slotById, storeImage } from '../content/media.js';
import { httpsUrl, setting, videoLink, writeSetting } from '../content/settings.js';
import { fieldTypes, formIds, getForm, resetForm, saveForm } from '../content/forms.js';
import { checkTemplate, emailTemplates, fill, isEdited, sampleValues, template, templateById } from '../content/emails.js';
import { brevoStatus, compose, letter, sendEmail } from '../email.js';
import { listMethods } from '../payments/index.js';
import { syncContact } from '../newsletter.js';
import { cover } from '../ui.js';
import { readImages, readVideo, saveLinks } from './programme.js';
import { badge, chapters, emptyState, esc, field, icon, input, json, languages, languageName, lozenge, message, pair, picturePair, previewPane, saveBar, say, toggle } from './ui.js';

const l = (en, ka) => ({ en, ka });
const sample = () => sessions[0]?.id || allSessions[0].id;
export const textPlaces = [
  ['home', l('Home page', 'მთავარი გვერდი'), () => '/'],
  ['webinar', l('Webinar and module page', 'ვებინარისა და მოდულის გვერდი'), () => '/webinars/' + sample()],
  ['catalog', l('Webinar and module lists', 'ვებინარებისა და მოდულების სია'), () => '/webinars'],
  ['about', l('About me', 'ჩემ შესახებ'), () => '/about'],
  ['reviews', l('Reviews section', 'შეფასებების სექცია'), () => '/#reviews'],
  ['newsletter', l('Newsletter', 'სიახლეების გამოწერა'), () => '/about'],
  ['header', l('Menu and footer', 'მენიუ და ქვედა ზოლი'), () => '/about'],
  ['checkout', l('Checkout', 'გადახდა'), () => '/checkout?ids=' + sample()],
  ['signin', l('Sign in and registration', 'შესვლა და რეგისტრაცია'), () => '/signup'],
  ['account', l('Customer account', 'მომხმარებლის ანგარიში'), () => '/account/profile'],
  ['badges', l('Badges on covers', 'ყდის ნიშნები'), () => '/webinars'],
  ['terms', l('Terms and conditions', 'წესები და პირობები'), () => '/terms'],
  ['privacy', l('Privacy policy', 'კონფიდენციალურობის პოლიტიკა'), () => '/privacy'],
  ['other', l('Other', 'სხვა'), () => '/page-not-found'],
];

function textRow(item, saved, t) {
  const row = saved.get(item.id);
  const side = (lang) => {
    const original = editable(item[lang]);
    const value = row?.[lang] ?? original;
    const rows = Math.min(8, Math.max(1, Math.ceil(value.length / 44) + (value.match(/\n/g)?.length || 0)));
    return `<div class="pair-side"><span class="lang-tag">${lang.toUpperCase()}</span><textarea class="textfield" rows="${rows}" lang="${lang}" data-text="${lang}" data-original="${esc(original)}" data-saved="${esc(value)}" maxlength="4000" aria-label="${languageName[lang]}">${esc(value)}</textarea></div>`;
  };
  const tips = [];
  if (/<span>/.test(item.en)) tips.push(t('Words in [square brackets] get the accent colour.', '[კვადრატულ ფრჩხილებში] ჩასმული სიტყვები ფერადი გამოჩნდება.'));
  if (/<br/.test(item.en)) tips.push(t('A new line here is a new line on the page.', 'ახალი ხაზი გვერდზეც ახალი ხაზია.'));
  if (/\{\w+\}/.test(item.en)) tips.push(t('Keep the words in {curly brackets}. The site fills them in.', '{ფიგურულ ფრჩხილებში} სიტყვები უცვლელად დატოვეთ. მათ საიტი ავსებს.'));
  return `<article class="text-row ${row ? 'edited' : ''}" data-id="${item.id}"><div class="pair-grid">${languages.map(side).join('')}</div>
    <div class="text-foot"><span>${tips.map((tip) => `<small class="help">${tip}</small>`).join('')}${item.places.length > 1 ? `<small class="help">${t('Used in several places.', 'გამოიყენება რამდენიმე ადგილას.')}</small>` : ''}<small class="error" hidden></small></span>
      <button type="button" class="button subtle compact" data-restore ${row ? '' : 'hidden'}>${icon('undo-2', 14)}<span>${t('Back to the original', 'საწყისის დაბრუნება')}</span></button></div></article>`;
}

function textsPage(req, db) {
  const { lang } = req;
  const t = say(lang);
  const saved = savedTexts(db);
  const q = String(req.query.q || '').trim().slice(0, 100);
  const place = textPlaces.find(([id]) => id === req.params.place) || textPlaces[0];
  const words = q.toLowerCase();
  const current = (item) => languages.map((side) => saved.get(item.id)?.[side] ?? editable(item[side]));
  const items = q
    ? registry.filter((item) => current(item).some((text) => text.toLowerCase().includes(words))).slice(0, 120)
    : registry.filter((item) => item.places.includes(place[0]));
  const count = (id) => registry.filter((item) => item.places.includes(id) && saved.has(item.id)).length;
  const programme = q ? [...allSessions, ...allModules].filter((s) => [s.title, s.description, s.question, s.exercise].some((v) => v && languages.some((side) => v[side].toLowerCase().includes(words)))) : [];
  const elsewhere = !q && {
    webinar: message('information', t('Titles and descriptions belong to each webinar', 'სათაურები და აღწერები თითოეულ ვებინარს ეკუთვნის'), `${t('Edit them under', 'შეცვალეთ აქ:')} <a href="/admin/webinars">${t('Webinars', 'ვებინარები')}</a>. ${t('The session plan below is written for 90 minutes and shows only on 90-minute webinars.', 'შეხვედრის გეგმა 90 წუთზეა გათვლილი და მხოლოდ 90-წუთიან ვებინარებზე ჩანს.')}`),
    signin: message('information', t('Field names are under Forms', 'ველების სახელები ფორმებშია'), `<a href="/admin/forms/signup">${t('Open the registration form', 'რეგისტრაციის ფორმის გახსნა')}</a>`),
    checkout: message('information', t('Field names are under Forms', 'ველების სახელები ფორმებშია'), `<a href="/admin/forms/checkout">${t('Open the checkout form', 'გადახდის ფორმის გახსნა')}</a>`),
    reviews: message('information', t('The reviews come from Preply', 'შეფასებები Preply-დან იტვირთება'), t('The words of your students can’t be edited here.', 'სტუდენტების სიტყვების შეცვლა აქ შეუძლებელია.')),
  }[place[0]];
  const body = `<div class="text-layout">
    <nav class="place-nav" aria-label="${t('Parts of the site', 'საიტის ნაწილები')}">${textPlaces.map(([id, name]) => `<a href="/admin/texts/${id}" ${!q && id === place[0] ? 'aria-current="page"' : ''}><span>${esc(name[lang])}</span>${count(id) ? badge(count(id), 'information') : ''}</a>`).join('')}</nav>
    <form class="text-list" data-texts>${elsewhere || ''}
      ${q ? `<p class="subtle">${t('Results for', 'შედეგები:')} “${esc(q)}”: ${items.length + programme.length}</p>` : ''}
      ${programme.map((s) => `<a class="card result" href="/admin/${s.sessionIds ? 'modules' : 'webinars'}/${s.id}">${icon(s.sessionIds ? 'layers' : 'video', 18)}<span><strong>${esc(s.title.en)}</strong><small>${s.sessionIds ? t('Module', 'მოდული') : t('Webinar', 'ვებინარი')}</small></span></a>`).join('')}
      ${items.map((item) => textRow(item, saved, t)).join('')}
      ${q && !items.length && !programme.length ? emptyState('search', t('Nothing found', 'ვერ მოიძებნა'), t('Try a word exactly as it appears on the site. Emails and form fields have their own pages.', 'სცადეთ სიტყვა ისე, როგორც საიტზე წერია. წერილებსა და ფორმებს ცალკე გვერდები აქვს.')) : ''}
      ${saveBar(t)}</form>
    ${q ? '' : previewPane(place[2](), lang)}</div>`;
  return {
    title: t('Texts', 'ტექსტები'), current: '/admin/texts', wide: true, body,
    lead: q ? '' : t('Click any sentence in the preview to find it in the list.', 'დააჭირეთ წინადადებას მარჯვნივ და სიაში გამოჩნდება.'),
  };
}

function mediaPage(req, db) {
  const { lang } = req;
  const t = say(lang);
  const intro = setting('intro');
  const slot = (s) => `<section class="card media-card" id="${s.id}"><header><h2>${esc(s.label[lang])}</h2><span class="subtle">${s.width} × ${s.height}</span></header>
    ${picturePair('slots.' + s.id, savedMedia(s.id), s.file, lang, { ratio: s.id === 'logo' ? '16 / 9' : `${s.width} / ${s.height}`, contain: s.id === 'logo' })}
    ${s.animated ? `<small class="help">${t('The original drawing moves. Your own picture will be still.', 'საწყისი ნახატი მოძრაობს. თქვენი სურათი უძრავი იქნება.')}</small>` : ''}</section>`;
  const body = `<form data-save="PUT" data-url="/admin/api/media"><div class="media-grid">${mediaSlots.map(slot).join('')}
      <section class="card media-card" id="video"><header><h2>${t('Introduction video', 'გაცნობითი ვიდეო')}</h2></header>
        ${pair('video', t('YouTube or Vimeo link', 'YouTube-ის ან Vimeo-ს ბმული'), { en: videoLink(intro.en), ka: videoLink(intro.ka) }, { max: 300, required: true, help: t('Shown on the home page, About me, and webinars without their own video.', 'ჩანს მთავარ გვერდზე, „ჩემ შესახებ“ და იმ ვებინარებზე, რომლებსაც საკუთარი ვიდეო არ აქვს.') })}
        ${chapters(intro.chapters, lang)}</section></div>${saveBar(t)}</form>
    <section class="block-section"><h2>${t('Webinar and module covers', 'ვებინარებისა და მოდულების ყდები')}</h2><p class="subtle">${t('Open one to change its picture.', 'სურათის შესაცვლელად გახსენით.')}</p>
      <div class="cover-grid">${[...allSessions, ...allModules].map((s) => `<a href="/admin/${s.sessionIds ? 'modules' : 'webinars'}/${s.id}"><img src="${esc(cover(s, lang))}" alt="" loading="lazy"><span>${esc(s.title[lang])}</span></a>`).join('')}</div></section>`;
  return {
    title: t('Pictures and video', 'სურათები და ვიდეო'), current: '/admin/media', body,
    lead: t('Set one picture for English and, if you like, another for Georgian.', 'აირჩიეთ სურათი ინგლისურისთვის და, სურვილისამებრ, სხვა ქართულისთვის.'),
  };
}

const formNames = { checkout: l('Checkout', 'გადახდა'), signup: l('Registration', 'რეგისტრაცია'), signin: l('Sign in', 'შესვლა') };
const typeNames = {
  text: l('Short answer', 'მოკლე პასუხი'), textarea: l('Long answer', 'ვრცელი პასუხი'), email: l('Email', 'ელფოსტა'), phone: l('Phone', 'ტელეფონი'),
  number: l('Number', 'რიცხვი'), date: l('Date', 'თარიღი'), select: l('Choose from a list', 'სიიდან არჩევა'), checkbox: l('Tick box', 'მოსანიშნი ველი'), password: l('Password', 'პაროლი'),
};

function formsPage(req, db) {
  const { lang } = req;
  const t = say(lang);
  const id = formIds.includes(req.params.form) ? req.params.form : 'checkout';
  const form = getForm(db, id);
  const path = { checkout: '/checkout?ids=' + sample(), signup: '/signup', signin: '/signin' }[id];
  const notes = {
    checkout: t('These fields sit beside the order, above the payment button. Email is always there because the receipt goes to it.', 'ეს ველები შეკვეთის გვერდით, გადახდის ღილაკის ზემოთ ჩანს. ელფოსტა ყოველთვის რჩება, რადგან ქვითარი იქ მიდის.'),
    signup: t('Email and password can move and be renamed, but not removed. People can update your own questions later in their profile.', 'ელფოსტისა და პაროლის ველებს გადაადგილება და სახელის შეცვლა შეუძლია, წაშლა კი არა. თქვენს კითხვებზე პასუხს ადამიანი პროფილშიც შეცვლის.'),
    signin: t('Signing in needs only email and password, so new questions go on the registration form.', 'შესვლას მხოლოდ ელფოსტა და პაროლი სჭირდება, ამიტომ ახალი კითხვები რეგისტრაციის ფორმას დაამატეთ.'),
  };
  const names = Object.fromEntries(Object.entries(typeNames).map(([key, value]) => [key, value[lang]]));
  const body = `<nav class="tabs" aria-label="${t('Forms', 'ფორმები')}">${['checkout', 'signup', 'signin'].map((key) => `<a href="/admin/forms/${key}" ${key === id ? 'aria-current="page"' : ''}>${esc(formNames[key][lang])}</a>`).join('')}</nav>
    <div class="form-layout"><form data-form="${id}" data-fields="${json(form.fields)}" data-types="${json(names)}" data-choices="${json(fieldTypes)}">
      <p class="lead">${notes[id]}</p>
      <ol class="field-list" aria-label="${t('Fields in order', 'ველები რიგის მიხედვით')}"></ol>
      <div class="button-row">${id === 'signin' ? '' : `<button type="button" class="button" data-add-field>${icon('plus', 16)}<span>${t('Add a field', 'ველის დამატება')}</span></button>`}
        <button type="button" class="button subtle" data-reset-form>${icon('undo-2', 16)}<span>${t('Back to the original form', 'საწყისი ფორმის დაბრუნება')}</span></button></div>
      ${form.google === undefined ? '' : `<section class="card">${toggle('google', t('Offer “Continue with Google”', '„Google-ით გაგრძელება“'), form.google, { help: process.env.GOOGLE_CLIENT_ID ? '' : t('It starts working once the Google keys are set on the server.', 'ამუშავდება მას შემდეგ, რაც სერვერზე Google-ის გასაღებები დაემატება.') })}</section>`}
      <template data-icons>${['grip-vertical', 'arrow-up', 'arrow-down', 'chevron-down', 'lock', 'trash-2', 'plus', 'x', 'check'].map((name) => `<span data-icon="${name}">${icon(name, 16)}</span>`).join('')}</template>
      ${saveBar(t)}</form>${previewPane(path, lang)}</div>`;
  return { title: t('Forms', 'ფორმები'), current: '/admin/forms', wide: true, body };
}

const groupNames = { account: l('Account', 'ანგარიში'), orders: l('Orders and webinars', 'შეკვეთები და ვებინარები'), news: l('Newsletter subscribers', 'სიახლეების გამომწერები') };

function emailList(req, db) {
  const { lang } = req;
  const t = say(lang);
  const row = (item) => `<li><a href="/admin/emails/${item.id}">${icon('mail', 18)}<span><strong>${esc(item.name[lang])}</strong><small>${esc(item.when[lang])}</small></span>${isEdited(item.id) ? lozenge(t('Edited', 'შეცვლილი'), 'information') : ''}${icon('chevron-right', 16)}</a></li>`;
  const waiting = db.prepare('SELECT count(*) n FROM newsletter_subscribers').get().n;
  const body = `<div class="columns"><div class="stack">${Object.entries(groupNames).map(([group, name]) => `<section class="card flush"><header><h2>${esc(name[lang])}</h2></header><ul class="link-list">${emailTemplates.filter((e) => e.group === group).map(row).join('')}</ul></section>`).join('')}
      <section class="card flush"><header><h2>${t('Every email', 'ყველა წერილი')}</h2></header><ul class="link-list">${row({ id: 'frame', name: l('Header and footer', 'ზედა და ქვედა ნაწილი'), when: l('Your name on top and the small print below.', 'სახელი თავში და მცირე ტექსტი ბოლოში.') })}</ul></section></div>
    <div class="stack"><section class="card" data-brevo><header><h2>Brevo</h2><span data-brevo-state>${lozenge(t('Checking…', 'მოწმდება…'))}</span></header>
      <ul class="checklist">
        <li data-check="key">${icon('circle', 18)}<span>${t('API key on the server', 'API გასაღები სერვერზე')}<small>BREVO_API_KEY</small></span></li>
        <li data-check="sender">${icon('circle', 18)}<span>${t('Sender confirmed', 'გამგზავნი დადასტურებულია')}<small>${esc(config.brevo.fromEmail)}</small></span></li>
        <li data-check="list">${icon('circle', 18)}<span>${t('Newsletter list', 'სიახლეების სია')}<small>${config.brevoNewsletterListId ? t('List number', 'სიის ნომერი') + ' ' + config.brevoNewsletterListId : 'BREVO_NEWSLETTER_LIST_ID'}</small></span></li></ul>
      <p class="subtle" data-brevo-note>${config.brevo.apiKey ? '' : t('Until Brevo is connected, emails are only saved on this computer and nobody receives them.', 'სანამ Brevo დაკავშირებული არ არის, წერილები მხოლოდ ამ კომპიუტერზე ინახება და არავის ეგზავნება.')}</p>
      <div class="button-row"><button type="button" class="button" data-sync ${config.brevo.apiKey && config.brevoNewsletterListId && waiting ? '' : 'disabled'}>${icon('refresh-cw', 16)}<span>${t('Send subscribers to Brevo', 'გამომწერების გადატანა Brevo-ში')} (${waiting})</span></button></div></section>
      <section class="card"><header><h2>${t('Writing a newsletter', 'სიახლეების დაგზავნა')}</h2></header><p>${t('Newsletters are written and sent in Brevo, under Campaigns. Everyone who subscribes here is added to the list there.', 'სიახლეები იწერება და იგზავნება Brevo-ში, Campaigns განყოფილებიდან. აქ გამოწერილი ყველა ადამიანი იქ სიას ემატება.')}</p></section></div></div>`;
  return { title: t('Emails', 'წერილები'), current: '/admin/emails', body, lead: t('These go out by themselves. Change the words in either language.', 'ეს წერილები ავტომატურად იგზავნება. ტექსტი ორივე ენაზე შეგიძლიათ შეცვალოთ.') };
}

const placeholderNames = {
  name: l('Name', 'სახელი'), link: l('Button', 'ღილაკი'), unsubscribe: l('Unsubscribe link', 'გამოწერის გაუქმება'), webinar: l('Webinar', 'ვებინარი'),
  webinars: l('Webinars', 'ვებინარები'), amount: l('Amount', 'თანხა'), order: l('Order number', 'შეკვეთის ნომერი'), date: l('Date and time', 'თარიღი და დრო'),
};

function emailPage(req, id) {
  const { lang } = req;
  const t = say(lang);
  const frame = id === 'frame';
  const base = frame ? null : templateById(id);
  const values = Object.fromEntries(languages.map((side) => [side, template(id, side)]));
  const both = (part) => Object.fromEntries(languages.map((side) => [side, values[side][part]]));
  const body = `<div class="form-layout"><form data-email="${id}">
    <section class="card">${frame
      ? pair('header', t('Name on top', 'სახელი თავში'), both('header'), { required: true, max: 160 }) + pair('footer', t('Small print below', 'მცირე ტექსტი ბოლოში'), both('footer'), { lines: 3, max: 600, help: t('For example your address and a contact email.', 'მაგალითად, მისამართი და საკონტაქტო ელფოსტა.') })
      : pair('subject', t('Subject', 'სათაური'), both('subject'), { required: true, max: 160 }) +
        `<div class="chips"><span class="pair-label">${t('Insert', 'ჩასმა')}</span>${base.fields.map((name) => `<button type="button" class="chip" data-insert="{${name}}" title="{${name}}">${icon('plus', 14)}${esc(placeholderNames[name][lang])}</button>`).join('')}</div>` +
        pair('body', t('Message', 'ტექსტი'), both('body'), { lines: 14, required: true, max: 6000, help: t('The site fills in the words in {curly brackets} for each person.', '{ფიგურულ ფრჩხილებში} მოცემულ სიტყვებს საიტი თითოეული ადამიანისთვის ავსებს.') }) +
        (base.button.en ? pair('button', t('Words on the button', 'ღილაკის წარწერა'), both('button'), { required: true, max: 160 }) : '')}</section>
    ${isEdited(id) ? `<button type="button" class="button subtle" data-reset-email>${icon('undo-2', 16)}<span>${t('Back to the original', 'საწყისის დაბრუნება')}</span></button>` : ''}
    ${saveBar(t, frame ? '' : `<button type="button" class="button" data-test-email>${icon('send', 16)}<span>${t('Send a test to me', 'სატესტო წერილი ჩემთვის')}</span></button>`)}</form>
    <aside class="preview email-preview"><div class="preview-bar"><strong>${t('Preview', 'ნახვა')}</strong><div class="segmented" role="group" aria-label="${t('Preview language', 'ენა')}">${languages.map((side) => `<button type="button" data-preview-lang="${side}" aria-pressed="${side === 'en'}">${side.toUpperCase()}</button>`).join('')}</div></div>
      <p class="email-subject"><small>${t('Subject', 'სათაური')}</small><strong data-email-subject></strong></p><div class="preview-stage"><iframe sandbox="" title="${t('Email preview', 'წერილის ნახვა')}"></iframe></div></aside></div>`;
  return {
    title: frame ? t('Header and footer', 'ზედა და ქვედა ნაწილი') : base.name[lang], lead: frame ? '' : esc(base.when[lang]), current: '/admin/emails', wide: true,
    crumbs: [[t('Emails', 'წერილები'), '/admin/emails']], body,
  };
}

function settingsPage(req, db) {
  const { lang } = req;
  const t = say(lang);
  const social = setting('social');
  const links = db.prepare("SELECT * FROM webinar_links WHERE id = '*'").get() || {};
  const methods = new Map(listMethods().map((m) => [m.id, m.enabled]));
  const pay = [['stripe', t('Card (Stripe)', 'ბარათი (Stripe)'), 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET'], ['paypal', 'PayPal', 'PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID'], ['usdt_bep20', 'USDT · BEP20', 'USDT_BEP20_ADDRESS']];
  const upcoming = sessions.filter((s) => Date.parse(s.startsAt) + s.durationMin * 60000 > Date.now());
  const body = `<form class="editor" data-save="PUT" data-url="/admin/api/settings"><div class="stack">
      <section class="card"><header><h2>${t('Social pages', 'სოციალური ქსელები')}</h2><span class="subtle">${t('An empty one is hidden.', 'ცარიელი ბმული არ გამოჩნდება.')}</span></header>
        ${['youtube', 'linkedin', 'tiktok', 'instagram', 'facebook'].map((key) => field({ youtube: 'YouTube', linkedin: 'LinkedIn', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook' }[key], input('social.' + key, social[key], 'type="url" placeholder="https://"'), { id: 'social-' + key })).join('')}
        ${toggle('social.preply', t('Link to your Preply profile in the footer', 'Preply-ის პროფილის ბმული ქვედა ზოლში'), social.preply)}</section>
      <section class="card"><header><h2>${t('Private links for every webinar', 'საერთო დახურული ბმულები')}</h2></header>
        <p class="subtle">${t('Used when a webinar and its module have no link of their own. Only people who paid see them.', 'მოქმედებს, როცა ვებინარსა და მოდულს საკუთარი ბმული არ აქვს. ხედავენ მხოლოდ მყიდველები.')}</p>
        ${field(t('Telegram group for all students', 'ყველა სტუდენტის Telegram ჯგუფი'), input('links.telegram', links.telegram, 'type="url" placeholder="https://"'), { id: 'links-telegram' })}
        ${field(t('Meeting room', 'შეხვედრის ოთახი'), input('links.meeting', links.meeting, 'type="url" placeholder="https://"'), { id: 'links-meeting' })}
        ${field(t('Materials folder', 'მასალების საქაღალდე'), input('links.materials', links.materials, 'type="url" placeholder="https://"'), { id: 'links-materials' })}</section></div>
    <div class="stack side">
      <section class="card">${field(t('Webinar on the second home page slide', 'ვებინარი მთავარი გვერდის მეორე სლაიდზე'), `<span class="select"><select class="textfield" name="featured" id="featured"><option value="">${t('No second slide', 'მეორე სლაიდის გარეშე')}</option>${upcoming.map((s) => `<option value="${s.id}" ${s.id === setting('featured').id ? 'selected' : ''}>${esc(s.title[lang])}</option>`).join('')}</select>${icon('chevron-down', 16)}</span>`, { id: 'featured' })}</section>
      <section class="card">${toggle('legalDraft', t('Mark the terms and privacy pages as drafts', 'წესებისა და კონფიდენციალურობის გვერდები სამუშაო ვერსიაა'), setting('legal').draft, { help: t('Turn this off once the text is final.', 'გამორთეთ, როცა ტექსტი საბოლოო იქნება.') })}</section>
      <section class="card" id="payments"><header><h2>${t('Payments', 'გადახდები')}</h2></header><ul class="checklist">${pay.map(([id, name, keys]) => `<li class="${methods.get(id) ? 'done' : ''}">${icon(methods.get(id) ? 'circle-check' : 'circle', 18)}<span>${name} ${methods.get(id) ? lozenge(t('On', 'ჩართულია'), 'success') : lozenge(t('Off', 'გამორთულია'))}<small>${keys}</small></span></li>`).join('')}</ul>
        <p class="subtle">${t('Payment keys are secret, so they are set on the server and never shown here.', 'გადახდის გასაღებები საიდუმლოა. ისინი სერვერზე ინახება და აქ არ ჩანს.')}</p></section>
      <section class="card"><header><h2>${t('Who can open the back office', 'ვის აქვს წვდომა')}</h2></header><ul class="plain">${config.adminEmails.map((email) => `<li>${icon('user-check', 16)} ${esc(email)}</li>`).join('')}</ul>
        <p class="subtle">${t('Set on the server as ADMIN_EMAILS. The address must be confirmed.', 'მითითებულია სერვერზე, ADMIN_EMAILS-ში. მისამართი დადასტურებული უნდა იყოს.')}</p></section></div>${saveBar(t)}</form>`;
  return { title: t('Settings', 'პარამეტრები'), current: '/admin/settings', body };
}

export function websitePages(app, db, { show, saved, fail, route, parseImage }) {
  app.get(['/admin/texts', '/admin/texts/:place'], (req, res, next) =>
    req.params.place && !textPlaces.some(([id]) => id === req.params.place) ? next() : show(req, res, textsPage(req, db)));
  app.get('/admin/media', (req, res) => show(req, res, mediaPage(req, db)));
  app.get(['/admin/forms', '/admin/forms/:form'], (req, res, next) =>
    req.params.form && !formIds.includes(req.params.form) ? next() : show(req, res, formsPage(req, db)));
  app.get('/admin/emails', (req, res) => show(req, res, emailList(req, db)));
  app.get('/admin/emails/:id', (req, res, next) =>
    req.params.id === 'frame' || templateById(req.params.id) ? show(req, res, emailPage(req, req.params.id)) : next());
  app.get('/admin/settings', (req, res) => show(req, res, settingsPage(req, db)));

  app.post('/admin/api/texts', (req, res) => {
    const items = req.body?.items;
    if (!Array.isArray(items) || !items.length || items.length > 500) return fail(req, res, { error: 'invalid' });
    const rows = [];
    for (const raw of items) {
      const item = textById(raw?.id);
      if (!item) return fail(req, res, { error: 'invalid', id: raw?.id });
      const row = { id: item.id };
      for (const lang of languages) {
        if (raw[lang] == null) { row[lang] = null; continue; }
        const { text, error } = checkText(item, lang, raw[lang]);
        if (error) return fail(req, res, { error, id: item.id, lang });
        // Text typed back to the original is no longer an edit.
        row[lang] = text === editable(item[lang]) ? null : text;
      }
      rows.push(row);
    }
    const put = db.prepare(`INSERT INTO site_texts(id, en, ka) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET en = excluded.en, ka = excluded.ka, updated_at = datetime('now')`);
    const drop = db.prepare('DELETE FROM site_texts WHERE id = ?');
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of rows) row.en === null && row.ka === null ? drop.run(row.id) : put.run(row.id, row.en, row.ka);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    const first = rows[0].en ?? editable(textById(rows[0].id).en);
    saved(req, 'texts', first.replace(/\s+/g, ' ').slice(0, 60) + (rows.length > 1 ? ` +${rows.length - 1}` : ''));
    res.json({ ok: true, items: rows.map((row) => ({ id: row.id, edited: row.en !== null || row.ka !== null, ...Object.fromEntries(languages.map((lang) => [lang, row[lang] ?? editable(textById(row.id)[lang])])) })) });
  });

  // Check the account before reading up to 12 MB.
  app.post('/admin/api/images', requireAdmin, parseImage, (req, res) => {
    const image = Buffer.isBuffer(req.body) && storeImage(db, req.body);
    return image ? res.status(201).json(image) : fail(req, res, { error: 'image' });
  });
  app.put('/admin/api/media', (req, res) => {
    const chosen = [];
    for (const [id, value] of Object.entries(req.body?.slots || {})) {
      if (!slotById(id)) return fail(req, res, { error: 'invalid' });
      const image = readImages(db, value);
      if (image.error) return fail(req, res, { ...image, field: 'slots.' + id });
      chosen.push([id, image.value]);
    }
    const video = readVideo(req.body?.video, req.body?.chapters);
    if (video.error) return fail(req, res, video);
    if (!video.value) return fail(req, res, { error: 'video', field: 'video' });
    const put = db.prepare('INSERT INTO site_media(slot, en, ka) VALUES (?, ?, ?) ON CONFLICT(slot) DO UPDATE SET en = excluded.en, ka = excluded.ka');
    const changed = [];
    for (const [id, value] of chosen) {
      const before = savedMedia(id);
      if ((before.en || null) === (value?.en || null) && (before.ka || null) === (value?.ka || null)) continue;
      put.run(id, value?.en || null, value?.ka || null);
      changed.push(id);
    }
    if (JSON.stringify(setting('intro')) !== JSON.stringify({ ...setting('intro'), ...video.value })) {
      writeSetting(db, 'intro', video.value);
      changed.push('video');
    }
    if (changed.length) saved(req, 'media', changed.join(','));
    res.json({ ok: true });
  });

  app.put('/admin/api/forms/:form', (req, res) => {
    if (!formIds.includes(req.params.form)) return fail(req, res, { error: 'invalid' }, 404);
    // Signing in with an extra question would lock people out, so the server drops them there.
    const body = req.params.form === 'signin' && Array.isArray(req.body?.fields)
      ? { ...req.body, fields: req.body.fields.filter((f) => ['email', 'password', 'remember'].includes(f?.id)) } : req.body;
    const { form, ...problem } = saveForm(db, req.params.form, body);
    if (!form) return fail(req, res, problem);
    saved(req, 'form', req.params.form);
    res.json({ ok: true, ...form });
  });
  app.delete('/admin/api/forms/:form', (req, res) => {
    if (!formIds.includes(req.params.form)) return fail(req, res, { error: 'invalid' }, 404);
    const form = resetForm(db, req.params.form);
    saved(req, 'form', req.params.form);
    res.json({ ok: true, ...form });
  });

  const known = (id) => id === 'frame' || !!templateById(id);
  app.put('/admin/api/emails/:id', (req, res) => {
    const { id } = req.params;
    if (!known(id)) return fail(req, res, { error: 'invalid' }, 404);
    const { value, ...problem } = checkTemplate(id, req.body);
    if (!value) return fail(req, res, problem);
    writeSetting(db, 'email:' + id, value);
    saved(req, 'email', id);
    res.json({ ok: true });
  });
  app.delete('/admin/api/emails/:id', (req, res) => {
    const { id } = req.params;
    if (!known(id)) return fail(req, res, { error: 'invalid' }, 404);
    db.prepare('DELETE FROM site_settings WHERE key = ?').run('email:' + id);
    saved(req, 'email', id);
    res.json({ ok: true });
  });
  const draft = (id, lang, body) => {
    const values = sampleValues(lang, config.baseUrl);
    if (id === 'frame') {
      const sample = compose('verify', lang, values);
      return { subject: sample.subject, html: letter({ ...sample, frame: body[lang] }) };
    }
    const { subject, body: text, button } = body[lang];
    const mail = { subject: fill(subject, values).replace(/\s+/g, ' '), text: fill(text, values), button, lang };
    return { ...mail, html: letter(mail) };
  };
  app.post('/admin/api/emails/:id/preview', (req, res) => {
    const { id } = req.params;
    if (!known(id)) return fail(req, res, { error: 'invalid' }, 404);
    const { value, ...problem } = checkTemplate(id, req.body);
    if (!value) return fail(req, res, problem);
    const lang = req.body.lang === 'ka' ? 'ka' : 'en';
    const { subject, html } = draft(id, lang, value);
    res.json({ subject, html });
  });
  // A test goes to the signed-in administrator and nowhere else.
  app.post('/admin/api/emails/:id/test', route(async (req, res) => {
    const { id } = req.params;
    if (!templateById(id)) return fail(req, res, { error: 'invalid' }, 404);
    const { value, ...problem } = checkTemplate(id, req.body);
    if (!value) return fail(req, res, problem);
    const lang = req.body.lang === 'ka' ? 'ka' : 'en';
    const mail = draft(id, lang, value);
    try {
      const result = await sendEmail({ to: req.user.email, name: req.user.name, ...mail, subject: '[Test] ' + mail.subject });
      res.json({ ok: true, local: !!result.dev, to: req.user.email });
    } catch (error) {
      console.error('[test email]', error.message);
      fail(req, res, { error: 'mail' }, 502);
    }
  }));

  app.get('/admin/api/brevo', route(async (_req, res) => res.json(await brevoStatus())));
  let syncing = false;
  app.post('/admin/api/brevo/sync', route(async (req, res) => {
    if (syncing) return fail(req, res, { error: 'invalid' }, 409);
    syncing = true;
    let sent = 0;
    let failed = 0;
    try {
      for (const { email, name } of db.prepare('SELECT email, name FROM newsletter_subscribers ORDER BY created_at').all()) {
        // Someone may unsubscribe while this runs.
        if (!db.prepare('SELECT 1 FROM newsletter_subscribers WHERE email = ?').get(email)) continue;
        try {
          await syncContact(email, name, true);
          sent++;
        } catch (error) {
          console.error('[newsletter sync]', error.message);
          if (++failed >= 3 && !sent) break;
        }
      }
    } finally {
      syncing = false;
    }
    if (failed) return fail(req, res, { error: 'mail', sent, failed }, 502);
    res.json({ ok: true, sent });
  }));

  app.put('/admin/api/settings', (req, res) => {
    const social = { preply: req.body?.social?.preply !== false };
    for (const key of ['youtube', 'linkedin', 'tiktok', 'instagram', 'facebook']) {
      const url = httpsUrl(req.body?.social?.[key] ?? '');
      if (url === null) return fail(req, res, { error: 'url', field: 'social.' + key });
      social[key] = url;
    }
    const featured = String(req.body?.featured || '');
    if (featured && !allSessions.some((s) => s.id === featured)) return fail(req, res, { error: 'invalid', field: 'featured' });
    const links = saveLinks(db, '*', req.body?.links);
    if (links.error) return fail(req, res, links);
    writeSetting(db, 'social', social);
    writeSetting(db, 'featured', { id: featured });
    writeSetting(db, 'legal', { draft: req.body?.legalDraft !== false });
    links.commit();
    saved(req, 'settings', 'settings');
    res.json({ ok: true });
  });
}
