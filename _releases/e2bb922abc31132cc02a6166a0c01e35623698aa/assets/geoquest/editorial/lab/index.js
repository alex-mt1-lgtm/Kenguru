import { geoStore as localStorage } from "../storage.js";
import { json } from "../data-service.js";
import { modes, countryDecks, capitalDecks, routes, riverDecks, comparisons, satelliteDecks, puzzles } from "./challenges.js";
import {
  WIDTH, HEIGHT, h, fitFrame, projector, areaFrame, pointsFrame, distance,
  renderMap, pieceShape, puzzleZones, normalizeFrame,
} from "./map.js";

export const progressKey = "geoquest-fieldwork-v1";
const levels = ["Лёгкий", "Средний", "Сложный"];
const letters = [..."АБВГДЕЖЗИЙКЛ"];
const sources = {
  map: '<a target="_blank" rel="noopener" href="https://www.naturalearthdata.com/">Данные Natural Earth</a>',
  photo: '<a target="_blank" rel="noopener" href="https://worldview.earthdata.nasa.gov/">NASA Earthdata · Worldview</a>',
};
const plural = (n) => n % 100 >= 11 && n % 100 <= 14 ? "заданий" : n % 10 === 1 ? "задание" : n % 10 >= 2 && n % 10 <= 4 ? "задания" : "заданий";

function readProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(progressKey) || "{}");
    return {total: data.total || 0, modes: data.modes || {}, countries: data.countries || {}};
  } catch {
    return {total: 0, modes: {}, countries: {}};
  }
}

function saveProgress(mode, id) {
  const data = readProgress();
  data.total += 1;
  data.modes[mode] = (data.modes[mode] || 0) + 1;
  if (id) {
    const country = data.countries[id] ||= {};
    country[mode] = (country[mode] || 0) + 1;
  }
  try {
    localStorage.setItem(progressKey, JSON.stringify(data));
  } catch {
    // The exercise remains playable when browser storage is unavailable.
  }
}

function randomized(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function overview() {
  const data = readProgress();
  const cards = Object.entries(modes).map(([mode, [name, description]]) => '<a class="lab-card lab-card-' + mode +
    '" href="#/lab/' + mode + '"><div class="lab-card-art"><img src="editorial/' + "front-lab-" + mode + ".webp" + '" alt="" loading="lazy"></div>' +
    '<div class="lab-card-body"><h2>' + name + '</h2><p>' + description + '</p><span class="lab-card-next" aria-hidden="true">→</span></div></a>').join("");
  return '<section class="shell lab-overview"><div class="lab-overview-intro"><div class="lab-overview-copy">' +
    '<a class="lab-back" href="#/trials">← Все испытания</a><h1>Практикум</h1><p>Ориентируйся по берегам и границам, следи за течением рек и разглядывай Землю из космоса.</p>' +
    (data.total ? '<span class="lab-profile-count">Решено ' + data.total + ' ' + plural(data.total) + '</span>' : "") +
    '</div><figure class="lab-hero-plate"><img src="editorial/lab/satellite/italy.webp" alt="Южная Италия и Сицилия на спутниковом снимке"><figcaption>Южная Италия · NASA MODIS / Terra</figcaption></figure></div>' +
    '<div class="lab-cards">' + cards + '</div></section>';
}

export function lab(mode, id) {
  if (!Object.hasOwn(modes, mode)) return overview();
  const country = typeof id === "string" && /^[a-z]{3}$/.test(id) ? id : "";
  return '<geo-fieldwork data-mode="' + mode + '" data-country-id="' + country + '"></geo-fieldwork>';
}

const dataPath = new URL("./geography.json", import.meta.url);
const countryPath = new URL("../globe/countries.json", import.meta.url);
const getData = () => Promise.all([json(dataPath), json(countryPath)]);

function button(op, name, options = {}) {
  return '<button type="button" data-lab-op="' + h(op) + '"' +
    (options.value === undefined ? "" : ' data-value="' + h(options.value) + '"') +
    (options.pressed === undefined ? "" : ' aria-pressed="' + Boolean(options.pressed) + '"') +
    (options.title ? ' aria-label="' + h(options.title) + '" title="' + h(options.title) + '"' : "") +
    (options.disabled ? " disabled" : "") +
    ' class="' + (options.className || "lab-secondary") + '">' + h(name) + '</button>';
}

class GeoFieldwork extends HTMLElement {
  connectedCallback() {
    if (this.ready) return;
    this.ready = true;
    this.mode = this.dataset.mode;
    this.countryId = this.dataset.countryId;
    this.level = 0;
    this.addEventListener("click", (event) => this.onClick(event));
    this.addEventListener("keydown", (event) => this.onKey(event));
    this.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    this.addEventListener("pointerup", (event) => this.onPointerUp(event));
    this.addEventListener("dragstart", (event) => {
      const piece = event.target.closest("[data-piece]");
      if (piece) event.dataTransfer.setData("text/plain", piece.dataset.piece);
    });
    this.addEventListener("dragover", (event) => {
      if (this.mode === "puzzle" && event.target.closest(".lab-map")) event.preventDefault();
    });
    this.addEventListener("drop", (event) => this.onDrop(event));
    this.load();
  }

  async load() {
    this.innerHTML = this.framePage('<div class="lab-empty" role="status">Загружаем карту…</div>');
    try {
      const [geo, countries] = await getData();
      if (!this.isConnected) return;
      this.geo = geo;
      this.countries = Object.fromEntries(countries.map((country) => [country.id, country]));
      if (!Object.hasOwn(this.countries, this.countryId)) this.countryId = "";
      this.start();
    } catch {
      this.innerHTML = this.framePage('<div class="lab-empty"><p>Данные карты не загрузились.</p>' + button("retry", "Повторить") + '</div>');
    }
  }

  framePage(body) {
    const [name, description] = modes[this.mode];
    return '<section class="shell lab-page"><div class="lab-page-head"><a class="lab-back" href="#/lab">← Практикум</a>' +
      '<h1>' + name + '</h1><p>' + description + '</p></div>' + body + '</section>';
  }

  start(focus = false) {
    const decks = {
      country: countryDecks,
      capital: capitalDecks,
      route: routes,
      river: riverDecks,
      puzzle: [puzzles, puzzles, puzzles],
      compare: comparisons,
      satellite: satelliteDecks,
    };
    const picked = ["country", "capital"].includes(this.mode) && this.countryId;
    this.bank = picked ? [this.countryId] : randomized(decks[this.mode][this.level]).slice(0, 3);
    this.round = 0;
    this.won = 0;
    this.finished = false;
    this.setRound(focus);
  }

  setRound(focus) {
    const card = this.bank[this.round];
    this.current = this.mode === "country" || this.mode === "capital" ? this.countries[card] : card;
    this.entry = undefined;
    this.hints = 0;
    this.misses = 0;
    this.done = false;
    this.revealed = false;
    this.message = "";
    this.status = "";
    this.errorChoice = -1;
    this.badCountry = "";
    this.cursor = null;
    this.selectedPiece = -1;
    this.placed = [];
    this.step = this.mode === "route" ? 1 : 0;
    this.order = [];
    this.frame = null;
    if (this.mode === "country" || this.mode === "capital") {
      const at = this.mode === "capital" ? [this.current.lon, this.current.lat] : null;
      this.frame = areaFrame(this.geo.regions[card], at, this.level);
    } else if (this.mode === "route" || this.mode === "river") {
      this.stations = [...card.stops, ...card.extra.slice(0, this.level === 0 ? 2 : card.extra.length)];
      this.order = randomized(this.stations.map((_, i) => i));
      this.frame = pointsFrame(this.stations);
    } else if (this.mode === "puzzle") {
      this.zones = puzzleZones(this.geo, card, this.level);
      this.order = randomized(this.zones.map((zone) => zone.index));
      this.targetOrder = randomized(this.zones.map((zone) => zone.index));
      this.frame = fitFrame(card.view, .89);
    } else if (this.mode === "compare") {
      this.order = randomized(card.points.map((_, i) => i));
      this.frame = fitFrame(card.view, .90);
    } else if (this.mode === "satellite") {
      this.options = [card.answer, ...card.alternatives];
      this.order = randomized(this.options.map((_, i) => i));
    }
    this.baseFrame = this.frame;
    this.render(focus ? ".lab-round-title" : undefined);
  }

  get roundTitle() {
    const card = this.current;
    const titles = {country: card.name, capital: card.capital, route: card.name, river: card.name, puzzle: card.name, compare: card.name, satellite: card.name};
    return titles[this.mode];
  }

  instructions() {
    const card = this.current;
    if (this.mode === "country") return "Выбери страну на карте."
    if (this.mode === "capital") {
      const km = this.capitalLimit;
      const span = km < 1 ? Math.round(km * 1000) + " м" : km.toLocaleString("ru") + " км";
      return "Страна — " + card.name + ". Отметь столицу на карте. Допустимое расстояние до цели — " + span + ".";
    }
    if (this.mode === "route" || this.mode === "river") return card.intro;
    if (this.mode === "puzzle") return "Выбери деталь и её место на карте. Детали также можно перетаскивать.";
    if (this.mode === "compare") return card.question;
    return "Рассмотри очертания берегов, цвет воды и особенности суши. Север вверху.";
  }

  get capitalLimit() {
    const fixed = [150, 85, 45][this.level];
    return Math.min(fixed, Math.max(.08, Math.round(111.2 * 23 / this.baseFrame.scale * 100) / 100));
  }

  get zoom() {
    return this.frame.scale / this.baseFrame.scale;
  }

  finish(text) {
    this.done = true;
    this.message = text;
    this.status = "correct";
    this.won += 1;
    const id = this.mode === "country" || this.mode === "capital" ? this.current.id : "";
    saveProgress(this.mode, id);
    this.dispatchEvent(new CustomEvent("geoquest-fieldwork-update", {bubbles: true}));
  }

  incorrect(text) {
    this.misses += 1;
    this.status = "incorrect";
    this.message = text;
  }

  countryHint() {
    const card = this.current;
    if (this.hints > 1) return "Круг на карте показывает, в какой части карты искать страну.";
    const names = (card.neighbors || []).map((id) => this.countries[id]?.name).filter(Boolean);
    if (names.length) return (names.length === 1 ? "Единственный сосед по суше — " : "Соседи по суше — ") + names.join(", ") + ".";
    return card.terrain || card.fact || "Ориентируйся по береговой линии.";
  }

  hint() {
    if (!this.hints) return "";
    const card = this.current;
    if (this.mode === "country") return this.countryHint();
    if (this.mode === "capital") return this.hints > 1 ?
      "Приблизь карту и проверь область, отмеченную кружком." :
      (card.terrain || "Посмотри, где находятся берега и границы страны.");
    if (this.mode === "route" || this.mode === "river") {
      const target = card.stops[Math.min(this.step, card.stops.length - 1)];
      return "Следующая точка — " + target[0] + ". " + target[3];
    }
    if (this.mode === "puzzle") return this.selectedPiece < 0 ?
      "Посмотри, совпадает ли берег детали с внешней линией материка." :
      "Для выбранной детали ищи место " + this.pointTag(this.selectedPiece, this.targetOrder) + ".";
    return card.hint;
  }

  reveal() {
    this.done = true;
    this.revealed = true;
    this.status = "solution";
    const card = this.current;
    this.message = {
      country: card.fact || card.terrain,
      capital: card.capital ? "Столица отмечена на карте. " + (card.fact || "") : "",
      route: card.result, river: card.result, puzzle: card.result, compare: card.result, satellite: card.result,
    }[this.mode];
    if (this.mode === "puzzle") this.placed = this.zones.map((zone) => zone.index);
    if (this.mode === "compare" || this.mode === "satellite") this.entry = this.mode === "compare" ? card.answer : 0;
    this.render('[data-lab-op="next"]');
  }

  answerCountry(id) {
    if (!id) {
      this.incorrect("Точка в воде или за пределами суши. Попробуй нажать внутри контура.");
    } else if (id === this.current.id) {
      this.finish("Верно, это " + this.current.name + ". " + (this.current.fact || this.current.terrain || ""));
    } else {
      const candidate = this.countries[id];
      this.badCountry = id;
      this.incorrect(candidate ? "Отмечена другая страна — " + candidate.name + ". Сверь её положение с соседями." :
        "Отмечена другая территория. Сверь берег и границы страны.");
    }
  }

  answerCapital(coords) {
    this.entry = coords;
    const card = this.current;
    const km = distance(coords, [card.lon, card.lat]);
    const gap = km < 1 ? Math.round(km * 1000) + " м" : Math.round(km).toLocaleString("ru") + " км";
    if (km <= this.capitalLimit) {
      this.finish("До столицы " + gap + ". Точное положение столицы отмечено звездой.");
    } else {
      const dlat = card.lat - coords[1];
      const dlon = card.lon - coords[0] - 360 * Math.round((card.lon - coords[0]) / 360);
      const bearing = Math.abs(dlat) * 1.3 > Math.abs(dlon)
        ? dlat > 0 ? "севернее" : "южнее"
        : dlon > 0 ? "восточнее" : "западнее";
      this.incorrect("До столицы " + gap + ". Город находится " + bearing + " твоей метки.");
    }
  }

  answerStation(index) {
    if (index < this.step && index < this.current.stops.length) return;
    const card = this.current;
    if (index !== this.step) {
      this.errorChoice = index;
      const extra = index >= card.stops.length;
      this.incorrect(extra ? (this.mode === "river" ? "Эта точка на другом водном пути." : "Эта точка лежит в стороне от заданного маршрута.") :
        "Эта точка идёт позже. Найди следующую остановку по ходу движения.");
      return;
    }
    this.errorChoice = -1;
    this.step += 1;
    this.status = "correct";
    this.message = card.stops[index][3];
    if (this.step === card.stops.length) this.finish(card.result);
  }

  placePiece(index) {
    if (this.selectedPiece < 0) {
      this.incorrect("Сначала выбери деталь под картой.");
    } else if (index !== this.selectedPiece) {
      this.errorChoice = index;
      this.incorrect("Деталь здесь не совпадает с контуром. Сверь изгибы берегов и соседние участки.");
    } else if (!this.placed.includes(index)) {
      const name = this.zones[index].label;
      this.placed.push(index);
      this.selectedPiece = -1;
      this.errorChoice = -1;
      this.status = "correct";
      this.message = "На месте — " + name + ".";
      if (this.placed.length === this.zones.length) this.finish(this.current.result);
    }
  }

  answerChoice(index) {
    const card = this.current;
    const good = this.mode === "compare" ? index === card.answer : index === 0;
    this.entry = index;
    if (good) this.finish(card.result);
    else this.incorrect(this.mode === "compare" ? "У этой отметки совпадает не всё. Сверь её положение на обеих картах." :
      "Сравни очертания на снимке с выбранным местом. Подсказка поможет найти ориентир.");
  }

  pointTag(i, order = this.order) {
    return letters[order.indexOf(i)] || "•";
  }

  moveMap(action) {
    if (action === "home") this.frame = this.baseFrame;
    else {
      const factor = action === "zoom-in" ? 1.6 : 1 / 1.6;
      const scale = Math.max(this.baseFrame.scale * .42, Math.min(this.baseFrame.scale * 11, this.frame.scale * factor));
      this.frame = {...this.frame, scale};
    }
    this.render('[data-lab-op="' + action + '"]');
  }

  clickTarget(map, x, y, target) {
    const mark = target?.closest("[data-map-action]");
    const markerChoice = mark ? Number(mark.dataset.mapAction) : this.nearestMark(x, y);
    if (this.mode === "country") {
      const clicked = target?.closest("[data-country]") || this.findPath(map, "[data-country]", x, y);
      this.answerCountry(clicked?.dataset.country);
    } else if (this.mode === "capital") {
      this.answerCapital(projector(this.frame).coords(x, y));
    } else if (this.mode === "route" || this.mode === "river") {
      if (markerChoice !== undefined) this.answerStation(markerChoice);
    } else if (this.mode === "puzzle") {
      const part = target?.closest("[data-zone]") || this.findPath(map, "[data-zone]", x, y);
      const place = markerChoice ?? (part ? Number(part.dataset.zone) : undefined);
      if (place !== undefined) this.placePiece(place);
    } else if (this.mode === "compare" && markerChoice !== undefined) {
      this.answerChoice(markerChoice);
    }
  }

  findPath(map, selector, x, y) {
    const point = new DOMPoint(x, y);
    return [...map.querySelectorAll(selector)].reverse().find((path) => path.isPointInFill(point));
  }

  nearestMark(x, y) {
    if (!this.activeMarks) return undefined;
    const p = projector(this.frame);
    let nearest;
    let limit = 31;
    for (const mark of this.activeMarks) {
      if (mark.action === undefined) continue;
      const [px, py] = p.point(mark.lon, mark.lat);
      const gap = Math.hypot(px - x, py - y);
      if (gap < limit) {
        nearest = mark.action;
        limit = gap;
      }
    }
    return nearest;
  }

  pointerPoint(map, event) {
    const bounds = map.getBoundingClientRect();
    return [(event.clientX - bounds.left) * WIDTH / bounds.width, (event.clientY - bounds.top) * HEIGHT / bounds.height];
  }

  onClick(event) {
    const action = event.target.closest("[data-lab-op]");
    if (action) {
      const op = action.dataset.labOp;
      const value = Number(action.dataset.value);
      if (op === "retry") return this.load();
      if (op === "level") {
        this.level = value;
        this.start();
        this.querySelector('[data-lab-op="level"][data-value="' + value + '"]')?.focus({preventScroll: true});
        return;
      }
      if (op === "restart") return this.start(true);
      if (op === "next") {
        this.round += 1;
        if (this.round < this.bank.length) return this.setRound(true);
        this.finished = true;
        return this.render(".lab-round-title");
      }
      if (op === "show") return this.reveal();
      if (op === "zoom-in" || op === "zoom-out" || op === "home") return this.moveMap(op);
      if (op === "hint") {
        this.hints += 1;
        return this.render('[data-lab-op="hint"]');
      }
      if (op === "choose-piece") {
        this.selectedPiece = this.selectedPiece === value ? -1 : value;
        this.errorChoice = -1;
      }
      if (op === "choose-place") this.placePiece(value);
      if (op === "station") this.answerStation(value);
      if (op === "choice") this.answerChoice(value);
      return this.render(this.done ? '[data-lab-op="next"]' : '[data-lab-op="' + op + '"][data-value="' + value + '"]');
    }
    const map = event.target.closest(".lab-interactive");
    if (!map || this.done || this.dragged) return;
    const [x, y] = this.pointerPoint(map, event);
    this.clickTarget(map, x, y, event.target);
    this.render(this.done ? '[data-lab-op="next"]' : ".lab-interactive");
  }

  onPointerDown(event) {
    const map = event.target.closest(".lab-interactive");
    this.dragged = false;
    this.pointerStart = this.zoomable && map && event.pointerType !== "touch" ? this.pointerPoint(map, event) : null;
  }

  onPointerUp(event) {
    const map = event.target.closest(".lab-interactive");
    if (!map || !this.pointerStart) return;
    const [x, y] = this.pointerPoint(map, event);
    const [a, b] = this.pointerStart;
    this.pointerStart = null;
    if (Math.hypot(x - a, y - b) < 13) return;
    this.dragged = true;
    const p = projector(this.frame);
    const [lon, lat] = p.coords(WIDTH / 2 + a - x, HEIGHT / 2 + b - y);
    this.frame = normalizeFrame({...this.frame, lon, lat});
    this.render(".lab-interactive");
  }

  onDrop(event) {
    const map = event.target.closest(".lab-map");
    if (!map || this.mode !== "puzzle" || this.done) return;
    const raw = event.dataTransfer.getData("text/plain");
    const piece = Number(raw);
    if (!/^\d+$/.test(raw) || !this.zones[piece] || this.placed.includes(piece)) return;
    event.preventDefault();
    this.selectedPiece = piece;
    this.clickTarget(map, ...this.pointerPoint(map, event), event.target);
    this.render(this.done ? '[data-lab-op="next"]' : ".lab-interactive");
  }

  onKey(event) {
    const map = event.target.closest(".lab-interactive");
    if (!map || this.done || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter"].includes(event.key)) return;
    event.preventDefault();
    const steps = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    const move = steps[event.key];
    this.cursor ||= [WIDTH / 2, HEIGHT / 2];
    if (move) {
      const amount = event.shiftKey ? 3 : 16;
      this.cursor = this.cursor.map((value, i) => Math.max(4, Math.min((i ? HEIGHT : WIDTH) - 4, value + move[i] * amount)));
    } else {
      this.clickTarget(map, ...this.cursor);
    }
    this.render(this.done ? '[data-lab-op="next"]' : ".lab-interactive");
  }

  get zoomable() {
    return this.mode === "country" || this.mode === "capital";
  }

  labelsForMap() {
    return Object.entries(this.countries).map(([id, country]) => {
      const center = this.geo.regions[id]?.[2];
      return center ? [country.name, ...center] : null;
    }).filter(Boolean);
  }

  countryMap() {
    const country = this.current;
    const isCapital = this.mode === "capital";
    const accurate = [country.lon, country.lat];
    const target = this.geo.regions[country.id][2];
    const states = {};
    if (this.badCountry && !this.done) states[this.badCountry] = "country-incorrect";
    if (this.done) states[country.id] = "country-correct";
    const marks = [];
    if (isCapital && this.entry) marks.push({lon: this.entry[0], lat: this.entry[1], className: this.done && !this.revealed ? "map-success" : "map-miss", radius: 9});
    if (isCapital && this.done) marks.push({lon: accurate[0], lat: accurate[1], inside: "★", className: "map-success", caption: country.capital});
    return renderMap(this.geo, {
      frame: this.frame, interactive: !this.done,
      mapLabel: isCapital ? "Карта для отметки столицы" : "Политическая карта без названий стран",
      states, marks, activeTarget: !this.done && this.hints > 1 ? isCapital ? accurate : target : undefined,
      routes: isCapital && this.done && this.entry ? [{coords: [this.entry, accurate], kind: "lab-guide-line"}] : [],
      cursor: this.cursor,
      toggleRivers: isCapital && this.level < 2,
    });
  }

  routeMap() {
    const water = this.mode === "river";
    const card = this.current;
    const marks = this.stations.map(([name, lon, lat], i) => ({
      lon, lat, action: i,
      inside: i < this.step || this.revealed && i < card.stops.length ? i + 1 : this.pointTag(i),
      caption: this.level === 0 || i < this.step || this.revealed ? name : "",
      className: i < this.step || this.revealed && i < card.stops.length ? "map-success" :
        this.errorChoice === i ? "map-miss" : this.hints && this.step === i ? "map-hint" : "",
      offsetY: i % 2 ? 23 : -13,
    }));
    this.activeMarks = marks;
    const stops = this.revealed ? card.stops : card.stops.slice(0, this.step);
    const routes = !water && stops.length > 1 ? [{coords: stops.map((stop) => stop.slice(1, 3)), kind: "lab-travel-line"}] : [];
    return renderMap(this.geo, {
      frame: this.frame, layer: water || this.level === 2 ? "physical" : "political", interactive: !this.done,
      mapLabel: water ? "Карта реки и её окрестностей" : "Карта путевых точек",
      marks, routes, highlightRivers: water && (this.level < 2 || this.hints || this.done) ? card.lines : [],
      borders: !water,
      cursor: this.cursor,
    });
  }

  puzzleMap() {
    const zones = this.zones.map((zone) => ({...zone, placed: this.placed.includes(zone.index), outlines: this.level === 0 || this.hints > 0}));
    const marks = zones.map(({index, lon, lat, placed}) => ({
      lon, lat, action: index, inside: placed ? "✓" : this.pointTag(index, this.targetOrder),
      className: placed ? "map-success" : index === this.errorChoice ? "map-miss" :
        this.hints && index === this.selectedPiece ? "map-hint" : "",
    }));
    this.activeMarks = marks;
    return renderMap(this.geo, {
      frame: this.frame, layer: "board", interactive: !this.done, drop: !this.done, marks, zones,
      mapLabel: "Контур материка с местами для деталей", cursor: this.cursor,
      borders: false, toggleRivers: false,
    });
  }

  compareMaps() {
    const card = this.current;
    const marks = card.points.map(([name, lon, lat], i) => ({
      lon, lat, action: i, inside: this.pointTag(i),
      caption: this.done ? name : "",
      className: this.done && i === card.answer ? "map-success" : this.entry === i ? "map-miss" : "",
    }));
    this.activeMarks = marks;
    const settings = {frame: this.frame, marks, interactive: !this.done, cursor: this.cursor};
    return '<div class="lab-map-pair"><figure><figcaption>Политическая карта</figcaption>' +
      renderMap(this.geo, {...settings, mapLabel: "Политическая карта с границами стран", labels: this.labelsForMap(), toggleRivers: false}) +
      '</figure><figure><figcaption>Физическая карта</figcaption>' +
      renderMap(this.geo, {...settings, mapLabel: "Физическая карта с рельефом местности", layer: "physical", borders: false}) +
      '</figure></div>';
  }

  photo() {
    const card = this.current;
    const date = new Intl.DateTimeFormat("ru", {dateStyle: "long", timeZone: "UTC"}).format(new Date(card.date));
    return '<figure class="lab-shot"><img src="editorial/lab/satellite/' + card.id + '.webp" alt="' +
      h(this.done ? card.answer + " на снимке NASA" : "Спутниковый снимок Земли, вид строго сверху, север вверху") +
      '"><figcaption>NASA MODIS / ' + card.mission + ' · ' + h(date) + '</figcaption></figure>';
  }

  mapControls() {
    if (!this.zoomable || this.done) return "";
    return '<div class="lab-map-tools">' +
      button("zoom-out", "−", {title: "Уменьшить масштаб", disabled: this.zoom <= .421, className: "lab-map-tool"}) +
      button("zoom-in", "+", {title: "Увеличить масштаб", disabled: this.zoom >= 10.999, className: "lab-map-tool"}) +
      button("home", "К началу", {title: "Вернуться к исходному виду карты", className: "lab-map-tool"}) +
      '</div>';
  }

  visual() {
    if (this.mode === "country" || this.mode === "capital") return this.countryMap();
    if (this.mode === "route" || this.mode === "river") return this.routeMap();
    if (this.mode === "puzzle") return this.puzzleMap();
    if (this.mode === "compare") return this.compareMaps();
    return this.photo();
  }

  stationChoices() {
    return '<div class="lab-station-list">' + this.order.map((index) => {
      const visited = index < this.step && index < this.current.stops.length;
      const name = this.stations[index][0];
      const tag = visited ? "✓" : this.pointTag(index);
      return button("station", tag + " · " + name, {
        value: index, disabled: this.done || visited, className: "lab-option" + (visited ? " option-correct" : index === this.errorChoice ? " option-wrong" : ""),
      });
    }).join("") + '</div>';
  }

  puzzleChoices() {
    const tiles = this.order.map((index) => {
      const piece = this.zones[index];
      const placed = this.placed.includes(index);
      return '<button type="button" class="lab-puzzle-piece" data-lab-op="choose-piece" data-value="' + index + '" data-piece="' + index +
        '" draggable="' + (!placed && !this.done) + '" aria-pressed="' + (this.selectedPiece === index) + '" ' +
        (placed || this.done ? "disabled " : "") + (this.level > 0 && !placed ? 'aria-label="Деталь ' + this.pointTag(index) + '"' : "") +
        '>' + pieceShape(piece) + '<span>' + (placed ? "✓ " : "") + h(this.level === 0 || placed ? piece.label : "Деталь " + this.pointTag(index)) + '</span></button>';
    }).join("");
    const places = this.selectedPiece >= 0 ? '<div class="lab-places"><span>Место детали</span>' +
      this.targetOrder.map((index) => button("choose-place", this.pointTag(index, this.targetOrder), {
        value: index, disabled: this.placed.includes(index), className: "lab-option",
      })).join("") + '</div>' : "";
    return '<div class="lab-puzzle-tray">' + tiles + '</div>' + places;
  }

  choiceButtons() {
    const card = this.current;
    const isCompare = this.mode === "compare";
    return '<div class="lab-station-list">' + this.order.map((index) => {
      const text = isCompare ? "Точка " + this.pointTag(index) + (this.done ? " · " + card.points[index][0] : "") : this.options[index];
      return button("choice", text, {
        value: index, disabled: this.done,
        className: "lab-option" + (this.done && index === (isCompare ? card.answer : 0) ? " option-correct" :
          this.entry === index ? " option-wrong" : ""),
      });
    }).join("") + '</div>';
  }

  controls() {
    if (this.mode === "route" || this.mode === "river") return this.stationChoices();
    if (this.mode === "puzzle") return this.puzzleChoices();
    if (this.mode === "compare" || this.mode === "satellite") return this.choiceButtons();
    return "";
  }

  feedback() {
    const tag = this.done ? this.revealed ? "Решение" : "Задание решено" :
      this.status === "incorrect" ? "Попробуй ещё раз" : "";
    const notice = this.message ? '<div class="lab-feedback lab-feedback-' + this.status + '">' +
      (tag ? '<strong>' + tag + '</strong>' : '') + '<span>' + h(this.message) + '</span></div>' : "";
    const tips = !this.done && this.hints ? '<p class="lab-tip"><strong>Подсказка</strong> ' + h(this.hint()) + '</p>' : "";
    const options = this.done ? button("next", this.round + 1 < this.bank.length ? "Следующее задание →" : "Итоги →", {className: "lab-primary"}) :
      button("hint", this.zoomable && this.hints === 1 ? "Ещё подсказка" : "Подсказка", {disabled: this.hints >= (this.zoomable ? 2 : 1)}) +
      (this.misses >= 2 || this.hints ? button("show", "Показать решение", {className: "lab-quiet"}) : "");
    return '<div class="lab-support"><div class="lab-reaction" aria-live="polite">' + notice + tips + '</div><div class="lab-actions">' + options + '</div></div>';
  }

  progressLine() {
    if (this.mode === "puzzle") return 'Собрано ' + this.placed.length + ' из ' + this.zones.length;
    if (this.mode === "route" || this.mode === "river") return 'Пройдено ' + (this.revealed ? this.current.stops.length : this.step) + ' из ' + this.current.stops.length;
    return "";
  }

  render(focus) {
    if (!this.current) return;
    const levelsHTML = '<div class="lab-levels" role="group" aria-label="Уровень сложности"><span>Сложность</span>' +
      levels.map((name, index) => button("level", name, {value: index, pressed: this.level === index, className: "lab-level"})).join("") + '</div>';
    const backToCountry = this.countryId && this.zoomable ? '<a class="lab-back-country" href="#/atlas/globe/' + this.countryId + '">Карточка страны →</a>' : "";
    const header = '<div class="lab-topline">' + levelsHTML + backToCountry + '</div>';
    if (this.finished) {
      const next = this.level < 2 ? button("level", "На уровень сложнее", {value: this.level + 1}) : "";
      this.innerHTML = this.framePage(header + '<div class="lab-finished"><h2 class="lab-round-title" tabindex="-1">Занятие завершено</h2>' +
        '<p>Решено ' + this.won + ' из ' + this.bank.length + '.</p><div class="lab-actions">' + button("restart", "Сыграть ещё раз", {className: "lab-primary"}) +
        next + '<a class="lab-secondary" href="#/lab">Выбрать занятие</a></div></div>');
    } else {
      const keyHelp = this.zoomable ? "На карте можно пользоваться стрелками и клавишей Enter. Shift уменьшает шаг указателя." :
        "Выбери отметку на карте или кнопку под ней.";
      const kicker = this.bank.length > 1 ? '<span>Задание ' + (this.round + 1) + ' из ' + this.bank.length + '</span>' : "";
      this.innerHTML = this.framePage(header + '<div class="lab-round"><div class="lab-round-head"><div class="lab-round-meta">' +
        kicker + '<span>' + this.progressLine() + '</span></div><h2 class="lab-round-title" tabindex="-1">' + h(this.roundTitle) + '</h2>' +
        '<p id="lab-map-instructions">' + h(this.instructions()) + '</p><p class="lab-key-help">' + h(this.mode === "satellite" ? "" : keyHelp) +
        '</p></div><div class="lab-visual">' + this.visual() + this.mapControls() + '</div>' + this.controls() +
        this.feedback() + '<div class="lab-source">' + (this.mode === "satellite" ? sources.photo : sources.map) + '</div></div>');
    }
    if (focus) this.querySelector(focus)?.focus({preventScroll: true});
  }
}

if (!customElements.get("geo-fieldwork")) customElements.define("geo-fieldwork", GeoFieldwork);
