import { esc, translator } from './ui.js';
import { setting } from './content/settings.js';

function terms(t) {
  return {
    title: t('Terms & Conditions', 'წესები და პირობები'),
    summary: t(
      'This draft explains enrollment and access. Cancellation and refund terms still need confirmation.',
      'ეს სამუშაო ვერსია აღწერს ვებინარზე ჩაწერისა და მონაწილეობის პროცესს. გაუქმებისა და თანხის დაბრუნების პირობები დასაზუსტებელია.'
    ),
    sections: [
      [
        t('Choosing webinars', 'ვებინარების არჩევა'),
        t(
          'You can choose a standalone webinar, individual sessions from a series or a full module. Check the dates and total for your selection before paying. The schedule uses Tbilisi time.',
          'შეგიძლია აირჩიო ცალკეული ვებინარი, სერიის რამდენიმე შეხვედრა ან სრული მოდული. გადახდამდე გადაამოწმე თარიღები და ჯამური თანხა. განრიგში მითითებულია თბილისის დრო.'
        ),
      ],
      [
        t('Your account', 'შენი ანგარიში'),
        t(
          'You can browse the catalog without an account. Sign in or register to pay. Use the same account to see your webinars and purchase history.',
          'კატალოგის ნახვა რეგისტრაციის გარეშეც შეგიძლია. გადასახდელად შედი ანგარიშში ან დარეგისტრირდი. შენს ვებინარებსა და შესყიდვების ისტორიას იმავე ანგარიშში ნახავ.'
        ),
      ],
      [
        t('Payment confirmation', 'გადახდის დადასტურება'),
        t(
          'Checkout shows which payment methods are available. Stripe and PayPal handle payments on their own websites. An administrator reviews USDT transfers on BNB Smart Chain (BEP20) using the transaction hash you submit and the payment details.',
          'გადახდის გვერდზე ნახავ ხელმისაწვდომ მეთოდებს. Stripe-ით ან PayPal-ით გადახდისას შესაბამისი სერვისის გვერდზე გადახვალ. BNB Smart Chain (BEP20) ქსელში USDT-ის გადარიცხვას ადმინისტრატორი ამოწმებს შენ მიერ გამოგზავნილი ტრანზაქციის ჰეშისა და გადახდის დეტალების მიხედვით.'
        ),
      ],
      [
        t('Joining a session', 'ვებინარზე დასწრება'),
        t(
          'After payment confirmation, open My webinars in your account and select a session. Its page shows the meeting link, Telegram invitation and Google Drive materials as they become available.',
          'გადახდის დადასტურების შემდეგ ანგარიშში გახსენი „ჩემი ვებინარები“ და აირჩიე შეხვედრა. შეხვედრის ბმულს, Telegram-ის ჯგუფის მოწვევასა და Google Drive-ის მასალებს ამავე გვერდზე ნახავ, როგორც კი ხელმისაწვდომი გახდება.'
        ),
      ],
    ],
  };
}

function privacy(t) {
  return {
    title: t('Privacy Policy', 'კონფიდენციალურობის პოლიტიკა'),
    summary: t(
      'This draft describes how the website uses your information. Data retention periods and contact details for privacy requests still need confirmation.',
      'ეს სამუშაო ვერსია აღწერს, როგორ იყენებს საიტი შენს მონაცემებს. მონაცემთა შენახვის ვადები და კონფიდენციალურობის საკითხებზე დასაკავშირებელი პირის მონაცემები დასაზუსტებელია.'
    ),
    sections: [
      [
        t('Account details', 'ანგარიშის მონაცემები'),
        t(
          'The site stores your email address, name and language to manage your account. If you set a password, the site stores its hash. If you sign in with Google, the site receives your name, verified email address and Google account identifier.',
          'ანგარიშის სამართავად საიტი ინახავს შენს ელფოსტის მისამართს, სახელსა და არჩეულ ენას. თუ პაროლს შექმნი, საიტი მის ჰეშს შეინახავს. Google-ით შესვლისას საიტი იღებს შენს სახელს, დადასტურებულ ელფოსტის მისამართსა და Google-ის ანგარიშის იდენტიფიკატორს.'
        ),
      ],
      [
        t('Cookies and sign-in', 'ქუქი-ფაილები და შესვლა'),
        t(
          'The site uses cookies to keep you signed in, remember your language and check Google sign-in requests. It uses your IP address to limit repeated requests.',
          'საიტი იყენებს ქუქი-ფაილებს, რომ ანგარიშში შესული დარჩე, დაიმახსოვროს არჩეული ენა და შეამოწმოს Google-ით შესვლის მოთხოვნები. განმეორებითი მოთხოვნების შესაზღუდად საიტი იყენებს შენს IP მისამართს.'
        ),
      ],
      [
        t('Orders and payments', 'შეკვეთები და გადახდები'),
        t(
          'To confirm access, the site records the webinars in your order, the total, payment method, status and payment reference. You enter payment details directly on Stripe or PayPal when you use those services. Administrators review the transaction hash you submit for USDT payments.',
          'წვდომის დასადასტურებლად საიტი ინახავს შეკვეთაში შემავალი ვებინარების სიას, ჯამურ თანხას, გადახდის მეთოდს, სტატუსსა და ტრანზაქციის ნომერს. Stripe-ის ან PayPal-ის გამოყენებისას გადახდის მონაცემები უშუალოდ მათ გვერდზე შეგყავს. USDT-ით გადახდისას შენ მიერ გამოგზავნილ ტრანზაქციის ჰეშს ადმინისტრატორი ამოწმებს.'
        ),
      ],
      [
        t('Email preferences', 'ელფოსტის პარამეტრები'),
        t(
          'The site uses Brevo to send email. Subscribers may receive news, offers and reminders about unfinished orders. You can unsubscribe through the link in an email or in your profile. Account messages, receipts and reminders for enrolled webinars continue separately.',
          'საიტი წერილებს Brevo-ს მეშვეობით აგზავნის. გამოწერის შემთხვევაში შეიძლება მიიღო სიახლეები, შეთავაზებები და შეხსენებები დაუსრულებელი შეკვეთების შესახებ. გამოწერის გაუქმება შეგიძლია წერილში მოცემული ბმულით ან შენი პროფილიდან. ანგარიშთან დაკავშირებულ წერილებს, ქვითრებსა და შეძენილი ვებინარების შეხსენებებს კვლავ მიიღებ.'
        ),
      ],
      [
        t('Other services', 'სხვა სერვისები'),
        t(
          'Reviews come from Preply, which may also serve reviewer photos. Playing a video connects your browser to YouTube or Vimeo. Opening a meeting, Telegram or Google Drive link takes you to the respective service.',
          'შეფასებები და ავტორების ზოგიერთი ფოტო Preply-დან იტვირთება. ვიდეოს ჩართვისას შენი ბრაუზერი უკავშირდება YouTube-ს ან Vimeo-ს. შეხვედრის, Telegram-ის ან Google Drive-ის ბმულის გახსნისას შესაბამის სერვისზე გადახვალ.'
        ),
      ],
    ],
  };
}

export function legalDraft(req) {
  const t = translator(req.lang);
  const { title, summary, sections } = (req.path.toLowerCase().startsWith('/terms') ? terms : privacy)(t);
  const body = `<article class="container legal-draft">
    ${setting('legal').draft ? `<div class="eyebrow">${t('Draft for review', 'სამუშაო ვერსია განსახილველად')}</div>` : ''}
    <h1>${esc(title)}</h1>
    <p class="muted">${esc(summary)}</p>
    ${sections.map(([heading, text]) => `<section><h2>${esc(heading)}</h2><p>${esc(text)}</p></section>`).join('')}
  </article>`;
  return { title, description: summary, body, css: 'learn', index: false };
}
