import { esc, icon } from '../ui.js';
import { customFields, fieldText } from './forms.js';
import { translator } from './texts.js';

const autocomplete = { name: 'name', phone: 'tel', country: 'country-name', email: 'email' };

// One renderer for registration, checkout and the profile, so a field looks the same in each.
// Custom fields are named q_<id> to keep them apart from the site's own inputs.
export function renderField(f, lang, { value = '', readonly = false } = {}) {
  const t = translator(lang);
  const label = esc(fieldText(f.label, lang));
  const id = (f.system ? '' : 'q_') + f.id;
  const help = fieldText(f.help, lang);
  const hint = help ? `<small class="muted" id="${id}-help">${esc(help)}</small>` : '';
  const optional = f.required || f.system ? '' : `<span class="muted">${t('Optional', 'არასავალდებულო')}</span>`;
  const attrs = [
    `id="${id}" name="${id}"`,
    f.required ? 'required' : '',
    readonly ? 'readonly' : '',
    help ? `aria-describedby="${id}-help"` : '',
    autocomplete[f.id] ? `autocomplete="${autocomplete[f.id]}"` : '',
  ].filter(Boolean).join(' ');
  if (f.type === 'checkbox')
    return `<div class="form-field"><label class="auth-opt"><input type="checkbox" ${attrs} ${value === 'yes' ? 'checked' : ''}>
      <span>${label}</span></label>${hint}</div>`;
  const placeholder = fieldText(f.placeholder, lang);
  const more = `${attrs} ${placeholder ? `placeholder="${esc(placeholder)}"` : ''}`;
  let control;
  if (f.type === 'textarea') control = `<textarea class="field" rows="3" maxlength="2000" ${more}>${esc(value)}</textarea>`;
  else if (f.type === 'select')
    control = `<span class="form-select"><select class="field" ${attrs}><option value="">${esc(placeholder || t('Choose', 'აირჩიეთ'))}</option>
      ${f.options.map((o) => `<option value="${esc(o.en)}" ${o.en === value ? 'selected' : ''}>${esc(fieldText(o, lang))}</option>`).join('')}</select>${icon('chevron-down', 16)}</span>`;
  else {
    const type = { phone: 'tel', email: 'email', number: 'number', date: 'date' }[f.type] || 'text';
    control = `<input class="field" type="${type}" maxlength="${f.type === 'email' ? 254 : f.id === 'name' ? 80 : 300}" value="${esc(value)}" ${more}>`;
  }
  return `<div class="form-field"><label class="auth-label" for="${id}"><span>${label}</span>${optional}</label>${control}${hint}</div>`;
}

// Validate the owner's own fields. Unknown input is ignored, never stored.
export function collectAnswers(fields, input, lang) {
  const t = translator(lang);
  const answers = [];
  const values = input && typeof input === 'object' ? input : {};
  for (const f of customFields(fields)) {
    const label = fieldText(f.label, lang);
    const fail = (message) => ({ error: { field: f.id, message } });
    const invalid = t('Check “{label}”.', 'შეამოწმეთ ველი „{label}“.', { label });
    const raw = values[f.id];
    let value;
    if (f.type === 'checkbox') value = raw === true || raw === 'on' ? 'yes' : '';
    else if (raw == null) value = '';
    else if (typeof raw !== 'string' && typeof raw !== 'number') return fail(invalid);
    else value = String(raw).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (!value) {
      if (f.required) return fail(t('Fill in “{label}”.', 'შეავსეთ ველი „{label}“.', { label }));
      answers.push({ field: f.id, label, value: '' });
      continue;
    }
    if (value.length > (f.type === 'textarea' ? 2000 : 300)) return fail(t('“{label}” is too long.', 'ველი „{label}“ ძალიან გრძელია.', { label }));
    if (
      (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ||
      (f.type === 'phone' && !/^\+?[\d\s().-]{5,24}$/.test(value)) ||
      (f.type === 'number' && !Number.isFinite(Number(value))) ||
      (f.type === 'date' && (!/^\d{4}-\d\d-\d\d$/.test(value) || Number.isNaN(Date.parse(value)))) ||
      (f.type === 'select' && !f.options.some((o) => o.en === value))
    )
      return fail(invalid);
    answers.push({ field: f.id, label, value });
  }
  return { answers };
}
