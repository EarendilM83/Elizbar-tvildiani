import { eventArt } from './event-badges.js';
import { byId } from './catalog.js';
import { artSources, esc, icon, translator } from './ui.js';
import { getOrders } from './orders.js';
import { media } from './content/media.js';
import { setting } from './content/settings.js';

const mindSize = '(max-width: 740px) min(88vw, 420px), min(49vw, 720px)';
const portalSize = '(max-width: 740px) min(100vw, 78.75vw + 48.3px, 427px), 820px';

function symbol(name) {
  return `<picture aria-hidden="true"><source media="(max-width: 740px)" srcset="/media/v2/${name}-mobile.svg">
    <img src="/media/v2/${name}.svg" alt=""></picture>`;
}

function schedule(item, lang) {
  const when = new Date(item.startsAt);
  const timeZone = 'Asia/Tbilisi';
  const day = when.toLocaleDateString(lang === 'ka' ? 'ka-GE' : 'en-GB', {
    timeZone, day: 'numeric', month: 'short', year: 'numeric',
  });
  const hour = when.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
  return { day, hour };
}

export function homeSections(req, db, upcoming, highlights) {
  const { lang } = req;
  const t = translator(lang);
  const owned = new Set();
  const pending = new Set();
  for (const order of req.user ? getOrders(db, req.user.id) : []) {
    if (order.status === 'paid') order.sessionIds.forEach((id) => owned.add(id));
    if (order.status === 'awaiting_confirmation') order.sessionIds.forEach((id) => pending.add(id));
  }
  const open = new Set(upcoming.map((s) => s.id));

  function action(item, hero = false) {
    const series = item.sessionIds;
    const ids = series || [item.id];
    const available = ids.filter((id) => open.has(id) && !owned.has(id) && !pending.has(id));
    let href, label, glyph;
    if (available.length) {
      href = '/checkout?ids=' + available.join(',');
      label = series ? t('Buy module', 'მოდულის ყიდვა') : t('Join webinar', 'ვებინარზე ჩაწერა');
      glyph = hero ? symbol('ticket') : icon('ticket', 19);
    } else if (ids.some((id) => pending.has(id))) {
      href = '/account/history';
      label = t('View order', 'შეკვეთა');
      glyph = icon('clock');
    } else if (ids.some((id) => owned.has(id))) {
      href = '/account/' + (series ? 'modules/' : 'webinars/') + item.id;
      label = t('Open', 'გახსნა');
      glyph = icon('video');
    } else {
      return '';
    }
    return `<a class="btn btn-primary" href="${href}" aria-label="${label} · ${esc(item.title[lang])}">${glyph}${label}</a>`;
  }

  // An uploaded picture replaces the animated scene, which is drawn for the original artwork.
  function picture(slot) {
    const { src, custom } = media(slot, lang);
    return custom && `<div class="stage-art stage-photo"><img src="${esc(src)}" alt="" draggable="false"></div>`;
  }

  const welcome = t('Psychology for everyday life', 'ფსიქოლოგია ყოველდღიურ ცხოვრებაში');
  const slides = [{
    label: welcome,
    content: `${picture('home-welcome') || `<div class="stage-art sculpture"><picture class="mind-poster">
      <source media="(prefers-reduced-motion: no-preference)" ${artSources('v2/mind/poster', mindSize)}>
      <img src="/media/mind.webp" ${artSources('mind', mindSize)} alt="" width="1402" height="1122" fetchpriority="high" draggable="false">
    </picture></div>`}
      <div class="container stage-inner"><div class="stage-copy">
        <div class="stage-label">${symbol('radio')}${t('Live webinars with Elizbar', 'პირდაპირი ვებინარები ელიზბართან')}</div>
        <h1>${t('Psychology for <span>everyday life.</span>', 'ფსიქოლოგია <span>ყოველდღიურ ცხოვრებაში</span>')}</h1>
        <p>${t('Explore communication, conflict, and the patterns that shape how we think and relate to others.', 'გაეცანი კომუნიკაციას, კონფლიქტებს და იმ ჩვევებს, რომლებიც ჩვენს აზროვნებასა და ურთიერთობებზე მოქმედებს.')}</p>
        <div class="stage-actions"><a class="btn btn-primary" href="/webinars">${t('Explore webinars', 'ვებინარები')} ${icon('arrow-up-right', 21)}</a>
        <button type="button" class="meet-trigger" data-meet><span>${icon('play', 17)}</span>${t('Meet Elizbar', 'გაიცანი ელიზბარი')}</button></div>
      </div></div>`,
  }];
  const original = 'psychology-of-decisions';
  const item = upcoming.find((session) => session.id === setting('featured').id);
  if (item) {
    const { day, hour } = schedule(item, lang);
    // The headline was written for one webinar. Any other choice shows its own title.
    const own = item.id === original;
    const title = own ? t('What do I<br>really want?', 'რა მინდა<br>სინამდვილეში?') : esc(item.title[lang]);
    const description = !own ? item.description[lang] : t(
      'Bring a choice you keep revisiting. In The Psychology of Decisions, we’ll work through the trade-offs together.',
      'გაიხსენე არჩევანი, რომელსაც ხშირად უბრუნდები. ვებინარზე „გადაწყვეტილების ფსიქოლოგია“ ერთად ავწონით ვარიანტებს.'
    );
    const format = upcoming[0] === item
      ? t('Next live masterclass', 'მომდევნო მასტერკლასი')
      : t('Live masterclass', 'მასტერკლასი');
    slides.push({
      label: item.title[lang],
      content: `${picture('home-featured') || `<div class="stage-art portal" aria-hidden="true"><picture>
          <source media="(prefers-reduced-motion: no-preference)" ${artSources('v2/athena/start', portalSize)}>
          <img class="portal-poster" src="/media/v2/athena/poster.webp" ${artSources('v2/athena/poster', portalSize)} fetchpriority="low" alt="" width="1280" height="1024" draggable="false">
        </picture></div>`}
        <div class="container stage-inner"><div class="stage-copy">
          <div class="stage-label">${symbol('radio')}${format}<small>${symbol('indicator')}${item.durationMin} ${t('min', 'წთ')}</small></div>
          <h2>${title}</h2>
          <p>${esc(description)}</p>
          <div class="stage-meta">
            <time datetime="${item.startsAt}">${symbol('calendar')}${day}</time>
            <span>${symbol('clock')}${hour} ${t('Tbilisi', 'თბილისი')}</span>
            <span><img src="/media/v2/globe.svg" alt="">${t('English', 'ინგლისური')}</span>
          </div>
          <div class="stage-actions">${action(item, true)}
            <a class="btn btn-outline" href="/webinars/${item.id}">${t('View details', 'დეტალები')}</a>
          </div>
        </div></div>`,
    });
  }
  const hero = `<section class="stage" aria-label="${t('Featured webinars', 'რჩეული ვებინარები')}"
      aria-roledescription="${t('carousel', 'კარუსელი')}" tabindex="0">
    <div class="stage-slides" aria-live="polite" aria-atomic="false">
      ${slides.map(({ label, content }, i) => `<div class="stage-slide" role="group" id="feature-${i}"
        aria-label="${i + 1} / ${slides.length} · ${esc(label)}" ${i ? 'inert aria-hidden="true"' : ''}>${content}</div>`).join('')}
    </div>
    ${slides.length > 1 ? `<div class="container stage-picker" hidden
      data-pause="${t('Pause slideshow', 'სლაიდების შეჩერება')}" data-play="${t('Resume slideshow', 'სლაიდების გაგრძელება')}">
      ${slides.map(({ label }, i) => `<button type="button" aria-label="${esc(label)}" aria-controls="feature-${i}" aria-pressed="${i === 0}">
        <span class="stage-dot" aria-hidden="true"><span></span></span></button>`).join('')}
    </div>` : ''}
  </section>`;

  function card(item) {
    const series = item.sessionIds;
    const details = (series ? '/modules/' : '/webinars/') + item.id;
    const moduleLink = series
      ? `<a href="${details}" class="forward">${t('View details', 'დეტალები')} ${icon('chevron-right', 17)}</a>`
      : '';
    const actions = action(item) + moduleLink;
    const duration = series ? series.length + t(' weeks', ' კვირა') : item.durationMin + t(' min', ' წთ');
    const next = series ? byId(series.find((id) => open.has(id))) : open.has(item.id) && item;
    return `<article class="program">
      ${eventArt(item, lang, highlights)}
      <div class="program-info">
        <div class="program-date">${icon('calendar-days', 17)}${next ? schedule(next, lang).day : t('Recap', 'შეჯამება')}<i></i>${duration}</div>
        <h3><a href="${details}">${esc(item.title[lang])}</a></h3>
        <p>${esc(item.description[lang])}</p>
        ${actions ? `<div class="program-actions">${actions}</div>` : ''}
      </div>
    </article>`;
  }

  return {
    hero,
    listing: (items) => `<div class="tile-grid${items[0]?.sessionIds ? ' series-grid' : ''}">${items.map(card).join('')}</div>`,
  };
}
