# Frontend performance

These measurements predate the homepage promotion. Both the Node site and GitHub Pages now serve the animated V2 experience at the root. Use the V2 figures for that design.

On 18 December 2026, the initial mobile load of `/v2` transferred **2,220 KiB**, down from **6,630 KiB**. Its largest contentful paint (LCP) fell from 5.2 to 2.2 seconds. Total blocking time fell from 810 to 80 ms.

## Follow-up after introducing interactive cards

The later [card animation](CARD-MOTION.md) check used cold navigations in a local browser with a dark system preference. All four routes scored 100 on desktop. On mobile, the initial transfer included only the resting images for the cards. The two animated hero scenes have a separate loading schedule.

| Route | Mobile performance | Mobile LCP | Initial transfer |
| --- | ---: | ---: | ---: |
| `/v2` | 98 | 2.3 s | 2,644 KiB |
| `/` | 99 | 2.2 s | 873 KiB |
| `/webinars` | 96 | 2.7 s | 701 KiB |
| `/modules` | 99 | 2.1 s | 379 KiB |

These are individual lab runs. An earlier mobile run on `/v2` during video encoding scored 68 with a 3.8 s unattributed main thread task. An isolated repeat scored 98. The final pass above followed the addition of smaller night assets and deferred touch previews. The webinar listing still has room for improvement toward a 2.5 s mobile LCP. Hover and keyboard input request the animation code separately. Touch previews wait for scrolling and a short pause in the viewing area.

## Earlier cold-load measurements before the theme switch

Each pair compares the baseline at `7fe40f0` with a fresh audit after the pricing and metadata updates. The scores are Lighthouse Performance out of 100. The transfer column includes all requests during the mobile page-load trace.

| Express route | Mobile score | Desktop score | Mobile LCP (s) | Desktop LCP (s) | Mobile transfer (KiB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/v2` | 61 → 98 | 99 → 100 | 5.2 → 2.2 | 0.9 → 0.5 | 6,630 → 2,220 |
| `/` | 81 → 99 | 99 → 100 | 5.0 → 2.2 | 1.0 → 0.5 | 1,660 → 813 |
| `/webinars` | 93 → 98 | 100 → 100 | 3.2 → 2.3 | 0.6 → 0.5 | 618 → 590 |
| `/modules` | 90 → 99 | 100 → 100 | 3.6 → 2.1 | 0.7 → 0.4 | 1,062 → 404 |
| `/webinars/difficult-conversations` | 98 → 99 | 100 → 100 | 2.4 → 2.2 | 0.5 → 0.5 | 545 → 510 |
| `/modules/communication-and-conflict` | 83 → 99 | 99 → 100 | 4.7 → 2.3 | 0.9 → 0.6 | 903 → 526 |

Each measurement covers one anonymous English navigation per route and device. We ran them sequentially on an isolated local Express server with Node 22.24.0, Chrome 159 and Lighthouse 13.9.0 using default simulated throttling. Mobile used 412 × 823 CSS pixels at 1.75× density and 4× CPU slowdown. Desktop used 1350 × 940 at 1×. Peak cumulative layout shift measured below 0.001 on mobile and about 0.023 on desktop. These lab results can vary across runs and do not predict a guaranteed production score.

## What changed

- [Responsive art](../server/ui.js) lets the browser select 720 px, 1080 px or the original illustration. The initial mobile `/v2` hero poster was 45 KiB. The original was 195 KiB. The first listing card and detail image receive high priority. Later cards still use native lazy loading.
- Each document preloads a single local font appropriate to its layout and language. The original font files and type styles are unchanged.
- [The carousel](../public/home-v2.js) keeps both poster images available for a swipe. [Scene loading](../public/portal-scene.js) requests the selected animation after its poster decodes. The photos, layered art, traveler frames, slide controls and reduced-motion fallback remain available. A direct `/v2?slide=webinar` link starts with the webinar scene.
- [Express](../server/index.js) negotiates Brotli or gzip for public scripts, styles, SVGs and motion data. The three `/v2` stylesheets transferred about 15 KiB combined, down from 53 KiB. HTML, API responses, payments and image files remain outside this middleware.

### Updating responsive art

Keep the full-resolution files. For each path in `artWidths` in [server/ui.js](../server/ui.js), read `public/media/<path>.webp`. Encode each width from the original using Sharp 0.34.5 with `.resize({ width }).webp({ quality: 87, effort: 6, smartSubsample: true })`. Save under `public/media/responsive/<path>-<width>.webp`, replacing slashes inside the path with hyphens. The checked-in renditions avoid resizing on the request path and require no Sharp installation on the server.

## Reproduce the audit

Use Node 22, installed project dependencies and local Chrome. Run this block from the project root. It installs Lighthouse in a temporary directory, serves an empty in-memory database on an ephemeral loopback port and writes JSON reports to the temporary directory. The app runs without credentials, a local environment file or background sync.

```sh
(
  set -e
  source_dir="$PWD"
  audit_dir="$(mktemp -d)"
  echo "$audit_dir"
  cd "$audit_dir"
  npm install --prefix "$audit_dir" --no-save --ignore-scripts --no-audit --no-fund lighthouse@13.9.0
  env -i HOME="$HOME" PATH="$PATH" REPO="$source_dir" NODE_ENV=test STATIC_EXPORT=1 PREPLY_SYNC=false \
    node --input-type=module <<'NODE'
import { writeFileSync } from 'node:fs'
import { once } from 'node:events'
import lighthouse, { desktopConfig } from 'lighthouse'
import { launch } from 'chrome-launcher'
const { createApp } = await import(process.env.REPO + '/server/index.js')
const { openDb } = await import(process.env.REPO + '/server/db.js')
const db = openDb(':memory:')
const server = createApp({ db }).listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const routes = ['/v2', '/', '/webinars', '/modules',
  '/webinars/difficult-conversations', '/modules/communication-and-conflict']
const chrome = await launch({ chromeFlags: ['--headless=new', '--disable-extensions',
  '--disable-background-networking', '--no-first-run', '--no-default-browser-check'] })
try {
  for (const device of ['mobile', 'desktop']) {
    for (const path of routes) {
      const { lhr } = await lighthouse(origin + path, {
        port: chrome.port, onlyCategories: ['performance'], logLevel: 'error', output: 'json'
      }, device === 'desktop' ? desktopConfig : undefined)
      const file = device + (path === '/' ? '-home' : path.replaceAll('/', '-')) + '.json'
      writeFileSync(file, JSON.stringify(lhr))
      console.log(device, path, lhr.categories.performance.score * 100,
        lhr.audits['largest-contentful-paint'].displayValue,
        lhr.audits['total-byte-weight'].displayValue)
    }
  }
} finally {
  await chrome.kill()
  server.close()
  db.close()
}
NODE
)
```

For a baseline comparison, run the same block in a fresh archive of the baseline commit with the corresponding dependencies installed. Timing varies with Chrome, machine load, the dated catalog and cache state.

## Interaction checks and limits

- `npm run test:browser` passed the two animated slides, controls, swipes, keyboard access and page layouts across 26 routes, English and Georgian, and six viewport widths.
- An additional Chromium check covered all six measured routes in both languages at 16 widths from 320 to 1920 px. No horizontal page overflow or broken loaded images appeared. Reduced motion skipped the animation tracks and traveler sheets. At 390 × 844 with 2× density, the two entry URLs loaded only the selected traveler. Blocking its request kept the still visible. Delaying the request did not prevent a swipe to the other slide.
- A complete carousel rotation transfers additional art. The two original traveler sheets alone are about 1.1 and 2.8 MiB. A slow connection can delay the first animated frame. The score covers only the initial cold navigation.
- Real-user Interaction to Next Paint, physical devices, authenticated sessions, live review updates, static hosting, production latency and checkout providers were outside this performance run.
