import { config } from './config.js';
import { escapeHtml as esc } from './email.js';

// Only pass application-owned paths here. Request parameters, campaign IDs,
// checkout selections and tokens must never leak into public metadata.
export function publicUrl(path, lang) {
  const url = new URL(config.baseUrl + path);
  if (lang === 'ka') url.searchParams.set('lang', 'ka');
  return url.href;
}

const locales = { en: 'en_US', ka: 'ka_GE' };

function jsonLd(data) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', ...data,
  }).replaceAll('<', '\\u003c')}</script>`;
}

export function publicMetadata({ path, lang, title, description, image, structured, breadcrumbs }) {
  const en = publicUrl(path, 'en');
  const ka = publicUrl(path, 'ka');
  const canonical = lang === 'ka' ? ka : en;
  const card = config.baseUrl + image;
  const alternate = lang === 'ka' ? 'en' : 'ka';
  const schema = { ...structured, url: canonical };
  const trail = breadcrumbs && {
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map(([name, href], i) => ({
      '@type': 'ListItem', position: i + 1, name, item: publicUrl(href, lang),
    })),
  };
  return `<link rel="canonical" href="${esc(canonical)}">
    <link rel="alternate" hreflang="en" href="${esc(en)}">
    <link rel="alternate" hreflang="ka" href="${esc(ka)}">
    <link rel="alternate" hreflang="x-default" href="${esc(en)}">
    <meta property="og:site_name" content="Elizbar Tvildiani">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="${locales[lang]}">
    <meta property="og:locale:alternate" content="${locales[alternate]}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:url" content="${esc(canonical)}">
    <meta property="og:image" content="${esc(card)}">
    <meta property="og:image:alt" content="${esc(title)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(description)}">
    <meta name="twitter:image" content="${esc(card)}">
    <meta name="twitter:image:alt" content="${esc(title)}">
    ${jsonLd(schema)}${trail ? jsonLd(trail) : ''}`;
}

export function robots(baseUrl) {
  return `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`;
}

// hreflang is declared in HTML. Keep the sitemap to canonical locations only.
export function sitemap(urls) {
  const entries = [...new Set(urls)].map((url) => `  <url><loc>${esc(url)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>\n`;
}
