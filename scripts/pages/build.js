import { once } from 'node:events';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse, serialize } from 'parse5';

// Render anonymous requests against an empty database, never the running site.
const site = new URL(process.env.PAGES_URL || 'https://earendilm83.github.io/Elizbar-tvildiani/');
const root = site.pathname.replace(/\/?$/, '/');
const out = 'dist';
const origin = 'https://render.invalid';
Object.assign(process.env, {
  STATIC_EXPORT: '1', NODE_ENV: 'development', BASE_URL: origin,
  PREPLY_SYNC: 'false', DATABASE_PATH: ':memory:',
});
const { createApp } = await import('../../server/index.js');
const { openDb } = await import('../../server/db.js');
const { sessions, modules } = await import('../../server/catalog.js');
const { translator } = await import('../../server/ui.js');
const { robots, sitemap } = await import('../../server/seo.js');
const { checkoutPage } = await import('./checkout.js');

const routes = new Set([
  '/', '/webinars', '/modules', '/about', '/terms', '/privacy', '/signin', '/signup', '/forgot', '/checkout',
  ...sessions.map(s => '/webinars/' + s.id),
  ...modules.map(m => '/modules/' + m.id),
]);
const files = new Set(['media/fonts/v2/geist-OFL.txt', 'media/fonts/v2/onest-OFL.txt']);
const pages = new Set();
const indexed = new Set();

function pagePath(url, lang) {
  const { pathname, searchParams } = url;
  let path = pathname === '/' ? '' : pathname.slice(1) + '/';
  if (pathname === '/webinars' || pathname === '/modules') {
    const group = searchParams.get('group');
    const page = Number(searchParams.get('page'));
    if (group) path += 'group/' + group + '/';
    if (page > 1) path += 'page/' + page + '/';
  }
  return (lang === 'ka' ? 'ka/' : '') + path;
}

// Convert filters and pagination to physical directories. Checkout selections
// stay in the URL because the browser handles them without a server.
function link(href, lang) {
  if (!href.startsWith('/') && !href.startsWith(origin)) return href;
  const url = new URL(href, origin);
  const path = url.pathname;
  if (path.startsWith('/media/') || path.startsWith('/fonts/') || path === '/symbol.svg' || /\.(css|js)$/.test(path)) {
    files.add(path.slice(1));
    return root + path.slice(1);
  }
  if (path !== '/' && !routes.has(path)) throw Error('Unexpected public route ' + path);
  if (path === '/webinars' || path === '/modules') {
    const options = new URLSearchParams(url.searchParams);
    options.delete('lang');
    if (options.get('page') === '1') options.delete('page');
    if (options.size) routes.add(path + '?' + options);
  }
  // Absolute URLs from the renderer are already localized. English canonical,
  // x-default and structured links have no lang query, even on Georgian pages.
  const locale = url.searchParams.get('lang') || (href.startsWith(origin) ? 'en' : lang);
  url.searchParams.delete('lang');
  const query = path === '/checkout' ? url.search : '';
  return root + pagePath(url, locale) + query + url.hash;
}

function render(html, lang) {
  const t = translator(lang);
  const doc = parse(html);
  function visit(node, form = false) {
    if (!node.tagName) return true;
    const attr = key => node.attrs.find(a => a.name === key)?.value;
    const set = (key, value) => {
      node.attrs = node.attrs.filter(a => a.name !== key);
      if (value != null) node.attrs.push({ name: key, value });
    };
    const text = value => { node.childNodes = [{ nodeName: '#text', parentNode: node, value }]; };
    const tag = node.tagName;
    const hasClass = c => attr('class')?.split(/\s+/).includes(c);
    if (tag === 'html') set('data-site-root', root);
    if (tag === 'script' && attr('src') === '/auth.js') return false;
    if (hasClass('auth-result') || (tag === 'noscript' && node.parentNode.attrs?.some(a => a.value === 'auth-box'))) return false;
    if (attr('id') === 'reviews') set('data-version', null);
    if (hasClass('auth-caption')) text(t(
      'Account access is unavailable in this preview. You can still explore webinars and modules.',
      'ამ ვერსიაში ანგარიშით სარგებლობა მიუწვდომელია. შეგიძლია დაათვალიერო ვებინარები და მოდულები.'
    ));
    if (tag === 'form') {
      form = true;
      set('data-news', null);
      set('aria-disabled', 'true');
    }
    if (form && ['input', 'button'].includes(tag)) {
      set('disabled', '');
      set('name', null);
    }
    if (form && attr('role') === 'status') text(t(
      'Subscriptions are unavailable in this preview.', 'ამ ვერსიაში გამოწერა მიუწვდომელია.'
    ));

    for (const key of ['srcset', 'imagesrcset']) {
      const value = attr(key);
      if (value) set(key, value.replace(/(^|,\s*)(\/media\/[^\s,]+)/g, (_, prefix, src) => prefix + link(src, lang)));
    }
    for (const key of ['href', 'src']) {
      const value = attr(key);
      if (!value) continue;
      const next = link(value, lang);
      set(key, value.startsWith(origin) ? site.origin + next : next);
    }
    if (attr('content')?.startsWith(origin)) set('content', site.origin + link(attr('content'), lang));
    if (attr('type') === 'application/ld+json') {
      const data = JSON.parse(node.childNodes[0].value, (_, value) =>
        typeof value === 'string' && value.startsWith(origin) ? site.origin + link(value, lang) : value);
      text(JSON.stringify(data).replaceAll('<', '\\u003c'));
    }
    if (attr('rel') === 'canonical') indexed.add(attr('href'));
    node.childNodes = node.childNodes.filter(child => visit(child, form));
    return true;
  }
  visit(doc.childNodes.find(n => n.tagName === 'html'));
  return serialize(doc);
}

async function savePage(path, html) {
  const file = join(out, path, 'index.html');
  if (pages.has(file)) return;
  pages.add(file);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

async function assets() {
  // The motion scripts and alternate illustrations load on first interaction.
  await cp('node_modules/gsap/dist/gsap.min.js', join(out, 'gsap.js'));
  await cp('public/card-waves.js', join(out, 'card-waves.js'));
  await cp('public/card-color.js', join(out, 'card-color.js'));
  await cp('public/media/hover', join(out, 'media/hover'), { recursive: true });
  for (const scene of ['athena', 'mind']) {
    const dir = 'media/v2/' + scene;
    await cp('public/' + dir, join(out, dir), { recursive: true });
  }
  for (const file of files) {
    const dest = join(out, file);
    await mkdir(dirname(dest), { recursive: true });
    if (file.endsWith('.css')) {
      const css = await readFile('public/' + file, 'utf8');
      const scoped = css.replace(/url\(\/([^)]+)\)/g, (_, path) => {
        files.add(path);
        return 'url(' + root + path + ')';
      });
      await writeFile(dest, scoped);
    } else if (file.startsWith('fonts/')) {
      const [, font, name] = file.split('/');
      const dir = 'node_modules/@fontsource-variable/' + font;
      await cp(join(dir, 'files', name), dest);
      await cp(join(dir, 'LICENSE'), join(dirname(dest), 'LICENSE'));
    } else {
      await cp(file === 'selection.js' ? 'scripts/pages/' + file : 'public/' + file, dest);
    }
  }
}

await rm(out, { recursive: true, force: true });
const db = openDb(':memory:');
const server = createApp({ db }).listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const local = 'http://127.0.0.1:' + server.address().port;
  // The Set grows when the catalog renders links to additional pages.
  for (const route of routes) {
    for (const lang of ['en', 'ka']) {
      const url = new URL(route, local);
      url.searchParams.set('lang', lang);
      let html;
      if (route === '/checkout') html = checkoutPage(lang);
      else {
        const response = await fetch(url, { redirect: 'error' });
        if (!response.ok) throw Error(route + ' returned ' + response.status);
        html = await response.text();
      }
      const rendered = render(html, lang);
      await savePage(pagePath(url, lang), rendered);
      if (route === '/') await savePage((lang === 'ka' ? 'ka/' : '') + 'v2/', rendered);
      if (route === '/webinars') await savePage((lang === 'ka' ? 'ka/' : '') + 'services/', rendered);
    }
  }
  await assets();
  await writeFile(join(out, 'sitemap.xml'), sitemap(indexed));
  await writeFile(join(out, 'robots.txt'), robots(site.origin + root.slice(0, -1)));
  await writeFile(join(out, '.nojekyll'), '');
  console.log('Built ' + pages.size + ' public pages under ' + root);
} finally {
  server.close();
  db.close();
}
