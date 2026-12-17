import { sessions, modules, byId } from '../../server/catalog.js';
import { layout, esc, translator, dateLabel, money, cover, icon } from '../../server/ui.js';

function selectionGroup(group, lang) {
  const t = translator(lang);
  const items = group ? group.sessionIds.map(byId) : sessions.filter((s) => !s.moduleId);
  if (!items.length) return '';
  const title = group ? group.title[lang] : t('Standalone webinars', 'ცალკეული ვებინარები');
  return `<details class="pick-group"${group ? '' : ' open'}>
    <summary>${icon('chevron-down', 18)} <span>${esc(title)}</span><small>${items.length}</small></summary>
    ${group ? `<label class="check-all"><input type="checkbox" data-all> ${t('Select full module', 'სრული მოდულის არჩევა')}</label>` : ''}
    ${items.map((item) => `<label class="pick">
      <input type="checkbox" name="session" data-cents="${item.priceCents}" value="${esc(item.id)}">
      <img src="${cover(item)}" width="70" height="46" alt="">
      <span>${esc(item.title[lang])}<small>${esc(dateLabel(item, lang))}</small></span>
      <strong>${money(item.priceCents)}</strong>
    </label>`).join('')}
  </details>`;
}

// GitHub Pages can calculate a selection locally but has no accounts or payment backend.
export function checkoutPage(lang) {
  const t = translator(lang);
  const title = t('Checkout', 'გადახდა');
  const description = t(
    'You can choose webinars and check the total. Enrollment and payment are unavailable in this preview.',
    'შეგიძლია აირჩიო ვებინარები და ნახო ჯამური თანხა. ამ ვერსიაში ვებინარზე ჩაწერა და გადახდა მიუწვდომელია.'
  );
  const body = `<div class="container pay-page"><h1>${title}</h1>
    <div id="selection" class="pay-grid">
      <section><h2>${t('Choose your webinars', 'აირჩიე ვებინარები')}</h2>
        <p class="muted">${t('Join one session, select several, or take a full module. Each place is for one person.', 'აირჩიე ერთი ან რამდენიმე შეხვედრა ან სრული მოდული. თითოეული ადგილი ერთი ადამიანისთვისაა.')}</p>
        ${[null, ...modules].map((group) => selectionGroup(group, lang)).join('')}
      </section>
      <aside class="pay-box"><h2>${t('Your order', 'შენი შეკვეთა')}</h2>
        <div class="price-line" aria-live="polite" aria-atomic="true">
          <span>${t('Selected webinars', 'არჩეული ვებინარები')} · <span data-count>0</span></span>
          <strong data-total>${money(0)}</strong>
        </div>
        <h3>${t('Preview only', 'სადემონსტრაციო ვერსია')}</h3>
        <p class="muted" data-preview>${description}</p>
        <a class="btn btn-outline" href="/webinars">${icon('arrow-left', 18)} ${t('Back to webinars', 'ვებინარებზე დაბრუნება')}</a>
      </aside>
    </div></div>`;
  return layout({ lang, path: '/checkout', originalUrl: '/checkout', query: {} }, {
    title, description, body, css: 'checkout', script: 'selection',
  });
}
