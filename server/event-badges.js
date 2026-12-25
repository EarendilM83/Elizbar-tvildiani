import { groupFor } from './catalog.js';
import { highlightMeta } from './event-highlights.js';
import { artSources, cover, esc, icon, translator } from './ui.js';
import { itemImage } from './content/media.js';

const animatedCovers = new Set([1, 2, 3, 'communication-and-conflict', 'self-awareness']);

// The browser picks one edition. A stored preference can override the system setting.
export function nightSource(art, sizes) {
  const file = '/media/night/' + esc(art);
  const responsive = ['communication-and-conflict', 'self-awareness', 'newsletter'].includes(art);
  const candidates = responsive
    ? `srcset="${file}-720.webp 720w, ${file}.webp 959w" sizes="${sizes}"`
    : `srcset="${file}.webp"`;
  return `<source data-night media="(prefers-color-scheme: dark)" ${candidates}>`;
}

function typeLabel(item, lang) {
  const t = translator(lang);
  if (item.sessionIds) return item.sessionIds.length + t(' webinars', ' ვებინარი');
  const series = groupFor(item.moduleId);
  if (!series) return t('Standalone', 'ცალკეული');
  const n = series.sessionIds.indexOf(item.id) + 1;
  const count = series.sessionIds.length;
  return t('Webinar series · {n} of {count}', 'ვებინარების სერია · {n}/{count}', { n, count });
}

export function eventArt(item, lang, highlights, priority = false) {
  const highlight = highlightMeta(highlights.get(item.id), lang);
  const tooltipId = 'event-reason-' + esc(item.id);
  const badge = highlight
    ? `<button type="button" class="event-highlight" data-icon="flame" aria-label="${esc(highlight.label)}"
        aria-expanded="false" aria-describedby="${tooltipId}" aria-controls="${tooltipId}">${icon('flame', 12)}</button>
      <span class="event-reason" id="${tooltipId}" role="tooltip">
        <strong aria-hidden="true">${esc(highlight.label)}</strong>${esc(highlight.reason)}
      </span>`
    : '';
  const uploaded = itemImage(item, lang);
  const motion = !uploaded && animatedCovers.has(item.art) ? ` data-cover-motion="${item.art}"` : '';
  const sizes = '(max-width: 740px) 91vw, min(45vw, 590px)';
  return `<div class="art"${motion}><picture>${uploaded ? '' : nightSource(item.art, sizes)}
    <img src="${esc(cover(item, lang))}" alt="" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} width="478" height="267"
    ${uploaded ? '' : artSources(item.art, sizes)}></picture>
    <span class="event-type">${typeLabel(item, lang)}</span>${badge}</div>`;
}
