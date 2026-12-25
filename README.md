# Elizbar Tvildiani

A server-rendered English and Georgian website for live psychology webinars. Express and SQLite run in one Node process.

## Design and engineering

- [Interactive covers](docs/CARD-MOTION.md) covers the five GSAP animations, public theme switch, artwork and tests. Open [the event cards](http://localhost:3000/#upcoming) to try them.

- [Performance measurements](docs/PERFORMANCE.md) cover six local routes. [Search configuration](docs/SEO.md) explains the language links, static export and launch checks.

## GitHub Pages

[English](https://earendilm83.github.io/Elizbar-tvildiani/) · [ქართული](https://earendilm83.github.io/Elizbar-tvildiani/ka/) · [Athena animation](https://earendilm83.github.io/Elizbar-tvildiani/?slide=webinar)

The Node app and GitHub Pages open on the animated homepage at the site root. Existing `/v2` links continue to work. Visitors can browse the bilingual catalog, read the bundled reviews, select sessions and calculate prices. The preview accepts no credentials, newsletter submissions, orders or payments. Accounts, transactional email, payment verification, live review updates and administration require the Node app.

The [Pages workflow](.github/workflows/pages.yml) builds and publishes `dist/` on pushes to `main`. Run it manually to refresh date-sensitive listings. The export renders guest requests with an in-memory database and skips the local `.env`. For a local check, run `npm ci`, `npm run build:pages`, `npx playwright install chromium` and `npm run test:pages`. The test serves the files at the GitHub project path. Set `PAGES_URL` when building for a different address.

## Local preview

Use Node 22.13 or newer. With nvm, run `nvm use` from this directory.

```sh
npm ci
# On a fresh checkout only
cp -n .env.example .env
npm run dev
```

Open [the home page](http://localhost:3000/) or [the Georgian version](http://localhost:3000/?lang=ka). With no Brevo key in development, confirmation, reset, receipt and newsletter messages stay on the machine. View them in the server console or open `data/mail/latest.html` in a browser and refresh after each request. This private file contains sign-in links and is excluded from Git and HTTP. Keep it private and remove it after local testing. Never send money to test the interface.

## Back office

Sign in with a verified account whose email is on `ADMIN_EMAILS`, then open `/admin`. It opens in English; the switch at the top changes it to Georgian. To try it locally, add your email to `ADMIN_EMAILS` in `.env`, run `npm run dev`, register with that email, open the confirmation link from `data/mail/latest.html` and go to [the back office](http://localhost:3000/admin).

| Screen | What it does |
| --- | --- |
| Overview, Orders, Customers | See sales, review USDT transfers, read customers' answers and newsletter subscribers. |
| Webinars and modules, Badges | Add, edit, hide and order webinars and modules: texts, prices, dates, pictures, video, private links. |
| Texts | Every sentence of the public site, in English and Georgian, beside a live preview. **Restore** brings back the original. |
| Pictures and video | Site pictures, with an optional separate one for Georgian, and the introduction video. |
| Forms | Checkout, sign-up and sign-in fields: rename, hide, require, add and sort fields. Email and password are locked so nobody loses access. |
| Emails | Edit, preview, test and restore the automatic emails. Shows whether Brevo is connected. |
| Settings | Social links, private links shared by every webinar, payment status and who has access. |

How it works:

- The original copy stays in the code. Edits are rows in SQLite that sit on top of it. **Back up the database file and the `uploads` folder beside it together**; that is where edits and uploaded pictures live.
- Every sentence is written as `t('English', 'ქართული')`. After changing one in code run `npm run texts`. A test fails when the list is stale or a Georgian sentence sits outside `t`. Rewording a sentence in code retires the owner's edit of it.
- Saved text is plain text. `[Square brackets]` mark the coloured part of a heading and `{names}` are filled in by the site.
- Uploads accept JPEG, PNG, WebP and GIF, checked by content. SVG is refused.
- **The GitHub Pages copy always shows the original content.** Edits appear only where the Node app runs.
- Not editable in the back office: Preply reviews and score, its own labels, decorative icons, and the payment, Brevo and admin settings in the server environment. Adding a new legal section needs a developer.
- The interface follows the Atlassian Design System with [its published token values](public/admin-tokens.css) and plain CSS. It adds no packages.

## Program data in code

- Choose event badges in the back office. Hovering, focusing or tapping the flame shows the reason. Choose only claims supported by current bookings or student feedback. Local previews show two sample flames. Production starts with none.
- [Catalog](server/catalog.js) holds the starting two standalone webinars and two five-session modules. The back office edits them without touching this file. The current session helper uses 19:00 Tbilisi time. Give each new session a permanent unique slug. Use `null` as its module ID for a standalone session. Series derive their sessions and total price from the member list. Keep sold sessions and their slugs so past orders continue to work.
- [Pages](server/pages.js) renders the public catalog, pagination, webinar articles, instructor profile, reviews and structured data. [Images](public/media) are served locally. Use a WebP named after each new module slug. Each product can supply a `video` with a `youtube` or `vimeo` ID and `chapters` as pairs of start seconds and a localized title. The default is [Elizbar’s general introduction](https://youtu.be/RQTh7gay-bo) from [Preply](https://preply.com/en/tutor/321554). The portrait and reading list came from [Elizbar’s beta](https://beta1-4z7.pages.dev/). The [Georgian bio](https://mythdetector.ge/ka/mithebis-deteqtoris-laboratoria-vi-jguphi/) informed the name spelling.
- The [review carousel](public/reviews.js) shows the ten newest written reviews on the homepage, webinars and modules. The score and total come from [Elizbar’s full Preply profile](https://preply.com/en/tutor/321554#reviews). [The server](server/preply.js) checks the public profile every five minutes while it runs and stores the last successful snapshot in SQLite. On a new installation it uses the [bundled ten reviews](server/preply-reviews.json) until the first successful check. A failed check leaves the displayed data intact and increases the retry interval up to an hour. A change to Preply’s page format may require an update to the parser. Set `PREPLY_SYNC=false` to disable external checks.
- Open pages check `/api/reviews` once a minute and when the tab becomes visible. The server returns 204 for an unchanged version. Updates wait until the reader finishes dragging, using the keyboard or reading a full review. Short excerpts link to the complete original in both languages. New reviewer photos may load from Preply’s avatar host and fall back to initials.
- Validate the proposed 2027 dates, $29 and $49 prices, stats, translations, chapter titles, instructor bio and review permissions before publication. Replace shared intro clips with lesson-specific recordings when available. Add approved 10x feedback only with permission.
- The footer uses the Instagram and TikTok homepages until you add the profile links in **Settings** or set `INSTAGRAM_URL` and `TIKTOK_URL`. [Terms & Conditions and Privacy Policy](server/legal.js) are bilingual drafts at `/terms` and `/privacy`. Review and replace the draft text in **Texts** before publishing.
- The old static frontend, demo store and page builder are retired. The schema adds new tables and columns without erasing accounts or historical orders. Legacy order records have no mapping to the new catalog. They grant no new entitlements. Start a production deployment with a separate database from local test accounts.

## Access and mail

Configure the variables in [.env.example](.env.example) outside source control. In production use an HTTPS `BASE_URL`, a random `SESSION_SECRET` of at least 32 characters, a persistent database path with backups, verified Brevo sender, API key and newsletter list ID. Keep email verification on. Enable `TRUST_PROXY=1` only for one trusted proxy. Restrict `ADMIN_EMAILS` to verified staff.

The Google web OAuth client uses `BASE_URL/api/auth/google/callback`. Gmail and Google Workspace identities are supported. Other addresses can use email and password. Password links expire in one hour and revoke old sessions when redeemed.

Use Brevo for campaigns and the [newsletter template](emails/newsletter.html). Site opt-in is optional. Purchase receipts and event reminders stay independent. Every 15 minutes the running server checks for paid sessions starting within 24 hours and for opted-in unfinished checkouts at least two hours old. Guests without an account or email cannot be reminded.

Add private meeting, Telegram and Drive links to a webinar or module in the back office, or set defaults with `MEETING_URL`, `TELEGRAM_URL` and `MATERIALS_URL`. For a specific session or module append its uppercase slug with underscores, for example `MATERIALS_URL_DIFFICULT_CONVERSATIONS`. Session values take priority, then module, then global. Use a general Telegram group only for the global value. Leave global materials and meeting URLs empty unless shared by everyone. Paid students get calendar links, private invitations and Drive links in their account. Drive links appear 48 hours after the session **ends**. Configure the sharing permissions of external files and groups separately.

## Checkout

The server calculates the sum of selected sessions and checks existing enrollments. Use test credentials and an isolated database in development. Production disables hosted sandbox methods.

| Method | Required setup |
| --- | --- |
| Stripe card | Set secret and webhook keys. Send `checkout.session.completed` and `checkout.session.async_payment_succeeded` events to `/api/webhooks/stripe`. |
| PayPal | Set client ID, secret and environment. Register `CHECKOUT.ORDER.APPROVED` and `PAYMENT.CAPTURE.COMPLETED` at `/api/webhooks/paypal` and set the webhook ID for confirmation if the buyer leaves before returning. The browser return is `/api/paypal/return`. |
| USDT | Confirm control of the provided BEP20 recipient in `USDT_BEP20_ADDRESS`. Checkout displays the USD amount as the same numeric amount in USDT. Leave the variable explicitly empty to disable. |

A transaction hash places USDT orders under review. Before approving in `/admin/orders`, independently verify payer control of the sending address, network, token, destination, amount and finality. A public transaction hash alone cannot establish who paid. Approval grants access and triggers a receipt. No automatic blockchain verification or automatic refunds are implemented.

## Tests

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run test:admin
```

`test:admin` walks the back office on a computer and a phone in both languages. Add `SCREENS=folder` to keep pictures of every screen. The tests use in-memory databases, simulated provider responses, local email capture and no transfers. The browser suite checks guest selection, account verification, checkout, manual payment review, access restrictions, reset, newsletter, and responsive pages. Verify live merchant callbacks and email delivery separately before launch.
