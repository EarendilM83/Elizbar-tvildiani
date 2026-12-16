# Elizbar website (backend + plain UI)

Accounts, payments, shop and back office for Elizbar's site. The pages in `public/` are deliberately plain:
the real design comes from the session with Elizbar (Figma file **"Elizbar website flows and newsletter"**).
Every page talks to the server only through `public/js/api.js`, so a new UI can replace the HTML and CSS without touching the server.

## Run it

Needs Node.js 22.13 or newer (uses the built-in SQLite).

```bash
npm install
cp .env.example .env      # then fill in what you have; everything works in "dev" mode with it empty
npm run dev               # http://localhost:3000
npm test                  # end-to-end API tests, in-memory database, no outside services
```

Without a Brevo key, emails (confirm link, reset link, receipts) are printed in the server console, so you can click the links locally.
To use the back office, put your email in `ADMIN_EMAILS`, sign up, confirm the email, then open `/admin.html`.

## What works and what is scaffolded

| Part | State |
|---|---|
| Sign up, confirm email, sign in, sign out (email + password, Brevo emails) | **Working**, tested |
| Forgot / reset password by email (1-hour link, signs out other devices) | **Working**, tested |
| Account page: profile, purchases, upcoming webinars, join link | **Working** |
| Newsletter sign-up (site form + tick box at sign-up) → local list + Brevo list | **Working**; the Brevo call is untested until there is a key |
| Back office: webinars/shop, news, pages, banners, colours and fonts, orders, subscribers | **Working**, tested (plain admin page) |
| Webinar page builder: text (Markdown), YouTube/Vimeo video, image blocks | **Working** |
| Webinars as a shop: on sale + price > 0 = buyable | **Working** |
| Add to calendar after purchase (.ics + Google Calendar link) | **Working**, tested |
| USDT (BEP20): address, copy button, QR, buyer pastes tx hash, admin marks paid | **Working** with a **demo address** (not a real wallet) |
| Stripe Checkout + webhook | **Code written**, not run: needs test keys (and see the Georgia note below) |
| PayPal Checkout (Orders v2) | **Code written**, not run: needs sandbox keys |
| Georgian bank card gateway (BOG or TBC) | **Slot only**: shows "coming soon" until a merchant account and keys exist |
| Newsletter email template (`emails/newsletter.html`) | **Ready** to paste into Brevo |
| Rich text editor, image upload, multi-language, automatic USDT check on-chain | Not built |

## Keys and accounts to set up

Nothing here has been signed up for. Elizbar (or Nukri) needs to:

1. **Brevo**: account, a verified sender email (better: authenticate the domain), an API key → `BREVO_API_KEY`, `MAIL_FROM_EMAIL`.
   Create a contact list for the newsletter → its number in `BREVO_NEWSLETTER_LIST_ID`. Brevo also asks for a postal address in newsletter footers.
2. **PayPal**: a PayPal Business account; at developer.paypal.com create a REST app → `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` (sandbox first, then live + `PAYPAL_ENV=live`). Check first that the account can withdraw to a Georgian bank.
3. **USDT**: Elizbar's own BEP20 address → `USDT_BEP20_ADDRESS`. The QR updates by itself.
4. **Stripe** (only if eligible, see below): secret key and webhook secret (endpoint `https://YOUR-SITE/api/webhooks/stripe`, event `checkout.session.completed`).
5. **Bank card**: a TBC or Bank of Georgia e-commerce merchant agreement; then build `server/payments/bankcard.js` with their keys.
6. **Server**: hosting that runs Node 22 with a persistent disk for the SQLite file, a domain with HTTPS, `SESSION_SECRET`, `ADMIN_EMAILS`, `BASE_URL`, `NODE_ENV=production`.

Prices in the seed data are **placeholders** (masterclass 25, modules 20, session 40, in USD). Set real ones in the back office.

## Payment options for a seller in Georgia

- **Stripe**: Georgia is not on Stripe's list of supported countries (stripe.com/global). Only possible through a company in a supported country (for example a US company via Stripe Atlas), with its own tax and banking duties.
- **TBC e-commerce** (developers.tbcbank.ge/page/e-commerce, updated March 2026): takes Visa, Mastercard and UnionPay from any country; 2% Georgian cards, 2.5% foreign cards, Apple Pay +0.4%; 50 GEL monthly minimum; for foreign cards a reserve of 10% for 6 months plus 500 GEL; 1,500 GEL per payment and 4,000 GEL per card per day; foreign-card money arrives within 3 days. American Express not mentioned. TBC's main site (tbcbank.ge/web/en/tbc-ecommerce) shows older, different limits and says any registered taxpayer can sign up.
- **Bank of Georgia** (api.bog.ge/docs/en/payments): Visa, Mastercard and American Express, Apple Pay, Google Pay; GEL, USD, EUR or GBP. Its pages do not say whether foreign cards work or what it costs. Ask ecommercemerchants@bog.ge.
- **PayPal**: easy for buyers, but withdrawing to Georgian banks is often reported as a problem. Check the real account.
- **USDT (BEP20)**: almost free, but only for buyers who use crypto, and payments are checked by hand.
- Lemon Squeezy (closed to new sign-ups), Polar and Paddle do not clearly support sellers in Georgia.

**Pick:** TBC e-commerce as the main card option, USDT as a cheap extra, PayPal only if the account can withdraw. Stripe only with a foreign company.

## Code map

```
server/index.js        app setup (createApp), static files
server/auth.js         sign up / in / out, confirm email, reset password, admin check
server/cms.js          content model (one list drives the tables, admin API and admin page), public content API
server/orders.js       orders, checkout, PayPal return, Stripe webhook, calendar, admin order actions
server/payments/       stripe.js, paypal.js, crypto.js (USDT + QR), bankcard.js (slot), index.js (method list)
server/newsletter.js   subscribe form + Brevo contacts
server/email.js        Brevo transactional emails (console in dev)
public/js/api.js       the only file the UI needs to talk to the server
public/admin.html      back office, generated from server/cms.js
emails/newsletter.html Brevo newsletter template
design/                earlier small-site draft (reference only)
```

To add a field to webinars, news, etc.: add it in `ENTITIES` in `server/cms.js` and restart. The column and the admin form appear by themselves.
