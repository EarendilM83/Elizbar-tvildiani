// Rebuilds server/content/site-texts.json from the code. Run with `npm run texts`.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { scanSource } from './scan.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = join(root, 'server/content/site-texts.json');

// Files whose words live somewhere else in the back office, or are the back office itself.
const elsewhere = new Set([
  'server/catalog.js', // Webinars and modules
  'server/email.js', // Emails
]);

// Where each text shows, by file and enclosing function. Order sets the order of the editor.
export const places = [
  ['home', 'server/home-v2.js'],
  ['home', 'server/pages.js', /^(home|stats)$/],
  ['reviews', 'server/pages.js', /^reviews$/],
  ['newsletter', 'server/pages.js', /^newsletter$/],
  ['newsletter', 'public/site.js'],
  ['catalog', 'server/pages.js', /^(browse|card|listing)$/],
  ['catalog', 'server/event-badges.js'],
  ['badges', 'server/event-highlights.js'],
  ['webinar', 'server/pages.js', /^(detail|curriculum)$/],
  ['about', 'server/pages.js', /^(about|video|instructor)$/],
  ['header', 'server/ui.js'],
  ['checkout', 'server/checkout.js'],
  ['checkout', 'public/checkout.js'],
  ['signin', 'server/account-pages.js'],
  ['signin', 'server/auth.js'],
  ['signin', 'public/auth.js'],
  ['signin', 'server/content/fields.js'],
  ['newsletter', 'server/newsletter.js'],
  ['account', 'server/dashboard.js'],
  ['account', 'public/dashboard.js'],
  ['account', 'server/calendar.js'],
  ['terms', 'server/legal.js', /^terms$/],
  ['privacy', 'server/legal.js', /^privacy$/],
  ['terms', 'server/legal.js'],
  ['other', 'server/index.js'],
];

function functionAt(source, line) {
  const before = source.split('\n').slice(0, line);
  for (let n = before.length - 1; n >= 0; n--) {
    const match = before[n].match(/^(?:export )?(?:async )?(?:function|const) (\w+)/);
    if (match) return match[1];
  }
  return '';
}

export function sourceFiles() {
  return ['server', 'server/content', 'public']
    .flatMap((dir) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.js')).map((f) => dir + '/' + f))
    .filter((file) => !elsewhere.has(file) && !file.startsWith('public/admin') &&
      (!file.startsWith('server/content/') || file === 'server/content/fields.js'));
}

export function collect() {
  const texts = new Map();
  const problems = [];
  const files = sourceFiles();
  const ordered = [...new Set(places.map(([, file]) => file)), ...files].filter((f, i, all) => files.includes(f) && all.indexOf(f) === i);
  for (const file of ordered) {
    const source = readFileSync(join(root, file), 'utf8');
    const { pairs, problems: left } = scanSource(source);
    // The language switch names each language in its own words. It is not a translation.
    problems.push(...left.filter((p) => !p.text.includes('>ქართული</a>')).map((p) => ({ file, ...p })));
    for (const { en, ka, line } of pairs) {
      const id = createHash('sha256').update(en + '\u0000' + ka).digest('hex').slice(0, 14);
      const name = functionAt(source, line);
      const place = places.find(([, f, fn]) => f === file && (!fn || fn.test(name)))?.[0];
      if (!place) problems.push({ file, line, text: 'No place for ' + en });
      const item = texts.get(id) || { id, en, ka, places: [] };
      if (place && !item.places.includes(place)) item.places.push(place);
      if (file.startsWith('public/')) item.browser = true;
      texts.set(id, item);
    }
  }
  return { texts: [...texts.values()], problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { texts, problems } = collect();
  for (const p of problems) console.error(`${p.file}:${p.line} is not editable: ${p.text.slice(0, 80)}`);
  writeFileSync(target, '[\n' + texts.map((t) => '  ' + JSON.stringify(t)).join(',\n') + '\n]\n');
  console.log(`${texts.length} texts`);
  if (problems.length) process.exitCode = 1;
}
