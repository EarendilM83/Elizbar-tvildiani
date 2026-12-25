import { icons } from 'lucide';
import { publicMetadata } from './seo.js';
import { escapeHtml } from './email.js';
import { isAdmin, safeNext } from './auth.js';
import { preply } from './preply.js';
import { translator, browserTexts } from './content/texts.js';
import { media, itemImage } from './content/media.js';
import { setting } from './content/settings.js';

export const esc = (value) => escapeHtml(value ?? '');
export { translator };
// An uploaded picture replaces the drawing that came with the site.
export const cover = (item, lang) => itemImage(item, lang) || `/media/${item.art}.webp`;
// Keep the original URL as the fallback and for high-density large displays.
const artWidths = new Map([
  ['mind', 1402], ['v2/mind/poster', 1402], ['v2/athena/start', 1280], ['v2/athena/poster', 1280],
  ['communication-and-conflict', 1672], ['self-awareness', 1672],
]);
export function artSources(art, sizes) {
  const width = artWidths.get(art);
  if (!width) return '';
  const small = '/media/responsive/' + art.replaceAll('/', '-');
  return `srcset="${small}-720.webp 720w, ${small}-1080.webp 1080w, /media/${art}.webp ${width}w" sizes="${sizes}"`;
}
export const money = (cents) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
export function dateLabel(item, lang) {
  return (
    new Date(item.startsAt).toLocaleString(lang === 'ka' ? 'ka-GE' : 'en-US', {
      timeZone: 'Asia/Tbilisi',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }) + ' GMT+4'
  );
}
export function icon(name, size = 20) {
  const key = name
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  const parts = icons[key] || icons.Circle;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${parts
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([k, v]) => `${k}="${v}"`)
          .join(' ')}/>`
    )
    .join('')}</svg>`;
}

function brandLink(lang, isHome) {
  const t = translator(lang);
  const logo = media('logo', lang);
  const name = isHome ? t('Elizbar Tvildiani', 'Elizbar Tvildiani') : t('Elizbar', 'Elizbar');
  const mark = isHome && !logo.custom
    ? '<span class="doorway" aria-hidden="true"></span>'
    : `<img src="${esc(logo.src)}" alt="" width="38" height="38">`;
  return `<a class="brand" href="/"${/[ა-ჰ]/.test(name) ? '' : ' lang="en"'}>${mark}${name}</a>`;
}
function menu(req, isHome) {
  const t = translator(req.lang);
  return [
    ['/', t('Home', 'მთავარი')],
    ['/webinars', t('Webinars', 'ვებინარები')],
    ['/modules', t('Modules', 'მოდულები')],
    ['/about', t('About me', 'ჩემ შესახებ')],
    [isHome ? '#reviews' : '/#reviews', t('Reviews', 'შეფასებები')],
  ]
    .map(
      ([path, text]) =>
        `<a href="${path}"${(path === '/' ? isHome : req.path === path || req.path.startsWith(path + '/')) ? ' aria-current="page"' : ''}>${text}</a>`
    )
    .join('');
}
function header(req, isHome, themed) {
  const t = translator(req.lang);
  const target = req.query.next ? '?next=' + encodeURIComponent(safeNext(req.query.next)) : '';
  const langUrl = (lang) => {
    const search = new URLSearchParams(req.originalUrl.split('?')[1]);
    search.set('lang', lang);
    return esc(req.path + '?' + search);
  };
  const languageLinks = `<a lang="en" href="${langUrl('en')}"${req.lang === 'en' ? ' aria-current="true"' : ''}>English</a>
    <a lang="ka" href="${langUrl('ka')}"${req.lang === 'ka' ? ' aria-current="true"' : ''}>ქართული</a>`;
  const themeToggle = themed ? `<button class="theme-toggle" type="button" aria-label="${t('Night mode', 'ღამის რეჟიმი')}" aria-pressed="false"
    data-day="${t('Switch to day mode', 'დღის რეჟიმზე გადართვა')}" data-night="${t('Switch to night mode', 'ღამის რეჟიმზე გადართვა')}">
    ${icon('moon')}${icon('sun')}</button>` : '';
  const actions = req.user
    ? `<details class="site-pop">
    <summary class="user-toggle"><b>${esc((req.user.name || req.user.email).trim().slice(0, 1).toUpperCase())}</b><span>${t('My account', 'ჩემი ანგარიში')}</span> ${icon('chevron-down', 16)}</summary>
    <div><a href="/account">${t('My webinars', 'ჩემი ვებინარები')}</a><a href="/account/history">${t('Purchase history', 'შესყიდვები')}</a>
    <a href="/account/profile">${t('Profile', 'პროფილი')}</a>${isAdmin(req.user) ? '<a href="/admin">' + t('Back office', 'მართვის პანელი') + '</a>' : ''}
    <button type="button" data-signout>${t('Sign out', 'გასვლა')}</button></div></details>`
    : `<a class="nav-login" href="/signin${target}">${t('Sign in', 'შესვლა')}</a><a class="btn btn-primary nav-signup" href="/signup${target}">${t('Sign up', 'რეგისტრაცია')}</a>`;
  return `<header class="site-head"><div class="container mast">${brandLink(req.lang, isHome)}
    ${themeToggle}<button class="mobile-toggle" type="button" aria-controls="main-nav" aria-expanded="false" aria-label="${t('Menu', 'მენიუ')}">${icon('menu', 24)}${icon('x', 24)}</button>
    <div class="site-menu" id="main-nav">
    <nav class="site-nav" aria-label="${t('Navigation', 'მენიუ')}">${menu(req, isHome)}</nav>
    <div class="site-actions"><details class="site-pop language">
    <summary aria-label="${t('Language', 'ენა')}">${icon('globe', 17)} ${req.lang.toUpperCase()} ${icon('chevron-down', 14)}</summary>
    <div>${languageLinks}</div></details>
    <div class="language mobile-language"><span>${icon('globe', 18)} ${t('Language', 'ენა')}</span><div>${languageLinks}</div></div>
    ${actions}</div></div></div></header>`;
}
function footer(req, isHome) {
  const t = translator(req.lang);
  const links = [
    ['Preply', setting('social').preply ? preply : ''],
    ['YouTube', setting('social').youtube],
    ['LinkedIn', setting('social').linkedin],
    ['TikTok', setting('social').tiktok],
    ['Instagram', setting('social').instagram],
    ['Facebook', setting('social').facebook],
  ];
  return `<footer class="site-foot"><div class="container"><div class="foot-links">${brandLink(req.lang, isHome)}<nav>${menu(req, isHome)}</nav></div>
    <div class="foot-sub">
    <span class="foot-copyright">© ${new Date().getFullYear()} ${t('Elizbar Tvildiani', 'Elizbar Tvildiani')}</span>
    <nav class="foot-legal" aria-label="${t('Legal', 'სამართლებრივი ინფორმაცია')}">
      <a href="/terms">${t('Terms &amp; Conditions', 'წესები და პირობები')}</a>
      <a href="/privacy">${t('Privacy Policy', 'კონფიდენციალურობის პოლიტიკა')}</a>
    </nav>
    <nav class="foot-social" aria-label="${t('Social media', 'სოციალური ქსელები')}">${links
      .filter(([, url]) => url?.startsWith('https://'))
      .map(
        ([name, url]) =>
          `<a href="${esc(url)}" target="_blank" rel="noopener">${name} ${icon('arrow-up-right', 14)}</a>`
      )
      .join('')}</nav>
    <a class="foot-top" href="#top" aria-label="${t('Back to top', 'დასაწყისში დაბრუნება')}">${icon('arrow-up', 20)}</a>
    </div></div></footer>`;
}

// The two welcome posters are flattened on white. Key out the paper, tint the
// blue disc and retain the bright doorway, cutout sky and small silhouettes.
// The animated scene has separate layers and needs no filter.
const welcomePalette = `<svg aria-hidden="true" class="welcome-palette" width="0" height="0">
  <filter id="night-paper" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feColorMatrix values="1 -.96 .96 0 0  0 .075 .925 0 0  .14 0 .86 0 0  -5 -5 -5 14.76 0" result="moon"/>
    <feFlood x="56.5%" y="40.5%" width="6%" height="13%" flood-color="#f4ffff" result="door"/>
    <feColorMatrix in="SourceGraphic" x="22%" y="24%" width="34%" height="11%"
      values="1 0 0 0 0  0 .98 .02 0 0  .37 0 .63 0 0  -5 -5 -5 14.76 0" result="sky"/>
    <feColorMatrix in="SourceGraphic" x="13%" y="4%" width="14%" height="15%"
      values="-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  -5 -5 -5 14.76 0" result="birds"/>
    <feMerge><feMergeNode in="door"/><feMergeNode in="moon"/><feMergeNode in="sky"/><feMergeNode in="birds"/></feMerge>
  </filter>
</svg>`;

export function layout(
  req,
  { title, body, description, css, script, structured, breadcrumbs, image,
    index = false, canonicalPath }
) {
  const t = translator(req.lang);
  const styles = [css].flat().filter(Boolean);
  const isHome = styles.includes('home-v2');
  const themed = styles.includes('learn');
  if (themed) styles.push('theme');
  const font = req.lang === 'ka'
    ? '/fonts/noto-sans-georgian/noto-sans-georgian-georgian-wght-normal.woff2'
    : isHome
      ? '/media/fonts/v2/onest-latin-wght-normal.woff2'
      : '/fonts/dm-sans/dm-sans-latin-wght-normal.woff2';
  const full = title + ' · ' + t('Elizbar Tvildiani', 'Elizbar Tvildiani');
  const edited = browserTexts(req.lang);
  image ||= media('share', req.lang).src;
  const desc =
    description ||
    t(
      'Live psychology webinars and modules with Elizbar Tvildiani.',
      'ფსიქოლოგიის ონლაინ ვებინარები და მოდულები ელიზბარ ტვილდიანთან ერთად.'
    );
  return `<!doctype html><html lang="${req.lang}" id="top"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(full)}</title><meta name="description" content="${esc(desc)}"><link rel="icon" href="${esc(media('logo', req.lang).src)}">
    ${index
      ? publicMetadata({ path: canonicalPath, lang: req.lang, title: full, description: desc, image, structured, breadcrumbs })
      : '<meta name="robots" content="noindex,' + (canonicalPath ? 'follow' : 'nofollow') + '">'}
    <link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin>
    ${themed ? '<script src="/theme.js"></script>' : ''}
    <link rel="stylesheet" href="/site.css">${styles.map((name) => `<link rel="stylesheet" href="/${name}.css">`).join('')}
    ${Object.keys(edited).length ? `<script type="application/json" id="site-text">${JSON.stringify(edited).replaceAll('<', '\\u003c')}</script>` : ''}
    <script src="/site.js" defer></script>${[script].flat().filter(Boolean).map((name) => `<script defer src="/${name}.js"></script>`).join('')}</head>
    <body><a href="#main" class="skip">${t('Skip to content', 'შინაარსზე გადასვლა')}</a>${header(req, isHome, themed)}${isHome ? welcomePalette : ''}<main id="main">${body}</main>${footer(req, isHome)}</body></html>`;
}
