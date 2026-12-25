import { modules, sessions, byId, groupFor } from './catalog.js';
import { config } from './config.js';
import { publicUrl, robots, sitemap } from './seo.js';
import { esc, translator, layout, dateLabel, icon, cover, artSources } from './ui.js';
import { getAccess } from './orders.js';
import { getEventHighlights } from './event-highlights.js';
import { eventArt, nightSource } from './event-badges.js';
import { homeSections } from './home-v2.js';
import { preply } from './preply.js';
import { itemImage, media } from './content/media.js';
import { setting, videoLink } from './content/settings.js';
import { legalDraft } from './legal.js';

const pageSize = 6;
const route = (item) => (item.sessionIds ? '/modules/' : '/webinars/') + item.id;
const catalogPath = (series, page) =>
  (series ? '/modules' : '/webinars') + (page > 1 ? '?page=' + page : '');
const instructor = (lang) => ({
  '@type': 'Person',
  name: translator(lang)('Elizbar Tvildiani', 'ელიზბარ ტვილდიანი'),
  url: publicUrl('/about', lang),
});
const idList = (item) => item.sessionIds || [item.id];
const expired = (s) => Date.parse(s.startsAt) + s.durationMin * 60000 <= Date.now();

function video(lang, item) {
  const t = translator(lang);
  // A product can override the shared introduction with its own video and chapters.
  const source = item?.video || setting('intro');
  const clip = (lang === 'ka' && source.ka) || source.en;
  const chapters = source.chapters || [];
  const embed = clip.vimeo
    ? 'https://player.vimeo.com/video/' + clip.vimeo
    : 'https://www.youtube-nocookie.com/embed/' + clip.youtube;
  const link = videoLink(clip);
  const label = item?.video ? item.title[lang] : t('Meet Elizbar', 'გაიცანი ელიზბარი');
  return `<div class="video-block" data-embed="${esc(embed)}">
    <div class="film"><button type="button" data-start="0" aria-label="${t('Play video', 'ვიდეოს ნახვა')}">
    <img src="${esc(media('portrait', lang).src)}" loading="lazy" alt="${t('Elizbar Tvildiani', 'ელიზბარ ტვილდიანი')}"><span>${icon('play', 22)}${esc(label)}</span></button></div>
    <div class="chapters">${chapters.map(([sec, text]) => `<button type="button" data-start="${sec}"><b>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</b> ${esc(text[lang])}</button>`).join('')}
    <a href="${esc(link)}" target="_blank" rel="noopener">${clip.vimeo ? 'Vimeo' : 'YouTube'} ${icon('arrow-up-right', 15)}</a></div></div>`;
}

function stats(t, profile) {
  return `<dl class="stats">${[
    ['clock-3', t('6,000+', '6,000+'), t('Online teaching hours', 'ონლაინ სწავლების საათი')],
    ['globe', t('30', '30'), t('Countries reached', 'ქვეყანა')],
    ['star', `<span data-preply-rating>${profile.rating.toFixed(1)}</span>`, t('Counseling rating', 'კონსულტაციების შეფასება')],
    ['graduation-cap', t('8', '8'), t('Years in education', 'წელი განათლებაში')],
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
          <span>${profile.count} ${profile.count === 1 ? t('review', 'შეფასება') : t('reviews', 'შეფასება')}</span>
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

function newsletter(lang) {
  const t = translator(lang);
  const picture = media('newsletter', lang);
  return `<section class="block letter">
    <picture class="edition">${picture.custom ? '' : nightSource('newsletter', 'min(30vw, 230px)')}
      <img class="letter-art" src="${esc(picture.src)}" alt="" width="720" height="480" loading="lazy"></picture>
    <div><h2>${t('A note from Elizbar', 'წერილი ელიზბარისგან')}</h2>
    <p>${t('Get new webinar dates, reading&nbsp;notes and occasional offers.', 'მიიღე ვებინარების განრიგი, საკითხავი მასალა და შეთავაზებები.')}</p></div>
    <form data-news><div><input class="field" type="email" name="email" required maxlength="254" autocomplete="email" placeholder="${t('Your email address', 'შენი ელფოსტა')}" aria-label="${t('Email address', 'ელფოსტა')}">
    <button class="btn btn-primary">${t('Subscribe', 'გამოწერა')} ${icon('arrow-right', 17)}</button></div>
    <small role="status">${t('Unsubscribe anytime.', 'გამოწერის გაუქმება ნებისმიერ დროს შეგიძლია.')}</small></form></section>`;
}

function card(item, lang, highlights, priority) {
  const t = translator(lang);
  const series = item.sessionIds;
  return `<article class="tile">${eventArt(item, lang, highlights, priority)}
    <a class="tile-info" href="${route(item)}"><div>${icon('calendar-days', 16)} ${expired(item) ? t('Recap', 'შეჯამება') : dateLabel(item, lang).split(/,? \d\d:\d\d/)[0]}
    <i></i>${series ? series.length + t(' weeks', ' კვირა') : item.durationMin + t(' min', ' წთ')}</div>
    <h3>${item.title[lang]}</h3><p>${item.description[lang]}</p>
    <div class="tile-bottom"><strong>${series ? t('View module', 'მოდულის ნახვა') : t('View webinar', 'ვებინარის ნახვა')}</strong>${icon('arrow-up-right', 23)}</div></a></article>`;
}

function listing(items, lang, highlights, aboveFold = false) {
  return `<div class="tile-grid${items[0]?.sessionIds ? ' series-grid' : ''}">${items.map((item, i) => card(item, lang, highlights, aboveFold && i === 0)).join('')}</div>`;
}

function home(req, db, profile) {
  const lang = req.lang,
    t = translator(lang);
  const upcoming = sessions.filter((s) => !expired(s));
  const highlights = getEventHighlights(db);
  const { hero, listing: cards } = homeSections(req, db, upcoming, highlights);
  const body = `${hero}<div class="container">
    <dialog class="meet"><div><h3>${t('Meet Elizbar', 'გაიცანი ელიზბარი')}</h3><button aria-label="${t('Close', 'დახურვა')}" data-close>${icon('x', 24)}</button></div>${video(lang)}</dialog>
    ${stats(t, profile)}
    <section class="block" id="upcoming"><div class="section-head"><h2>${upcoming.length ? t('Upcoming events', 'მომავალი ღონისძიებები') : t('Webinars', 'ვებინარები')}</h2>
    <a class="forward" href="/webinars">${t('View all webinars', 'ყველა ვებინარი')} ${icon('arrow-right', 19)}</a></div>
    ${cards((upcoming.length ? upcoming : sessions).slice(0, 3))}</section>
    ${modules.length ? `<section class="block" id="learning-modules"><div class="section-head"><h2>${t('Learning modules', 'სასწავლო მოდულები')}</h2>
    <a class="forward" href="/modules">${t('View all modules', 'ყველა მოდული')} ${icon('arrow-right', 19)}</a></div>
    ${cards(modules.slice(0, 2))}</section>` : ''}
    ${reviews(t, profile)}${newsletter(lang)}</div>`;
  return {
    body,
    title: t('Psychology for everyday life', 'ფსიქოლოგია ყოველდღიურ ცხოვრებაში'),
    description: t(
      'Join Elizbar Tvildiani’s live psychology webinars and learning modules on decision-making, communication and conflict. Explore upcoming sessions.',
      'შემოუერთდი ელიზბარ ტვილდიანის ფსიქოლოგიის ონლაინ ვებინარებს. გაეცანი კომუნიკაციის, კონფლიქტებისა და გადაწყვეტილებების მიღების თემებს და შეხვედრების განრიგს.'
    ),
    canonicalPath: '/',
    css: ['learn', 'home-v2'],
    script: ['reviews', 'portal-motion', 'mind-motion', 'portal-scene', 'home-v2'],
    structured: {
      '@type': 'WebSite',
      name: t('Elizbar Tvildiani', 'Elizbar Tvildiani'),
      inLanguage: lang,
      publisher: instructor(lang),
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
  const group = series ? '' : filters.find(([id]) => id === req.query.group)?.[0] || '';
  const items = series
    ? modules
    : sessions.filter((item) => !group || (group === 'single' ? !item.moduleId : group === item.moduleId));
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const requested = Number(req.query.page);
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  const path = catalogPath(series, page);
  const shown = items.slice((page - 1) * pageSize, page * pageSize);
  const href = (n) => {
    const query = new URLSearchParams();
    if (n > 1) query.set('page', String(n));
    if (group) query.set('group', group);
    return catalogPath(series, 1) + (query.size ? '?' + esc(query.toString()) : '');
  };
  const body = `<div class="container browse"><h1>${title}</h1><p class="lede">${description}</p>
    ${series ? '' : `<nav class="filters" aria-label="${t('Filter webinars', 'ვებინარების ფილტრი')}">${filters.map(([id, text]) => `<a ${group === id ? 'aria-current="true" ' : ''}href="/webinars${id ? '?group=' + id : ''}">${text}</a>`).join('')}</nav>`}
    ${listing(shown, lang, getEventHighlights(db), true)}
    ${
      pages > 1
        ? `<nav class="pager" aria-label="${t('Pages', 'გვერდები')}">${page > 1 ? `<a href="${href(page - 1)}" aria-label="${t('Previous', 'წინა')}">${icon('arrow-left')}</a>` : ''}
    ${Array.from({ length: pages }, (_, i) => `<a href="${href(i + 1)}"${page === i + 1 ? ' aria-current="page"' : ''}>${i + 1}</a>`).join('')}
    ${page < pages ? `<a href="${href(page + 1)}" aria-label="${t('Next', 'შემდეგი')}">${icon('arrow-right')}</a>` : ''}</nav>`
        : ''
    }
    ${newsletter(lang)}</div>`;
  const heading = title + (group ? ' · ' + filters.find((f) => f[0] === group)[1] : '') +
    (page > 1 ? t(' · Page ', ' · გვერდი ') + page : '');
  return {
    title: heading,
    description: page > 1 ? t('Page {page}. ', 'გვერდი {page}. ', { page }) + description : description,
    canonicalPath: path,
    index: !group,
    structured: {
      '@type': 'CollectionPage',
      name: heading,
      inLanguage: lang,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: shown.map((item, i) => ({
          '@type': 'ListItem', position: i + 1, name: item.title[lang], url: publicUrl(route(item), lang),
        })),
      },
    },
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
    <a class="forward" href="${owned.has(s.id) ? '/account/webinars/' + s.id : '/checkout?ids=' + s.id}">${owned.has(s.id) ? t('Open', 'გახსნა') : t('Join', 'ჩაწერა')} ${icon('arrow-up-right', 16)}</a></li>`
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
  const audience = item.audience?.en ? item.audience : series?.audience;
  const owned = new Set(req.user ? getAccess(db, req.user.id).map((s) => s.id) : []);
  const remaining = idList(item).filter((id) => !owned.has(id));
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
      <picture class="edition">${itemImage(item, lang) ? '' : nightSource(item.art, '(max-width: 910px) 91vw, min(55vw, 732px)')}
        <img src="${esc(cover(item, lang))}" class="article-art" alt="" width="478" height="267" fetchpriority="high"
          ${itemImage(item, lang) ? '' : artSources(item.art, '(max-width: 910px) 91vw, min(55vw, 732px)')}></picture>
      ${
        isSeries
          ? curriculum(item, item, lang, owned)
          : `<h2>${item.question[lang]}</h2>
      <p>${t('Start with a situation from your own week. Elizbar will walk through a case, then give you time to try an exercise on your own or with a partner. You decide how much to share.', 'გაიხსენე ერთი შემთხვევა გასული კვირიდან. ელიზბარი განიხილავს მაგალითს, შემდეგ კი სავარჯიშოს ინდივიდუალურად ან მეწყვილესთან ერთად შეასრულებ. თავად გადაწყვეტ, რისი გაზიარება გსურს.')}</p>`
      }
      <h2>${t('Who it’s for', 'ვისთვისაა')}</h2>
      <p>${audience?.[lang] ? audience[lang] : series?.id === 'communication-and-conflict' ? t('For people who want more honest conversations with partners, friends and colleagues, especially when they disagree.', 'მათთვის, ვისაც პარტნიორთან, მეგობრებთან და კოლეგებთან გულწრფელი საუბარი უთანხმოების დროსაც სურს.') : t('For anyone who wants to understand their choices and try a different way of responding to a familiar situation. No psychology background is needed.', 'მათთვის, ვისაც საკუთარი არჩევანის გაგება და ნაცნობ სიტუაციაზე განსხვავებული რეაქციის გამოცდა სურს. ფსიქოლოგიის ცოდნა საჭირო არ არის.')}</p>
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
      ${(isSeries ? byId(series.sessionIds[0]) : item).durationMin !== 90 ? '' : `<h2>${t('Inside a session', 'შეხვედრის გეგმა')}</h2>
      <table><thead><tr><th>${t('Time', 'დრო')}</th><th>${t('Activity', 'აქტივობა')}</th></tr></thead><tbody>
      ${[
        [t('00–15', '00–15'), t('Opening question and introductions', 'შესავალი და გაცნობა')],
        [t('15–40', '15–40'), t('Case study with Elizbar', 'შემთხვევის განხილვა ელიზბართან')],
        [t('40–70', '40–70'), t('Guided practice and discussion', 'სავარჯიშო და განხილვა')],
        [t('70–90', '70–90'), t('Questions and next steps', 'კითხვები და შემდეგი ნაბიჯები')],
      ]
        .map(([timing, label]) => `<tr><td>${timing} ${t('min', 'წთ')}</td><td>${label}</td></tr>`)
        .join('')}
      </tbody></table>`}
      ${video(lang, item)}
      ${series && !isSeries ? curriculum(series, item, lang, owned) : ''}
    </article>
    <aside class="join-box"><div class="tagline">${icon(isSeries ? 'layers' : 'video', 19)} ${ended ? t('Session recap', 'შეხვედრის შეჯამება') : isSeries ? series.sessionIds.length + t(' webinars', ' ვებინარი') : t('Live webinar', 'ონლაინ ვებინარი')}</div>
    <strong>${remaining.length ? t('Join', 'ჩაწერა') : t('Enrolled', 'ჩაწერილი ხარ')}</strong>
    <p>${icon('calendar-days', 19)} ${dateLabel(item, lang)}</p><p>${icon('clock', 19)} ${duration}</p>
    <p>${icon('users', 19)} ${t('Private community', 'დახურული ჯგუფი')}</p><p>${icon('file-text', 19)} ${t('Recap after 48 hours', 'შეჯამება 48 საათში')}</p>
    ${payButton}
    ${
      !isSeries && more.length > remaining.length
        ? `<div class="upsell"><a href="${route(series)}">${series.title[lang]} ${icon('arrow-up-right', 16)}</a><p>${more.length + t(' webinars', ' ვებინარი')}</p>
    <a class="btn btn-outline" href="/checkout?ids=${more.join(',')}">${t('Join Module', 'მოდულზე ჩაწერა')}</a></div>`
        : ''
    }</aside></div>
    ${stats(t, profile)}${reviews(t, profile)}</div>`;
  const url = publicUrl(route(item), lang);
  const instructorInfo = instructor(lang);
  const online = {
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    location: { '@type': 'VirtualLocation', url },
    organizer: instructorInfo,
  };
  const ends = (s) => new Date(Date.parse(s.startsAt) + s.durationMin * 60000).toISOString();
  return {
    title,
    description,
    body,
    canonicalPath: route(item),
    breadcrumbs: [[t('Home', 'მთავარი'), '/'], [type, catalogPath(isSeries, 1)], [title, route(item)]],
    image: cover(item, lang),
    script: 'reviews',
    structured: {
      '@type': isSeries ? 'Course' : 'EducationEvent',
      name: title,
      description,
      image: config.baseUrl + cover(item, lang),
      ...(isSeries
        ? {
            provider: instructorInfo,
            hasCourseInstance: {
              '@type': 'CourseInstance',
              ...online,
              courseMode: 'online',
              startDate: item.startsAt,
              endDate: ends(byId(item.sessionIds.at(-1))),
              subEvent: item.sessionIds.map(byId).map((s) => ({
                '@type': 'EducationEvent', name: s.title[lang], url: publicUrl(route(s), lang),
                startDate: s.startsAt, endDate: ends(s),
              })),
            },
          }
        : { ...online, startDate: item.startsAt, endDate: ends(item) }),
    },
  };
}

function about(req, profile) {
  const lang = req.lang;
  const t = translator(lang);
  const books = [
    [
      t('The Creative Act', 'The Creative Act'),
      t('Rick Rubin', 'Rick Rubin'),
      t('What happens when we pay closer attention?', 'რა ხდება, როცა უფრო დაკვირვებულები ვართ?'),
    ],
    [
      t('Meditations', 'Meditations'),
      t('Marcus Aurelius', 'Marcus Aurelius'),
      t('A private notebook on judgment and self-discipline.', 'პირადი ჩანაწერები განსჯასა და თვითდისციპლინაზე.'),
    ],
    [
      t('Man’s Search for Meaning', 'Man’s Search for Meaning'),
      t('Viktor E. Frankl', 'Viktor E. Frankl'),
      t('A deeply personal account of purpose in adversity.', 'პირადი ისტორია სირთულეების დროს აზრის პოვნაზე.'),
    ],
    [
      t('What the Buddha Taught', 'What the Buddha Taught'),
      t('Walpola Rahula', 'Walpola Rahula'),
      t('An introduction to Buddhist thought and practice.', 'ბუდისტური აზროვნებისა და პრაქტიკის შესავალი.'),
    ],
    [
      t('Siddhartha', 'Siddhartha'),
      t('Hermann Hesse', 'Hermann Hesse'),
      t('A novel about finding your own way to learn.', 'რომანი სწავლის საკუთარი გზის პოვნაზე.'),
    ],
    [
      t('Man and His Symbols', 'Man and His Symbols'),
      t('Carl G. Jung', 'Carl G. Jung'),
      t('A visual exploration of dreams and symbols.', 'სიზმრებისა და სიმბოლოების ვიზუალური კვლევა.'),
    ],
  ];
  const body = `<div class="container about">
    <div class="bio"><div><div class="eyebrow">${t('About me', 'ჩემ შესახებ')}</div>
      <h1>${t('I’m Elizbar.', 'მე ელიზბარი ვარ.')}</h1>
      <p>${t('I’m a psychology educator, lecturer and counselor with a background in clinical psychology. I’ve spent eight years in education, six of them teaching online.', 'ფსიქოლოგიის პედაგოგი, ლექტორი და კონსულტანტი ვარ. ჩემი სფეროა კლინიკური ფსიქოლოგია. განათლების სფეროში რვა წელია ვმუშაობ, აქედან ექვსი წელია ონლაინ ვასწავლი.')}</p>
      <p>${t('My favorite questions come from ordinary moments. Why did I go quiet in that meeting? Why am I still putting off a decision I made last month? These are the kinds of questions we work on together.', 'ყველაზე საინტერესო კითხვები ყოველდღიურობაში მიჩნდება. რატომ გავჩუმდი შეხვედრაზე? რატომ ვდებ იმას, რაც გასულ თვეს გადავწყვიტე? ასეთ კითხვებზე ერთად ვმუშაობთ.')}</p></div>${video(lang)}</div>
    ${stats(t, profile)}<section class="block"><h2>${t('Schools of thought', 'სწავლების მიმართულებები')}</h2>
    <div class="schools">${[t('Clinical psychology', 'კლინიკური ფსიქოლოგია'), t('Neuroscience', 'ნეირომეცნიერება'), t('Stoicism', 'სტოიციზმი'), t('Buddhism', 'ბუდიზმი'), t('Jungian psychology', 'იუნგის ფსიქოლოგია')].map((s) => `<span>${s}</span>`).join('')}</div></section>
    <section class="block"><h2>${t('My reading list', 'ჩემი საკითხავი სია')}</h2><div class="books">${books.map(([name, author, text], i) => `<article><span>0${i + 1}</span><div><h3>${name}</h3><b>${author}</b><p>${text}</p></div></article>`).join('')}</div></section>
    ${newsletter(lang)}</div>`;
  return {
    title: t('About Elizbar', 'ელიზბარის შესახებ'),
    description: t(
      'Meet Elizbar Tvildiani, a psychology educator, lecturer and counselor. Discover his teaching approach, interests and recommended books.',
      'გაიცანი ელიზბარ ტვილდიანი, ფსიქოლოგიის პედაგოგი, ლექტორი და კონსულტანტი. გაეცანი მის სასწავლო მიდგომას, ინტერესებსა და რჩეულ წიგნებს.'
    ),
    canonicalPath: '/about',
    body,
    image: media('portrait', lang).src,
    structured: {
      '@type': 'ProfilePage',
      inLanguage: req.lang,
      mainEntity: {
        ...instructor(req.lang),
        jobTitle: t('Psychology educator', 'ფსიქოლოგიის პედაგოგი'),
        image: config.baseUrl + media('portrait', lang).src,
        sameAs: [preply, setting('social').linkedin].filter(Boolean),
      },
    },
  };
}

export function publicPages(app, db, feed) {
  function render(req, res, content) {
    res.set('Content-Language', req.lang);
    res.send(layout(req, { index: true, css: 'learn', ...content, script: ['card-motion'].concat(content.script || []) }));
  }
  app.get('/api/reviews', (req, res) => {
    const profile = feed.current;
    if (req.query.version === profile.version) return res.status(204).end();
    const t = translator(req.query.locale || req.lang);
    res.json({ version: profile.version, rating: profile.rating, count: profile.count, html: reviews(t, profile) });
  });
  app.get(['/', '/v2'], (req, res) => render(req, res, home(req, db, feed.current)));
  app.get(['/terms', '/privacy'], (req, res) => res.send(layout(req, legalDraft(req))));
  app.get('/about', (req, res) => render(req, res, about(req, feed.current)));
  app.get('/services', (req, res) => res.redirect(301, '/webinars' + (req.query.lang === 'ka' ? '?lang=ka' : '')));
  app.get(['/webinars', '/modules'], (req, res) => render(req, res, browse(req, db, req.path.toLowerCase().startsWith('/modules'))));
  app.get(['/webinars/:id', '/modules/:id'], (req, res, next) => {
    const item = (req.path.toLowerCase().startsWith('/modules') ? groupFor : byId)(req.params.id);
    return item ? render(req, res, detail(req, db, item, feed.current)) : next();
  });
  app.get('/robots.txt', (_req, res) => res.type('text').send(robots(config.baseUrl)));
  app.get('/sitemap.xml', (_req, res) => {
    const paths = ['/', '/about', ...sessions.map(route), ...modules.map(route)];
    for (const items of [sessions, modules]) {
      const pages = Math.max(1, Math.ceil(items.length / pageSize));
      for (let n = 1; n <= pages; n++) paths.push(catalogPath(items === modules, n));
    }
    const urls = paths.flatMap((path) => ['en', 'ka'].map((lang) => publicUrl(path, lang)));
    res.type('application/xml').send(sitemap(urls));
  });
}
