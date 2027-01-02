import { archive } from './collection.js';
import { dimensions } from './dimensions.js';

const escapeText = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function archiveFigure({ image, medium, title, description, credit, url }) {
  const file = new URL(`./img/${image}.webp`, import.meta.url).href;
  const [width, height] = dimensions[image];

  return `<figure class="history-figure">
    <a class="history-image" href="${escapeText(file)}" target="_blank" rel="noopener"
      aria-label="${escapeText(`Увеличить изображение «${title}»`)}">
      <img src="${escapeText(file)}" width="${width}" height="${height}" alt="${escapeText(title)}" loading="lazy" decoding="async">
    </a>
    <figcaption>
      <span class="history-medium">${escapeText(medium)}</span>
      <strong>${escapeText(title)}</strong>
      <p>${escapeText(description)}</p>
      <a class="history-source" href="${escapeText(url)}" target="_blank" rel="noopener">${escapeText(credit)}</a>
    </figcaption>
  </figure>`;
}

const archiveGrid = (figures) => `<div class="history-grid">${figures.map(archiveFigure).join('')}</div>`;

function archiveExcerpt({ text, credit, url, quote }) {
  return `<div class="history-excerpt">
    <span class="history-medium">${quote ? 'Цитата в русском переводе' : 'По первоисточнику'}</span>
    ${quote
      ? `<blockquote cite="${escapeText(url)}">«${escapeText(text)}»</blockquote>`
      : `<p>${escapeText(text)}</p>`}
    <a class="history-source" href="${escapeText(url)}" target="_blank" rel="noopener">${escapeText(credit)}</a>
  </div>`;
}

export function historyGallery(voyage, current) {
  const collection = archive[voyage.id];
  if (!collection) return '';

  const { figures, excerpts } = collection;
  const selected = figures.filter(({ chapters }) => chapters.includes(current.id));
  const extra = figures.filter((figure) => !selected.includes(figure));
  const excerpt = excerpts[current.id];

  return `<section class="history-gallery" aria-labelledby="history-heading">
    <h3 id="history-heading">Из архива экспедиции</h3>
    ${selected.length ? archiveGrid(selected) : ''}
    ${excerpt ? archiveExcerpt(excerpt) : ''}
    ${extra.length ? `<details class="history-more">
      <summary>${selected.length ? 'Другие материалы экспедиции' : 'Открыть архив'}</summary>
      ${archiveGrid(extra)}
    </details>` : ''}
  </section>`;
}
