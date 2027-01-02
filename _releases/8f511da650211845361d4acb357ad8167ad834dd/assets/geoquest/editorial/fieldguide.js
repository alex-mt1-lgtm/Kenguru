import { geoStore as localStorage } from "./storage.js";
import { shuffled } from "./order.js";
import { json, call, flagPath, escape as h } from "./data-service.js";
import { tracks, trackBranches } from "./trails/tracks.js";

const ledger = "geoquest.explore.v1";
const read = (key = ledger) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
};
function note(key, value) {
  try {
    localStorage.setItem(ledger, JSON.stringify({ ...read(), [key]: value }));
    return true;
  } catch {
    return false;
  }
}
const countries = () => json("editorial/globe/countries.json");
const scenes = () =>
  json("editorial/quest-assets/catalog.json").then((x) => x.stories);
export const storyCover = (id) => "editorial/story-covers/" + id + ".webp";
const stampDay = new Date();
export const day = Math.floor(
  Date.UTC(stampDay.getFullYear(), stampDay.getMonth(), stampDay.getDate()) /
    86400000,
);
const shortDate = stampDay.toLocaleDateString("ru", {
  day: "numeric",
  month: "long",
});
const coordinates = {
  baikal: [108, 53],
  karelia: [33, 63],
  kamchatka: [159, 56],
  iceland: [-19, 64.9],
  ural: [59.5, 57],
  volga_delta: [48.3, 46],
  altai: [86, 50.5],
  namib: [15, -24],
  andes: [-72, -49],
  amazonia: [-62, -3],
  panama: [-79.6, 9],
  signal_ocean: [88, -18],
};
const points = {
  nansen: [133.6, 78.83],
  marco_polo: [77, 38],
  cook: [-149, -17.5],
  magellan_elcano: [-71, -53],
  amundsen_scott: [164, -79],
  norge: [-166, 65],
  erik_vinland: [-55.5, 51.5],
  columbus: [-74, 24],
  humboldt_bonpland: [-67, 5],
  zheng_he: [76, 11],
  bering_chirikov: [-141, 59.5],
};
const questions = [
  [
    "baikal",
    "Из Байкала вытекает только одна река. Какая?",
    "Ангара",
    "Селенга",
    "Лена",
    "Ангара несёт воду из Байкала в Енисей. Селенга, наоборот, впадает в озеро.",
  ],
  [
    "panama",
    "Какой океан соединён Панамским каналом с Атлантическим?",
    "Тихий",
    "Индийский",
    "Северный Ледовитый",
    "Один вход в канал находится в Карибском море, другой — в Панамском заливе Тихого океана.",
  ],
  [
    "namib",
    "Почему на берегу пустыни Намиб часто бывает туман?",
    "Воздух остывает над холодным течением",
    "Там много горячих источников",
    "Ветер приносит снег с гор",
    "Бенгельское течение охлаждает влажный воздух. У самой поверхности воды образуются крошечные капли.",
  ],
  [
    "kamchatka",
    "Что нагревает воду в гейзерах Камчатки?",
    "Горячие породы в глубине земли",
    "Морские течения",
    "Солнечные лучи",
    "Вода просачивается по трещинам к горячим породам, нагревается и под давлением выходит на поверхность.",
  ],
  [
    "karelia",
    "Кто оставил длинные параллельные царапины на скалах Карелии?",
    "Ледник",
    "Ветер",
    "Волны озера",
    "Обломки камней в основании ледника царапали скалу, когда лёд медленно двигался по ней.",
  ],
  [
    "iceland",
    "Что может произойти, если вулкан начнёт извергаться под ледником?",
    "Внезапный паводок",
    "Отлив в океане",
    "Понижение уровня рек",
    "Талая вода скапливается подо льдом. Когда она находит выход, вниз по долине устремляется мощный поток.",
  ],
  [
    "ural",
    "Какие части света разделяют Уральские горы?",
    "Европу и Азию",
    "Азию и Африку",
    "Европу и Африку",
    "Урал проходит с севера на юг. К западу от него лежит Восточно-Европейская равнина, к востоку — Западно-Сибирская.",
  ],
  [
    "volga_delta",
    "В какое море впадает Волга?",
    "В Каспийское",
    "В Чёрное",
    "В Азовское",
    "Южнее Астрахани Волга делится на множество рукавов и образует обширную дельту у Каспийского моря.",
  ],
  [
    "altai",
    "Какой берег реки называют правым?",
    "Справа по течению",
    "Справа, если смотреть на исток",
    "Всегда восточный",
    "Встань лицом туда, куда течёт вода. Справа будет правый берег, даже если река поворачивает.",
  ],
  [
    "andes",
    "Почему в южных Андах западные склоны влажнее восточных?",
    "Ветер приносит влагу с Тихого океана",
    "Солнце встаёт на востоке",
    "Горы задерживают морские течения",
    "Воздух поднимается по западным склонам и охлаждается. Большая часть влаги выпадает ещё до перевала.",
  ],
  [
    "amazonia",
    "В какой океан попадает вода Амазонки?",
    "В Атлантический",
    "В Тихий",
    "В Индийский",
    "Амазонка берёт начало в Андах и пересекает Южную Америку с запада на восток.",
  ],
  [
    "signal_ocean",
    "В каком океане лежит Мадагаскар?",
    "В Индийском",
    "В Тихом",
    "В Атлантическом",
    "От восточного побережья Африки остров отделяет Мозамбикский пролив.",
  ],
];
export function daily() {
  const [id, prompt, answer, b, c, why] = questions[day % questions.length];
  const order = shuffled([answer, b, c], "daily/" + day);
  const choice = read().puzzle;
  const chosen = choice?.day === day ? choice.choice : null;
  return `<section class="field-puzzle" data-day><img src="${storyCover(id)}" alt="" loading="lazy"><div><div class="kicker">Загадка дня · ${shortDate}</div><h2>${prompt}</h2>
 ${chosen === null ? '<div class="field-answers">' + order.map((x) => `<button class="btn" data-riddle="${h(x)}">${h(x)}</button>`).join("") + "</div>" : `<div role="status"><strong>${chosen === answer ? "Верно!" : "Правильный ответ — " + answer + "."}</strong> ${why}</div><a class="textlink" href="#/play/quest/${id}">Исследовать с Зайкой →</a>`}</div></section>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-riddle]");
  if (!b) return;
  const saved = note("puzzle", { day, choice: b.dataset.riddle });
  const parent = b.closest("[data-day]");
  if (saved) parent.outerHTML = daily();
  else {
    const q = questions[day % questions.length];
    parent.querySelector(".field-answers").textContent =
      (b.dataset.riddle === q[2] ? "Верно! " : q[2] + ". ") + q[5];
  }
});
const regionCard = (c, all) => {
  const facts = c.neighbors
    .map((id) => all.find((x) => x.id === id))
    .filter(Boolean);
  const learned = !!read().countries?.[c.id];
  return `<div class="nation-head"><img src="${h(flagPath(c))}" alt=""><h2>${h(c.name)}</h2></div>
 <div class="nation-facts"><p><small>Столица</small>${h(c.capital)}</p><p><small>Население · ${h(c.year)}</small>${Number(c.population).toLocaleString("ru-RU")}</p></div>
 ${c.capitalNote ? "<p>" + h(c.capitalNote) + "</p>" : ""}${c.flagNote ? "<p>" + h(c.flagNote) + "</p>" : ""}
 <p>${h(c.terrain)}</p><p class="field-fact">${h(c.fact)}</p>
 <details><summary>Соседи по суше · ${facts.length}</summary><div class="nation-links">${facts.length ? facts.map((n) => `<button data-neighbor="${n.id}">${h(n.name)}</button>`).join("") : "Нет сухопутных границ."}</div></details>
 <button class="btn add-country" aria-pressed="${learned}" data-studied="${c.id}">${learned ? "✓ В моём журнале" : "Отметить как изученную"}</button>
 <div class="nation-actions"><a class="btn primary" href="#/lab/country/${c.id}">Найти страну</a><a class="btn" href="#/lab/capital/${c.id}">Найти столицу</a></div>`;
};
export async function globe(id) {
  const [, all] = await Promise.all([import("./globe/index.js"), countries()]);
  const selected = all.find((c) => c.id === id);
  return `<geo-guide class="guide-grid">
 <div class="guide-world"><world-atlas ${selected ? 'country="' + selected.id + '"' : ""}></world-atlas>
 <p class="guide-note">Выбери страну на карте или в списке. <a href="editorial/globe/sources.txt" target="_blank" rel="noopener">Источники сведений</a></p></div>
 <aside><label>Страна<select data-country><option value="">Выбери страну</option>${[
   ...all,
 ]
   .sort((a, b) => a.name.localeCompare(b.name, "ru"))
   .map(
     (c) =>
       `<option value="${c.id}" ${selected === c ? "selected" : ""}>${h(c.name)}</option>`,
   )
   .join("")}</select></label>
 <div data-details aria-live="polite">${selected ? regionCard(selected, all) : `<div class="guide-intro"><img src="editorial/front-mix.webp" alt=""><h2>Куда отправимся?</h2><p>Найди на карте любую из ${all.length} стран. Рассмотри рельеф, узнай, с кем она граничит, и проверь себя.</p><button class="btn primary" data-random>Случайная страна</button></div>`}</div></aside></geo-guide>`;
}
class GeoGuide extends HTMLElement {
  async connectedCallback() {
    const all = await countries(),
      map = this.querySelector("world-atlas"),
      select = this.querySelector("select[data-country]"),
      panel = this.querySelector("[data-details]");
    const open = (id, move = true) => {
      const country = all.find((c) => c.id === id);
      if (!country) return;
      select.value = id;
      panel.innerHTML = regionCard(country, all);
      if (move) {
        map.setAttribute("country",id);
        map.syncGuidePlace?.(id);
        map.locate(id);
      }
      const path = map.region==="tokyo" && id==="jpn" ? "tokyo" : id;
      history.replaceState(history.state, "", "#/atlas/globe/" + path);
    };
    if (select.value) open(select.value);
    map.addEventListener("country", (e) => open(e.detail, false));
    select.onchange = () => {
      if (select.value) open(select.value);
      else location.hash = "#/atlas";
    };
    this.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-random"))
        open(all[Math.floor(Math.random() * all.length)].id);
      if (b.dataset.neighbor) open(b.dataset.neighbor);
      if (b.dataset.studied) {
        const learned = { ...read().countries },
          id = b.dataset.studied;
        if (learned[id]) delete learned[id];
        else learned[id] = Date.now();
        if (!note("countries", learned)) {
          b.textContent = "Не удалось записать в журнал";
          return;
        }
        b.textContent = learned[id]
          ? "✓ В моём журнале"
          : "Отметить как изученную";
        b.setAttribute("aria-pressed", !!learned[id]);
      }
    };
  }
}
customElements.define("geo-guide", GeoGuide);

const xy = ([lon, lat]) => [
  ((lon + 180) / 360) * 100,
  ((90 - lat) / 180) * 100,
];
const format = (x) => Math.round(x * 100) / 100;
function outline(path) {
  let previous = null,
    draw = "";
  for (const pt of path) {
    const [x, y] = xy(pt);
    if (previous && Math.abs(previous[0] - x) > 50) {
      const [a, b] = previous,
        edge = x < a ? 100 : 0;
      const z = b + ((y - b) * (edge - a)) / (x + (edge ? 100 : -100) - a);
      draw +=
        "L" +
        edge * 10 +
        " " +
        format(z * 5) +
        "M" +
        (100 - edge) * 10 +
        " " +
        format(z * 5);
    }
    draw += (previous ? "L" : "M") + format(x * 10) + " " + format(y * 5);
    previous = [x, y];
  }
  return draw;
}
function atlasPage(entries, idx, personal = false) {
  const active = entries[idx];
  const paths = active?.paths || [];
  const departure = paths[0] === tracks.nansen && xy(paths[1][0]);
  return `<div class="route-chart">
 <div class="route-surface"><img src="editorial/globe/terrain.webp" alt="Физическая карта мира" width="2880" height="1440" loading="lazy">
 <svg class="route-ink${departure ? " route-ink--fram" : ""}" viewBox="0 0 1000 500" aria-hidden="true">
 ${[
   [-117, 5, "Тихий океан"],
   [-33, -18, "Атлантический"],
   [-33, -25, "океан"],
   [78, -27, "Индийский океан"],
   [48, 54, "ЕВРАЗИЯ"],
   [18, 13, "АФРИКА"],
 ]
   .map(
     ([x, y, t]) =>
       `<text x="${xy([x, y])[0] * 10}" y="${xy([x, y])[1] * 5}" text-anchor="middle">${t}</text>`,
   )
   .join("")}
 ${paths.map((path) => `<path class="under" d="${outline(path)}"/><path pathLength="100" d="${outline(path)}"/>`).join("")}
 ${departure ? `<circle cx="${departure[0]*10}" cy="${departure[1]*5}" r="6" fill="#153f88" stroke="#fffdf3" stroke-width="3"/>` : ""}</svg>
 ${entries
   .map(({ pin, title }, i) => {
     const [x, y] = xy(pin);
     return `<button class="spot" aria-label="${h(title)}" title="${h(title)}" data-spot="${i}" style="left:${x}%;top:${y}%" aria-pressed="${idx === i}"><span></span></button>`;
   })
   .join("")}</div>
 <aside>${
   active
     ? `<div class="route-top"><button aria-label="Предыдущая точка" data-spot="${(idx + entries.length - 1) % entries.length}">‹</button>
 <label class="sr" for="place-${personal}">Выбор места</label><select id="place-${personal}">${entries.map((e, i) => `<option value="${i}" ${i === idx ? "selected" : ""}>${h(e.title)}</option>`).join("")}</select>
 <button aria-label="Следующая точка" data-spot="${(idx + 1) % entries.length}">›</button></div>
 <div class="route-info" aria-live="polite">${active.image ? `<img src="${h(active.image)}" alt="" loading="lazy">` : ""}<div class="kicker">${h(active.label)}</div>
 <h3>${h(active.title)}</h3><p>${h(active.desc)}</p>
 <a class="textlink" href="${h(active.url)}">${h(active.action)} →</a></div>`
     : `<div class="route-info"><div class="kicker">Начало пути</div><h3>Первая отметка</h3><p>Открой страну в атласе и отметь её как изученную, чтобы увидеть здесь.</p><a class="textlink" href="#/atlas">Открыть атлас →</a></div>`
 }</aside></div>`;
}
// Move crowded *hit areas* apart without moving any point on the route.
// Let both neighbours yield a few pixels so each centre stays inside its button.
const markerLayout = new ResizeObserver(entries => {
  for (const {target, contentRect: {width, height}} of entries) {
    if (!target.isConnected) {
      markerLayout.unobserve(target);
      continue;
    }
    const dots = [...target.querySelectorAll(".spot")];
    if (!width || !dots.length) continue;
    const size = dots[0].offsetWidth, gap = size + 1, limit = size / 2 - 2;
    const positions = dots.map(dot => ({
      x: width * parseFloat(dot.style.left) / 100,
      y: height * parseFloat(dot.style.top) / 100,
      dx: 0, dy: 0,
    }));
    const shift = v => Math.max(-limit, Math.min(limit, v));
    for (let pass = 0; pass < 10; pass++) {
      let changed = false;
      for (let i = 0; i < dots.length; i++) for (let j = 0; j < i; j++) {
        const a = positions[i], b = positions[j];
        const x = a.x + a.dx - b.x - b.dx, y = a.y + a.dy - b.y - b.dy;
        if (Math.max(Math.abs(x), Math.abs(y)) >= gap - .1) continue;
        const horizontal = Math.abs(x) > Math.abs(y);
        const axis = horizontal ? "dx" : "dy", d = horizontal ? x : y;
        const push = ((d < 0 ? -gap : gap) - d) / 2;
        a[axis] = shift(a[axis] + push);
        b[axis] = shift(b[axis] - push);
        changed = true;
      }
      if (!changed) break;
    }
    dots.forEach((dot, i) => {
      const {dx, dy} = positions[i];
      dot.style.translate = `${dx}px ${dy}px`;
      dot.firstElementChild.style.translate = `${-dx}px ${-dy}px`;
    });
  }
});
function browse(el, groups, personal = false) {
  const available = Object.entries(groups).filter(([, rows]) => rows.length);
  let ix = 0;
  const show = (pos = 0, focus) => {
    const rows = available[ix]?.[1] || [];
    el.innerHTML =
      (available.length > 1
        ? `<div class="map-categories" role="group" aria-label="Слои карты">${available.map(([title, items], i) => `<button data-collection="${i}" aria-pressed="${ix === i}">${title} · ${items.length}</button>`).join("")}</div>`
        : "") + atlasPage(rows, pos, personal);
    markerLayout.observe(el.querySelector(".route-surface"));
    if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
  };
  el.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.dataset.collection !== undefined) {
      ix = +button.dataset.collection;
      show(0, "[data-collection][aria-pressed=true]");
    } else if (button.dataset.spot !== undefined)
      show(
        +button.dataset.spot,
        button.classList.contains("spot")
          ? ".spot[aria-pressed=true]"
          : 'button[aria-label="' + button.getAttribute("aria-label") + '"]',
      );
  };
  el.onchange = (e) => {
    if (e.target.matches("select")) show(+e.target.value, "select");
  };
  show();
}
const expedition = (v, title) => ({
  title,
  label: v.periodLabel,
  desc: v.intro,
  url: "#/voyage/" + v.id + "/map",
  pin: points[v.id],
  paths: [tracks[v.id], ...(trackBranches[v.id] || [])],
  action: "К маршруту",
  image: "editorial/cover-" + v.id + ".webp",
});
const adventure = (s) => ({
  title: s.displayTitle.split(" · ")[0],
  desc: s.intro,
  label: "С Зайкой",
  image: storyCover(s.id),
  url: "#/play/quest/" + s.id,
  pin: coordinates[s.id],
  action: "К приключению",
});
const voyageData = async () =>
  (await json("assets/assets/voyages/catalog.json")).voyages;
const journalKey = "geoquest.web.journal.v1";
const voyageName = (v) =>
  ({
    nansen: "Дрейф «Фрама»",
    norge: "Дирижабль «Норвегия»",
    cook: "Джеймс Кук",
    erik_vinland: "Путь к Винланду",
  })[v.id] || v.title;
export function logCountry(id) {
  if (!/^[a-z]{3}$/.test(id)) return;
  const previous=read().mixCountries||{};
  if (!previous[id]) note("mixCountries",{...previous,[id]:Date.now()});
}
export function logChapter(v, chapter) {
  if (chapter.kind !== "main") return;
  const chapters = read().chapters || {};
  const list = new Set(chapters[v.id] || []);
  list.add(chapter.id);
  note("chapters", { ...chapters, [v.id]: [...list] });
}
export function logPractice(v, i, success) {
  if (!success) return;
  const checks = read().checks || {};
  note("checks", {
    ...checks,
    [v.id]: [...new Set([...(checks[v.id] || []), i])],
  });
}
const completed = (v) =>
  v.mainCardIds.every((x) => read().chapters?.[v.id]?.includes(x)) ||
  v.activities.every((_, i) => read().checks?.[v.id]?.includes(i));
const stamp = (v, index) => {
  const done = completed(v),
    count = read().chapters?.[v.id]?.length || 0;
  return `<a class="route-stamp ${done ? "earned" : ""}" href="#/voyage/${v.id}/map" style="--tilt:${[2, -4, 3, -1][index % 4]}deg">
 <svg viewBox="0 0 120 120" aria-hidden="true" fill="none" stroke="currentColor">
 <circle cx="60" cy="60" r="56" stroke-width="2.5"/><circle cx="60" cy="60" r="51" stroke-dasharray="1.6 2.5" stroke-width="3"/>
 <path id="seal-${index}" d="M19 61a41 41 0 0 1 82 0" stroke="none"/>
 <text font-size="11" letter-spacing="1.8" text-anchor="middle" stroke="none" fill="currentColor"><textPath href="#seal-${index}" startOffset="50%">ГЕОКВЕСТ</textPath></text>
 <g stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
 ${v.id === "norge" ? '<ellipse cx="60" cy="54" rx="29" ry="12"/><path d="M34 49L28 42V66L34 59M35 54H88M52 66L56 74H67L71 66"/>' : /polo|amundsen|humboldt/.test(v.id) ? '<path d="M26 75L50 39 72 75M62 58L73 43 94 75H26M41 52L49 57 55 48M68 51L75 55 79 52"/>' : '<path d="M29 67H91L80 78H41ZM61 66V33L84 61H61M55 40L36 61H55Z"/>'}
 </g><text x="60" y="95" text-anchor="middle" font-size="11" stroke="none" fill="currentColor">${h(v.id === "erik_vinland" ? "X–XI вв." : v.periodLabel)}</text></svg>
 <strong>${h(voyageName(v))}</strong><small>${done ? "Маршрут пройден" : count + " из " + v.mainCardIds.length + " глав"}</small></a>`;
};
class JourneyMap extends HTMLElement {
  async connectedCallback() {
    try {
      const [vs, stories] = await Promise.all([voyageData(), scenes()]);
      const travel = (v) => expedition(v, voyageName(v));
      if (!this.hasAttribute("personal")) {
        const featured = this.getAttribute("featured");
        const sorted = [...vs].sort(
          (a, b) => (b.id === featured) - (a.id === featured),
        );
        browse(this, {
          Экспедиции: sorted.map(travel),
          Приключения: stories.map(adventure),
        });
        return;
      }
      const [all, summary, mail, atlas, places, profile] = await Promise.all([
        countries(),
        ...["summary", "mail", "atlas", "places", "profile"].map((m) =>
          call(m).catch(() => null),
        ),
      ]);
      if (!this.isConnected) return;
      const log = read(),
        labs = read("geoquest-fieldwork-v1");
      const studied = new Set(Object.keys(log.countries || {}));
      const practised = all.filter((c) =>
        Object.values(labs.countries?.[c.id] || {}).some((n) => n > 0),
      );
      const regions = all.filter((c) => studied.has(c.id));
      const cards = all.filter(
        (c) => mail?.earned.includes(c.id) || mail?.stamps.includes(c.id),
      );
      const learnedPlaces = (places || []).filter(
        (p) => atlas?.visited.includes(p.id) || atlas?.known.includes(p.id),
      );
      const finished = vs.filter(completed);
      const trips = stories.filter((s) =>
        summary?.quests.some((q) => q.id === s.id),
      );
      const marker = (c) => ({
        title: c.name,
        pin: [c.lon, c.lat],
        label: c.capital,
        desc: c.fact,
        action: "Показать в атласе",
        url: "#/atlas/globe/" + c.id,
      });
      const badges = [
        ["Страны",regions.length,all.length,"#/atlas","Изучено"],
        ["Экспедиции",finished.length,vs.length,"#/expeditions","Получено печатей"],
        ["Приключения",trips.length,stories.length,"#/quests","Завершено"],
        ["Почта",mail?.earned.length,all.length,"#/play/album","Собрано открыток"],
        ["Практикум",labs.total || 0,null,"#/lab","Выполнено заданий"],
      ];
      const inProgress = vs.filter(v => !completed(v) && routeProgress(v)>0);
      const goals = [
        [inProgress[0] ? "#/voyage/"+inProgress[0].id+"/map" : "#/expeditions",
          finished.length ? "Паспорт экспедиций" : "Первая печать",
          inProgress.length ? voyageName(inProgress[0])+" · открыто глав "+routeProgress(inProgress[0])+" из "+inProgress[0].mainCardIds.length : "Открой все главы маршрута или верно выполни оба задания."],
        ["#/play/mail",cards.length ? "Пополнить альбом" : "Первая открытка",
          "Узнай страну по флагу и столице, затем подбери к ней флаг и столицу."],
        ["#/atlas",regions.length ? "Новая отметка" : "Первая страна","Выбери страну в атласе и отметь её как изученную."],
      ];
      const noMarks = ![...regions,...trips,...finished,...cards,...practised,...learnedPlaces].length;
      this.innerHTML = `<div class="passport-head"><h2>Мои достижения</h2><a href="#/play/profile">${h(profile?.name || "Профиль путешественника")} →</a></div>
        <div class="badge-row">${badges.map(([title,n,max,url,text]) => `<a href="${url}"><strong>${title}</strong>
          <div><b>${n ?? '—'}</b>${max ? " из "+max : ""}</div><small>${text}</small>
          ${max ? `<progress value="${n || 0}" max="${max}" aria-label="${text}"></progress>` : ""}</a>`).join("")}</div>
        ${[summary, mail, atlas, places, profile].some(x => !x) ? '<p role="status">Часть записей не удалось загрузить. Обнови страницу, чтобы повторить.</p>' : ""}
        <nav class="journal-tabs filters" aria-label="Разделы журнала">
          ${[noMarks ? "С чего начать" : "Карта открытий","Паспорт экспедиций","Почтовый альбом"].map((t,i) => `<button class="filter" data-page="${i}" aria-pressed="${!i}">${t}</button>`).join("")}
        </nav>
        <section data-leaf="0">${noMarks ? `<div class="first-steps">${goals.map(([url,t,desc],i)=>`<a href="${url}"><img src="editorial/${["cover-norge","front-mail","front-lab-country"][i]}.webp" alt=""><h3>${h(t)} →</h3><p>${h(desc)}</p></a>`).join("")}</div>` : '<div class="personal-map"></div>'}</section>
        <section data-leaf="1" hidden><p>Чтобы получить печать, открой все главы основного маршрута или верно выполни оба задания в разделе «Проверка».</p>
        <div class="stamp-list">${[...finished,...inProgress,...vs.filter(v=>!completed(v) && !routeProgress(v))].map(stamp).join("")}</div></section>
        <section data-leaf="2" hidden><h3>Открытки и геоштемпели</h3>
        ${mail ? `<p>Открыток — ${mail.earned.length} · Геоштемпелей — ${mail.stamps.length}</p>` : ""}
        <div class="album-preview">${cards.slice(0,8).map(c=>`<a href="#/play/album/${h(c.id)}"><img src="${h(c.flag.slice(1))}" alt="">${h(c.name)}</a>`).join("")}</div>
        <a class="btn primary" href="#/play/${cards.length?"album":"mail"}">${cards.length?"Открыть альбом":"За первой открыткой"} →</a></section>`;
      this.querySelector(".journal-tabs").onclick = e => {
        const tab = e.target.closest("[data-page]");
        if (!tab) return;
        this.querySelectorAll("[data-leaf]").forEach(el => el.hidden = tab.dataset.page !== el.dataset.leaf);
        this.querySelectorAll("[data-page]").forEach(el => el.setAttribute("aria-pressed",el === tab));
      };
      if (noMarks) return;
      browse(
        this.querySelector(".personal-map"),
        {
          Страны: regions.map(marker),
          Практикум: practised.map(marker),
          Экспедиции: finished.map(travel),
          Приключения: trips.map(adventure),
          "Материки и океаны": learnedPlaces.map((p) => ({
            title: p.title,
            pin: [p.lon, p.lat],
            desc: p.description,
            label: "Справочник",
            url: "#/play/atlas/" + encodeURIComponent(p.id),
            action: "К карточке",
          })),
          Почта: cards.map((c) => ({
            ...marker(c),
            label: mail.earned.includes(c.id) ? "Открытка" : "Геоштемпель",
            url: "#/play/album/" + encodeURIComponent(c.id),
            action: "К альбому",
          })),
        },
        true,
      );
    } catch {
      this.innerHTML =
        '<p role="status">Не удалось загрузить карту. <button type="button" class="btn">Повторить</button></p>';
      this.querySelector("button").onclick = () => this.connectedCallback();
    }
  }
}
customElements.define("journey-map", JourneyMap);
export function highlights() {
  const known = Object.entries(read().countries || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const last = read(journalKey).lastChapter;
  if (!known.length && !last) return "";
  return '<div class="recent"><h2>Последние открытия</h2><div data-recent></div><a class="textlink" href="#/journal">Мой журнал →</a></div>';
}
export async function recent(el) {
  const all = await countries();
  el.innerHTML = Object.entries(read().countries || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => all.find((c) => c.id === id))
    .filter(Boolean)
    .map(
      (c) =>
        `<a href="#/atlas/globe/${c.id}"><img src="${h(flagPath(c))}" alt="">${h(c.name)}</a>`,
    )
    .join("");
  if (!el.innerHTML) {
    const last = read(journalKey).lastChapter;
    const voyage = (await voyageData()).find((x) => x.id === last?.id);
    if (voyage)
      el.innerHTML = `<a href="#/voyage/${voyage.id}/map">${h(voyageName(voyage))}</a>`;
  }
}
export const routeProgress = v => read().chapters?.[v.id]?.length || 0;
