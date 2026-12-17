import { modules, sessions, byId, groupFor } from './catalog.js';
import { config } from './config.js';
import { esc, translator, layout, dateLabel, icon, cover, money } from './ui.js';
import { getAccess } from './orders.js';
import { getEventHighlights } from './event-highlights.js';
import { eventArt } from './event-badges.js';
import { homeVariant } from './home-v2.js';
import { preply } from './preply.js';
import { legalDraft } from './legal.js';

const pageSize = 6;
const route = (item) => (item.sessionIds ? '/modules/' : '/webinars/') + item.id;
const idList = (item) => item.sessionIds || [item.id];
const expired = (s) => Date.parse(s.startsAt) + s.durationMin * 60000 <= Date.now();

function video(t, item) {
  // A product can override the shared introduction with its own video and chapters.
  const clip = item?.video || {
    youtube: 'RQTh7gay-bo',
    chapters: [
      [0, t('Life on autopilot', 'ცხოვრება ავტოპილოტზე')],
      [40, t('Following through', 'სიტყვიდან საქმემდე')],
      [90, t('The trial session', 'საცდელი შეხვედრა')],
    ],
  };
  const embed = clip.vimeo
    ? 'https://player.vimeo.com/video/' + clip.vimeo
    : 'https://www.youtube-nocookie.com/embed/' + clip.youtube;
  const link = clip.vimeo ? 'https://vimeo.com/' + clip.vimeo : 'https://youtu.be/' + clip.youtube;
  const label = item?.video ? t(item.title.en, item.title.ka) : t('Meet Elizbar', 'გაიცანი ელიზბარი');
  return `<div class="video-block" data-embed="${esc(embed)}">
    <div class="film"><button type="button" data-start="0" aria-label="${t('Play video', 'ვიდეოს ნახვა')}">
    <img src="/media/elizbar.jpg" loading="lazy" alt="Elizbar Tvildiani"><span>${icon('play', 22)}${esc(label)}</span></button></div>
    <div class="chapters">${clip.chapters.map(([sec, text]) => `<button type="button" data-start="${sec}"><b>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</b> ${esc(typeof text === 'string' ? text : t(text.en, text.ka))}</button>`).join('')}
    <a href="${esc(link)}" target="_blank" rel="noopener">${clip.vimeo ? 'Vimeo' : 'YouTube'} ${icon('arrow-up-right', 15)}</a></div></div>`;
}

function stats(t, profile) {
  return `<dl class="stats">${[
    ['clock-3', '6,000+', t('Online teaching hours', 'ონლაინ სწავლების საათი')],
    ['globe', '30', t('Countries reached', 'ქვეყანა')],
    ['star', `<span data-preply-rating>${profile.rating.toFixed(1)}</span>`, t('Counseling rating', 'კონსულტაციების შეფასება')],
    ['graduation-cap', '8', t('Years in education', 'წელი განათლებაში')],
  ]
    .map(([name, value, label]) => `<div><dt>${icon(name, 34)}${value}</dt><dd>${label}</dd></div>`)
    .join('')}</dl>`;
}

function reviews(t, profile) {
  const format = new Intl.DateTimeFormat(t('en-US', 'ka-GE'), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  // Share one star drawing across the rating badge and the cards.
  const star = '<svg width="14" height="14" aria-hidden="true"><use href="#review-star"/></svg>';
  const moreArrow = icon('arrow-right', 15);
  const cards = profile.reviews
    .map(({ name, created, photo, lang, text, excerpt, score }) => {
      const author = name || t('Anonymous', 'ანონიმი');
      const avatar = photo?.startsWith('https://') ? photo : '/media/reviews/' + photo;
      return `
    <figure class="review-card">
      <figcaption class="review-byline">
        ${
          photo
            ? `<img src="${esc(avatar)}" referrerpolicy="no-referrer" width="46" height="46" alt="" loading="eager" fetchpriority="low" draggable="false">`
            : `<span class="review-initial" aria-hidden="true">${esc(author[0])}</span>`
        }
        <span class="review-author"><strong class="review-name" translate="no">${esc(author)}</strong><time datetime="${esc(created)}">${format.format(new Date(created))}</time></span>
        <span class="review-stars" role="img" aria-label="${score} ${t('out of 5 stars', 'ვარსკვლავი 5-დან')}">${star.repeat(score)}</span>
      </figcaption>
      <blockquote translate="no" lang="${esc(lang)}" cite="${preply}#reviews">“${esc(excerpt || text)}”</blockquote>
      ${
        excerpt
          ? `<button type="button" data-review-more hidden aria-haspopup="dialog" aria-controls="review-dialog"
        data-full="${esc(text)}" aria-label="${t('Show more', 'მეტის ნახვა')} · ${esc(author)}">
        ${t('Show more', 'მეტის ნახვა')}${moreArrow}</button>`
          : ''
      }
    </figure>`;
    })
    .join('');
  return `<section class="block reviews" id="reviews" data-version="${profile.version}" aria-labelledby="review-title" aria-roledescription="${t('carousel', 'კარუსელი')}">
    <div class="review-head">
      <h2 id="review-title">${t('What students say', 'შეფასებები')}</h2>
      <div class="review-summary">
        <span class="review-rating">
          <svg width="18" height="18" viewBox="0 0 14 14" aria-hidden="true">
            <defs><g id="review-star">${icon('star', 14)}</g></defs>
            <use href="#review-star"/>
          </svg>
          <strong>${profile.rating.toFixed(1)} <span>${t('out of 5', '5-დან')}</span></strong>
          <span>${profile.count} ${t(profile.count === 1 ? 'review' : 'reviews', 'შეფასება')}</span>
        </span>
        <a class="forward" href="${preply}#reviews" target="_blank" rel="noopener">${t('Reviews on Preply', 'Preply-ზე ნახვა')} ${icon('arrow-up-right', 17)}</a>
      </div>
    </div>
    <div class="review-track" id="review-track" tabindex="0" role="group" aria-describedby="review-help"
      aria-label="${t('Student reviews on Preply', 'სტუდენტების შეფასებები Preply-ზე')}"><div class="review-strip">${cards}</div></div>
    <dialog id="review-dialog" aria-labelledby="review-dialog-name" aria-describedby="review-dialog-text">
      <button type="button" data-review-close autofocus aria-label="${t('Close review', 'შეფასების დახურვა')}">${icon('x', 20)}</button>
      <figure>
        <figcaption></figcaption>
        <blockquote id="review-dialog-text" translate="no" cite="${preply}#reviews"></blockquote>
      </figure>
    </dialog>
    <span class="review-announcement" id="review-help">${t('Drag to browse or use the left and right arrow keys. Press Space to pause or resume.', 'გადასაფურცლად გადაათრიე ან გამოიყენე მარცხენა და მარჯვენა ისრები. მოძრაობის შესაჩერებლად ან გასაგრძელებლად დააჭირე გამოტოვების ღილაკს (Space).')}</span>
  </section>`;
}

function newsletter(t) {
  return `<section class="block letter">
    <img class="letter-art" src="/media/newsletter.webp" alt="" width="720" height="480" loading="lazy">
    <div><h2>${t('A note from Elizbar', 'წერილი ელიზბარისგან')}</h2>
    <p>${t('Get new webinar dates, reading&nbsp;notes and occasional offers.', 'მიიღე ვებინარების განრიგი, საკითხავი მასალა და შეთავაზებები.')}</p></div>
    <form data-news><div><input class="field" type="email" name="email" required maxlength="254" autocomplete="email" placeholder="${t('Your email address', 'შენი ელფოსტა')}" aria-label="${t('Email address', 'ელფოსტა')}">
    <button class="btn btn-primary">${t('Subscribe', 'გამოწერა')} ${icon('arrow-right', 17)}</button></div>
    <small role="status">${t('Unsubscribe anytime.', 'გამოწერის გაუქმება ნებისმიერ დროს შეგიძლია.')}</small></form></section>`;
}

function card(item, lang, highlights) {
  const t = translator(lang);
  const series = item.sessionIds;
  return `<article class="tile">${eventArt(item, lang, highlights)}
    <a class="tile-info" href="${route(item)}"><div>${icon('calendar-days', 16)} ${expired(item) ? t('Recap', 'შეჯამება') : dateLabel(item, lang).split(/,? \d\d:\d\d/)[0]}
    <i></i>${series ? series.length + t(' weeks', ' კვირა') : item.durationMin + t(' min', ' წთ')}</div>
    <h3>${item.title[lang]}</h3><p>${item.description[lang]}</p>
    <div class="tile-bottom"><strong>${money(item.priceCents)}</strong>${icon('arrow-up-right', 23)}</div></a></article>`;
}

function listing(items, lang, highlights) {
  return `<div class="tile-grid${items[0]?.sessionIds ? ' series-grid' : ''}">${items.map((item) => card(item, lang, highlights)).join('')}</div>`;
}

function home(req, db, profile, variant) {
  const lang = req.lang,
    t = translator(lang);
  const upcoming = sessions.filter((s) => !expired(s));
  const highlights = getEventHighlights(db);
  const alternate = variant?.(req, db, upcoming, highlights);
  const cards = alternate?.listing ?? ((items) => listing(items, lang, highlights));
  const intro = alternate ? alternate.hero + '<div class="container">' : `<div class="container">
    <section class="hero">
    <div class="intro">
      <div class="eyebrow">${t('With Elizbar Tvildiani', 'ელიზბარ ტვილდიანთან ერთად')}</div>
      <h1>${t('Psychology for<br><em>everyday life.</em>', 'ფსიქოლოგია<br><em>ყოველდღიურ ცხოვრებაში</em>')}</h1>
      <p>${t('Join live webinars on communication, conflict, and the patterns that shape how we think and relate to others.', 'შემოგვიერთდი ონლაინ ვებინარებზე და გაიგე, რა გავლენას ახდენს ჩვენი ფიქრები და ჩვევები ურთიერთობებზე.')}</p>
      <div class="hero-actions"><a class="btn btn-primary" href="/webinars">${t('Explore webinars', 'ვებინარები')} ${icon('arrow-up-right', 19)}</a>
      <button type="button" data-meet><span>${icon('play', 16)}</span> ${t('Meet Elizbar', 'გაიცანი ელიზბარი')}</button></div>
    </div>
    <img class="hero-art" src="/media/mind.webp" width="1402" height="1122" alt="" fetchpriority="high">
    </section>`;
  const body = `${intro}
    <dialog class="meet"><div><h3>${t('Meet Elizbar', 'გაიცანი ელიზბარი')}</h3><button aria-label="${t('Close', 'დახურვა')}" data-close>${icon('x', 24)}</button></div>${video(t)}</dialog>
    ${stats(t, profile)}
    <section class="block"><div class="section-head"><h2>${upcoming.length ? t('Upcoming events', 'მომავალი ღონისძიებები') : t('Webinars', 'ვებინარები')}</h2>
    <a class="forward" href="/webinars">${t('View all webinars', 'ყველა ვებინარი')} ${icon('arrow-right', 19)}</a></div>
    ${cards((upcoming.length ? upcoming : sessions).slice(0, 3))}</section>
    <section class="block"><div class="section-head"><h2>${t('Learning modules', 'სასწავლო მოდულები')}</h2>
    <a class="forward" href="/modules">${t('View all modules', 'ყველა მოდული')} ${icon('arrow-right', 19)}</a></div>
    ${cards(modules.slice(0, 2))}</section>
    ${reviews(t, profile)}${newsletter(t)}</div>`;
  return {
    body,
    title: t('Psychology for everyday life', 'ფსიქოლოგია ყოველდღიურ ცხოვრებაში'),
    script: 'reviews',
    structured: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Elizbar Tvildiani',
      url: config.baseUrl,
    },
  };
}

function browse(req, db, series) {
  const lang = req.lang,
    t = translator(lang);
  const title = series ? t('Modules', 'მოდულები') : t('Webinars', 'ვებინარები');
  const description = series
    ? t(
        'Follow one topic over several weeks. Join a full module or choose the sessions you need.',
        'შეისწავლე ერთი თემა რამდენიმე კვირის განმავლობაში. აირჩიე სრული მოდული ან ცალკეული ვებინარები.'
      )
    : t(
        'Explore live sessions with Elizbar. Each webinar can be joined on its own.',
        'გაეცანი ელიზბარის ვებინარებს. თითოეულზე დასწრება ცალ-ცალკე შეგიძლია.'
      );
  const filters = [
    ['', t('All webinars', 'ყველა ვებინარი')],
    ['single', t('Standalone', 'ცალკეული')],
    ...modules.map((m) => [m.id, m.title[lang]]),
  ];
  const group = filters.find(([id]) => id === req.query.group)?.[0] || '';
  const items = series
    ? modules
    : sessions.filter((item) => !group || (group === 'single' ? !item.moduleId : group === item.moduleId));
  const pages = Math.ceil(items.length / pageSize);
  const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
  const href = (n) => req.path + '?page=' + n + (group ? '&amp;group=' + group : '');
  const body = `<div class="container browse"><h1>${title}</h1><p class="lede">${description}</p>
    ${series ? '' : `<nav class="filters" aria-label="${t('Filter webinars', 'ვებინარების ფილტრი')}">${filters.map(([id, text]) => `<a ${group === id ? 'aria-current="true" ' : ''}href="/webinars${id ? '?group=' + id : ''}">${text}</a>`).join('')}</nav>`}
    ${listing(items.slice((page - 1) * pageSize, page * pageSize), lang, getEventHighlights(db))}
    ${
      pages > 1
        ? `<nav class="pager" aria-label="${t('Pages', 'გვერდები')}">${page > 1 ? `<a href="${href(page - 1)}" aria-label="${t('Previous', 'წინა')}">${icon('arrow-left')}</a>` : ''}
    ${Array.from({ length: pages }, (_, i) => `<a href="${href(i + 1)}"${page === i + 1 ? ' aria-current="page"' : ''}>${i + 1}</a>`).join('')}
    ${page < pages ? `<a href="${href(page + 1)}" aria-label="${t('Next', 'შემდეგი')}">${icon('arrow-right')}</a>` : ''}</nav>`
        : ''
    }
    ${newsletter(t)}</div>`;
  return {
    title: title + (group ? ' · ' + filters.find((f) => f[0] === group)[1] : '') + (page > 1 ? ' · ' + page : ''),
    description,
    body,
  };
}

function curriculum(series, item, lang, owned) {
  const t = translator(lang);
  return `<section class="outline"><h2>${item === series ? t('Module sessions', 'მოდულის ვებინარები') : t('In this module', 'ამავე მოდულში')}</h2>
    <a class="forward" href="/modules/${series.id}">${series.title[lang]} ${icon('arrow-up-right', 16)}</a>
    <ol>${series.sessionIds
      .map(byId)
      .map(
        (s, n) => `<li ${item === s ? 'class="selected"' : ''}><span>0${n + 1}</span>
    <a href="${route(s)}">${s.title[lang]}<small>${dateLabel(s, lang)}</small></a>
    <a class="forward" href="${owned.has(s.id) ? '/account/webinars/' + s.id : '/checkout?ids=' + s.id}">${owned.has(s.id) ? t('Open', 'გახსნა') : money(s.priceCents) + ' · ' + t('Join', 'ჩართვა')} ${icon('arrow-up-right', 16)}</a></li>`
      )
      .join('')}</ol></section>`;
}

function detail(req, db, item, profile) {
  const lang = req.lang,
    t = translator(lang),
    isSeries = !!item.sessionIds;
  const series = isSeries ? item : groupFor(item.moduleId);
  const title = item.title[lang],
    description = item.description[lang];
  const owned = new Set(req.user ? getAccess(db, req.user.id).map((s) => s.id) : []);
  const remaining = idList(item).filter((id) => !owned.has(id));
  const total = (ids) => money(ids.reduce((c, id) => c + byId(id).priceCents, 0));
  const duration =
    (isSeries ? series.sessionIds.length + ' × ' + byId(series.sessionIds[0]).durationMin : item.durationMin) +
    t(' min', ' წთ');
  const type = isSeries ? t('Modules', 'მოდულები') : t('Webinars', 'ვებინარები');
  const ended = idList(item).every((id) => expired(byId(id)));
  const payButton = remaining.length
    ? `<a class="btn btn-primary" href="/checkout?ids=${remaining.join(',')}">${isSeries ? t('Join Module', 'მოდულზე ჩაწერა') : t('Join Webinar', 'ვებინარზე ჩაწერა')} ${icon('arrow-up-right')}</a>`
    : `<a class="btn btn-primary" href="/account/${isSeries ? 'modules' : 'webinars'}/${item.id}">${t('Open in my account', 'გახსნა ჩემს ანგარიშში')} ${icon('arrow-up-right')}</a>`;
  const more = series?.sessionIds.filter((id) => !owned.has(id)) || [];
  const body = `<div class="container detail">
    <a class="back" href="${isSeries ? '/modules' : '/webinars'}">${icon('arrow-left', 17)} ${type}</a>
    <div class="reading"><article>
      <h1>${title}</h1><p class="lede">${description}</p>
      <img src="${cover(item)}" class="article-art" alt="" width="478" height="267">
      ${
        isSeries
          ? curriculum(item, item, lang, owned)
          : `<h2>${item.question[lang]}</h2>
      <p>${t('Start with a situation from your own week. Elizbar will walk through a case, then give you time to try an exercise on your own or with a partner. You decide how much to share.', 'გაიხსენე ერთი შემთხვევა გასული კვირიდან. ელიზბარი განიხილავს მაგალითს, შემდეგ კი სავარჯიშოს ინდივიდუალურად ან მეწყვილესთან ერთად შეასრულებ. თავად გადაწყვეტ, რისი გაზიარება გსურს.')}</p>`
      }
      <h2>${t('Who it’s for', 'ვისთვისაა')}</h2>
      <p>${series?.id === 'communication-and-conflict' ? t('For people who want more honest conversations with partners, friends and colleagues, especially when they disagree.', 'მათთვის, ვისაც პარტნიორთან, მეგობრებთან და კოლეგებთან გულწრფელი საუბარი უთანხმოების დროსაც სურს.') : t('For anyone who wants to understand their choices and try a different way of responding to a familiar situation. No psychology background is needed.', 'მათთვის, ვისაც საკუთარი არჩევანის გაგება და ნაცნობ სიტუაციაზე განსხვავებული რეაქციის გამოცდა სურს. ფსიქოლოგიის ცოდნა საჭირო არ არის.')}</p>
      <h2>${t('What you’ll practice', 'რას ივარჯიშებ')}</h2>
      <ul>${idList(item)
        .map(byId)
        .map((s) => `<li>${s.exercise[lang]}</li>`)
        .join('')}
      ${
        isSeries
          ? ''
          : `<li>${t('Compare your approach with a real example from the group.', 'შეადარე შენი მიდგომა ჯგუფის რეალურ მაგალითს.')}</li>
      <li>${t('Choose one change to test in the next seven days.', 'აირჩიე ერთი ცვლილება, რომელსაც მომდევნო შვიდ დღეში გამოსცდი.')}</li>`
      }</ul>
      <h2>${t('Inside a session', 'შეხვედრის გეგმა')}</h2>
      <table><thead><tr><th>${t('Time', 'დრო')}</th><th>${t('Activity', 'აქტივობა')}</th></tr></thead><tbody>
      ${[
        ['00–15', t('Opening question and introductions', 'შესავალი და გაცნობა')],
        ['15–40', t('Case study with Elizbar', 'შემთხვევის განხილვა ელიზბართან')],
        ['40–70', t('Guided practice and discussion', 'სავარჯიშო და განხილვა')],
        ['70–90', t('Questions and next steps', 'კითხვები და შემდეგი ნაბიჯები')],
      ]
        .map(([timing, label]) => `<tr><td>${timing} ${t('min', 'წთ')}</td><td>${label}</td></tr>`)
        .join('')}
      </tbody></table>
      ${video(t, item)}
      ${series && !isSeries ? curriculum(series, item, lang, owned) : ''}
    </article>
    <aside class="join-box"><div class="tagline">${icon(isSeries ? 'layers' : 'video', 19)} ${ended ? t('Session recap', 'შეხვედრის შეჯამება') : isSeries ? series.sessionIds.length + t(' webinars', ' ვებინარი') : t('Live webinar', 'ონლაინ ვებინარი')}</div>
    <strong>${remaining.length ? total(remaining) : t('Enrolled', 'ჩაწერილი ხარ')}</strong>
    <p>${icon('calendar-days', 19)} ${dateLabel(item, lang)}</p><p>${icon('clock', 19)} ${duration}</p>
    <p>${icon('users', 19)} ${t('Private community', 'დახურული ჯგუფი')}</p><p>${icon('file-text', 19)} ${t('Recap after 48 hours', 'შეჯამება 48 საათში')}</p>
    ${payButton}
    ${
      !isSeries && more.length > remaining.length
        ? `<div class="upsell"><a href="${route(series)}">${series.title[lang]} ${icon('arrow-up-right', 16)}</a><p>${more.length + t(' webinars', ' ვებინარი')} · ${total(more)}</p>
    <a class="btn btn-outline" href="/checkout?ids=${more.join(',')}">${t('Join Module', 'მოდულზე ჩაწერა')}</a></div>`
        : ''
    }</aside></div>
    ${stats(t, profile)}${reviews(t, profile)}</div>`;
  const url = config.baseUrl + route(item);
  return {
    title,
    description,
    body,
    image: cover(item),
    script: 'reviews',
    structured: {
      '@context': 'https://schema.org',
      '@type': isSeries ? 'Course' : 'EducationEvent',
      name: title,
      description,
      url,
      image: config.baseUrl + cover(item),
      inLanguage: lang,
      ...(isSeries
        ? {
            provider: { '@type': 'Person', name: 'Elizbar Tvildiani' },
            hasPart: item.sessionIds.map(byId).map((s) => ({
              '@type': 'EducationEvent',
              name: s.title[lang],
              url: config.baseUrl + route(s),
              startDate: s.startsAt,
            })),
          }
        : {
            startDate: item.startsAt,
            endDate: new Date(Date.parse(item.startsAt) + item.durationMin * 60000).toISOString(),
            eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
            location: { '@type': 'VirtualLocation', url },
            organizer: { '@type': 'Person', name: 'Elizbar Tvildiani', url: config.baseUrl + '/about' },
          }),
      offers: { '@type': 'Offer', price: item.priceCents / 100, priceCurrency: 'USD', url },
    },
  };
}

function about(req, profile) {
  const t = translator(req.lang);
  const books = [
    [
      'The Creative Act',
      'Rick Rubin',
      t('What happens when we pay closer attention?', 'რა ხდება, როცა უფრო დაკვირვებულები ვართ?'),
    ],
    [
      'Meditations',
      'Marcus Aurelius',
      t('A private notebook on judgment and self-discipline.', 'პირადი ჩანაწერები განსჯასა და თვითდისციპლინაზე.'),
    ],
    [
      'Man’s Search for Meaning',
      'Viktor E. Frankl',
      t('A deeply personal account of purpose in adversity.', 'პირადი ისტორია სირთულეების დროს აზრის პოვნაზე.'),
    ],
    [
      'What the Buddha Taught',
      'Walpola Rahula',
      t('An introduction to Buddhist thought and practice.', 'ბუდისტური აზროვნებისა და პრაქტიკის შესავალი.'),
    ],
    [
      'Siddhartha',
      'Hermann Hesse',
      t('A novel about finding your own way to learn.', 'რომანი სწავლის საკუთარი გზის პოვნაზე.'),
    ],
    [
      'Man and His Symbols',
      'Carl G. Jung',
      t('A visual exploration of dreams and symbols.', 'სიზმრებისა და სიმბოლოების ვიზუალური კვლევა.'),
    ],
  ];
  const body = `<div class="container about">
    <div class="bio"><div><div class="eyebrow">${t('About me', 'ჩემ შესახებ')}</div>
      <h1>${t('I’m Elizbar.', 'მე ელიზბარი ვარ.')}</h1>
      <p>${t('I’m a psychology educator, lecturer and counselor with a background in clinical psychology. I’ve spent eight years in education, six of them teaching online.', 'ფსიქოლოგიის პედაგოგი, ლექტორი და კონსულტანტი ვარ. ჩემი სფეროა კლინიკური ფსიქოლოგია. განათლების სფეროში რვა წელია ვმუშაობ, აქედან ექვსი წელია ონლაინ ვასწავლი.')}</p>
      <p>${t('My favorite questions come from ordinary moments. Why did I go quiet in that meeting? Why am I still putting off a decision I made last month? These are the kinds of questions we work on together.', 'ყველაზე საინტერესო კითხვები ყოველდღიურობაში მიჩნდება. რატომ გავჩუმდი შეხვედრაზე? რატომ ვდებ იმას, რაც გასულ თვეს გადავწყვიტე? ასეთ კითხვებზე ერთად ვმუშაობთ.')}</p></div>${video(t)}</div>
    ${stats(t, profile)}<section class="block"><h2>${t('Schools of thought', 'სწავლების მიმართულებები')}</h2>
    <div class="schools">${[t('Clinical psychology', 'კლინიკური ფსიქოლოგია'), t('Neuroscience', 'ნეირომეცნიერება'), t('Stoicism', 'სტოიციზმი'), t('Buddhism', 'ბუდიზმი'), t('Jungian psychology', 'იუნგის ფსიქოლოგია')].map((s) => `<span>${s}</span>`).join('')}</div></section>
    <section class="block"><h2>${t('My reading list', 'ჩემი საკითხავი სია')}</h2><div class="books">${books.map(([name, author, text], i) => `<article><span>0${i + 1}</span><div><h3>${name}</h3><b>${author}</b><p>${text}</p></div></article>`).join('')}</div></section>
    ${newsletter(t)}</div>`;
  return {
    title: t('About Elizbar', 'ელიზბარის შესახებ'),
    body,
    image: '/media/elizbar.jpg',
    structured: {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: 'Elizbar Tvildiani',
      url: config.baseUrl + '/about',
      sameAs: [preply],
    },
  };
}

export function publicPages(app, db, feed) {
  function render(req, res, content) {
    res.send(layout(req, { ...content, index: true, css: 'learn' }));
  }
  app.get('/api/reviews', (req, res) => {
    const profile = feed.current;
    if (req.query.version === profile.version) return res.status(204).end();
    const t = translator(req.query.locale || req.lang);
    res.json({ version: profile.version, rating: profile.rating, count: profile.count, html: reviews(t, profile) });
  });
  app.get('/', (req, res) => render(req, res, home(req, db, feed.current)));
  app.get('/v2', (req, res) => {
    const content = home(req, db, feed.current, homeVariant);
    res.send(layout(req, {
      ...content, home: '/v2', index: process.env.STATIC_EXPORT === '1',
      css: ['learn', 'home-v2'], script: ['reviews', 'portal-motion', 'mind-motion', 'portal-scene', 'home-v2'],
    }));
  });
  app.get(['/terms', '/privacy'], (req, res) => res.send(layout(req, legalDraft(req))));
  app.get('/about', (req, res) => render(req, res, about(req, feed.current)));
  app.get('/services', (req, res) => res.redirect('/webinars'));
  app.get(['/webinars', '/modules'], (req, res) => render(req, res, browse(req, db, req.path.startsWith('/modules'))));
  app.get(['/webinars/:id', '/modules/:id'], (req, res, next) => {
    const item = (req.path.startsWith('/modules') ? groupFor : byId)(req.params.id);
    return item ? render(req, res, detail(req, db, item, feed.current)) : next();
  });
  app.get('/robots.txt', (_req, res) =>
    res.type('text').send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${config.baseUrl}/sitemap.xml\n`)
  );
  app.get('/sitemap.xml', (_req, res) => {
    const paths = ['/', '/webinars', '/modules', '/about', ...sessions.map(route), ...modules.map(route)];
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.flatMap((path) => ['', '?lang=ka'].map((suffix) => `<url><loc>${esc(config.baseUrl + path + suffix)}</loc></url>`)).join('')}</urlset>`
      );
  });
}
