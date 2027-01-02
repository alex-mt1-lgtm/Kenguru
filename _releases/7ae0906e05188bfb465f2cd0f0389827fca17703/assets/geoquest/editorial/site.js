import { geoStore as localStorage } from "./storage.js";
import { expeditionTrails } from "./trails/tracks.js";
import { mountCheck, openReader } from "./voyage-check.js";
import { bookShelf, echoPlate, placePicker } from "./folios/library.js";
import { folio } from "./folios/index.js?book=28";
import { liveFolio } from "./folios/live-reader.js";
import { globe, day, daily, storyCover, highlights, recent, logChapter, routeProgress } from "./fieldguide.js";
import { characters } from "./quest-art.js";
import { continueStudy, studyStatus } from "./study-log.js";
import { json } from "./data-service.js";

const root = document.querySelector("main");
const shapes = {
  down: '<path d="m6 9 6 6 6-6"/>',
  mark: '<path d="m4 12 5 5L20 6"/>',
  book: '<path d="M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2zM12 6v15"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  pin: '<path d="M19 10c0 6-7 11-7 11S5 16 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  map: '<path d="m2 6 7-3 7 3 6-3v15l-6 3-7-3-7 3zM9 3v15m7-12v15"/>',
  flag: '<path d="M5 21V3c5-3 8 4 15 0v11c-7 4-10-3-15 0"/>',
  mail: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 7-2 7-7 3 3-7z"/>',
  save: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  fit: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  plus: '<path d="M12 5v14m-7-7h14"/>',
  minus: '<path d="M5 12h14"/>',
};
const ico = (id) =>
  '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' +
  shapes[id] +
  "</svg>";
document.querySelector('[data-icon="book"]').innerHTML = ico("book");
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const hash = (...parts) => "#/" + parts.map(encodeURIComponent).join("/");
const path = () =>
  location.hash
    .replace(/^#\/?/, "")
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return "";
      }
    });
const asset = (p) => "assets/" + p;
const art = (id) => "editorial/cover-" + id + ".webp";
const memory = new Map();
function data(file) {
  if (!memory.has(file))
    memory.set(
      file,
      fetch("assets/assets/" + file + ".json")
        .then((r) => {
          if (!r.ok) throw Error(r.status);
          return r.json();
        })
        .catch((e) => {
          memory.delete(file);
          throw e;
        }),
    );
  return memory.get(file);
}
const voyages = async () => (await data("voyages/catalog")).voyages;
const bank = async () => await data("challenges/catalog");
const maps = async () => (await data("maps/catalog")).maps;
const books = async () =>
  (await data("book_worlds/catalog")).worlds.map((w) => ({
    ...w.maps[0],
    description: w.description,
    book: true,
  }));
const meta = {
  nansen: ["Арктика", "Дрейф «Фрама»"],
  cook: ["Тихий океан", "Первое плавание Кука"],
  marco_polo: ["Азия", "Путь Марко Поло"],
  humboldt_bonpland: ["Южная Америка", "По следам Гумбольдта"],
  magellan_elcano: ["Вокруг света", "Первое кругосветное плавание"],
  zheng_he: ["Индийский океан", "Флот Чжэн Хэ"],
  columbus: ["Атлантика", "Четыре плавания Колумба"],
  erik_vinland: ["Северная Атлантика", "От Гренландии до Винланда"],
  norge: ["Арктика", "На дирижабле через полюс"],
  bering_chirikov: ["Тихий океан", "Беринг и Чириков"],
  amundsen_scott: ["Антарктида", "Путь к Южному полюсу"],
};

const slides = [
  {
    id: "nansen",
    label: "Полярная экспедиция",
    period: "1893–1896",
    title: "Дрейф во льдах <br>Арктики",
    copy: "Пройди маршрут Фритьофа Нансена на «Фраме» и узнай, как полярники исследовали океан среди дрейфующих льдов.",
    img: "editorial/hero.webp",
  },
  {
    id: "marco_polo",
    label: "Путешествие по Азии",
    period: "1271–1295",
    title: "По следам <br>Марко Поло",
    copy: "От Венеции до Восточной Азии — через горные перевалы, караванные стоянки и города Шёлкового пути.",
    img: art("marco_polo"),
  },
  {
    id: "cook",
    label: "Морская экспедиция",
    period: "1768–1771",
    title: "Под парусами <br>«Индевора»",
    copy: "Отправься с Джеймсом Куком через Тихий океан к берегам Новой Зеландии и Австралии.",
    img: art("cook"),
  },
];
let slide = day % slides.length,
  seq = 0,
  readingSize = false,
  textOnly = false,
  filter = "Все",
  zoom = 1;
function getLog() {
  try {
    return (
      JSON.parse(localStorage.getItem("geoquest.web.journal.v1") || "{}") || {}
    );
  } catch {
    return {};
  }
}
function log(update) {
  try {
    const d = getLog();
    update(d);
    localStorage.setItem("geoquest.web.journal.v1", JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}
const card = (url, img, info, title, desc = "") =>
  `<a class="card" href="${url}"><div class="pic"><img loading="lazy" src="${esc(img)}" alt=""></div>${info ? `<div class="cardmeta">${esc(info)}</div>` : ""}<h3>${esc(title)}</h3>${desc ? "<p>" + esc(desc) + "</p>" : ""}</a>`;
const vcard = (v) =>
  card(
    hash("voyage", v.id,"map"),
    art(v.id),
    meta[v.id][0] + "\u00a0· " + v.periodLabel.replaceAll("–", "\u2060–\u2060"),
    meta[v.id][1],
  );
const portal = (url, icon, title, desc = "") =>
  `<a class="portal" href="${url}">${ico(icon)}<strong>${esc(title)}</strong>${desc ? "<small>" + esc(desc) + "</small>" : ""}</a>`;
const link = (url, title) =>
  `<a class="textlink" href="${url}">${esc(title)} ${ico("arrow")}</a>`;
const btn = (url, title, primary = false) =>
  `<a class="btn ${primary ? "primary" : ""}" href="${url}">${esc(title)}</a>`;
const back = (url, title) =>
  `<a class="back" href="${url}">${ico("left")}${esc(title)}</a>`;
const heading = (title, copy = "", extra = "") =>
  `<div class="heading">${extra}<h1>${esc(title)}</h1>${copy ? '<p class="subcopy">' + esc(copy) + "</p>" : ""}</div>`;
const section = (title, action, content) =>
  `<section class="section"><div class="sectionhead"><h2>${esc(title)}</h2>${action}</div>${content}</section>`;
function hero() {
  const s = slides[slide];
  return `<section class="hero" aria-label="Экспедиция в фокусе"><img class="hero-bg" fetchpriority="high" src="${s.img}" alt=""><div class="shell"><div class="tagline kicker">${slide===day%slides.length?"Экспедиция дня":s.label} · ${s.period}</div><h1>${s.title}</h1><p>${s.copy}</p><a class="btn primary" href="${hash("voyage", s.id, "map")}">Открыть экспедицию ${ico("arrow")}</a></div><div class="shell hero-controls" style="padding-block:0"><div class="slideline">${slides.map((x, i) => `<button class="dash" data-slide="${i}" aria-label="${esc(meta[x.id][1])}" aria-pressed="${i === slide}"></button>`).join("")}</div><div class="tools"><button class="round" data-slide="${(slide + 2) % 3}" aria-label="Предыдущая экспедиция">${ico("left")}</button><button class="round" data-slide="${(slide + 1) % 3}" aria-label="Следующая экспедиция">${ico("right")}</button></div></div></section>`;
}
function questCard(story, topics = "", checkpoint) {
  const [place, title] = story.displayTitle.split(" · ");
  const total = story.questions.length;
  const status = studyStatus("quest", story.id, total);
  const next = status.match(/^Продолжить · (\d+) из \d+$/)?.[1] ??
    (checkpoint?.step >= 0 && checkpoint.step < total ? checkpoint.step + 1 : null);
  const caption = next ? `Пройдено ${Number(next) - 1} из ${total}`
    : status || (checkpoint?.completed ? "Пройдено" : `${total} ${total === 4 ? "задания" : "заданий"}`);
  return `<a class="card adventure-card" data-topics="${esc(typeof topics === "string" ? topics : "")}" href="${hash("play", "quest", story.id)}">
    <div class="pic"><img loading="lazy" src="${esc(storyCover(story.id))}" width="762" height="508" alt=""></div>
    <p class="adventure-meta"><span>${esc(place)}</span><span>${esc(caption)}</span></p>
    <h3>${esc(title)} ${ico("arrow")}</h3>
  </a>`;
}
async function home() {
  const [vs,{stories}] = await Promise.all([voyages(),json("editorial/quest-assets/catalog.json")]);
  const last=getLog().lastChapter, v=vs.find(v=>v.id===last?.id);
  const chapter=v?.cards.find(c=>c.id===last.part);
  const study=continueStudy();
  const resume=chapter?`<a class="next-read" href="${voyageUrl(v.id,chapter.id,last.view)}"><img src="${art(v.id)}" alt=""><span><small>Продолжить · ${esc(meta[v.id][1])}</small><strong>${esc(chapter.title)}</strong></span>${ico('arrow')}</a>`:"";
  const featured=slides[day%slides.length].id;
  const chosen=vs.filter(v=>v.id!==featured);
  const sample=(items,n)=>Array.from({length:n},(_,i)=>items[(day+i)%items.length]);
  return hero()+'<div class="shell home-sections">'+
    (resume||study?`<div class="home-resume">${resume}${study}</div>`:"")+
    section("Карта путешествий",link("#/atlas","Открыть атлас"),`<journey-map featured="${featured}"></journey-map>`)+
    daily()+
    section("В путь",link("#/trials","Все испытания"),`<div class="grid3">${card("#/lab","editorial/front-tests.webp","Семь способов исследовать мир","Практикум")}${card("#/play/mail","editorial/front-mail.webp","Страны, флаги и столицы","Почта путешественника")}${card("#/play/mix","editorial/front-mix.webp","Серия без ошибок","Микс")}</div>`)+
    section("Исторические экспедиции",link("#/expeditions","Все экспедиции"),'<div class="grid3">'+sample(chosen,3).map(vcard).join("")+"</div>")+
    section("Приключения с Зайкой",link("#/quests","Все приключения"),'<div class="grid4 adventure-shelf">'+sample(stories,4).map(questCard).join("")+"</div>")+
    highlights()+"</div>";
}
async function expeditions() {
  const list = await voyages();
  const last = getLog().lastChapter;
  const voyage = list.find(v => v.id === last?.id);
  const chapter = voyage?.cards.find(c => c.id === last.part);
  const coordinates = v => ["norge","nansen","amundsen_scott"].includes(v.id) ? "Полярные"
    : ["marco_polo","humboldt_bonpland"].includes(v.id) ? "По суше и рекам" : "Морские";
  const filters = ["Все","Морские","Полярные","По суше и рекам"];
  const resume = chapter ? `<a class="reading-marker" href="${voyageUrl(voyage.id,chapter.id,last.view)}">
    <img src="${art(voyage.id)}" alt="">
    <span><small>${esc(meta[voyage.id][1])} · ${chapter.kind === 'main' ? 'Глава '+(voyage.mainCardIds.indexOf(chapter.id)+1) : 'История'}</small>
    <strong>${esc(chapter.title)}</strong></span><b>Продолжить ${ico("arrow")}</b></a>` : "";
  return `<div class="shell catalog-page">${heading("Экспедиции")}${resume}
    <div class="filters" role="group" aria-label="Маршруты">${filters.map((f,i) =>
      `<button class="filter" data-route-filter="${i}" aria-pressed="${!i}">${f} · ${i ? list.filter(v => coordinates(v)===f).length : list.length}</button>`).join("")}</div>
    <div class="grid3 stackgrid">${list.map(v => {
      const n = routeProgress(v);
      return `<div data-route-kind="${filters.indexOf(coordinates(v))}">${vcard(v)}
        <div class="chapter-count">${n ? 'Открыто глав — '+n+' из '+v.mainCardIds.length : v.mainCardIds.length+' глав'} · ${v.cards.length-v.mainCardIds.length} ${v.cards.length-v.mainCardIds.length<5?"истории":"историй"}
        ${n ? `<progress value="${n}" max="${v.mainCardIds.length}" aria-label="Открытые главы"></progress>` : ''}</div></div>`;
    }).join("")}</div></div>`;
}
const mapRegion = (map) =>
  ({
    world_political: "Мир",
    russia_political: "Регионы России",
    russia_physical: "Россия",
  })[map.id] ?? map.title.split(":")[0];
const mapType = (map) =>
  map.kind === "political" ? "Политическая карта" : "Физическая карта";
function atlasNav(mode) {
  const destinations = [
    ["globe",hash("atlas"),"Интерактивная карта"],
    ["world", hash("atlas", "world"), "Карты Земли"],
    ["books", hash("atlas", "books"), "Книжные миры"],
    ["guide", hash("play", "atlas"), "Справочник"],
  ];
  return `<nav class="subnav atlas-tabs" aria-label="Разделы атласа">${destinations
    .map(([key, url, title]) => `<a href="${url}"${key === mode ? ' aria-current="page"' : ""}>${esc(title)}</a>`)
    .join("")}</nav>`;
}
const mapViewer = (p, title) =>
  `<div class="viewer"><div class="mapscroll" tabindex="0" aria-label="Карта: ${esc(title)}"><div class="mapcanvas"><img src="${esc(asset(p))}" alt="${esc(title)}"></div></div><div class="maptools"><button data-zoom="minus" aria-label="Уменьшить">${ico("minus")}</button><span data-scale>100%</span><button data-zoom="plus" aria-label="Увеличить">${ico("plus")}</button><button data-zoom="fit" aria-label="Показать карту целиком" title="Показать карту целиком">${ico("fit")}</button><button data-zoom="full" aria-label="Во весь экран">${ico("expand")}</button></div></div>`;

function illustratedPage(map, illustration, options) {
  const title = esc(map.title);
  const original = esc(asset(map.asset));
  const artwork = illustration.artwork;
  return `<div class="shell folio-page" style="--ratio:${illustration.ratio}">
    <div class="viewer book-plate">
      <div class="folio-bar">
        <div class="folio-title">
          ${back(hash("atlas","books"),"Книжные миры")}
          <div class="folio-picker">
            <h1>${title}</h1>${ico("down")}
            <select aria-label="Выбрать карту книжного мира" data-atlas-map>${options}</select>
          </div>
        </div>
        ${placePicker(map)}
        <div class="maptools">
          ${illustration.printedLabels ? "" : `<button type="button" data-original="${original}" data-ratio="${map.width / map.height}" aria-pressed="false">Книжная карта</button>`}
          ${illustration.printedLabels ? "" : `<button type="button" data-names aria-pressed="true">${ico("mark")}Подписи</button>`}
          <div class="folio-scale">
            <button data-zoom="minus" aria-label="Уменьшить" disabled>${ico("minus")}</button>
            <button data-scale data-zoom="fit" aria-label="Показать карту целиком" title="Показать карту целиком">100%</button>
            <button data-zoom="plus" aria-label="Увеличить">${ico("plus")}</button>
          </div>
          <button data-zoom="full" aria-label="Во весь экран" title="Во весь экран">${ico("expand")}</button>
        </div>
      </div>
      <div class="mapscroll" tabindex="0" aria-label="Карта: ${title}">
        <div class="mapcanvas">${artwork}</div>
      </div>
    </div>
    <p class="mapcaption"><span>${illustration.personal ? "Карта Геоквеста · " : "Карта Геоквеста по мотивам оригинала · "}${esc(illustration.origin)}</span>
    <a href="${original}" target="_blank" rel="noopener">Исходная карта →</a></p>
  </div>`;
}
async function atlas(mode = "globe", id) {
  if (mode === "globe") {
    const pane = await globe(id);
    const view = id || "nile";
    return `<div class="shell atlas-page living-atlas atlas-v12"><div class="atlas-v12-head">${heading("Атлас")}${atlasNav(mode)}</div>
      ${pane.replace("<world-atlas ", `<world-atlas data-guide-view="${esc(view)}" `)}
    </div>`;
  }
  const isBook = mode === "books";
  const all = isBook ? await books() : await maps();
  if (id) {
    const map = all.find((entry) => entry.id === id);
    if (!map) return missing();
    const illustration = isBook && (folio(map) || echoPlate(map));
    const mapTitle = isBook ? map.title : mapRegion(map);
    const allMaps = all.map((entry) => {
      const selected = entry.id === id;
      const title = isBook ? entry.title : mapRegion(entry);
      const url = hash("atlas", mode, entry.id);
      return `<a href="${url}"${selected ? ' class="active" aria-current="page"' : ""}>${esc(title)}${isBook ? "" : `<small>${mapType(entry)}</small>`}</a>`;
    }).join("");
    const options = all.map((entry) => {
      const title = isBook ? entry.title : `${mapRegion(entry)} · ${mapType(entry).toLowerCase()}`;
      return `<option value="${hash("atlas", mode, entry.id)}"${entry.id === id ? " selected" : ""}>${esc(title)}</option>`;
    }).join("");
    if (isBook) {
      const reader = liveFolio(map, options, path()[3] || "");
      if (reader) return reader;
    }
    if (illustration) return illustratedPage(map, illustration, options);
    return (
      '<div class="shell atlas-page">' +
      heading(mapTitle, isBook ? "" : mapType(map), back(hash("atlas", mode), isBook ? "Книжные миры" : "Карты Земли")) +
      `<div class="maplayout atlas-detail"><aside class="atlas-map-list"><div class="groupname">Карты</div><div class="sidelist">${allMaps}</div></aside><div class="atlas-sheet"><label class="atlas-map-select">Перейти к карте<select data-atlas-map>${options}</select></label>` +
      mapViewer(map.asset, map.title) +
      '<p class="mapcaption">' +
      esc(map.attribution || map.sourceLabel || "") +
      "</p></div></div></div>"
    );
  }
  if (isBook) return `<div class="shell atlas-page atlas-v12">
    <div class="atlas-v12-head">${heading("Книжные миры")}${atlasNav(mode)}</div>${bookShelf(all)}</div>`;
  const types = '<div class="filters" role="group" aria-label="Тип карты">' +
      ["Все", "Физические", "Политические"]
        .map((type) => `<button class="filter" type="button" data-filter="${type}" aria-pressed="${filter === type}">${type}</button>`)
        .join("") +
      "</div>";
  const visibleMaps = filter === "Все"
    ? all
    : all.filter((map) => (map.kind === "political") === (filter === "Политические"));
  return (
    '<div class="shell atlas-page">' +
    heading(
      "Атлас",
      "Открой карту, чтобы приблизить детали и рассмотреть подписи.",
    ) +
    atlasNav(mode) +
    types +
    '<div class="grid4 mapgrid stackgrid">' +
    visibleMaps.map((map) => card(
      hash("atlas", mode, map.id),
      `editorial/map-${map.id}.webp`,
      mapType(map),
      mapRegion(map),
    )).join("") +
    "</div></div>"
  );
}
async function trials(view, topic) {
  const [{ trialCatalog }, data] = await Promise.all([import("./trial-catalog.js"), bank()]);
  return trialCatalog(data, view, topic);
}
async function quests() {
  const { stories } = await json("editorial/quest-assets/catalog.json");
  const topics = {
    baikal: "water", karelia: "water mountain", kamchatka: "mountain",
    iceland: "mountain climate", ural: "mountain", volga_delta: "water",
    altai: "water mountain", namib: "climate sea", andes: "mountain climate",
    amazonia: "water climate", panama: "water sea", signal_ocean: "sea",
  };
  const filters = [
    ["all", `Все ${stories.length}`], ["water", "Реки и озёра"], ["mountain", "Горы и вулканы"],
    ["climate", "Климат"], ["sea", "Моря и океаны"],
  ];
  let progress;
  try {
    progress = JSON.parse(JSON.parse(localStorage.getItem("flutter.geoquest.quests.v1")))?.quests;
  } catch {
    // The catalog remains available if this browser prohibits storage.
  }
  const resume = stories.map(story => {
    const status = studyStatus("quest", story.id, story.questions.length);
    const checkpoint = progress?.[story.id];
    const next = status.match(/^Продолжить · (\d+) из \d+$/)?.[1] ??
      (checkpoint?.step >= 0 && checkpoint.step < story.questions.length ? checkpoint.step + 1 : null);
    return next ? { story, next } : null;
  }).find(Boolean);
  const places = stories.map(story =>
    `<a href="${hash("play", "quest", story.id)}">${esc(story.displayTitle.split(" · ")[0])}</a>`).join("");
  return `<div class="shell quest-page adventure-page">
    <div class="adventure-heading"><h1>Приключения с Зайкой</h1>
      ${resume ? `<a class="textlink" href="${hash("play", "quest", resume.story.id)}">${esc(resume.story.displayTitle.split(" · ")[0])} · К заданию ${resume.next} ${ico("arrow")}</a>` : ""}
    </div>
    <div class="adventure-toolbar">
      <fieldset class="adventure-filters"><legend class="sr">По теме</legend><span aria-hidden="true">По теме</span>
        ${filters.map(([key, label]) =>
          `<label><input type="radio" name="adventure-topic" value="${key}" ${key === "all" ? "checked" : ""}><span>${label}</span></label>`).join("")}
      </fieldset>
      <select class="adventure-topic" aria-label="По теме">${filters.map(([key, label]) =>
        `<option value="${key}">${key === "all" ? "Все темы" : label}</option>`).join("")}</select>
      <details class="adventure-places"><summary><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m14 14 6 6"/></svg>Найти место</summary>
        <div>${places}</div>
      </details>
    </div>
    <div class="grid3 stackgrid adventure-shelf">${stories.map(story => questCard(story, topics[story.id], progress?.[story.id])).join("")}</div>
  </div>`;
}
function sourceRefs(v, c) {
  const refs = (c.sourceRefs || []).map((r) =>
    typeof r === "string" ? r : r.sourceId || r.id,
  );
  const sources = v.sources.filter((s) => refs.includes(s.id));
  if (!sources.length) return "";
  return (
    '<details class="sources"><summary>Источники рассказа</summary>' +
    sources
      .map(
        (s) =>
          "<p>" +
          esc(s.displayText.split("\n")[0].replace(/\*/g, "")) +
          (s.url && /^https?:\/\//.test(s.url)
            ? " " + link(esc(s.url), "Открыть источник")
            : "") +
          "</p>",
      )
      .join("") +
    "</details>"
  );
}
const voyageUrl = (id, part, view = "read") =>
  view === "read" ? hash("voyage", id, part) : hash("voyage", id, part, view);
function voyageContents(v, mainCards, extraCards, current, view, dateLabel) {
  const items = (cards) =>
    cards
      .map((chapter, i) => {
        const active = chapter === current && view !== "practice";
        const label = `<span class="voyage-toc-index">${i + 1}</span>
          <span>${esc(chapter.title)}
          <small>${esc(dateLabel(chapter, v.periodLabel))}</small></span>`;
        return `<li>${active
          ? `<span class="voyage-toc-current" aria-current="page">${label}</span>`
          : `<a href="${voyageUrl(v.id, chapter.id, view === "practice" ? "read" : view)}">${label}</a>`}</li>`;
      })
      .join("");
  return `<nav class="voyage-toc-list" aria-label="Оглавление экспедиции">
    <h2>Маршрут</h2><ol>${items(mainCards)}</ol>
    <h2>Ещё об экспедиции</h2><ol>${items(extraCards)}</ol>
  </nav>`;
}
function routeIndex(v, main, extras, current, view, date) {
  const stops = expeditionTrails[v.id].routes.flatMap(([,points]) => points).filter(p => p.chapters);
  const caption = c => {
    const stop = stops.find(p => p.chapters.includes(c.id));
    if (!stop) return date(c,v.periodLabel);
    return stop.name + " · " + (c.kind === "main" ? stop.date : date(c,v.periodLabel));
  };
  const list = (items, title) => `<button class="filter" data-route-tab="${items[0].kind}" aria-pressed="${items.includes(current)}">${title} · ${items.length}</button>`;
  const panel = items => `<ol data-route-panel="${items[0].kind}" ${items.includes(current) ? "" : "hidden"}>${items.map((c,i) =>
    `<li><a href="${voyageUrl(v.id,c.id,view)}"${c===current?' aria-current="page"':''}><span>${i+1}</span><div>${esc(c.title)}
      <small>${esc(caption(c))}</small></div></a></li>`).join("")}</ol>`;
  return `<nav class="route-index" aria-label="Остановки маршрута"><div class="filters">${list(main,"Главы")}${extras.length ? list(extras,"Истории") : ""}</div>
    ${panel(main)}${extras.length ? panel(extras) : ""}</nav>`;
}

async function reader(id, part, mode) {
  const v = (await voyages()).find((item) => item.id === id);
  if (!v) return missing();
  const { chapterDate, mapMaterial } = await import("./reader.js");
  const mainCards = v.mainCardIds.map((cardId) => v.cards.find((chapter) => chapter.id === cardId));
  const extraCards = v.cards.filter((chapter) => chapter.kind === "extra");
  const savedLog = getLog();
  const lastPart = savedLog.voyageChapters?.[id]
    || (savedLog.lastChapter?.id === id ? savedLog.lastChapter.part : null);
  const legacy = part === "map" || part === "practice";
  const view = legacy ? part : mode || "read";
  const requested = legacy ? mode : part;
  const current = v.cards.find((chapter) => chapter.id === (requested || (legacy ? lastPart : null)))
    || (!requested ? mainCards[0] : null);
  if (!current || !["read", "map", "sheet", "practice"].includes(view)) return missing();
  const practice = view === "practice";
  const onMap = view === "map" || view === "sheet";
  const [{trail},{historyGallery}]=await Promise.all([import("./trails/index.js"),import("./history/index.js")]);
  const saved = (savedLog.saved || []).includes(id);
  const group = current.kind === "main" ? mainCards : extraCards;
  const pos = group.indexOf(current);
  const title = practice ? "Проверь себя" : current.title;
  const url = (chapter, target = view) => voyageUrl(id, chapter.id, target);
  const isFinal = group === mainCards && pos === group.length - 1;
  const steps = `
    ${pos > 0 ? `<a class="btn" href="${url(group[pos - 1])}">${ico("left")}Назад</a>` : ""}
    ${pos < group.length - 1 ? `<a class="btn primary" href="${url(group[pos + 1])}">Далее${ico("right")}</a>` : ""}
  `;
  const finish = `
    ${isFinal ? btn(url(current, "practice"), "Проверить себя", true) : ""}
    ${isFinal && extraCards.length ? btn(url(extraCards[0]), "Дополнительные истории") : ""}
    ${group === extraCards && pos === group.length - 1 ? btn(url(mainCards[mainCards.length - 1]), "К финалу маршрута") : ""}
  `.trim();
  const navigation = onMap && !finish ? "" :
    `<div class="voyage-pager">${onMap ? "" : steps}${finish}</div>`;
  const contents = voyageContents(v, mainCards, extraCards, current, view, chapterDate);
  const number = `<div class="voyage-chapter-number">${group === mainCards ? "Глава" : "Дополнительная история"} ${pos + 1} из ${group.length}</div>`;
  const chapterHead = `${onMap ? `<div class="voyage-step-row${group===mainCards ? " main-chapter" : ""}">${number}<div class="voyage-pager">${steps}</div></div>` : ""}
    <div class="voyage-chapter-head">
    ${onMap || practice ? "" : number}
    <h2 id="chapter-title">${esc(title)}</h2>
    ${practice ? "" : `<p class="voyage-dateline">${esc((current.locationTimeLabel || v.periodLabel).replace(/\*\*/g, ""))}</p>`}
  </div>`;
  const side = onMap ? routeIndex(v,mainCards,extraCards,current,view,chapterDate) : "";
  const story = `<div class="prose">${current.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</div>${sourceRefs(v, current)}`;
  const html = `<div class="shell voyage-reader voyage-reader--${onMap?"map":view}" data-voyage="${esc(id)}" data-reader-mode="${view}" data-large="${readingSize}" data-text-only="${textOnly}">
    <div class="voyage-topline">
      ${back("#/expeditions", "Экспедиции")}
      <button class="btn" type="button" data-bookmark="${id}" aria-pressed="${saved}">${ico("save")}${saved ? "В журнале" : "В мой журнал"}</button>
    </div>
    <div class="voyage-expedition">
      <div class="kicker">${esc(meta[id][0] + " · " + v.periodLabel)}</div>
      <h1>${esc(meta[id][1])}</h1>
      <details class="voyage-intro"><summary>Об экспедиции</summary><p>${esc(v.intro)}</p></details>
    </div>
    <div class="voyage-toolbar">
      <nav class="voyage-toggle" aria-label="Режим просмотра">
        <a href="${url(current, "read")}" ${view === "read" ? 'aria-current="page"' : ""}>${ico("book")}Читать</a>
        <a href="${url(current, "map")}" ${view==="map" ? 'aria-current="page"' : ""}>${ico("map")}Маршрут</a>
        <a href="${url(current,"sheet")}" ${view==="sheet"?'aria-current="page"':""}><span class="full-label">Карта из атласа</span><span class="short-label">Атлас</span></a>
      </nav>
      ${view==="read" ? `<button class="read-option" data-reading-size aria-pressed="${readingSize}" aria-label="Крупный шрифт">Аа +</button>
        <button class="read-option" data-reading-only aria-pressed="${textOnly}">Только текст</button>` : ""}
      <details class="voyage-contents">
        <summary><span class="full-label">Оглавление</span><span class="short-label">Главы</span></summary>
        <div class="voyage-toc-popover">${contents}</div>
      </details>
      ${practice
        ? '<span class="voyage-practice-link" aria-current="page">Проверка</span>'
        : `<a class="voyage-practice-link" href="${url(current, "practice")}">Проверка</a>`}
    </div>
    <div class="voyage-workspace" tabindex="-1" aria-labelledby="chapter-title">
      ${onMap
        ? `${chapterHead}<div class="voyage-map">${view==="map" ? trail(v,current) : '<geo-sheet></geo-sheet><div class="plate-tabs filters"></div>'}</div>
          <article class="voyage-story"><div class="route-excerpt"><p>${esc(current.paragraphs[0].split(/(?<=[.!?])\s+(?=[А-ЯЁ«])/u).slice(0,2).join(" "))}</p>
          ${btn(url(current,"read"), current.kind==="main"?"Читать главу":"Читать историю",true)}${navigation}</div>${side}</article>`
        : practice ? `<article class="voyage-story">${chapterHead}<div class="voyage-check"></div></article>
          <aside class="check-art"><img src="${art(v.id)}" alt="">${btn(url(current,"read"),"Вернуться к чтению")}</aside>`
        : `<article class="voyage-story">${chapterHead}${story}${navigation}</article>${historyGallery(v,current)}`}
    </div>
  </div>`;
  return {
    html,
    view,
    id,
    current,
    v,
    href: url(current),
    map: view==="sheet" ? mapMaterial(v, current) : null,
  };
}
async function journal(view) {
  if (view[0]!=="diary") {
    const {travelJournal}=await import("./travel-journal.js");
    return travelJournal(view,await voyages(),meta,getLog());
  }
  const l = getLog(),
    vs = await voyages();
  const ids = new Set(l.saved || []),
    saved = vs.filter((v) => ids.has(v.id));
  const last = l.lastChapter && vs.find((v) => v.id === l.lastChapter.id);
  const chapter = last?.cards.find((item) => item.id === l.lastChapter.part);
  const chapterNumber = chapter && (chapter.kind === "main"
    ? last.mainCardIds.indexOf(chapter.id)
    : last.cards.filter((item) => item.kind === "extra").indexOf(chapter)) + 1;
  const bookmark = chapter
    ? section(
        "Продолжить чтение",
        "",
        `<a class="voyage-resume" href="${voyageUrl(last.id, chapter.id, l.lastChapter.view || "read")}">
          <span><small>${esc(meta[last.id][1])} · ${chapter.kind === "main" ? "Глава" : "Дополнительная история"} ${chapterNumber}</small>
          <strong>${esc(chapter.title)}</strong></span>${ico("arrow")}
        </a>`,
      )
    : "";
  const shelved = section(
    "Сохранённые экспедиции",
    "",
    saved.length
      ? '<div class="grid3">' + saved.map(vcard).join("") + "</div>"
      : '<p class="empty">Сохраняй экспедиции кнопкой «В мой журнал». <a href="#/expeditions">Выбрать экспедицию</a></p>',
  );
  return `<div class="shell journal-page">
    <div class="journal-welcome"><div><a class="textlink" href="#/journal">‹　Мой журнал</a>${heading("Все записи и результаты","Достижения и занятия на этом устройстве")}</div><img src="editorial/front-lab-journal.webp" alt=""></div>
    <div class="journal-resume">${continueStudy()}${bookmark}</div>
    <journey-map personal><p class="loading">Собираем твои открытия…</p></journey-map>
    ${shelved}
    ${section("Игровой дневник","",'<div class="tilegrid">'+
      portal("#/play/discoveries","flag","Мои открытия","Результаты игр и дневник приключений")+
      portal("#/play/album","mail","Альбом открыток","Коллекция Почты путешественника")+
      portal("#/play/profile","compass","Профиль","Имя и настройки игрока")+'</div>')}
    </div>`;
}
const playModes = new Set(["quest", "challenge", "mix", "mail", "album", "profile", "discoveries", "tests", "atlas"]);
async function game(kind, id = "") {
  if (!playModes.has(kind)) return missing();
  if (kind === "quest" && !Object.hasOwn(characters, id)) return missing();
  if (kind === "challenge") {
    const pack = (await bank()).packs.find((x) => x.id === id);
    if (!pack) return missing();
  }
  await import("./sessions.js");
  return `<geo-session mode="${esc(kind)}" entry="${esc(id)}"></geo-session>`;
}
function missing() {
  return (
    '<div class="shell">' +
    heading("Страница не найдена") +
    btn("#/", "На главную") +
    "</div>"
  );
}
function activeNav(p) {
  const target =
    {
      voyage: "expeditions",
      lab: "trials",
      play: {
        challenge: "trials",
        mix: "play/mix",
        tests: "trials",
        atlas: "atlas",
        voyage: "expeditions",
        quest: "quests",
        mail: "play/mail",
        profile: "journal",
        album: "play/mail",
        discoveries: "journal",
      }[p[1]],
    }[p[0]] ??
    p[0] ??
    "";
  const currentHash = hash(...target.split("/").filter(Boolean));
  for (const a of document.querySelectorAll(".mast a, .footer-links a")) {
    if (a.hash === currentHash) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}
async function render(scroll = true) {
  let token = ++seq,
    p = path();

  zoom = 1;
  activeNav(p);
  if (p[0] === "journal" && !root.querySelector(".logbook")) {
    root.innerHTML='<div role="status" class="shell desk-loader"><span>Открываем журнал…</span><progress></progress></div>';
  }
  if (p[0] === "play") {
    root.innerHTML = '<div role="status" class="shell desk-loader"><span>Открываем задание…</span><progress></progress></div>';
    if (p[1] === "quest") {
      const label = root.querySelector(".desk-loader span");
      json("editorial/quest-assets/catalog.json").then(({stories}) => {
        const story = stories.find(item => item.id === p[2]);
        if (story && label.isConnected) label.textContent = "Открываем «" + story.displayTitle + "»…";
      }).catch(() => {});
    }
    if (scroll) window.scrollTo(0,0);
  }
  try {
    const page = await (p[0] === "expeditions"
      ? expeditions()
      : p[0] === "voyage"
        ? reader(p[1], p[2], p[3])
        : p[0] === "atlas"
          ? atlas(p[1] || "globe", p[2])
          : p[0] === "lab"
            ? import("./lab/index.js").then(({lab})=>lab(p[1]||"",p[2]))
          : p[0] === "trials"
            ? trials(p[1], p[2])
            : p[0] === "quests"
              ? quests()
              : p[0] === "journal"
                ? journal(p.slice(1))
                : p[0] === "play"
                  ? p[1] === "voyage"
                    ? reader(p[2], "map", p[3])
                    : game(p[1], p[2])
                  : p.length
                    ? missing()
                    : home());
    if (token !== seq) return;
    // Keep the reading area in place between chapters of one expedition.
    // If the heading has scrolled away, bring back just the chapter start.
    const previous = root.querySelector(".voyage-reader");
    const sameReader = scroll && previous && previous.dataset.voyage === page.id &&
      page.view !== "practice" && previous.dataset.readerMode === page.view;
    const anchor = ["map","sheet"].includes(page.view) ? ".voyage-step-row" : ".voyage-workspace";
    const chapterTop = sameReader
      ? Math.max(0, previous.querySelector(anchor).getBoundingClientRect().top)
      : null;
    const trail = sameReader && page.view === "map" && previous.querySelector("geo-expedition-trail");
    const editingTrail = trail && trail.contains(document.activeElement);
    if (page?.bind && p[0]==="journal") {
      root.innerHTML=page.html;
      page.bind(root);
    } else if (typeof page === "string") {
      root.innerHTML = page;
      const latest=root.querySelector('[data-recent]');if(latest)recent(latest).catch(()=>{});
    } else {
      // Keep the same map, its zoom level and its keyboard focus between chapters.
      if (trail) {
        const next = document.createElement("template");
        next.innerHTML = page.html;
        for (const selector of [".voyage-toolbar", ".voyage-step-row", ".voyage-chapter-head", ".voyage-story"]) {
          previous.querySelector(selector).replaceWith(next.content.querySelector(selector));
        }
        trail.syncChapter(page.current.id);
      } else root.innerHTML = page.html;
      if (location.hash !== page.href) history.replaceState(history.state, "", page.href);
      if (page.view === "practice") {
        mountCheck(root.querySelector(".voyage-check"), page.v);
      }
      log((d) => {
        d.lastChapter = { id: page.id, part: page.current.id, view: page.view === "practice" ? "read" : page.view,
          title: page.current.title, voyage: page.v.title,
          total: page.v.mainCardIds.length, checks: page.v.activities.length };
        d.voyageChapters = { ...d.voyageChapters, [page.id]: page.current.id };
      });
      if(page.view!=="practice")logChapter(page.v,page.current);
      if (page.map) {
        const { plateViews } = await import("./reader.js");
        if (token !== seq) return;
        const sheet = root.querySelector("geo-sheet");
        const tabs = root.querySelector(".plate-tabs");
        const views = plateViews(page.v,page.map);
        tabs.innerHTML = views.map(([title],i) => `<button class="filter" data-plate="${i}" aria-pressed="${!i}">${esc(title)}</button>`).join("");
        tabs.onclick = e => {
          const btn = e.target.closest("[data-plate]");
          if (!btn) return;
          sheet.material = views[Number(btn.dataset.plate)][1];
          for (const b of tabs.children) b.setAttribute("aria-pressed",b===btn);
        };
        sheet.material = page.map;
      }
    }
    const pageTitle = root.querySelector("h1")?.textContent;
    document.title = !p.length ? "Геоквест — географический атлас и экспедиции"
      : pageTitle && pageTitle !== "Геоквест" ? pageTitle + " · Геоквест" : "Геоквест";
    if (scroll) {
      const workspace = sameReader && root.querySelector(".voyage-workspace");
      const top = workspace
        ? window.scrollY + root.querySelector(anchor).getBoundingClientRect().top - chapterTop
        : 0;
      if (Math.abs(window.scrollY - top) >= 1) {
        window.scrollTo({ top, behavior: "instant" });
      }
      if (location.hash && !editingTrail) (workspace || root).focus({ preventScroll: true });
    }
  } catch {
    if (token === seq)
      root.innerHTML =
        '<div class="shell loading"><h1>Не удалось открыть раздел</h1><p>Проверь соединение и попробуй ещё раз.</p><button class="btn" data-retry>Повторить</button></div>';
  }
}
root.addEventListener("click", async (e) => {
  const restart = e.target.closest("[data-restart-topic]");
  if (restart) {
    if (!confirm("Начать викторину заново? Текущие ответы по этой теме будут заменены.")) return;
    restart.disabled=true;
    try {
      const {restartTopic}=await import("./trial-catalog.js");
      await restartTopic((await bank()).packs.find(p=>p.id===restart.dataset.restartTopic));
      if (restart.isConnected) location.hash="#/play/challenge/"+restart.dataset.restartTopic;
    } catch (err) {
      restart.disabled=false;
      alert(err.message);
    }
    return;
  }
  const photo = e.target.closest(".history-image");
  if (photo && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    e.preventDefault();
    const title = esc(photo.querySelector("img").alt);
    openReader(title, `<img src="${esc(photo.href)}" alt="${title}">`,true);
    return;
  }
  const b = e.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-slide")) {
    slide = Number(b.dataset.slide);
    const prev = root.querySelector(".hero");
    prev.outerHTML = hero();
    const activeSlide = root.querySelector(".dash[aria-pressed=true]");
    const direction = b.classList.contains("round") && b.nextElementSibling ? "first" : "last";
    const focus = activeSlide.getClientRects().length ? activeSlide : root.querySelector(`.hero-controls .round:${direction}-child`);
    focus?.focus({ preventScroll: true });
  }
  if (b.matches(".filter[data-filter]")) {
    filter = b.dataset.filter;
    await render(false);
    root
      .querySelector(".filter[aria-pressed=true]")
      ?.focus({ preventScroll: true });
  }
  if (b.hasAttribute("data-bookmark")) {
    const id = b.dataset.bookmark;
    const ok = log((d) => {
      const s = new Set(d.saved || []);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      d.saved = [...s];
    });
    if (ok) {
      const on = (getLog().saved || []).includes(id);
      b.innerHTML = ico("save") + (on ? "В журнале" : "В мой журнал");
      b.setAttribute("aria-pressed", String(on));
    } else b.textContent = "Не удалось сохранить";
  }
  if (b.hasAttribute("data-original")) {
    const viewer = b.closest(".book-plate");
    const canvas = viewer.querySelector(".mapcanvas");
    const original = b.getAttribute("aria-pressed") !== "true";
    const artwork = canvas.querySelector("img:not(.book-source)");
    let plate = canvas.querySelector(".book-source");
    if (!plate) {
      plate = document.createElement("img");
      plate.className = "book-source";
      plate.alt = "Книжная карта. " + artwork.alt;
      plate.draggable = false;
      plate.src = b.dataset.original;
      canvas.append(plate);
      plate.onerror = () => {
        if (b.getAttribute("aria-pressed") === "true") b.click();
        plate.remove();
        const note = document.createElement("span");
        note.setAttribute("role", "alert");
        note.textContent = "Книжная карта не загрузилась. Попробуй ещё раз.";
        viewer.querySelector(".folio-bar").append(note);
      };
    }
    viewer.querySelector('[role="alert"]')?.remove();
    b.setAttribute("aria-pressed", String(original));
    viewer.classList.toggle("show-original", original);
    viewer.style.setProperty("--ratio", original ? b.dataset.ratio : "auto");
    if (!original) viewer.style.removeProperty("--ratio");
    viewer.querySelector("[data-names]").disabled = original;
    viewer.querySelector("[data-zoom=fit]").click();
  }
  if (b.hasAttribute("data-names")) {
    const hidden = b.closest(".viewer").classList.toggle("hide-names");
    b.setAttribute("aria-pressed", String(!hidden));
  }
  if (b.hasAttribute("data-zoom")) {
    const viewer = b.closest(".viewer"),
      scroll = viewer.querySelector(".mapscroll"),
      canvas = viewer.querySelector(".mapcanvas");
    if (b.dataset.zoom === "full") {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await viewer.requestFullscreen();
      } catch {
        viewer.classList.toggle("expanded");
      }
    } else {
      const old = zoom;
      zoom = b.dataset.zoom === "fit" ? 1 : Math.max(
        1,
        Math.min(8, zoom * (b.dataset.zoom === "plus" ? 1.5 : 1 / 1.5)),
      );
      const x = (scroll.scrollLeft + scroll.clientWidth / 2) / old,
        y = (scroll.scrollTop + scroll.clientHeight / 2) / old;
      if (viewer.classList.contains("book-plate")) {
        scroll.classList.toggle("enlarged", zoom > 1);
        viewer.querySelector("[data-zoom=minus]").disabled = zoom <= 1;
        viewer.querySelector("[data-zoom=plus]").disabled = zoom >= 8;
      }
      canvas.style.width = zoom * 100 + "%";
      canvas.style.height = zoom * 100 + "%";
      scroll.scrollTo(
        x * zoom - scroll.clientWidth / 2,
        y * zoom - scroll.clientHeight / 2,
      );
      viewer.querySelector("[data-scale]").textContent =
        Math.round(zoom * 100) + "%";
    }
  }
  if (b.hasAttribute("data-retry")) render();
  if (b.hasAttribute("data-route-filter")) {
    const kind = b.dataset.routeFilter;
    for (const item of root.querySelectorAll("[data-route-kind]")) item.hidden = kind !== "0" && item.dataset.routeKind !== kind;
    for (const item of root.querySelectorAll("[data-route-filter]")) item.setAttribute("aria-pressed", item===b);
  }
  if (b.hasAttribute("data-route-tab")) {
    for (const list of root.querySelectorAll("[data-route-panel]")) list.hidden = list.dataset.routePanel !== b.dataset.routeTab;
    for (const tab of root.querySelectorAll("[data-route-tab]")) tab.setAttribute("aria-pressed",tab===b);
  }
  if (b.hasAttribute("data-reading-size")) {
    readingSize = !readingSize;
    b.closest(".voyage-reader").dataset.large = readingSize;
    b.setAttribute("aria-pressed", readingSize);
  }
  if (b.hasAttribute("data-reading-only")) {
    textOnly = !textOnly;
    b.closest(".voyage-reader").dataset.textOnly = textOnly;
    b.setAttribute("aria-pressed", textOnly);
  }
});
const menuToggle = document.querySelector(".menu-toggle");
const siteMenu = document.querySelector("#site-menu");
const menuIsOpen = () => menuToggle.getAttribute("aria-expanded") === "true";
const setMenu = (open) => menuToggle.setAttribute("aria-expanded", String(open));
document.addEventListener("focusin", ({target}) => {
  if (menuIsOpen() && !siteMenu.contains(target) && !menuToggle.contains(target)) setMenu(false);
});
menuToggle.addEventListener("click", () => setMenu(!menuIsOpen()));
siteMenu.addEventListener("click", (event) => {
  const destination = event.target.closest("a");
  if (!destination || !menuIsOpen()) return;
  setMenu(false);
  if (destination.hash === location.hash) root.focus({ preventScroll: true });
});
document.addEventListener("click", (event) => {
  if (menuIsOpen() && !event.target.closest(".mast")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menuIsOpen()) {
    setMenu(false);
    menuToggle.focus();
  }
});
root.addEventListener("change", (event) => {
  if (event.target.matches(".adventure-topic, [name=adventure-topic]")) {
    const bar = event.target.closest(".adventure-toolbar");
    bar.querySelector(".adventure-topic").value = event.target.value;
    bar.querySelector(`[name=adventure-topic][value="${event.target.value}"]`).checked = true;
  }
  if (event.target.matches("[data-atlas-map]")) location.hash = event.target.value;
});
window.addEventListener("hashchange", () => {
  setMenu(false);
  render();
});
document.querySelector(".skip").addEventListener("click", (e) => {
  e.preventDefault();
  root.focus();
  root.scrollIntoView();
});
render(false);
let drag;
root.addEventListener("pointerdown", (e) => {
  const sc = e.target.closest(".mapscroll");
  if (!sc || zoom === 1 || e.pointerType !== "mouse" || e.button !== 0) return;
  e.preventDefault();
  sc.setPointerCapture(e.pointerId);
  drag = {
    sc,
    x: e.clientX,
    y: e.clientY,
    left: sc.scrollLeft,
    top: sc.scrollTop,
  };
});
root.addEventListener("pointermove", (e) => {
  if (drag) {
    drag.sc.scrollLeft = drag.left + drag.x - e.clientX;
    drag.sc.scrollTop = drag.top + drag.y - e.clientY;
  }
});
root.addEventListener("lostpointercapture", () => {
  drag = null;
});
