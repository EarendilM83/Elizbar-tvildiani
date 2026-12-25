import { cleanText } from './texts.js';

const l = (en, ka) => ({ en, ka });
const site = 'Elizbar Tvildiani';

// {placeholders} are filled in for each person. {link} on a line of its own becomes the button.
export const emailTemplates = [
  {
    id: 'verify', group: 'account',
    name: l('Confirm email address', 'ელფოსტის დადასტურება'),
    when: l('Right after someone registers.', 'რეგისტრაციისთანავე.'),
    fields: ['name', 'link'], needs: ['link'],
    subject: l('Confirm your email', 'დაადასტურეთ ელფოსტა'),
    button: l('Confirm email', 'ელფოსტის დადასტურება'),
    body: l(
      'Hello, {name}!\n\nUse this link to finish setting up your account. It works for 24 hours.\n\n{link}\n\nIf you didn’t sign up, you can ignore this email.\n\nElizbar',
      'გამარჯობა, {name}!\n\nრეგისტრაციის დასასრულებლად დაადასტურეთ ელფოსტა ამ ბმულით. ბმული მოქმედებს 24 საათის განმავლობაში.\n\n{link}\n\nთუ რეგისტრაცია თქვენ არ დაგიწყიათ, უგულებელყავით ეს წერილი.\n\nელიზბარი'
    ),
  },
  {
    id: 'reset', group: 'account',
    name: l('Reset password', 'პაროლის აღდგენა'),
    when: l('When someone asks for a new password.', 'როცა მომხმარებელი ახალ პაროლს მოითხოვს.'),
    fields: ['name', 'link'], needs: ['link'],
    subject: l('Reset your password', 'პაროლის აღდგენა'),
    button: l('Choose a new password', 'ახალი პაროლის შექმნა'),
    body: l(
      'Hello, {name}!\n\nUse this link within the next hour to choose a new password.\n\n{link}\n\nIf you didn’t request this, you can ignore this email. Your password will stay the same.\n\nElizbar',
      'გამარჯობა, {name}!\n\nახალი პაროლის შესაქმნელად მიჰყევით ბმულს ერთი საათის განმავლობაში.\n\n{link}\n\nთუ პაროლის აღდგენა თქვენ არ მოგითხოვიათ, უგულებელყავით ეს წერილი.\n\nელიზბარი'
    ),
  },
  {
    id: 'password', group: 'account',
    name: l('Password changed', 'პაროლი შეიცვალა'),
    when: l('After a customer changes their password in the profile.', 'როცა მომხმარებელი პროფილში პაროლს შეცვლის.'),
    fields: ['name', 'link'], needs: ['link'],
    subject: l('Your password was changed', 'თქვენი პაროლი შეიცვალა'),
    button: l('Reset password', 'პაროლის აღდგენა'),
    body: l(
      'Hello, {name}!\n\nThe password for your account was just changed, and your other devices were signed out.\n\nIf this wasn’t you, reset the password now.\n\n{link}\n\nElizbar',
      'გამარჯობა, {name}!\n\nთქვენი ანგარიშის პაროლი ახლახან შეიცვალა და სხვა მოწყობილობებზე სესია დასრულდა.\n\nთუ ეს თქვენ არ გაგიკეთებიათ, ახლავე აღადგინეთ პაროლი.\n\n{link}\n\nელიზბარი'
    ),
  },
  {
    id: 'receipt', group: 'orders',
    name: l('Payment received', 'გადახდის დადასტურება'),
    when: l('When a payment is confirmed.', 'გადახდის დადასტურებისას.'),
    fields: ['name', 'webinars', 'amount', 'order', 'link'], needs: ['webinars', 'amount', 'order'],
    subject: l('Payment received', 'გადახდა დადასტურებულია'),
    button: l('View your purchase history', 'შეკვეთის დეტალები'),
    body: l(
      'Thank you for joining!\n\n{webinars}\nPaid in full · {amount}\nOrder {order}\n\n{link}\n\nElizbar',
      'გმადლობთ!\n\n{webinars}\nგადახდილი თანხა · {amount}\nშეკვეთა · {order}\n\n{link}\n\nელიზბარი'
    ),
  },
  {
    id: 'reminder', group: 'orders',
    name: l('Webinar reminder', 'ვებინარის შეხსენება'),
    when: l('Within 24 hours before a webinar the customer paid for.', 'შეძენილი ვებინარის დაწყებამდე 24 საათის განმავლობაში.'),
    fields: ['name', 'webinar', 'date', 'link'], needs: ['webinar', 'date', 'link'],
    subject: l('Webinar reminder · {webinar}', 'შეხსენება · {webinar}'),
    button: l('Event details and joining link', 'დეტალები და შესვლის ბმული'),
    body: l(
      'Your webinar “{webinar}” starts soon.\n{date} (Tbilisi time)\n\nOpen your account for the event details and joining link.\n\n{link}\n\nElizbar',
      'თქვენი ვებინარი „{webinar}“ მალე დაიწყება.\n{date} (თბილისის დრო)\n\nვებინარის დეტალებსა და შესვლის ბმულს ანგარიშში ნახავთ.\n\n{link}\n\nელიზბარი'
    ),
  },
  {
    id: 'checkout', group: 'news',
    name: l('Unfinished checkout', 'დაუსრულებელი შეკვეთა'),
    when: l('Two hours after a subscriber leaves checkout without paying.', 'როცა გამომწერი გადახდას არ ასრულებს, ორი საათის შემდეგ.'),
    fields: ['name', 'webinars', 'link', 'unsubscribe'], needs: ['link', 'unsubscribe'],
    subject: l('Your webinar selection', 'თქვენი შერჩეული ვებინარები'),
    button: l('Continue to checkout', 'გადახდის გაგრძელება'),
    body: l(
      'If you’d still like to learn with us, you can return to your selection and finish checking out.\n\n{webinars}\n\n{link}\n\nElizbar\n\nUnsubscribe\n{unsubscribe}',
      'თუ კვლავ გსურთ ჩვენთან ერთად სწავლა, შეგიძლიათ დაუბრუნდეთ თქვენს არჩევანს და დაასრულოთ გადახდა.\n\n{webinars}\n\n{link}\n\nელიზბარი\n\nგამოწერის გაუქმება\n{unsubscribe}'
    ),
  },
  {
    id: 'welcome', group: 'news',
    name: l('Newsletter welcome', 'გამოწერის დადასტურება'),
    when: l('When someone subscribes to updates.', 'სიახლეების გამოწერისას.'),
    fields: ['name', 'unsubscribe'], needs: ['unsubscribe'],
    subject: l('Thanks for subscribing', 'გმადლობთ გამოწერისთვის'),
    button: l('', ''),
    body: l(
      'I’ll send you updates about new webinars, modules and offers.\n\nElizbar\n\nUnsubscribe\n{unsubscribe}',
      'ახლა ელფოსტით მიიღებთ სიახლეებს ვებინარების, მოდულებისა და შეთავაზებების შესახებ.\n\nგამოწერის გაუქმება\n{unsubscribe}'
    ),
  },
];
export const templateById = (id) => emailTemplates.find((item) => item.id === id);
export const templateParts = ['subject', 'button', 'body'];

// The frame around every message.
const frame = { header: l(site, site), footer: l('', '') };

let saved = new Map();
export function loadEmails(db) {
  saved = new Map(
    db.prepare("SELECT key, value FROM site_settings WHERE key LIKE 'email:%'").all()
      .map(({ key, value }) => [key.slice(6), JSON.parse(value)])
  );
}
export function template(id, lang) {
  const base = id === 'frame' ? frame : templateById(id);
  const edited = saved.get(id)?.[lang] || {};
  const parts = id === 'frame' ? ['header', 'footer'] : templateParts;
  return Object.fromEntries(parts.map((part) => [part, edited[part] ?? base[part][lang]]));
}
export const isEdited = (id) => saved.has(id);

export function checkTemplate(id, body) {
  const base = id === 'frame' ? null : templateById(id);
  const parts = base ? templateParts : ['header', 'footer'];
  const result = {};
  for (const lang of ['en', 'ka']) {
    result[lang] = {};
    for (const part of parts) {
      const { text, error } = cleanText(body?.[lang]?.[part] ?? '', lang, {
        max: part === 'body' ? 6000 : part === 'footer' ? 600 : 160, lines: ['body', 'footer'].includes(part),
      });
      if (error) return { error, lang, part };
      if (!text && (['subject', 'body', 'header'].includes(part) || (part === 'button' && base.button.en)))
        return { error: 'empty', lang, part };
      const used = [...text.matchAll(/\{([^{}\s]*)\}/g)].map((m) => m[1]);
      const unknown = used.find((name) => !base?.fields.includes(name));
      if (unknown !== undefined) return { error: 'placeholder', lang, part, name: unknown };
      if (part === 'body') {
        const missing = base.needs.find((name) => !used.includes(name));
        if (missing) return { error: 'missing', lang, part, name: missing };
      }
      result[lang][part] = text;
    }
  }
  return { value: result };
}

// "Hello, {name}!" reads "Hello!" for someone without a name.
export function fill(text, values) {
  return text
    .replace(/,?[ \u00a0]*\{name\}/g, (all) => (values.name ? all : ''))
    .replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
}

export function sampleValues(lang, baseUrl) {
  const ka = lang === 'ka';
  return {
    name: ka ? 'ნინო' : 'Nino',
    link: baseUrl + '/account',
    unsubscribe: baseUrl + '/unsubscribe',
    webinar: ka ? 'მოსმენის ხელოვნება' : 'The Art of Listening',
    webinars: ka ? 'მოსმენის ხელოვნება' : 'The Art of Listening',
    amount: '29.00 USD',
    order: 'ord_example',
    date: ka ? '21 იანვარი, 2027, 19:00' : 'January 21, 2027 at 7:00 PM',
  };
}
