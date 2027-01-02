import { escape as h } from '../data-service.js';
import { folio } from './index.js?book=28';
import { bridgeDiagram, bridges, engraving, overview as ankhOverview } from './ankh-diagram.js';
import { echoCrop, echoImage, echoLabels, echoOriginal, echoPlaces } from './echo-labels.js';
import { narniaCompareMap, narniaPlaces } from './narnia-compare.js';

const paths = {
  search: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  fit: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  arrow: '<path d="M5 16 16 5M8 5h8v8"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  minus: '<path d="M4 12h16"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const normalize = value => value.toLocaleLowerCase('ru').trim().replaceAll('ё','е');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const overviews = new Map([[engraving, ankhOverview], [echoImage, 'editorial/folios/echo-overview.webp']]);
function img(url, width, height) {
  // Paint a small copy beneath the original while the detailed sheet is in transit.
  const layer = src => `<image href="${h(src)}" width="${width}" height="${height}"/>`;
  const preview = overviews.get(url);
  return (preview ? layer(preview) : '') + layer(url);
}
const ring = (x, y, rx, ry, angle = 0) => `<g transform="translate(${x} ${y})rotate(${angle})" fill="none"><ellipse rx="${rx}" ry="${ry}" stroke="#fff9df" stroke-width="5" vector-effect="non-scaling-stroke"/><ellipse rx="${rx}" ry="${ry}" stroke="#15554b" stroke-width="2" vector-effect="non-scaling-stroke"/></g>`;

const narniaGroups = [
  ['Страны', [4, 6, 16]], ['Города и замки', [5, 0, 15, 13]],
  ['Области', [3, 14, 11, 10, 12]], ['Водоёмы и реки', [1, 9, 7]], ['Острова', [2, 17, 8]],
];
const ankhPlaces = [
  ['Бугор', 397, 175, 428, 777], ['Озеро Морт', 537, 174, 769, 703],
  ['Саторская площадь', 618, 233, 1012, 887], ['Незримый Университет', 635, 267, 1167, 977],
  ['Дворец Патриция', 698, 313, 1280, 1105], ['Ипподром', 399, 391, 430, 1342],
  ['Остров Богов', 615, 440, 1028, 1520], ['Гад-парк', 489, 542, 640, 1990],
  ['Тени', 665, 635, 1120, 2315], ['Скотный рынок', 670, 680, 1210, 2550],
];
const ankhOriginal = [
  [2106,651], [1985,771], [1883,968], [1782,1204], [1920,1363],
  [2333,1333], [2406,1489], [2138,1661], [1863,1784], [2017,2236],
];
const ankhDescription = 'От озера Морт <b>2</b> по Водной улице можно пройти через мост <b class="crossing">12</b> к Саторской площади <b>3</b>.';
const narniaTips = [
  'Найди остров Галма (Galma) на обеих картах. Чуть левее, на берегу, стоит замок. На книжной карте его башни закрывают устье реки.',
  'Проследи путь Великой реки до моря. Какой замок стоит у её устья?',
  'Найди на берегу ближайший к Галме замок. На какой карте пролив между островом и берегом кажется шире?',
  'На книжной карте болота выделены жёлтым. Каким цветом их изобразили на иллюстрации?',
  'Проследи по карте границу между Нарнией и Орландией. Что разделяет эти две страны?',
];
const supported = new Set(['narnia','ankh_morpork','echo_city']);
const href = (id, state = '') => `#/atlas/books/${id}${state ? '/' + state : ''}`;
export function liveFolio(map, options, state) {
  if (!supported.has(map.id)) return '';
  return `<folio-reader class="folio-reader" data-id="${map.id}" data-title="${h(map.title)}" data-source="assets/${h(map.asset)}" data-state="${h(state)}">
    <div class="folio-reader-bar">
      <div class="folio-reader-title"><a href="#/atlas/books">${icon('left')}Книжные миры</a><h1>${h(map.title)}</h1></div>
      <nav class="folio-reader-tabs" aria-label="Виды карты"></nav>
      <div class="folio-reader-tools"></div>
    </div>
    <div class="folio-reader-body"></div>
    <details class="folio-reader-sources"><summary>Источники и другие карты</summary>
      <p><a data-folio-original href="assets/${h(map.id === 'echo_city' ? 'assets/book_worlds/echo_city_web.webp' : map.asset)}" target="_blank" rel="noopener">Открыть исходную карту ${icon('arrow')}</a></p>
      ${map.id === 'echo_city' ? `<p><a href="${echoImage}" target="_blank" rel="noopener">Открыть полную иллюстрацию Ехо ${icon('arrow')}</a></p>` : ''}
      ${map.id === 'ankh_morpork' ? `<p><a href="${engraving}" target="_blank" rel="noopener">Открыть полную гравюру ${icon('arrow')}</a></p>` : ''}
      <label>Карта книжного мира <select data-atlas-map>${options}</select></label>
    </details>
  </folio-reader>`;
}

class FolioReader extends HTMLElement {
  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;
    const id = this.dataset.id;
    this.isNarnia = id === 'narnia';
    this.isAnkh = id === 'ankh_morpork';
    this.isEcho = id === 'echo_city';
    this.tab = this.isAnkh ? 'bridges' : 'art';
    this.filter = '';
    this.layer = 'all';
    this.labelMode = true;
    this.sidebar = true;
    this.index = this.isAnkh ? 11 : this.isEcho ? 0 : -1;
    this.page = 0;
    this.zoom = this.isEcho ? 1.96 : 1;
    this.panel = this.querySelector('.folio-reader-body');
    this.tabs = this.querySelector('.folio-reader-tabs');
    this.tools = this.querySelector('.folio-reader-tools');
    this.onClick = this.onClick.bind(this);
    this.addEventListener('click', this.onClick);
    this.addEventListener('keydown', event => this.key(event));
    this.addEventListener('input', event => this.input(event));
    this.addEventListener('change', event => this.change(event));
    this.addEventListener('pointerdown', event => this.pointerDown(event));
    this.addEventListener('pointermove', event => this.pointerMove(event));
    this.addEventListener('pointerup', event => this.pointerEnd(event));
    this.addEventListener('pointercancel', event => this.pointerEnd(event));
    this.addEventListener('wheel', event => {
      if (!event.target.closest('.folio-reader-map:focus-within') && !event.ctrlKey) return;
      if (!event.target.closest('.folio-reader-map')) return;
      event.preventDefault();
      this.setZoom(this.zoom * (event.deltaY < 0 ? 1.16 : 1 / 1.16));
    }, { passive: false });
    this.resize = new ResizeObserver(() => this.paintView());
    const state = this.dataset.state;
    const initial = this.isNarnia
      ? { 'cair-paravel': ['art', 0], compare: ['compare', 0], original: ['original', -1] }[state]
      : this.isAnkh
        ? { 'water-bridge': ['engraving', 11], engraving: ['engraving', -1], original: ['original', -1] }[state]
        : { original: ['original', 0] }[state];
    if (initial) {
      [this.tab, this.index] = initial;
      if (this.isAnkh && this.index === 11 && this.tab === 'engraving') this.filter = 'Водный';
      if (this.isNarnia && this.index === 0 && this.tab === 'art') this.filter = 'Кэр';
      this.layer = this.isAnkh && this.index === 11 ? 'bridges' : 'all';
    }
    this.positionPlace();
    this.draw();
  }

  disconnectedCallback() {
    this.resize?.disconnect();
  }

  get places() {
    if (this.isNarnia) return narniaPlaces.map(([name, english, rx, ry, bx, by]) => ({ name, english, point: [rx, ry], scheme: [bx, by] }));
    if (this.isEcho) return echoPlaces;
    return [
      ...ankhPlaces.map(([name, x, y, bx, by]) => ({ name, point: [x, y], scheme: [bx, by] })),
      ...bridges.map(([name, x, y, angle], i) => ({ name, point: [x, y], scheme: ankhOriginal[i], angle })),
    ];
  }

  get picture() {
    if (this.isNarnia) return this.tab === 'original'
      ? [this.dataset.source, 1080, 1600, 'Нарния и соседние страны. Книжная карта Паулины Бейнс']
      : ['editorial/folios/narnia.webp', 1536, 1024, 'Нарния и соседние страны. Иллюстрация Геоквеста'];
    if (this.isEcho) return this.tab === 'original'
      ? [echoOriginal, 950, 800, 'Исходная схема Ехо']
      : [echoImage, 3840, 2991, 'Иллюстрация города Ехо. Расположение домов условное.'];
    return this.tab === 'original'
      ? [this.dataset.source, 4050, 3071, 'Улицы Анк-Морпорка. Книжная карта']
      : [engraving, 1212, 808, 'Улицы Анк-Морпорка. Гравюра'];
  }

  get sideLabel() { return this.isEcho ? 'избранное' : 'указатель'; }

  draw() {
    this.resize.disconnect();
    this.dataset.tab = this.tab;
    this.dataset.sidebar = String(this.sidebar);
    this.paintTabs();
    this.tools.innerHTML = this.tab === 'bridges'
      ? `<button type="button" data-folio-action="whole-engraving">Вся гравюра ${icon('fit')}</button>`
      : `${this.tab === 'compare'
        ? `<button type="button" data-folio-action="dictionary">${icon('search')} Все 18 мест</button>`
        : `${this.isEcho && this.tab === 'art' ? `<select aria-label="Подписи на карте" data-folio-labels><option value="all"${this.labelMode ? ' selected' : ''}>Все подписи</option><option value="none"${this.labelMode ? '' : ' selected'}>Подписи иллюстрации</option></select>` : ''}
           ${this.isAnkh && this.tab === 'engraving' ? '<button type="button" data-folio-action="fit">Весь лист</button>' : ''}
           <button type="button" data-folio-action="index" aria-expanded="${this.sidebar}">${this.sidebar ? 'Скрыть ' + this.sideLabel : `Показать ${this.sideLabel}`}</button>`}
      <div class="folio-reader-scale"><button type="button" data-folio-action="minus" aria-label="Уменьшить">${icon('minus')}</button><button type="button" data-folio-action="fit" aria-label="Исходный масштаб" class="folio-reader-percent">100%</button><button type="button" data-folio-action="plus" aria-label="Увеличить">${icon('plus')}</button></div>
      <button type="button" data-folio-action="full" aria-label="Во весь экран">${icon('fit')}</button>`;
    if (this.tab === 'bridges') {
      this.drawBridge();
      return;
    }
    if (this.tab === 'compare') {
      this.drawCompare();
      return;
    }
    this.panel.innerHTML = `<section class="folio-reader-map-area"><div class="folio-reader-map">
      <svg tabindex="0" role="img" aria-label="${h(this.picture[3])}" aria-description="Стрелки перемещают карту. Плюс и минус меняют масштаб. Home показывает всю карту."><g></g></svg>
    </div>${this.isAnkh && this.tab === 'engraving' ? '<div class="folio-engraving-places"><strong>Места на гравюре</strong>' + ankhPlaces.slice(0,4).map(([name], i) => `<button type="button" data-folio-place="${i}"><b>${i+1}</b>${name}</button>`).join('') + '</div>' : ''}</section>
    <aside class="folio-reader-index"${this.sidebar ? '' : ' hidden'}>
      <div class="folio-index-head"><h2>${this.isEcho ? 'Избранные места' : 'Указатель'}</h2><span role="status" data-folio-count></span></div>
      <label class="folio-reader-search"><input type="search" name="folio-query" aria-label="${this.isEcho ? 'Поиск в избранном' : 'Найти место'}" placeholder="${this.isEcho ? 'Поиск в избранном' : 'Найти место'}" value="${h(this.filter)}">${icon('search')}</label>
      ${this.isAnkh ? `<div class="folio-reader-filters" aria-label="Тип места">${[['all','Все'],['places','Места'],['bridges','Мосты']].map(([id, text]) => `<button type="button" data-folio-filter="${id}" aria-pressed="${id === this.layer}">${text}</button>`).join('')}</div>` : ''}
      <div class="folio-index-results"></div><div class="folio-reader-context"></div><div class="folio-reader-mini-wrap"></div>
    </aside>`;
    this.map = this.panel.querySelector('.folio-reader-map > svg');
    this.mapContent = this.map.firstElementChild;
    this.paintMap();
    this.paintIndex();
    this.resize.observe(this.map);
  }

  paintTabs() {
    const narniaTabs = this.tab === 'art'
      ? this.index < 0
        ? [['art','Иллюстрация'],['original','Книжная карта']]
        : [['art','Иллюстрация'],['compare','Сравнить с книжной картой']]
      : [['art','Иллюстрация'],['original','Книжная карта'],['compare','Сравнить']];
    const modes = this.isNarnia ? narniaTabs
      : this.isAnkh ? [['bridges','Схема мостов'],['engraving','Гравюра'],['original','Книжная карта']]
        : [['art','Иллюстрация'],['original','Исходная схема']];
    this.tabs.innerHTML = modes.map(([mode, name]) => `<button type="button" data-folio-tab="${mode}" aria-pressed="${mode === this.tab}">${name}</button>`).join('');
  }

  drawBridge() {
    this.map = undefined;
    const selected = this.index < 10 ? 11 : this.index;
    const [name, x, y, angle] = bridges[selected - 10];
    const center = selected === 11 ? [583,217] : [x,y];
    const text = selected === 11
      ? 'Водная улица пересекает Анк по мосту № 12. Выше на плане, у изгиба реки, виден Деревянный мост № 11.'
      : 'Мост № ' + (selected + 1) + ' пересекает реку Анк. На гравюре можно рассмотреть соседние улицы и мосты.';
    this.panel.innerHTML = `<div class="folio-bridge-diagram">${bridgeDiagram(selected - 10)}</div>
      <aside class="folio-bridge-detail">
        <div class="folio-index-head"><strong>Фрагмент гравюры</strong><div class="folio-pagers">
          <button type="button" data-folio-action="prev-bridge" aria-label="Предыдущий мост">${icon('left')}</button>
          <button type="button" data-folio-action="next-bridge" aria-label="Следующий мост">${icon('right')}</button>
        </div></div>
        <div class="folio-bridge-info" aria-live="polite"><h2>${name} <small>№ ${selected + 1}</small></h2>
          <svg role="img" aria-label="${name} на гравюре" viewBox="${center[0] - 107} ${center[1] - 68} 214 136" preserveAspectRatio="xMidYMid slice">${img(engraving, 1212, 808)}${ring(x,y,17,7,angle)}</svg>
          <div class="folio-bridge-legend"><span><b>11–20</b> Мосты</span><span><b>1–10</b> Достопримечательности</span></div>
          <p>${text}</p>
          <button type="button" class="folio-primary" data-folio-action="zoom-bridge">Рассмотреть мост ${icon('arrow')}</button>
        </div>
        <p class="folio-bridge-prompt">Выбери мост на схеме, чтобы увидеть его на гравюре.</p>
      </aside>`;
  }

  drawCompare() {
    this.map = undefined;
    this.panel.innerHTML = `<div class="folio-compare-pair"></div><div class="folio-selected-pair" role="status"></div><p class="folio-compare-tip"></p>
      <div class="folio-compare-shelf"><div class="folio-index-head"><h2>Сравнить места</h2><div class="folio-pagers">
      <button type="button" data-folio-action="prev-places" aria-label="Предыдущие места">${icon('left')}</button>
      <button type="button" data-folio-action="next-places" aria-label="Следующие места">${icon('right')}</button>
      </div></div><div class="folio-compare-buttons"></div></div>
      <dialog class="folio-dictionary"><div class="folio-index-head"><h2>Словарь карты</h2><button type="button" data-folio-action="close-dictionary">Закрыть</button></div>
        <label class="folio-reader-search"><input type="search" name="folio-query" placeholder="Искать по-русски или по-английски" aria-label="Найти место">${icon('search')}</label><div class="folio-dictionary-results"></div>
      </dialog>`;
    this.paintCompare();
  }

  paintCompare() {
    const { name, english } = this.places[this.index];
    const pair = this.panel.querySelector('.folio-compare-pair');
    pair.innerHTML = [false,true].map(original => `<section><div class="folio-index-head">
      <h2${original ? ' lang="en"' : ''}>${original ? english : name}</h2>
      <div><span>${original ? 'Карта Паулины Бейнс' : 'Иллюстрация Геоквеста'}</span>
      ${original ? `<button type="button" data-folio-action="labels" aria-pressed="${this.labelMode}">${this.labelMode ? '✓ ' : ''}Подписи</button>` : ''}</div>
    </div>${narniaCompareMap(this.index, original, 1 / this.zoom, this.labelMode)}</section>`).join('');
    this.panel.querySelector('.folio-selected-pair').innerHTML =
      `<strong>${h(name)}</strong><span aria-hidden="true"> · </span><i lang="en">${h(english)}</i>`;
    this.panel.querySelector('.folio-compare-tip').textContent = narniaTips[this.index] || 'На обеих картах выделено одно и то же место. Сравни очертания берегов и расположение гор.';
    this.paintShelf();
    this.paintTools();
  }

  paintShelf() {
    this.panel.querySelector('.folio-compare-buttons').innerHTML = this.places.slice(this.page, this.page + 5)
      .map(({name,english}, i) => `<button type="button" data-folio-place="${this.page + i}" aria-pressed="${this.index === this.page + i}"><strong>${name}</strong><i lang="en">${english}</i></button>`).join('');
    this.querySelector('[data-folio-action="prev-places"]').disabled = !this.page;
    this.querySelector('[data-folio-action="next-places"]').disabled = this.page >= this.places.length - 5;
  }

  paintDictionary() {
    const value = normalize(this.querySelector('.folio-dictionary input').value);
    this.querySelector('.folio-dictionary-results').innerHTML = this.places.map(({name,english},i) => normalize(name + ' ' + english).includes(value)
      ? `<button type="button" data-folio-place="${i}"><strong>${name}</strong><i lang="en">${english}</i></button>` : '').join('') || '<p role="status">Место не найдено.</p>';
  }

  paintMap() {
    const [src, width, height] = this.picture;
    let overlays = '';
    const selected = this.places[this.index];
    const point = selected && selected[this.tab === 'original' ? 'scheme' : 'point'];
    if (this.isNarnia && this.tab === 'art' && this.labelMode) {
      const artwork = folio({ id:'narnia', title:this.dataset.title }).artwork;
      const labels = new DOMParser().parseFromString(artwork.slice(artwork.indexOf('<svg')), 'image/svg+xml').documentElement;
      labels.setAttribute('width', '1536');
      labels.setAttribute('height', '1024');
      if (this.index === 0 && this.zoom >= 1.38 && this.zoom <= 1.8) {
        const included = new Set(["Эттинсмур","Болотные земли","НАРНИЯ","Великая река","Семь островов","Галма","Кэр-Паравел","Восточное море","Анвард","Великая пустыня"]);
        for (const text of labels.querySelectorAll('text')) {
          const name = text.textContent;
          if (!included.has(name)) { text.remove(); continue; }
          if (name === 'НАРНИЯ') { text.setAttribute('transform','translate(500 391)'); text.setAttribute('font-size','31'); }
          if (name === 'Великая река') text.setAttribute('transform','translate(526 476)');
          if (name === 'Кэр-Паравел') {
            text.setAttribute('class','town folio-highlight-name');
            text.setAttribute('transform','translate(774 557)');
            text.setAttribute('font-size','28');
          }
          if (name === 'Восточное море') { text.setAttribute('transform','translate(1076 533) rotate(-6)'); text.setAttribute('font-size','28'); }
          if (name === 'Галма') text.setAttribute('transform','translate(911 446)');
        }
      }
      overlays = labels.outerHTML;
    }
    if (this.isEcho && this.tab === 'art' && this.labelMode) overlays += echoLabels(this.index);
    if (point && !this.whole && !(this.isEcho && this.tab === 'art' && this.labelMode && this.index === 0)) {
      const [x,y] = point;
      const [rx,ry] = this.isAnkh ? this.index >= 10 ? [15,7] : [13,13]
        : this.isNarnia ? this.index === 0 ? [30,27] : [24,21]
          : this.tab === 'original' ? [13,9] : this.index === 0 ? [259,71] : [57,40];
      overlays += ring(x,y,rx,ry, selected.angle ?? (this.isEcho && this.index === 0 ? 7 : 0));
      if (this.isAnkh && this.tab === 'engraving' && this.index >= 10) {
        const tag = selected.name;
        const w = Math.max(55, tag.length * 3.8);
        overlays += `<g class="folio-engraving-tag" transform="translate(${x+16} ${y-29})"><rect width="${w}" height="16" rx="2"/><text x="${w/2}" y="10.5">${h(tag)}</text></g>`;
      }
    }
    this.mapContent.innerHTML = img(src,width,height) + overlays;
    this.paintView();
  }

  paintIndex() {
    const count = this.querySelector('[data-folio-count]');
    const found = this.querySelector('.folio-index-results');
    const context = this.querySelector('.folio-reader-context');
    const selected = this.places[this.index];
    const term = normalize(this.filter);
    let places = this.places.map(({name,english},i) => [name,english,i]);
    if (this.isEcho && !term) places = places.slice(0,6);
    if (term) places = places.filter(([name, english]) => normalize(name + (english ? ' ' + english : '')).includes(term));
    if (this.isAnkh && this.layer !== 'all') places = places.filter(([, , i]) => this.layer === 'bridges' ? i >= 10 : i < 10);
    count.textContent = this.isEcho || this.isNarnia && term ? '' : term ? places.length === 1 && this.layer === 'bridges' ? 'Найден 1 мост' : `Найдено: ${places.length}` : this.isNarnia ? '18 мест' : `${places.length} из 20`;
    const row = (name, i) => `<button type="button" class="folio-index-row" data-folio-place="${i}" aria-pressed="${i === this.index}">
      ${this.isAnkh ? `<b class="${i >= 10 ? 'is-bridge' : 'is-landmark'}">${i+1}</b>` : ''}<span>${h(name)}</span>${icon('right')}</button>`;
    const groups = this.isNarnia && !term;
    found.innerHTML = groups ? narniaGroups.map(([label, indices], j) => `<div class="folio-index-group group-${j}"><h3>${label}</h3><div>${indices.map(i => row(this.places[i].name,i)).join('')}</div></div>`).join('')
      : places.map(([name,,i]) => row(name,i) + (this.isEcho && i === 0 && this.index === 0 ? '<p class="folio-echo-note">Мост ведёт через Хурон к площади Побед Гурига VII. Дома на рисунке показаны условно.</p>' : '')).join('') || '<p role="status">Место не найдено.</p>';
    context.innerHTML = '';
    if (selected && !this.whole) {
      if (this.isNarnia && this.index === 0) context.innerHTML = '<p>Замок стоит на берегу Восточного моря, там, где в него впадает Великая река.</p>';
      if (this.isAnkh && this.index >= 10) {
        const neighbors = [this.index-1,this.index+1].filter(i => i >= 10 && i < 20);
        context.innerHTML = `<p>${this.index === 11 ? ankhDescription : h(selected.name) + ' пересекает реку Анк.'}</p>
        <div class="folio-bridge-neighbors"><strong>Соседние мосты</strong>${neighbors.map(i => row(this.places[i].name,i)).join('')}</div>`;
      }
      if (this.isEcho && this.index !== 0) context.innerHTML = '<p class="folio-echo-note">Дома на рисунке показаны условно.</p>';
    }
    if (this.isNarnia && (this.index >= 0 || this.tab === 'original')) context.innerHTML += '<small>Геоквест · По мотивам карты Паулины Бейнс</small>';
    const mini = this.querySelector('.folio-reader-mini-wrap');
    if (this.zoom <= 1 && this.tab !== 'original') {
      mini.replaceChildren();
      return;
    }
    const [src, w, height] = this.picture;
    mini.innerHTML = `<div class="folio-index-head"><strong>${this.isAnkh ? 'Обзор плана' : 'Вся карта'}</strong><button type="button" data-folio-action="fit">К обзору ${icon('arrow')}</button></div>
    <svg class="folio-reader-mini" tabindex="0" role="img" aria-label="Обзор карты. Нажми на место, чтобы переместить рамку." viewBox="0 0 ${w} ${height}">${img(src,w,height)}<rect class="folio-mini-halo"/><rect/><circle r="${Math.max(w,height)*.019}"/></svg>
    ${this.isEcho ? '<small>Перемещай рамку по карте.</small>' : this.isAnkh ? '<small>Геоквест · По мотивам плана «Улицы Анк-Морпорка»</small>' : ''}`;
    this.paintView();
  }

  paintTools() {
    const badge = this.tools.querySelector('.folio-reader-percent');
    if (!badge) return;
    badge.textContent = `${Math.round(this.zoom*100)}%`;
    this.tools.querySelector('[data-folio-action="minus"]').disabled = this.zoom <= 1;
    this.tools.querySelector('[data-folio-action="plus"]').disabled = this.zoom >= (this.tab === 'compare' ? 2.5 : 8);
  }

  paintView() {
    if (!this.map?.isConnected) return;
    const frame = this.map.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const [,w,h] = this.picture;
    const waterBridge=this.isAnkh && this.tab==='engraving' && this.index===11 && this.zoom>1;
    const factor = (waterBridge?frame.width/w:Math.min(frame.width/w, frame.height/h)) * this.zoom;
    const width = frame.width / factor;
    const height = frame.height / factor;
    const [a,b] = this.center || [w/2,h/2];
    const x = width >= w ? (w-width)/2 : clamp(a-width/2,0,w-width);
    const y = height >= h ? (h-height)/2 : clamp(b-height/2,0,h-height);
    this.box = [x,y,width,height];
    this.map.dataset.magnified = String(this.zoom > 1);
    this.map.setAttribute('viewBox', this.box.join(' '));
    const rect = this.querySelector('.folio-reader-mini rect:last-of-type');
    if (rect) {
      const coords = {x:Math.max(0,x), y:Math.max(0,y), width:Math.min(width,w), height:Math.min(height,h)};
      for (const [attr,val] of Object.entries(coords)) {
        rect.setAttribute(attr,val);
        rect.previousElementSibling.setAttribute(attr,val);
      }
      const dot = rect.nextElementSibling;
      const point = !this.whole && this.places[this.index]?.[this.tab === 'original' ? 'scheme' : 'point'];
      dot.setAttribute('visibility',point ? 'visible' : 'hidden');
      if (point) { dot.setAttribute('cx',point[0]); dot.setAttribute('cy',point[1]); }
    }
    this.paintTools();
  }

  positionPlace() {
    this.whole = this.index < 0;
    this.center = null;
    this.zoom = 1;
    const place = this.places[this.index];
    if (!place || this.tab === 'bridges' || this.tab === 'compare') return;
    this.center = place[this.tab === 'original' ? 'scheme' : 'point'];
    this.zoom = this.isNarnia ? 1.52 : this.isAnkh ? 3.3 : 1.96;
    if (this.isNarnia && this.index === 0 && this.tab === 'art') this.center = [774, 555];
    if (this.isAnkh && this.index === 11 && this.tab === 'engraving') this.center = [499, 167];
    if (this.isEcho && this.index === 0 && this.tab === 'art') this.center = [echoCrop[0] + echoCrop[2]/2, echoCrop[1] + echoCrop[3]/2];
  }

  updateLink() {
    let state = this.tab === 'original' ? 'original' : this.tab === 'compare' ? 'compare' : '';
    if (this.isAnkh && this.tab === 'engraving') state = this.index === 11 ? 'water-bridge' : 'engraving';
    if (this.isNarnia && this.tab === 'art' && this.index === 0) state = 'cair-paravel';
    history.replaceState(history.state, '', href(this.dataset.id,state));
  }

  setTab(tab) {
    this.tab = tab;
    this.filter = '';
    this.layer = 'all';
    if (tab === 'bridges' && this.index < 10) this.index = 11;
    if (tab === 'compare' && this.index < 0) this.index = 0;
    this.positionPlace();
    this.draw();
    this.updateLink();
    this.querySelector(`[data-folio-tab="${tab}"]`)?.focus({preventScroll:true});
  }

  setPlace(index) {
    const dialog = this.querySelector('.folio-dictionary');
    if (dialog?.open) dialog.close();
    this.index = index;
    this.paintTabs();
    this.positionPlace();
    this.updateLink();
    if (this.tab === 'compare') {
      if (index < this.page || index >= this.page + 5) this.page = Math.min(13,Math.floor(index/5)*5);
      this.paintCompare();
    } else if (this.tab === 'bridges') {
      this.drawBridge();
    } else {
      this.paintMap();
      this.paintIndex();
    }
  }

  setZoom(zoom) {
    const previous = this.zoom;
    this.zoom = clamp(zoom, 1, this.tab === 'compare' ? 2.5 : 8);
    if (this.tab === 'compare') this.paintCompare();
    else {
      this.paintMap();
      if ((previous <= 1) !== (this.zoom <= 1)) this.paintIndex();
    }
  }

  fit() {
    this.whole = true;
    this.center = null;
    this.filter = '';
    this.index = -1;
    this.paintTabs();
    this.updateLink();
    if (this.tab === 'compare') { this.index = 0; this.setZoom(1); return; }
    const input = this.querySelector('input[name="folio-query"]');
    if (input) input.value = '';
    this.setZoom(1);
    this.paintIndex();
  }

  async onClick(event) {
    const control = event.target.closest('[data-folio-tab], [data-folio-action], [data-folio-filter], [data-folio-place], [data-folio-bridge]');
    if (!control || !this.contains(control)) return;
    const { folioTab: tab, folioAction: action, folioFilter: filter, folioPlace: place, folioBridge: bridge } = control.dataset;
    if (tab) return this.setTab(tab);
    if (place !== undefined || bridge !== undefined) {
      const index = bridge === undefined ? +place : +bridge + 10;
      this.setPlace(index);
      this.querySelector(bridge === undefined ? `[data-folio-place="${index}"]` : `[data-folio-bridge="${bridge}"]`)?.focus({preventScroll:true});
      return;
    }
    if (filter) {
      this.layer = filter;
      for (const button of this.querySelectorAll('[data-folio-filter]')) button.setAttribute('aria-pressed', button === control);
      return this.paintIndex();
    }
    if (action === 'index') {
      this.sidebar = !this.sidebar;
      this.dataset.sidebar = this.sidebar;
      control.setAttribute('aria-expanded', this.sidebar);
      control.textContent = (this.sidebar ? 'Скрыть ' : 'Показать ') + this.sideLabel;
      this.querySelector('.folio-reader-index').hidden = !this.sidebar;
    } else if (action === 'fit') this.fit();
    else if (action === 'plus' || action === 'minus') this.setZoom(this.zoom * (action === 'plus' ? 1.28 : 1/1.28));
    else if (action === 'full') {
      try {
        if (document.fullscreenElement === this) await document.exitFullscreen();
        else await this.requestFullscreen();
      } catch {
        this.classList.toggle('folio-expanded');
      }
    } else if (action === 'dictionary') {
      this.paintDictionary();
      this.querySelector('.folio-dictionary').showModal();
      this.querySelector('.folio-dictionary input').focus();
    } else if (action === 'close-dictionary') this.querySelector('.folio-dictionary').close();
    else if (action === 'labels') {
      this.labelMode = !this.labelMode;
      this.paintCompare();
      this.querySelector('[data-folio-action="labels"]').focus({preventScroll:true});
    } else if (action === 'prev-places' || action === 'next-places') {
      this.page = clamp(this.page + (action === 'prev-places' ? -5 : 5),0,this.places.length-5);
      this.paintShelf();
    } else if (action === 'prev-bridge' || action === 'next-bridge') {
      this.setPlace(10 + ((this.index-10 + (action === 'prev-bridge' ? 9 : 1)) % 10));
      this.querySelector(`[data-folio-action="${action}"]`).focus({preventScroll:true});
    } else if (action === 'whole-engraving' || action === 'zoom-bridge') {
      if (action === 'whole-engraving') this.index = -1;
      this.setTab('engraving');
      if (action === 'zoom-bridge') {
        const name = this.places[this.index].name;
        this.filter = this.index === 11 ? 'Водный' : name;
        this.layer = 'bridges';
        this.draw();
      }
    }
  }

  input(event) {
    if (event.target.name !== 'folio-query') return;
    if (this.tab === 'compare') this.paintDictionary();
    else {
      this.filter = event.target.value;
      this.paintIndex();
    }
  }

  change(event) {
    if (!event.target.matches('[data-folio-labels]')) return;
    this.labelMode = event.target.value === 'all';
    this.paintMap();
  }

  key(event) {
    const bridge = event.target.closest('[data-folio-bridge]');
    if (bridge && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      const index = Number(bridge.dataset.folioBridge);
      this.setPlace(index + 10);
      this.querySelector(`[data-folio-bridge="${index}"]`).focus();
      return;
    }
    if (event.target !== this.map && !event.target.matches('.folio-reader-mini')) return;
    if (event.key === 'Home') this.fit();
    else if (event.key === '+' || event.key === '=') this.setZoom(this.zoom * 1.28);
    else if (event.key === '-' || event.key === '−') this.setZoom(this.zoom / 1.28);
    else {
      const steps = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
      const step = steps[event.key];
      if (!step || !this.box) return;
      const [x,y,w,h] = this.box;
      this.center = [x+w/2 + w*step[0]/6,y+h/2 + h*step[1]/6];
      this.paintView();
    }
    event.preventDefault();
  }

  pointerDown(event) {
    const area = event.target.closest('.folio-reader-map svg, .folio-reader-mini');
    if (!area || event.button !== 0 || this.zoom <= 1 || !this.box) return;
    if (this.gesture && this.gesture.area === area && this.gesture.points.size === 1 && area === this.map) {
      this.gesture.points.set(event.pointerId, [event.clientX,event.clientY]);
      const [[x,y],[a,b]] = this.gesture.points.values();
      this.gesture.initialDistance = Math.max(1,Math.hypot(x-a,y-b));
      this.gesture.zoom = this.zoom;
      area.setPointerCapture(event.pointerId);
      return;
    }
    if (this.gesture) return;
    const [x,y,w,h] = this.box;
    this.gesture = { area, points:new Map([[event.pointerId,[event.clientX,event.clientY]]]),
      start:[event.clientX,event.clientY], center:[x+w/2,y+h/2], box:[w,h] };
    area.setPointerCapture(event.pointerId);
    if (area !== this.map) this.pointerMove(event);
  }

  pointerMove(event) {
    const gesture = this.gesture;
    if (!gesture?.points.has(event.pointerId)) return;
    gesture.points.set(event.pointerId,[event.clientX,event.clientY]);
    if (gesture.points.size === 2) {
      const [[x,y],[a,b]] = gesture.points.values();
      this.setZoom(gesture.zoom*Math.hypot(x-a,y-b)/gesture.initialDistance);
      return;
    }
    const rect = gesture.area.getBoundingClientRect();
    if (gesture.area === this.map) {
      const [a,b] = gesture.start;
      const [x,y] = gesture.center;
      this.center = [x-(event.clientX-a)*gesture.box[0]/rect.width,y-(event.clientY-b)*gesture.box[1]/rect.height];
    } else {
      const inverse = gesture.area.getScreenCTM()?.inverse();
      if (!inverse) return;
      const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse);
      this.center = [point.x,point.y];
    }
    this.paintView();
  }

  pointerEnd(event) {
    const gesture = this.gesture;
    if (!gesture?.points.delete(event.pointerId)) return;
    if (gesture.points.size) {
      const [x,y,w,h] = this.box;
      Object.assign(gesture,{ start:[...gesture.points.values()][0], center:[x+w/2,y+h/2], box:[w,h] });
    } else this.gesture = null;
  }
}

if (!customElements.get('folio-reader')) customElements.define('folio-reader', FolioReader);
