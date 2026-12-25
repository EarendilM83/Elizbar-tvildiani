import { isAdmin, requireAdmin } from '../auth.js';
import { loadContent } from '../content/index.js';
import { config } from '../config.js';
import { layout } from '../ui.js';
import { translator } from '../content/texts.js';
import { salesPages } from './sales.js';
import { programmePages } from './programme.js';
import { websitePages } from './website.js';
import { say, shell } from './ui.js';

const problems = {
  empty: ['Fill in this field.', 'შეავსეთ ეს ველი.'],
  long: ['This text is too long.', 'ტექსტი ძალიან გრძელია.'],
  brackets: ['Leave out the characters < and >.', 'არ გამოიყენოთ სიმბოლოები < და >.'],
  placeholder: ['Keep the words in {curly brackets} exactly as they were.', '{ფიგურულ ფრჩხილებში} მოცემული სიტყვები უცვლელად დატოვეთ.'],
  missing: ['Something the email needs is missing: {name}', 'წერილს აკლია საჭირო ნაწილი: {name}'],
  url: ['Use a full link that starts with https://', 'ჩაწერეთ სრული ბმული, რომელიც https://-ით იწყება.'],
  video: ['Paste a YouTube or Vimeo link.', 'ჩასვით YouTube-ის ან Vimeo-ს ბმული.'],
  date: ['Choose a date and time.', 'აირჩიეთ თარიღი და დრო.'],
  number: ['Check this number.', 'შეამოწმეთ რიცხვი.'],
  slug: ['Use small Latin letters, numbers and hyphens.', 'გამოიყენეთ პატარა ლათინური ასოები, ციფრები და დეფისი.'],
  taken: ['This address is already used.', 'ეს მისამართი უკვე დაკავებულია.'],
  options: ['Add at least two options.', 'დაამატეთ მინიმუმ ორი პასუხი.'],
  same: ['Two options are the same.', 'ორი პასუხი ერთნაირია.'],
  image: ['Use a JPG, PNG, WebP or GIF picture up to 12 MB.', 'გამოიყენეთ JPG, PNG, WebP ან GIF სურათი, მაქსიმუმ 12 MB.'],
  sold: ['Someone has already ordered this, so it can only be hidden.', 'შეკვეთა უკვე არსებობს, ამიტომ მხოლოდ დამალვაა შესაძლებელი.'],
  mail: ['The email could not be sent. Check the Brevo settings.', 'წერილი ვერ გაიგზავნა. შეამოწმეთ Brevo-ს პარამეტრები.'],
  invalid: ['That didn’t work. Refresh the page and try again.', 'ვერ მოხერხდა. განაახლეთ გვერდი და სცადეთ ხელახლა.'],
};

export function adminPages(app, db, { parseImage }) {
  // One gate for every page and request below. Only a verified address on ADMIN_EMAILS passes.
  app.use('/admin', (req, res, next) => {
    res.set({
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
        "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    });
    if (isAdmin(req.user)) return next();
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return requireAdmin(req, res, next);
    if (!req.user) return res.redirect('/signin?next=' + encodeURIComponent(req.originalUrl));
    const t = translator(req.lang);
    res.status(403).send(layout(req, {
      title: t('Access denied', 'წვდომა შეზღუდულია'),
      body: `<div class="container missing"><h1>${t('Access denied', 'წვდომა შეზღუდულია')}</h1>
        <a class="btn btn-primary" href="/account">${t('My account', 'ჩემი ანგარიში')}</a></div>`,
    }));
  });

  const count = db.prepare(`SELECT count(*) n FROM orders o JOIN checkout_details c ON c.order_id = o.id
    WHERE o.provider = 'usdt_bep20' AND o.status = 'awaiting_confirmation' AND o.provider_ref IS NOT NULL`);
  const show = (req, res, page) => res.send(shell(req, { ...page, counts: { review: count.get().n } }));

  const log = db.prepare('INSERT INTO admin_log(email, area, item) VALUES (?, ?, ?)');
  const saved = (req, area, item) => {
    log.run(req.user.email, area, String(item).slice(0, 160));
    loadContent(db);
  };
  // Explain what to fix, next to the field it belongs to.
  const fail = (req, res, { error, ...where }, status = 400) => {
    const [en, ka] = problems[error] || problems.invalid;
    const message = say(req.lang)(en, ka).replace('{name}', where.name ? '{' + where.name + '}' : '');
    res.status(status).json({ error, message, ...where });
  };
  const route = (fn) => async (req, res, next) => {
    try {
      await fn(req, res, next);
    } catch (error) {
      next(error);
    }
  };
  const tools = { show, saved, fail, route, parseImage, production: config.production };
  salesPages(app, db, tools);
  programmePages(app, db, tools);
  websitePages(app, db, tools);
}
