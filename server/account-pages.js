import { layout, esc, icon, translator } from './ui.js';
import { safeNext, googleEnabled } from './auth.js';
import { config } from './config.js';
import { media } from './content/media.js';
import { fieldText, getForm } from './content/forms.js';
import { renderField } from './content/fields.js';

const googleMark = `<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
  <path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
  <path fill="#fbbc05" d="M5.84 14.11A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.44.35-2.11V7.05H2.18A11.01 11.01 0 0 0 1 12c0 1.78.43 3.46 1.18 4.95Z"/>
  <path fill="#ea4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.14-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84A6.5 6.5 0 0 1 12 5.36Z"/></svg>`;

function authPage(req, res, db) {
  const t = translator(req.lang);
  const mode = req.path.slice(1).toLowerCase().replace(/\/$/, '');
  const signup = mode === 'signup',
    signin = mode === 'signin';
  const entry = signup || signin,
    forgot = mode === 'forgot',
    reset = mode === 'reset';
  const unsubscribe = mode === 'unsubscribe';
  const form = entry && getForm(db, mode);
  const next = safeNext(req.query.next);
  const query = next === '/account' ? '' : '?next=' + encodeURIComponent(next);
  if (entry && req.user && !req.preview && !req.query.google && !req.query.verified) return res.redirect(next);
  const checkout = next.startsWith('/checkout');
  const titles = {
    signup: t('Create an account', 'რეგისტრაცია'),
    signin: t('Welcome back', 'კეთილი იყოს თქვენი დაბრუნება'),
    forgot: t('Forgot your password?', 'დაგავიწყდათ პაროლი?'),
    reset: t('Choose a new password', 'აირჩიეთ ახალი პაროლი'),
    unsubscribe: t('Unsubscribe from updates?', 'გსურთ გამოწერის გაუქმება?'),
  };
  const captions = {
    signup: t(
      'Keep your webinars, materials and community links in one place.',
      'იხილეთ თქვენი ვებინარები, მასალები და ჯგუფების ბმულები ერთ სივრცეში.'
    ),
    signin: t(
      'Sign in to access your webinars and materials.',
      'შედით ანგარიშში ვებინარებისა და მასალების სანახავად.'
    ),
    forgot: t(
      'Enter the email you use to sign in. We’ll send you a link to reset your password.',
      'შეიყვანეთ თქვენი ანგარიშის ელფოსტა. პაროლის აღდგენის ბმულს ამ მისამართზე გამოგიგზავნით.'
    ),
    reset: t(
      'Use at least 8 characters. Your other devices will be signed out.',
      'გამოიყენეთ მინიმუმ 8 სიმბოლო. სხვა მოწყობილობებზე სესია დასრულდება.'
    ),
    unsubscribe: t(
      'You’ll still receive receipts and reminders for webinars you’ve joined.',
      'კვლავ მიიღებთ გადახდის დასტურს და შეხსენებებს იმ ვებინარებზე, რომლებზეც დარეგისტრირდით.'
    ),
  };
  const actions = {
    signup: t('Create account', 'რეგისტრაცია'),
    signin: t('Sign in', 'შესვლა'),
    forgot: t('Send reset link', 'ბმულის გაგზავნა'),
    reset: t('Save new password', 'პაროლის შენახვა'),
    unsubscribe: t('Unsubscribe', 'გამოწერის გაუქმება'),
  };
  const title = titles[mode];
  let notice = '';
  if (req.query.verified === 'invalid')
    notice = t(
      'This confirmation link is no longer valid. Sign in to request another.',
      'დადასტურების ბმული აღარ მოქმედებს. ახალი ბმულის მისაღებად სცადეთ შესვლა.'
    );
  if (req.query.google)
    notice =
      req.query.google === 'email'
        ? t(
            'Please use your email and password for this address.',
            'ამ მისამართით შესასვლელად გამოიყენეთ ელფოსტა და პაროლი.'
          )
        : t(
            'Google sign-in could not be completed. Try again or sign in by email.',
            'Google-ით შესვლა ვერ მოხერხდა. სცადეთ ხელახლა ან გამოიყენეთ ელფოსტა.'
          );
  const caption =
    entry && checkout
      ? t(
          'Your selection is saved. Continue to checkout after signing in.',
          'თქვენი არჩევანი შენახულია. შესვლის შემდეგ გადახდას გააგრძელებთ.'
        )
      : captions[mode];
  const passwordField = (id, label, help = '', placeholder = '') => `<div>
    <div class="auth-label"><label for="${id}">${label}</label>
      ${signin ? `<a href="/forgot${query}">${t('Forgot password?', 'დაგავიწყდათ პაროლი?')}</a>` : ''}
    </div>
    <div class="auth-pass">
      <input class="field" id="${id}" name="${id}" type="password" maxlength="256" ${signin ? '' : 'minlength="8"'}
        autocomplete="${signin ? 'current-password' : 'new-password'}" ${placeholder ? `placeholder="${esc(placeholder)}"` : ''} required>
      <button type="button" aria-pressed="false" aria-label="${t('Show password', 'პაროლის ჩვენება')}" aria-controls="${id}">
        ${icon('eye', 18)}${icon('eye-off', 18)}
      </button>
    </div>
    ${help ? `<small class="muted">${esc(help)}</small>` : ''}
  </div>`;
  const entryField = (f) => {
    if (f.id === 'password') return passwordField('password', esc(fieldText(f.label, req.lang)), fieldText(f.help, req.lang), fieldText(f.placeholder, req.lang));
    if (f.id === 'email' && signin) return renderField(f, req.lang).replace('autocomplete="email"', 'autocomplete="username"');
    return renderField(f, req.lang);
  };
  const body = `<div class="container auth-shell ${entry ? 'auth-entry' : ''} ${signup ? 'auth-signup' : ''}">
    <section class="auth-box">
      <h1>${title}</h1>
      <p class="auth-caption muted">${caption}</p>
      <form id="auth-form" method="post" data-mode="${mode}" data-next="${esc(next)}">
        ${
          entry && form.google
            ? `
          <button type="button" class="btn btn-outline auth-google" data-google="${googleEnabled() ? 'yes' : 'no'}">
            ${googleMark}${t('Continue with Google', 'Google-ით გაგრძელება')}
          </button>
          <div class="auth-rule">${t('or use email', 'ან გამოიყენეთ ელფოსტა')}</div>`
            : ''
        }
        ${
          entry
            ? form.fields.filter((f) => f.enabled).map(entryField).join('')
            : forgot
              ? `<div><label class="auth-label" for="email">${t('Email address', 'ელფოსტა')}</label>
          <input class="field" id="email" name="email" type="email" maxlength="254" autocomplete="email" placeholder="you@example.com" required></div>`
              : ''
        }
        ${reset ? passwordField('password', t('New password', 'ახალი პაროლი')) + passwordField('confirm', t('Confirm password', 'გაიმეორეთ პაროლი')) : ''}
        ${reset || unsubscribe ? `<input type="hidden" name="token" value="${esc(String(req.query.token || ''))}">` : ''}
        <p role="alert" class="auth-alert" ${notice ? '' : 'hidden'}>${notice}</p>
        <button type="submit" class="btn btn-primary">${actions[mode]} ${icon('arrow-right', 18)}</button>
        ${signin ? `<button type="button" data-resend class="auth-link" hidden>${t('Resend confirmation email', 'დადასტურების ბმულის ხელახლა გაგზავნა')}</button>` : ''}
      </form>
      <div class="auth-result" tabindex="-1" aria-live="polite" hidden>
        ${icon('mail-check', 32)}<h2></h2><p></p>
        ${!config.production && !config.brevo.apiKey && (entry || forgot) ? `<small class="muted">${t('Local preview · Find your link in data/mail/latest.html or the server console.', 'ლოკალური ვერსია · ბმული იხილეთ data/mail/latest.html ფაილში ან სერვერის კონსოლში.')}</small>` : ''}
      </div>
      <p class="auth-switch">
        ${
          signin
            ? `${t('New here?', 'ჯერ არ გაქვთ ანგარიში?')} <a href="/signup${query}">${t('Create an account', 'რეგისტრაცია')}</a>`
            : signup
              ? `${t('Already registered?', 'უკვე გაქვთ ანგარიში?')} <a href="/signin${query}">${t('Sign in', 'შესვლა')}</a>`
              : reset
                ? `<a href="/forgot${query}">${t('Request another link', 'ახალი ბმულის მოთხოვნა')}</a>`
                : unsubscribe
                  ? `<a href="/">${t('Back to home', 'მთავარ გვერდზე დაბრუნება')}</a>`
                  : `<a href="/signin${query}">${t('Back to sign in', 'შესვლის გვერდზე დაბრუნება')}</a>`
        }
      </p>
      <noscript>${t('Please enable JavaScript to use this form.', 'ფორმის გამოსაყენებლად ჩართეთ JavaScript.')}</noscript>
    </section>
    ${entry ? '<img class="auth-art" width="1402" height="1122" src="' + esc(media('signin', req.lang).src) + '" alt="">' : ''}
  </div>`;
  res.set({ 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  res.send(layout(req, { title, body, css: 'auth', script: 'auth' }));
}

export function accountPages(app, db) {
  app.get(['/signin', '/signup', '/forgot', '/reset', '/unsubscribe'], (req, res) => authPage(req, res, db));
}
