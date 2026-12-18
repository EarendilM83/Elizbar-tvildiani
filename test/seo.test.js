import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse } from 'parse5';

const base = 'https://example.test';
Object.assign(process.env, {
  NODE_ENV: 'test', BASE_URL: base, STATIC_EXPORT: '1', PREPLY_SYNC: 'false', DATABASE_PATH: ':memory:',
});
const { createApp } = await import('../server/index.js');
const { openDb } = await import('../server/db.js');
const { sessions, modules } = await import('../server/catalog.js');
const { money } = await import('../server/ui.js');
delete process.env.STATIC_EXPORT; // skip .env during import, then use the live renderer

function head(html) {
  const root = parse(html).childNodes.find((node) => node.tagName === 'html');
  const children = root.childNodes.find((node) => node.tagName === 'head').childNodes;
  const attrs = (node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
  const data = { lang: attrs(root).lang, alternate: {}, meta: {}, json: [] };
  for (const node of children.filter((node) => node.tagName)) {
    const attr = attrs(node);
    if (node.tagName === 'title') data.title = node.childNodes[0]?.value;
    if (node.tagName === 'meta') data.meta[attr.name || attr.property] = attr.content;
    if (attr.rel === 'canonical') {
      assert(!data.canonical, 'duplicate canonical');
      data.canonical = attr.href;
    }
    if (attr.hreflang) data.alternate[attr.hreflang] = attr.href;
    if (attr.type === 'application/ld+json') data.json.push(JSON.parse(node.childNodes[0].value));
  }
  return data;
}

function locations(xml) {
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.doesNotMatch(xml, /&(?!amp;)/);
  const urls = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => url.replaceAll('&amp;', '&'));
  assert.equal(new Set(urls).size, urls.length);
  assert.equal(urls.length, 2 * (2 + sessions.length + modules.length + Math.ceil(sessions.length / 6) + Math.ceil(modules.length / 6)));
  return urls;
}

function checkPage(data, canonical, lang, en, ka) {
  const { title, meta, json } = data;
  assert.equal(data.lang, lang);
  assert.equal(data.canonical, canonical);
  assert.deepEqual(data.alternate, { en, ka, 'x-default': en });
  assert(!meta.robots);
  assert(title && meta.description);
  if (lang === 'ka') {
    assert.match(title, /[ა-ჰ]/);
    assert.match(meta.description, /[ა-ჰ]/);
  }
  assert.equal(meta['og:url'], canonical);
  assert.equal(meta['og:locale'], lang === 'ka' ? 'ka_GE' : 'en_US');
  assert.equal(meta['twitter:card'], 'summary_large_image');
  for (const prefix of ['og:', 'twitter:']) {
    assert.equal(meta[prefix + 'title'], title);
    assert.equal(meta[prefix + 'description'], meta.description);
    assert.equal(meta[prefix + 'image'], meta['og:image']);
    assert(meta[prefix + 'image:alt']);
  }
  assert.equal(json[0].url, canonical);
  assert(json.every((schema) => schema['@context'] === 'https://schema.org'));
  const type = json[0]['@type'];
  if (type === 'ProfilePage') assert.equal(json[0].mainEntity['@type'], 'Person');
  if (type === 'CollectionPage') assert(json[0].mainEntity.itemListElement.length);
  if (type === 'Course' || type === 'EducationEvent') {
    assert.equal(json[1]['@type'], 'BreadcrumbList');
    assert.equal(json[1].itemListElement.at(-1).item, canonical);
    const event = type === 'Course' ? json[0].hasCourseInstance : json[0];
    assert(Date.parse(event.endDate) > Date.parse(event.startDate));
    assert.equal(event.location.url, canonical);
    assert.equal(event.eventAttendanceMode, 'https://schema.org/OnlineEventAttendanceMode');
  }
}

// Check all output, including JSON-LD, social metadata and client-side attributes.
function checkNoPrice(html, route) {
  assert.doesNotMatch(html, /(?:\$|&#36;|\bUSD)\s*\d|\d\s*USD\b|data-(?:cents|price)=|product:price:/i, route);
  assert.doesNotMatch(html, /"(?:offers|price|priceCurrency|priceCents)"\s*:/i, route);
}

function checkCheckoutPrices(html) {
  for (const item of sessions) {
    assert(html.includes(`data-cents="${item.priceCents}" value="${item.id}"`), item.id);
    assert(html.includes(`<strong>${money(item.priceCents)}</strong>`), item.id);
  }
}

function checkNoindex(data) {
  assert.match(data.meta.robots, /\bnoindex\b/);
  assert.equal(data.canonical, undefined);
  assert.deepEqual(data.json, []);
  assert.deepEqual(data.alternate, {});
}

async function live(t) {
  const db = openDb(':memory:');
  const server = createApp({ db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); db.close(); });
  return (path, headers) => fetch('http://127.0.0.1:' + server.address().port + path, { headers, redirect: 'manual' });
}

test('live discovery returns only self-canonical public pages with reciprocal language links', async (t) => {
  const get = await live(t);
  assert.match(await (await get('/robots.txt')).text(), /Sitemap: https:\/\/example\.test\/sitemap\.xml/);
  const urls = locations(await (await get('/sitemap.xml')).text());
  assert(urls.includes(base + '/webinars?page=2&lang=ka'));
  const types = new Set();
  for (const url of urls) {
    const u = new URL(url);
    const res = await get(u.pathname + u.search);
    assert.equal(res.status, 200);
    const lang = u.searchParams.get('lang') || 'en';
    assert.equal(res.headers.get('content-language'), lang);
    assert(!res.headers.get('x-robots-tag'));
    u.searchParams.delete('lang');
    const en = u.href;
    u.searchParams.set('lang', 'ka');
    const html = await res.text();
    checkNoPrice(html, url);
    const data = head(html);
    checkPage(data, url, lang, en, u.href);
    assert(urls.includes(en) && urls.includes(u.href));
    types.add(data.json[0]['@type']);
    assert.equal((await get(new URL(data.meta['og:image']).pathname)).status, 200);
  }
  assert.deepEqual(types, new Set(['WebSite', 'ProfilePage', 'CollectionPage', 'Course', 'EducationEvent']));
});

test('public purchase links preserve the selected sessions and reveal prices only at checkout', async (t) => {
  const get = await live(t);
  const group = modules[0];
  const ids = group.sessionIds.join(',');
  for (const lang of ['en', 'ka']) {
    const page = async (path) => {
      const response = await get(path, { cookie: 'lang=' + lang });
      assert.equal(response.status, 200, path);
      const html = await response.text();
      checkNoPrice(html, path);
      return html;
    };
    const ka = lang === 'ka';
    await page('/v2?slide=webinar');
    await page('/webinars?group=single');
    assert((await page('/webinars')).includes(ka ? 'ვებინარის ნახვა' : 'View webinar'));
    assert((await page('/modules')).includes(ka ? 'მოდულის ნახვა' : 'View module'));
    const join = ka ? 'ჩაწერა' : 'Join';
    for (const path of ['/modules/' + group.id, '/webinars/' + group.sessionIds[0]]) {
      const html = await page(path);
      assert(html.includes(`<strong>${join}</strong>`));
      assert(html.includes(`href="/checkout?ids=${ids}"`));
      for (const id of group.sessionIds) assert(html.includes(`href="/checkout?ids=${id}">${join} `));
    }
    const checkout = await (await get('/checkout?ids=' + ids + '&lang=' + lang)).text();
    checkCheckoutPrices(checkout);
    assert(checkout.includes(`data-total>${money(group.priceCents)}</strong>`));
  }
});

test('aliases, tracking parameters, cookie preferences and pagination resolve to the displayed content', async (t) => {
  const get = await live(t);
  for (const [path, expected] of [
    ['/v2?slide=webinar&source=x', '/'],
    ['/v2?lang=ka&slide=webinar', '/?lang=ka'],
    ['/about/?group=x&page=7&lang=ka', '/about?lang=ka'],
    ['/webinars?group=unknown&page=1&utm_campaign=x', '/webinars'],
    ['/webinars?page=9999', '/webinars?page=' + Math.ceil(sessions.length / 6)],
    ['/modules?page=4&group=single', '/modules'],
    ['/webinars/' + sessions[0].id + '?page=8&token=private', '/webinars/' + sessions[0].id],
  ]) assert.equal(head(await (await get(path)).text()).canonical, base + expected);
  const preferred = await get('/about', { cookie: 'lang=ka' });
  assert.match(preferred.headers.get('vary'), /Cookie/);
  assert.equal(head(await preferred.text()).canonical, base + '/about?lang=ka');
  const redirect = await get('/services?lang=ka');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/webinars?lang=ka');
});

test('private pages, redirects, APIs, drafts, error pages and filtered catalogs stay out of search', async (t) => {
  const get = await live(t);
  for (const path of ['/admin', '/account', '/api/reviews', '/api/auth/me', '/success', '/checkout',
    '/checkout?ids=' + sessions[0].id, '/signin', '/signup', '/forgot', '/reset?token=test',
    '/unsubscribe', '/privacy', '/terms', '/webinars/nonexistent', '/unknown']) {
    const res = await get(path);
    assert.match(res.headers.get('x-robots-tag'), /noindex/, path);
    if ([200, 404].includes(res.status) && res.headers.get('content-type').startsWith('text/html'))
      checkNoindex(head(await res.text()));
  }
  assert.equal(head(await (await get('/webinars?group=single')).text()).meta.robots, 'noindex,follow');
});

test('Pages builds a complete bilingual sitemap with correct paths on a case-sensitive subdirectory', (t) => {
  // Keep the build isolated from the developer’s dist directory, including during parallel test runs.
  const cwd = mkdtempSync(join(tmpdir(), 'elizbar-pages-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const dir of ['scripts', 'public', 'node_modules']) symlinkSync(resolve(dir), join(cwd, dir), 'junction');
  const site = base + '/My-Project/';
  execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/pages/build.js'],
    { cwd, env: { ...process.env, PAGES_URL: site.slice(0, -1) } });
  const out = join(cwd, 'dist');
  const files = new Set(readdirSync(out, { recursive: true }).map((file) => file.replaceAll('\\', '/')));
  const read = (file) => readFileSync(join(out, file), 'utf8');
  for (const prefix of ['', 'ka/']) {
    const home = read(prefix + 'index.html');
    assert.match(home, /class="stage-slide"/);
    assert.match(home, /data-cover-motion="communication-and-conflict"/);
    assert.equal(read(prefix + 'v2/index.html'), home);
  }
  const urls = locations(read('sitemap.xml'));
  assert(read('robots.txt').includes('Sitemap: ' + site + 'sitemap.xml'));
  const seen = new Set();
  for (const file of files) {
    if (!file.endsWith('index.html')) continue;
    const html = read(file);
    assert.doesNotMatch(html, /render\.invalid|localhost:/);
    const data = head(html);
    const lang = file.startsWith('ka/') ? 'ka' : 'en';
    const path = file.replace(/^ka\//, '').replace(/index\.html$/, '');
    if (path === 'checkout/') checkCheckoutPrices(html);
    else checkNoPrice(html, file);
    if (/^(signin|signup|forgot|checkout|terms|privacy)\//.test(path) || path.startsWith('webinars/group/')) {
      checkNoindex(data);
      continue;
    }
    const relative = path === 'v2/' ? '' : path === 'services/' ? 'webinars/' : path;
    const en = site + relative, ka = site + 'ka/' + relative;
    const canonical = lang === 'ka' ? ka : en;
    checkPage(data, canonical, lang, en, ka);
    assert(files.has(data.meta['og:image'].slice(site.length)), file + ' social image');
    for (const [, url] of JSON.stringify(data.json).matchAll(/"(https:\/\/example\.test[^"]*)"/g)) {
      if (url.startsWith(site + 'media/')) continue;
      assert(urls.includes(url), url);
      assert.equal(url.startsWith(site + 'ka/'), lang === 'ka', file + ': ' + url);
    }
    if (path === relative) seen.add(canonical);
  }
  assert.deepEqual(seen, new Set(urls));
});
