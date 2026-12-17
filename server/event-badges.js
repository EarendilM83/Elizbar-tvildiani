import { groupFor } from './catalog.js';
import { highlightMeta } from './event-highlights.js';
import { cover, esc, icon, translator } from './ui.js';

function typeLabel(item, lang) {
  const t = translator(lang);
  if (item.sessionIds) return item.sessionIds.length + t(' webinars', ' ვებინარი');
  const series = groupFor(item.moduleId);
  if (!series) return t('Standalone', 'ცალკეული');
  const n = series.sessionIds.indexOf(item.id) + 1;
  const count = series.sessionIds.length;
  return t(`Webinar series · ${n} of ${count}`, `ვებინარების სერია · ${n}/${count}`);
}

export function eventArt(item, lang, highlights) {
  const highlight = highlightMeta(highlights.get(item.id), lang);
  const tooltipId = 'event-reason-' + esc(item.id);
  const badge = highlight
    ? `<button type="button" class="event-highlight" data-icon="flame" aria-label="${esc(highlight.label)}"
        aria-expanded="false" aria-describedby="${tooltipId}" aria-controls="${tooltipId}">${icon('flame', 12)}</button>
      <span class="event-reason" id="${tooltipId}" role="tooltip">
        <strong aria-hidden="true">${esc(highlight.label)}</strong>${esc(highlight.reason)}
      </span>`
    : '';
  return `<div class="art"><img src="${cover(item)}" alt="" loading="lazy" width="478" height="267">
    <span class="event-type">${typeLabel(item, lang)}</span>${badge}</div>`;
}
