import { json } from '../data-service.js';
import { guideControl, refreshGuideData, setupGuide, updateGuideToolbar, updateSecondary } from './atlas-guide.js';
import { hasRegionalRelief } from './atlas-regions.js';
import { tracks, trackBranches } from '../trails/tracks.js';
import { basemaps, legend, overlays, voyageInfo } from './atlas-labels.js';
import { asset, clamp, pickCountry, prepareGeography, projection, renderScene, wrapLongitude } from './atlas-scene.js';

const maxZoom = 12;
const zoomStep = 1.48;
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const swatches = (items) => items.map(([color, name]) => {
  const sample = color.startsWith('#') ? `style="--wa-swatch:${color}"` : `data-symbol="${color}"`;
  return `<span class="wa-key"><i ${sample} aria-hidden="true"></i>${name}</span>`;
}).join('');

function fetchData(name) {
  return fetch(asset(name)).then(response => {
    if (!response.ok) throw new Error(`Unable to read ${name} (${response.status})`);
    return response.json();
  });
}

let geographicData;
let countryData;

class WorldAtlas extends HTMLElement {
  static observedAttributes = ['country'];

  constructor() {
    super();
    this.mode = 'physical';
    this.maxZoom = maxZoom;
    this.theme = '';
    this.enabled = new Set(['water', 'peaks']);
    this.images = new Map();
    this.countryInfo = new Map();
    this.tracks = tracks;
    this.trackBranches = trackBranches;
    this.state = { zoom: 1, lon: 0, lat: 0, width: 0, height: 0 };
    this.pointers = new Map();
    this.hits = [];
    this.queue = this.queue.bind(this);
    this.resize = new ResizeObserver(() => this.measure());
  }

  connectedCallback() {
    if (!this.canvas) this.build();
    this.selected = this.getAttribute('country')?.toLowerCase() ?? '';
    this.resize.observe(this.canvas);
    this.measure();
    if (this.getAttribute("loading") === "lazy" && "IntersectionObserver" in window) {
      this.visibility = new IntersectionObserver(entries => {
        if (!this.isConnected || !entries.some(entry => entry.isIntersecting)) return;
        this.visibility.disconnect();
        this.loadGeography();
      });
      this.visibility.observe(this.canvas);
    } else this.loadGeography();
  }

  loadGeography() {
    geographicData ||= json('editorial/globe/geographic.json').then(prepareGeography).catch(error => {
      geographicData = undefined;
      throw error;
    });
    geographicData.then(geo => {
      this.geo = geo;
      this.dataStatus.hidden = true;
      if (this.pendingLocate) this.locate(this.pendingLocate);
      refreshGuideData(this);
      this.queue();
    }).catch(() => {
      this.dataStatus.textContent = 'Географические слои не загрузились. Обнови страницу, чтобы повторить попытку.';
    });
    countryData ||= fetchData('countries.json').then(countries => new Map(countries.map(c => [c.id, c]))).catch(error => {
      countryData = undefined;
      throw error;
    });
    countryData.then(countries => {
      this.countryInfo = countries;
      if (this.pendingLocate) this.locate(this.pendingLocate);
      refreshGuideData(this);
      this.queue();
    }).catch(() => {
      this.querySelector('[data-layer="cities"]').title = 'Крупные города доступны. Сведения о столицах не загрузились.';
    });
    document.fonts?.load('600 15px Spectral').then(this.queue).catch(() => {});
  }

  disconnectedCallback() {
    this.visibility?.disconnect();
    this.resize.disconnect();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  attributeChangedCallback(name, oldId, newId) {
    if (name !== 'country' || newId === oldId) return;
    this.selected = newId?.toLowerCase() ?? '';
    this.queue();
  }

  build() {
    const heading = 'Интерактивная карта мира';
    this.innerHTML = `
      <div class="wa-toolbar" aria-label="Слои карты">
        <div class="wa-bases" role="group" aria-label="Вид карты">
          ${Object.entries(basemaps).map(([id, label]) => `<button type="button" data-base="${id}" aria-pressed="false">${label}</button>`).join('')}
          ${['climate','biomes'].map(id => `<button type="button" data-layer="${id}" aria-pressed="false">${overlays[id][1]}</button>`).join('')}
        </div>
        <div class="wa-layers" role="group" aria-label="Дополнительные слои">
          ${['water','peaks','cities','voyages'].map(id => `<button type="button" data-layer="${id}" role="switch" aria-checked="false"><i aria-hidden="true"></i>${overlays[id][1]}</button>`).join('')}
          <button type="button" data-action="clear">Скрыть слои</button>
        </div>
        <div class="wa-itinerary" hidden>
          <select aria-label="Маршрут экспедиции">
            <option value="">Все маршруты</option>
            ${Object.keys(this.tracks).filter(id => voyageInfo[id]).map(id => `<option value="${id}">${voyageInfo[id][1]}</option>`).join('')}
          </select>
          <a class="textlink" href="#/expeditions">К экспедициям →</a>
        </div>
      </div>
      <div class="wa-frame">
        <canvas class="wa-canvas" tabindex="0" aria-label="${heading}" aria-description="Стрелки перемещают карту. Плюс и минус меняют масштаб. Enter выбирает страну в центре.">
          ${heading}. Стрелки перемещают карту, клавиши плюс и минус меняют масштаб, Home возвращает общий вид, Enter выбирает страну в центре.
        </canvas>
        <p class="wa-data-status" role="status">Загружаем географические слои…</p>
        <span class="wa-reticle" aria-hidden="true"></span>
        <div class="wa-navigation" role="group" aria-label="Управление картой">
          <span class="wa-north" role="img" aria-label="Север"><b aria-hidden="true">С</b><i aria-hidden="true"></i></span>
          <div class="wa-zoom">
            <button type="button" data-action="in" title="Приблизить (+)" aria-label="Приблизить">+</button>
            <button type="button" data-action="out" title="Отдалить (−)" aria-label="Отдалить">−</button>
          </div>
          <button class="wa-home" type="button" data-action="home" title="Весь мир (Home)" aria-label="Вернуться к общему виду">⌂</button>
        </div>
        <div class="wa-scale" aria-hidden="true"><span></span><i></i></div>
        <div class="wa-tip" hidden></div>
        <span class="wa-sr-only wa-announcement" role="status"></span>
      </div>
      <div class="wa-caption">
        <div class="wa-legend" aria-label="Легенда карты"></div>
        <output class="wa-coords" aria-label="Координаты центра и масштаб" aria-live="off"></output>
      </div>
      <div class="wa-extra-legend" hidden></div>
      <details class="wa-sources">
        <summary>Данные и управление</summary>
        <div class="wa-source-body">
          <p>Потяни карту для перемещения. Нажми на страну, чтобы открыть её карточку. Когда карта в фокусе, используй стрелки, <kbd>+</kbd>, <kbd>−</kbd>, <kbd>Home</kbd> и <kbd>Enter</kbd>. На сенсорном экране сведи или разведи два пальца.</p>
          <p>Равнопромежуточная цилиндрическая проекция. Линейный масштаб рассчитан вдоль параллели в центре карты. Цвета физической карты передают природный облик и тени рельефа.</p>
          <p>Рельеф, границы, гидрография, вершины и крупные города — <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener">Natural Earth</a>. Карта показывает картографическое представление Natural Earth. Пунктир отмечает спорные границы.</p>
          <p>Климатические группы за 1991–2020 годы — <a href="https://doi.org/10.1038/s41597-023-02549-6" target="_blank" rel="noopener">Beck et al. (2023)</a>, классификация Кёппена–Гейгера. Пунктирные параллели отмечают экватор, тропики и полярные круги.</p>
          <p>Наземные биомы — <a href="https://ecoregions.appspot.com/" target="_blank" rel="noopener">Ecoregions 2017</a>, Dinerstein et al. (2017). Карты климата и биомов адаптированы по <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
          <p>Пути экспедиций проложены схематически через исторические места остановок. Цветные подписи под картой выделяют отдельные маршруты.</p>
        </div>
      </details>`;

    this.canvas = this.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.hitContext = document.createElement('canvas').getContext('2d');
    this.tip = this.querySelector('.wa-tip');
    this.dataStatus = this.querySelector('.wa-data-status');
    this.legend = this.querySelector('.wa-legend');
    this.extra = this.querySelector('.wa-extra-legend');
    this.coords = this.querySelector('.wa-coords');
    this.scale = this.querySelector('.wa-scale');
    this.announcement = this.querySelector('.wa-announcement');
    this.zoomIn = this.querySelector('[data-action="in"]');
    this.zoomOut = this.querySelector('[data-action="out"]');
    this.itinerary = this.querySelector('.wa-itinerary');
    this.itinerary.querySelector('select').onchange = event => {
      this.activeRoute = event.target.value;
      this.updateToolbar();
      this.queue();
    };
    if (this.hasAttribute('data-guide-view')) setupGuide(this);
    this.updateToolbar();
    this.addEventListener('click', event => this.handleControl(event));
    for (const canvas of [this.canvas, this.other?.canvas].filter(Boolean)) {
      canvas.addEventListener('pointerdown', event => this.pointerDown(event));
      canvas.addEventListener('pointermove', event => this.pointerMove(event));
      canvas.addEventListener('pointerup', event => this.pointerEnd(event, true));
      canvas.addEventListener('pointercancel', event => this.pointerEnd(event, false));
      canvas.addEventListener('lostpointercapture', event => this.pointerEnd(event, false));
      canvas.addEventListener('pointerleave', () => this.clearHover());
      canvas.addEventListener('wheel', event => {
        if (!canvas.matches(':focus') && !event.ctrlKey) return;
        event.preventDefault();
        const [x, y] = this.local(event);
        this.setZoom(this.state.zoom * Math.exp(clamp(-event.deltaY, -150, 150) * .0035), x, y);
      }, { passive: false });
      canvas.addEventListener('keydown', event => this.key(event));
    }
  }

  handleControl(event) {
    const button = event.target.closest('button');
    if (!button || !this.contains(button)) return;
    if (this.guide && guideControl(this, button)) return;
    const { base, layer, action } = button.dataset;
    if (base) {
      this.mode = base;
      this.theme = '';
    } else if (layer === 'climate' || layer === 'biomes') {
      this.theme = layer;
    } else if (layer) {
      if (this.enabled.has(layer)) this.enabled.delete(layer);
      else this.enabled.add(layer);
    } else if (action === 'clear') {
      if (this.guide) this.enabled = new Set(this.scene?.layers ?? ['water','peaks']);
      else this.enabled.clear();
      this.activeRoute = '';
      this.itinerary.querySelector('select').value = '';
      this.querySelector('[data-layer="water"]').focus({ preventScroll: true });
    } else if (action === 'in') {
      this.setZoom(this.state.zoom * zoomStep);
    } else if (action === 'out') {
      this.setZoom(this.state.zoom / zoomStep);
    } else if (action === 'home') {
      this.resetView();
    }
    if (base || layer || action === 'clear') {
      this.clearHover();
      this.updateToolbar();
      this.queue();
    }
  }

  updateToolbar() {
    for (const button of this.querySelectorAll('[data-base], [data-layer]')) {
      const { base, layer } = button.dataset;
      const active = base ? this.mode === base && !this.theme : this.theme === layer || this.enabled.has(layer);
      button.setAttribute(button.getAttribute('role') === 'switch' ? 'aria-checked' : 'aria-pressed', String(active));
    }
    this.querySelector('[data-action="clear"]').disabled = !this.guide && !this.enabled.size;
    this.itinerary.hidden = !this.enabled.has('voyages');
    const link = this.itinerary.querySelector('a');
    link.href = this.activeRoute ? `#/voyage/${this.activeRoute}/map` : '#/expeditions';
    link.textContent = this.activeRoute ? 'К экспедиции →' : 'К экспедициям →';
    const items = this.theme || this.detailRelief && this.mode === 'physical' ? [] : [...legend[this.mode]];
    for (const layer of ['water', 'peaks', 'cities']) {
      if (this.enabled.has(layer)) items.push(...(this.guide && this.region && layer === 'cities' ? legend[layer].slice(0,1) : legend[layer]));
    }
    this.legend.innerHTML = swatches(items);
    const notes = [];
    if (this.theme === 'climate' && !this.guide) notes.push(`<span class="wa-legend-title">Кёппен–Гейгер · 1991–2020</span>${swatches(legend.climate)}`);
    if (this.theme === 'biomes' && !this.guide) notes.push(`<span class="wa-legend-title">Наземные биомы</span>${swatches(legend.biomes)}`);
    if (this.enabled.has('voyages')) {
      const shown = Object.keys(this.tracks).filter(id => voyageInfo[id] && (!this.activeRoute || id === this.activeRoute));
      notes.push(swatches(shown.map(id => voyageInfo[id])));
    }
    this.extra.hidden = !notes.length;
    this.extra.innerHTML = notes.join('');
    updateGuideToolbar(this);
  }

  measure() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    for (const canvas of [this.canvas,this.other?.canvas].filter(Boolean)) {
      canvas.width = Math.round(width * this.pixelRatio);
      canvas.height = Math.round(height * this.pixelRatio);
    }
    // Match the opening Nile view to the panel. Once the reader pans or
    // zooms, resizing should preserve their chosen centre and magnification.
    if (this.region==='nile' && this.state.regionalAspect) {
      const [lon,lat,span]=this.scene.camera;
      if (this.state.lon===lon && this.state.lat===lat &&
          this.state.zoom===(this.initialNileZoom ?? 360/span)) {
        this.initialNileZoom=360/Math.min(span,Math.max(53,width/height*41.9));
        this.state.zoom=this.initialNileZoom;
      }
    }
    Object.assign(this.state, { width, height });
    this.queue();
  }

  queue() {
    if (this.frame || !this.isConnected || !this.state.width || !this.ctx) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.compare) {
        const primary = { ...this, mode:'physical', theme:'' };
        const secondary = { ...this, ctx:this.other.ctx, theme:this.theme || (this.mode === 'physical' ? 'climate' : '') };
        this.view = renderScene(primary);
        renderScene(secondary);
        this.hits = primary.hits;
      } else this.view = renderScene(this);
      this.updateCameraReadout();
    });
  }

  updateCameraReadout() {
    const { lon, lat, zoom } = this.state;
    if (this.guide) {
      const detailRelief = hasRegionalRelief(this.region,this.view);
      if (this.detailRelief !== detailRelief) {
        this.detailRelief=detailRelief;
        this.updateToolbar();
      }
    }
    const geoLabel = (value, pos, neg) => `${number.format(Math.abs(value))}°${Math.abs(value) >= .05 ? ` ${value > 0 ? pos : neg}` : ''}`;
    const position = `${geoLabel(lat, 'с. ш.', 'ю. ш.')} · ${geoLabel(lon, 'в. д.', 'з. д.')}`;
    const compactNile = this.guide && !this.compare && this.region === 'nile' && this.view.width < 540;
    this.coords.value = compactNile
      ? 'Центр ' + position.split(' · ').map(part => part.replaceAll(' ', '\u00a0')).join(' · ')
      : this.guide ? `Центр карты  ${position}` : `${position}  /  ×${number.format(zoom)}`;
    const kmPerPx = 111.195 * Math.cos(lat * Math.PI / 180) / this.view.sx;
    const intervals = this.guide ? [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000] : [50, 100, 200, 500, 1000, 2000, 5000, 10000];
    const rulerWidth = compactNile ? clamp(this.view.width - 234, 45, 109) : this.guide ? 109 : 105;
    const km = intervals.filter(distance => distance <= kmPerPx * rulerWidth).at(-1);
    this.scale.hidden = !km;
    if (km) {
      this.scale.firstElementChild.textContent = `${number.format(km)} км`;
      this.scale.children[1].style.width = `${km / kmPerPx}px`;
    }
    this.zoomIn.disabled = zoom >= this.maxZoom;
    this.zoomOut.disabled = zoom <= 1;
    updateSecondary(this);
  }

  setCamera(lon, lat, zoom = this.state.zoom) {
    const { sy, height } = projection({ ...this.state, zoom });
    const limit = sy ? Math.max(0, 90 - height / (2*sy)) : 90 * (1 - 1 / zoom);
    Object.assign(this.state, { lon: wrapLongitude(lon), lat: clamp(lat, -limit, limit), zoom });
    this.clearHover();
    this.queue();
  }

  resetView() {
    this.state.regionalAspect = undefined;
    this.setCamera(0, 0, 1);
    this.announcement.textContent = 'Общий вид карты';
  }

  setZoom(next, x = this.state.width / 2, y = this.state.height / 2, anchor) {
    const zoom = clamp(next, 1, this.maxZoom);
    const [lon, lat] = anchor || projection(this.state).geo(x, y);
    const { width, height, sx, sy } = projection({ ...this.state, zoom });
    this.setCamera(lon - (x - width / 2) / sx, lat + (y - height / 2) / sy, zoom);
  }

  locate(id) {
    const key = String(id).toLowerCase();
    const country = this.geo?.countryIndex.get(key);
    const info = this.countryInfo.get(key);
    if (!this.geo || !country && !info) {
      this.pendingLocate = key;
      return;
    }
    this.pendingLocate = '';
    this.setAttribute('country', key);
    const [lon, lat] = country?.center ?? [info.lon, info.lat];
    const [west, south, east, north] = country?.parts[0].box ?? [lon - 1, lat - 1, lon + 1, lat + 1];
    const zoom = clamp(Math.min(268 / Math.max(east - west, 1), 125 / Math.max(north - south, 1)), 1.65, 8.4);
    const center = (east - west > 29 || north - south > 21) && east - west < 180
      ? [(west + east) / 2, (south + north) / 2] : [lon, lat];
    this.setCamera(...center, zoom);
    this.announcement.textContent = `На карте выбрана страна ${info?.name ?? country.name}`;
  }

  local(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  key(event) {
    const { lon, lat, zoom } = this.state;
    const directions = { ArrowLeft: [-33, 0], ArrowRight: [33, 0], ArrowUp: [0, 18], ArrowDown: [0, -18] };
    if (event.key in directions) {
      const [dx, dy] = directions[event.key];
      // A first vertical movement zooms into the overview so there is room to pan.
      this.setCamera(lon + dx / zoom, lat + dy / zoom, dy && zoom === 1 ? 1.5 : zoom);
    } else if (event.key === '+' || event.key === '=') {
      this.setZoom(zoom * zoomStep);
    } else if (event.key === '-' || event.key === '−') {
      this.setZoom(zoom / zoomStep);
    } else if (event.key === 'Home') {
      this.resetView();
    } else if (event.key === 'Enter' || event.key === ' ') {
      this.pick(this.state.width / 2, this.state.height / 2);
    } else return;
    event.preventDefault();
  }

  pointerDown(event) {
    if (event.button !== 0 || this.pointers.size >= 2) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, this.local(event));
    this.clearHover();
    if (this.pointers.size === 1) {
      const [x, y] = this.local(event);
      this.gesture = { x, y, lon: this.state.lon, lat: this.state.lat, moved: false };
    } else {
      this.gesture = { ...this.pinchMetrics(), zoom: this.state.zoom, moved: true };
      this.gesture.anchor = projection(this.state).geo(this.gesture.x, this.gesture.y);
    }
    event.currentTarget.classList.add('wa-dragging');
  }

  pinchMetrics() {
    const [[x, y], [u, v]] = this.pointers.values();
    return { x: (x + u) / 2, y: (y + v) / 2, distance: Math.max(1, Math.hypot(x - u, y - v)) };
  }

  pointerMove(event) {
    if (!this.pointers.has(event.pointerId)) {
      if (!this.pointers.size && event.pointerType === 'mouse') this.hoverAt(...this.local(event));
      return;
    }
    const [x, y] = this.local(event);
    this.pointers.set(event.pointerId, [x, y]);
    const origin = this.gesture;
    if (this.pointers.size === 2) {
      const pinch = this.pinchMetrics();
      this.setZoom(origin.zoom * pinch.distance / origin.distance, pinch.x, pinch.y, origin.anchor);
    } else {
      const dx = x - origin.x;
      const dy = y - origin.y;
      if (Math.hypot(dx, dy) < 5 && !origin.moved) return;
      origin.moved = true;
      const { sx, sy } = projection(this.state);
      this.setCamera(origin.lon - dx / sx, origin.lat + dy / sy);
    }
  }

  pointerEnd(event, pick) {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.delete(event.pointerId);
    if (!this.pointers.size) {
      this.canvas.classList.remove('wa-dragging');
      this.other?.canvas.classList.remove('wa-dragging');
      if (pick && !this.gesture.moved) this.pick(...this.local(event));
    } else {
      const [[x, y]] = this.pointers.values();
      this.gesture = { x, y, lon: this.state.lon, lat: this.state.lat, moved: true };
    }
  }

  featureAt(x, y) {
    const view = projection(this.state);
    const [lon, lat] = view.geo(x, y);
    const hit = this.hits.find(mark => Math.hypot(mark.px - x, mark.py - y) < 6);
    const country = hit?.id ? this.geo?.countryIndex.get(hit.id) : pickCountry(this.geo, this.countryInfo, this.hitContext, lon, lat, view);
    return { id: hit?.id ?? country?.id, text: hit?.text ?? this.countryInfo.get(country?.id)?.name ?? country?.name };
  }

  pick(x, y) {
    const { id, text } = this.featureAt(x, y);
    if (!id) {
      this.announcement.textContent = text || 'В этой точке нет страны. Перемести карту и попробуй снова.';
      return;
    }
    if (this.countryInfo.size && !this.countryInfo.has(id)) {
      this.showTip(x, y, text);
      this.announcement.textContent = text;
      return;
    }
    this.setAttribute('country', id);
    this.announcement.textContent = `На карте выбрана страна ${this.countryInfo.get(id)?.name ?? text}`;
    this.dispatchEvent(new CustomEvent('country', { detail: id, bubbles: true, composed: true }));
  }

  hoverAt(x, y) {
    const { id, text } = this.featureAt(x, y);
    if (!text) {
      this.clearHover();
      return;
    }
    if (this.hover !== id) {
      this.hover = id;
      this.queue();
    }
    this.canvas.classList.toggle('wa-pickable', Boolean(id && this.countryInfo.has(id)));
    this.showTip(x, y, text);
  }

  showTip(x, y, text) {
    this.tip.hidden = false;
    if (this.tip.textContent !== text) this.tip.textContent = text;
    const maxLeft = this.state.width - this.tip.offsetWidth - 6;
    const top = y < 30 ? y + 18 : y - this.tip.offsetHeight - 8;
    this.tip.style.transform = `translate(${clamp(x + 14, 6, maxLeft)}px, ${top}px)`;
  }

  clearHover() {
    if (this.tip) this.tip.hidden = true;
    this.canvas?.classList.remove('wa-pickable');
    if (this.hover) {
      this.hover = '';
      this.queue();
    }
  }
}

if (!customElements.get('world-atlas')) customElements.define('world-atlas', WorldAtlas);
