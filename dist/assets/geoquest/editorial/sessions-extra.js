import { albumView, bindAlbum, reward, recentCards } from "./mail-collection.js";
import { clearStudyDrafts } from "./study-log.js";
import { geoStore as localStorage } from "./storage.js";
import { flagDescription } from "./flag-description.js";
import { worldAsset, worldWidth, worldHeight, worldGrid, project } from "./world-geometry.js";
import { useLayout } from "./terrain/index.js";
import { storyCover } from "./fieldguide.js";
import { call, json, escape as h, resource } from "./data-service.js";
import { button, link, feedback, flag, labels } from "./sessions.js";
import { icon } from "./sheet.js";
import { countryGeometry } from "./study-material.js";

const BASE = "assets/assets/";
const mailTitle = "Почта путешественника";
const atlasTitle = "Справочник материков и океанов";
const mapTitle = "Найди на карте";
const mixTitle = "Микс";
const parents = {
  journal: ["#/journal", "Мой журнал"],
  trials: ["#/trials", "Испытания"],
  atlas: ["#/atlas", "Атлас"],
  mail: ["#/play/mail/overview", "Почта"],
};
const actions = (...items) => `<div class="desk-bar">${items.join("")}</div>`;
const entry = (s, body, title, section = "journal", step = 0, total = 0) =>
  s.layout(
    title,
    `<div class="extras-content">${body}</div>`,
    step,
    total,
    ...parents[section],
  );
const capital = (country) =>
  country.capitals.map((city) => city.nameRu).join(" / ");
const stat = (n, label) =>
  `<div class="extras-stat"><dt>${h(label)}</dt><dd>${h(n)}</dd></div>`;
const primaryLink = (href, title) =>
  `<a class="btn primary" href="${h(href)}">${h(title)}</a>`;
const art = (image, symbol) =>
  `<div class="extras-art" aria-hidden="true"><img src="editorial/${image}" alt=""><span>${icon(symbol)}</span></div>`;

async function countries(s) {
  s.countries ??= new Map(
    (await json(BASE + "traveler_mail/catalogue.json")).countries.map(
      (country) => [country.id, country],
    ),
  );
  return s.countries;
}
async function places(s) {
  s.places ??= await call("places");
  return s.places;
}
function worldMap(s, { active, revealed } = {}) {
  const picked = s.local.xy;
  const atPick = revealed && picked && picked.id === revealed.id;
  const markers = active ? s.places : revealed
    ? [atPick ? {...revealed, px: picked.x, py: picked.y} : revealed] : [];
  const position = (p) => `data-x="${p.px}" data-y="${p.py}"`;
  const points = markers
    .map((p) =>
      active
        ? `<button type="button" class="place-point ${p.kind}" ${position(p)} data-act="place" data-value="${h(p.id)}" aria-label="${h(p.title)}" aria-pressed="${p.id === active.id}" title="${h(p.title)}"><span class="place-dot"></span>${p.id === active.id ? `<span class="place-label" aria-hidden="true">${h(p.title)}</span>` : ""}</button>`
        : `<span class="place-point revealed" ${position(p)} aria-hidden="true"><span class="place-dot"></span><span class="place-label">${h(p.title)}</span></span>`,
    )
    .join("");
  return `<figure class="sheet extras-world">
    <figcaption>${icon("map")} <span>Физическая карта мира</span>
    <span class="world-tools" role="group" aria-label="Масштаб карты">
      <button type="button" data-world-tool="minus" aria-label="Уменьшить карту" title="Уменьшить">${icon("minus")}</button>
      <output aria-label="Масштаб">100%</output>
      <button type="button" data-world-tool="plus" aria-label="Увеличить карту" title="Увеличить">${icon("plus")}</button>
      <button type="button" data-world-tool="fit" aria-label="Показать карту целиком" title="Показать карту целиком">${icon("fit")}</button>
    </span>
    </figcaption>
    <div class="world-stage" role="region" tabindex="0" aria-label="Карта. Клавиши плюс и минус меняют масштаб, ноль показывает её целиком. ${active || s.answered ? "Стрелки перемещают увеличенную карту." : "Стрелки двигают прицел, Shift уменьшает шаг. Enter выбирает точку."}"><div class="world-surface">
      <svg data-world="${active ? "places" : h(s.local.target.kind)}" class="world-click" viewBox="0 0 ${worldWidth} ${worldHeight}" aria-hidden="true">
        <image width="${worldWidth}" height="${worldHeight}" href="${worldAsset}"/>
        ${worldGrid}
      </svg>
      <span class="world-north" aria-hidden="true">С<svg viewBox="0 0 24 32"><path d="M12 1L22 29L12 23L2 29Z" fill="#255353"/><path d="M12 7V21L19 26Z" fill="#fffdf3"/></svg></span>
      <div class="world-points">${points}${picked && !atPick ? `<span class="world-selection" ${position({ px: picked.x, py: picked.y })} aria-hidden="true"></span>` : ""}</div>
    </div></div>
  </figure><p class="sheet-credit">Рельеф и водоёмы — Natural Earth · Проекция Equal Earth</p>`;
}

function finalQuestion(
  s,
  q,
  options,
  answer,
  correct,
  material,
  next = "Дальше",
) {
  return s.question(q, options, answer, correct, material, {
    next,
    hint: null,
    reveal: true,
  });
}
async function legacy(s) {
  await places(s);
  const mode = s.local.legacy;
  if (!mode)
    return entry(
      s,
      `<section class="extras-feature">
    <div class="extras-lead"><h2>Материки и океаны</h2><p>Покажи на физической карте, где находятся шесть материков и пять океанов. Можно начать с заданий по описанию.</p>
    ${actions(button("legacy-map", "Начать поиск", true), button("legacy-choices", "Выбрать по описанию"))}</div>
    ${art("front-tests.webp", "pin")}
  </section>`,
      mapTitle,
      "trials",
    );
  const state = (s.s ??= await call("legacy", "read", { id: mode }));
  const title = mode === "map" ? mapTitle : "Материки и океаны по описанию";
  if (!state.target)
    return entry(
      s,
      `<section class="extras-panel"><h2>Все задания пройдены</h2>
    ${actions(button("legacy-replay", "Пройти снова", true), link("#/play/atlas", "Открыть справочник"), link("#/trials", "Все испытания"))}</section>`,
      title,
      "trials",
    );
  const p = s.places.find((place) => place.id === state.target);
  const body = legacyQuestion(s, p, mode, state.options, state.answer);
  return entry(s, body, title, "trials", state.index, s.places.length);
}
const worldFacts = {
  eurasia: "Евразия объединяет две части света — Европу и Азию. На востоке материка Камчатка выходит к Тихому океану, а на западе Португалия — к Атлантическому.",
  africa: "Африку пересекают и экватор, и нулевой меридиан. Поэтому части материка лежат во всех четырёх полушариях.",
  north_america: "Северную Америку от Азии отделяет Берингов пролив. На этой карте его берега оказались у противоположных краёв.",
  south_america: "Вдоль западного берега Южной Америки тянутся Анды. В них берут начало реки, которые питают Амазонку. Её воды пересекают материк и попадают в Атлантику.",
  australia: "Австралия — самый маленький материк. У её северо-восточного берега более чем на 2000 километров тянется Большой Барьерный риф.",
  antarctica: "Антарктида — материк под ледяным щитом. Если мысленно убрать лёд, под ним обнаружатся горы, долины и впадины, дно которых лежит ниже уровня моря.",
  pacific: "Тихий океан виден с двух краёв карты. Представь, что сворачиваешь её в трубку. Воды у берегов Азии и Америки соединятся.",
  atlantic: "Посередине Атлантики с севера на юг тянется подводный горный хребет. В Исландии он поднимается над водой, и по нему можно пройти пешком.",
  indian: "Индийский океан лежит между Африкой, Азией и Австралией. В северной части океана муссоны меняют направление ветра и морских течений по сезонам.",
  arctic: "Северный Ледовитый океан окружает Северный полюс. Если встать на льдину точно на полюсе, любой шаг будет шагом на юг.",
  southern: "В Южном океане вода может обойти Антарктиду по кругу. На пути Антарктического циркумполярного течения нет материков, которые преградили бы ему дорогу.",
};
function legacyQuestion(s, p, mode, options, answer, mix = false) {
  s.local.target = p;
  const correct = answer === p.id;
  const location = `${p.title}. ${p.location}. ${p.description}`;
  if (mode !== "map") {
    const items = options.map((id) => ({
      id,
      text: s.places.find((item) => item.id === id).title,
    }));
    const q = {
      prompt: `Какой это ${p.kind === "ocean" ? "океан" : "материк"}?`,
      explanation: location,
      answerId: p.id,
    };
    const material = `<div class="evidence-panel"><h3>Где находится?</h3><p class="evidence">${h(p.location)}.</p></div>`;
    return mix
      ? finalQuestion(s, q, items, answer, correct, material)
      : s.question(q, items, answer, correct, material, {
          hint: p.location + ".",
          next: "Следующее задание",
        });
  }
  s.q = { prompt: p.title };
  s.answered = answer != null;
  const chosen = s.places.find(item => item.id === answer);
  const message =
    correct || mix
      ? `${!correct && chosen ? "Твой выбор — " + chosen.title + ". " : ""}${worldFacts[p.id] || location}`
      : `Ориентир — ${p.location[0].toLocaleLowerCase("ru") + p.location.slice(1)}. Найди это место на карте и укажи точку внутри.`;
  return `<div class="workbench world-task"><div class="material-side">${worldMap(s, { revealed: s.answered && (correct || mix) ? p : null })}</div>
    <section class="task-side"><h2>Укажи на карте</h2><p class="extras-map-target">${h(p.title)}</p>
    ${!s.answered ? '<p class="world-help">Выбери точку мышью или перемести прицел стрелками и нажми Enter.</p>' : ""}
    <p role="status" class="map-selection">${s.local.pick && !s.answered ? "Точка выбрана" : ""}</p>
    ${s.answered ? feedback(correct, message) : ""}
    ${
      mix && s.answered && !correct
        ? ""
        : actions(
            s.answered
              ? button(
                  correct ? "next" : "again",
                  correct ? "Следующее задание" : "Попробовать ещё раз",
                  true,
                )
              : button("check", "Проверить ответ", true),
          )
    }</section></div>`;
}

const countryCases = {
  bra: "Бразилии",
  pak: "Пакистана",
  bgd: "Бангладеш",
  chn: "Китая",
  are: "ОАЭ",
  bhs: "Багам",
  brn: "Брунея",
  caf: "ЦАР",
  cod: "ДР Конго",
  cog: "Республики Конго",
  com: "Комор",
  fsm: "Микронезии",
  gbr: "Великобритании",
  kor: "Южной Кореи",
  lao: "Лаоса",
  mda: "Молдовы",
  mdv: "Мальдив",
  prk: "Северной Кореи",
  pse: "Палестины",
  syc: "Сейшел",
  syr: "Сирии",
  tls: "Восточного Тимора",
  tza: "Танзании",
  zaf: "ЮАР",
  egy: "Египта",
  eth: "Эфиопии",
  idn: "Индонезии",
  ind: "Индии",
  irn: "Ирана",
  mex: "Мексики",
  nga: "Нигерии",
  phl: "Филиппин",
  rus: "России",
  tha: "Таиланда",
  tur: "Турции",
  usa: "США",
  vnm: "Вьетнама",
  deu: "Германии",
  fra: "Франции",
  jpn: "Японии",
  bol: "Боливии",
  nld: "Нидерландов",
  npl: "Непала",
  mlt: "Мальты",
  kir: "Кирибати",
  arg: "Аргентины",
  ury: "Уругвая",
  pry: "Парагвая",
  chl: "Чили",
  per: "Перу",
  col: "Колумбии",
  ecu: "Эквадора",
  ven: "Венесуэлы",
  guy: "Гайаны",
  sur: "Суринама",
};
const genitive = (country) =>
  countryCases[country.id] || `страны «${country.nameRu}»`;
function capitalFact(country) {
  const relationship = country.capitals.map(({ nameRu, roleRu }) =>
    roleRu === "столица"
      ? `${nameRu} — столица ${genitive(country)}.`
      : `${nameRu} — ${roleRu}.`,
  );
  return relationship.join(" ");
}
function mailPrompt(country, mode) {
  const role = country.capitals[0]?.roleRu;
  const ordinary = role === "столица";
  return {
    countryToCapital: ordinary
      ? "Выбери столицу"
      : `Укажи ${role?.includes("район") ? "район" : "город"}, о котором говорится на карточке`,
    capitalToCountry: ordinary
      ? "Назови страну по её столице"
      : "С какой страной связано это место?",
    countryToFlag: "Выбери флаг этой страны",
    flagToCountry: "Какой стране принадлежит этот флаг?",
  }[mode];
}
function mailExplanation(c, wrong, mode) {
  if (mode === "countryToCapital" || mode === "capitalToCountry")
    return [capitalFact(c), wrong ? capitalFact(wrong) : ""]
      .filter(Boolean)
      .join(" ");
  if (mode === "findCountry")
    return wrong
      ? `Твой ответ — ${wrong.nameRu}. Правильный ответ — ${c.nameRu}.`
      : c.hintRu || `Это ${c.nameRu}.`;
  return `Правильный ответ — ${c.nameRu}.${wrong ? ` Твой вариант — ${wrong.nameRu}.` : ""}`;
}
const flagPeriod = (c) =>
  c.flagScopeRu ? `<small class="flag-period">${h(c.flagScopeRu)}</small>` : "";

async function capitalStories() {
  const [cards, facts, geo] = await Promise.all([
    json("editorial/globe/countries.json"),
    json("editorial/capital-stories.json"),
    json("editorial/globe/geographic.json").catch(() => null),
  ]);
  const borders = new Map();
  // Several Natural Earth features can belong to one country.
  for (const [id, , , , , parts] of geo?.countries ?? []) {
    if (!borders.has(id)) borders.set(id, []);
    borders.get(id).push(...parts);
  }
  return Object.fromEntries(cards.map(c => [c.id, { ...c, story: facts[c.id], parts: borders.get(c.id) }]));
}

// Centre the regional map on the city. Continue across ±180° instead of
// putting Pacific islands at the edge of a Greenwich-centred map.
function cityRegion({lon, lat, parts = []}) {
  const aspect = Math.cos(lat * Math.PI / 180);
  let halfWidth = 40;
  // Keep the city central and give the surrounding mainland some room.
  for (const [[w,s,e,n]] of parts) {
    if (w > lon + 1 || e < lon - 1 || s > lat + 1 || n < lat - 1) continue;
    const reach = Math.max(lon - w, e - lon, Math.max(lat - s, n - lat) * 180 / (88 * aspect));
    halfWidth = Math.max(halfWidth, Math.min(72, reach * 1.12));
  }
  const sx = 180 / halfWidth, sy = sx / aspect;
  const copies = [0];
  if (lon + halfWidth > 180) copies.push(360);
  if (lon - halfWidth < -180) copies.push(-360);
  return copies.map(shift => {
    const left = lon - shift - halfWidth;
    const outline = parts.filter(([[w,s,e,n]]) =>
      e >= left && w <= left + 2 * halfWidth && n >= lat - 88 / sy && s <= lat + 88 / sy
    ).map(([,d]) => d).join("");
    return `<g transform="scale(${sx} ${sy}) translate(${shift-lon} ${lat})">
      <image href="editorial/globe/terrain.webp" x="-180" y="-90" width="360" height="180" preserveAspectRatio="none"/>
      <path d="${h(outline)}" fill="#14745942" fill-rule="evenodd" stroke="#175747" stroke-width="1.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </g>`;
  }).join("");
}

function cityPanel(c) {
  const [x, y] = project(c.lon, c.lat);
  return `<h2>${h(c.capital)}</h2><p class="city-country">${h(c.name)}</p>
    <button type="button" class="city-locator" aria-label="Показать весь мир">
      <svg class="city-region" viewBox="-180 -88 360 176" aria-hidden="true">
        ${cityRegion(c)}
        <circle cx="0" cy="0" r="7" fill="#fffdf6" stroke="#183e40" stroke-width="1"/>
        <circle cx="0" cy="0" r="4.5" fill="#a32f25"/>
      </svg>
      <svg class="city-overview" viewBox="-40 -20 2140 1048" aria-hidden="true">
        <image width="${worldWidth}" height="${worldHeight}" href="${worldAsset}"/>
        <circle cx="${x}" cy="${y}" r="37" fill="#fffdf6" stroke="#183e40" stroke-width="1" vector-effect="non-scaling-stroke"/>
        <circle cx="${x}" cy="${y}" r="24" fill="#a32f25"/>
      </svg>
      <span>Весь мир</span>
    </button>
    ${c.capitalNote ? `<p class="city-note">${h(c.capitalNote)}</p>` : ""}
    <p>${h(c.story)}</p>`;
}

function postcardReview(t, all, stories, answer, correct, next, cities, award) {
  const name = (id) => h(all.get(id).nameRu);
  const label = (id) => `${labels[t.options.indexOf(id)]} · ${t.mode === "countryToCapital" ? h(capital(all.get(id))) : name(id)}`;
  const panels = t.options.map((id) => {
    const country = all.get(id);
    const { text, question, detail } = stories[id];
    const body = cities ? cityPanel(stories[id]) : `<h2>${name(id)}</h2>
      <img class="story-flag" src="${h(resource(country.flag.asset))}" alt="Флаг — ${name(id)}">
      ${flagPeriod(country)}
      <p>${h(text)}</p>
      <details><summary>${h(question)}</summary><p>${h(detail)}</p></details>`;
    return `<article data-review-panel="${h(id)}" ${id === t.target ? "" : "hidden"}>${body}</article>`;
  }).join("");
  const rows = t.options.map((id, i) => {
    const c = all.get(id);
    const right = id === t.target, wrong = !right && id === answer;
    return `<button type="button" class="option ${right ? "solution" : wrong ? "rejected" : ""}"
      data-review-id="${h(id)}" aria-pressed="${right}">
      <span class="letter">${labels[i]}</span>
      <img class="flag-choice" src="${h(resource(c.flag.asset))}" alt="">
      <span>${cities && t.mode === "countryToCapital"
        ? `${h(capital(c))}<small>${name(id)}</small>`
        : `${name(id)}${cities ? `<small>${h(capital(c))}</small>` : flagPeriod(c)}`}</span>
      ${right || wrong ? `<b aria-hidden="true">${right ? "✓" : "×"}</b><span class="sr">${right ? "Правильный ответ" : "Твой ответ"}</span>` : ""}
    </button>`;
  }).join("");
  return `<div class="workbench postcard-review">
    <section class="material-side extras-postcard" aria-label="${cities ? "О городе" : "История флага"}" aria-live="polite" aria-atomic="true">
      ${panels}<span class="extras-postmark" aria-hidden="true">${icon("pin")}</span>
    </section>
    <section class="task-side">
      <h2>${cities ? "Страны и столицы" : "Флаги из задания"}</h2>
      <p class="story-hint">${cities ? "Выбери город, чтобы узнать о нём больше." : "Нажми на любой флаг, чтобы узнать его историю."}</p>
      <div class="options" role="group" aria-label="${cities ? "Города" : "Флаги"}">${rows}</div>
      <div role="status" class="feedback ${correct ? "" : "bad"}">
        ${correct ? `<strong>Верно!</strong> ${label(t.target)}` : `<strong>Правильный ответ — ${label(t.target)}.</strong> Твой вариант — ${label(answer)}.`}
      </div>
      ${award}<div class="answer-actions">${button("next", next, true)}</div>
    </section>
  </div>`;
}

function mailCard(country, mode) {
  const title = mode === "capitalToCountry" ? capital(country) : country.nameRu;
  const role = country.capitals[0]?.roleRu;
  const roleText =
    mode === "countryToCapital" && role !== "столица"
      ? `<p>${h(role)}</p>`
      : "";
  return `<div class="extras-postcard postal-front"><div class="extras-post-face"><span class="post-proof">${mode === "flagToCountry" ? "Флаг" : mode === "capitalToCountry" ? (role === "столица" ? "Столица" : "Город") : "Страна"}</span>${
    mode === "flagToCountry"
      ? `<img class="flag-show" src="${h(resource(country.flag.asset))}" alt="${h(flagDescription(country.id))}">${flagPeriod(country)}`
      : `<span class="extras-post-title">${h(title)}</span>${roleText}`
  }</div><span class="extras-postmark" aria-hidden="true">${icon("pin")}</span></div>`;
}
function mailMatching(s, t, all, result, mixed) {
  const matched = s.s.matched || s.local.matched || [];
  const opts = t.options;
  const flags = t.flagOrder?.length ? t.flagOrder : [...opts.slice(1), opts[0]];
  const capitals = t.capitalOrder?.length
    ? t.capitalOrder
    : [...opts.slice(2), ...opts.slice(0, 2)];
  const triplet = t.mode === "triplet";
  const standard = opts.every((id) =>
    all.get(id).capitals.every((city) => city.roleRu === "столица"),
  );
  const title = `Сопоставь страну${triplet ? ", флаг" : ""} и ${standard ? "столицу" : "место"}`;
  const column = (label, ids, kind, display) =>
    `<fieldset><legend>${label}</legend>${ids.filter(id => !matched.includes(id))
      .map(id => `<label class="pair-choice"><input type="radio" name="pair-${kind}" data-match="${kind}" value="${h(id)}"
      ${id === s.local.matchDraft?.[kind] ? "checked" : ""}>${display(id)}</label>`).join("")}</fieldset>`;
  const fact = id => {
    const c = all.get(id);
    return `<li>${flag(c)}<span><strong>${h(c.nameRu)}</strong> · ${h(capital(c))}${flagPeriod(c)}</span></li>`;
  };
  const error = s.local.matchError;
  s.q = { prompt: title };
  s.answered = result != null;
  return `<section class="extras-panel mail-match"><h2>${title}</h2>
    ${
      result
        ? `<p role="status">${mixed && s.s.reason === "wrong" ? "Это сочетание завершило серию. Сверь правильные пары." : "Все сочетания найдены."}</p><ul>${opts.map(fact).join("")}</ul>`
        : `
    <p>Выбери по одному варианту в каждом столбце. Собрано <b>${matched.length} из ${opts.length}</b>.</p>
    ${matched.length ? `<ul>${matched.map(fact).join("")}</ul>` : ""}
    <div class="pair-grid">
      ${column("Страна", opts, "choice", id => h(all.get(id).nameRu))}
      ${column(standard ? "Столица" : "Место", capitals, "capital", id => h(capital(all.get(id))))}
      ${triplet ? column("Флаг", flags, "flag", id => flag(all.get(id)) + flagPeriod(all.get(id))) : ""}
    </div>
    ${error ? feedback(false, error) : ""}`
    }
    ${mixed && s.s.reason === "wrong" ? "" : actions(result ? button("next", "Дальше", true) : button("match", "Проверить сочетание", true))}</section>`;
}
async function mailMap(task, selected, correct, countriesById) {
  const profile = task.regionProfile || task.profile || "";
  const asia = "traveler_mail_geo/south_asia_countries.json";
  const legacy = "mail_redesign_probe/countries.geo.json";
  const packet =
    profile === "southAmerica01" ? "south_america_01" : profile.split("/")[0];
  const assets =
    profile === "southAsia"
      ? [asia]
      : /^(south_america_01|queue_\d{2})$/.test(packet)
        ? [`traveler_mail_packs/${packet}_countries.json`]
        : [];
  const load = async (paths) =>
    (await Promise.all(paths.map((path) => json(BASE + path)))).flatMap(
      (data) => [...data.countries, ...(data.contextCountries || [])],
    );
  const initial = await load(assets);
  const countries = new Map(initial.map((c) => [c.countryId, c]));
  const extend = (entries) => {
    for (const c of entries)
      if (!countries.has(c.countryId)) countries.set(c.countryId, c);
  };
  if (task.options.some((id) => !countries.has(id)))
    extend(await load([asia, legacy]));
  if (task.options.some((id) => !countries.has(id)))
    extend((await countryGeometry()).values());
  const choices = task.options.map((id) => countries.get(id));
  if (choices.some((country) => !country))
    throw Error("Не удалось загрузить все контуры стран.");
  const { mailAtlas } = await import("./mail-map.js");
  return mailAtlas(choices, selected, correct, countriesById, labels);
}
async function mailQuestion(
  s,
  t,
  result,
  correct,
  mixed = false,
  next = "Дальше",
) {
  const all = await countries(s);
  const c = all.get(t.target);
  if (t.mode === "match" || t.mode === "triplet")
    return mailMatching(s, t, all, result, mixed);
  const answer = mixed ? result?.choice : result;
  const q = {
    prompt: mailPrompt(c, t.mode),
    explanation: mailExplanation(
      c,
      answer && answer !== c.id ? all.get(answer) : null,
      t.mode,
    ),
    answerId: c.id,
  };
  const cities = t.mode === "countryToCapital" || t.mode === "capitalToCountry";
  if (answer && (cities || t.mode === "flagToCountry" || t.mode === "countryToFlag")) {
    // A failed story download must never block progress after a saved answer.
    const stories = await (cities ? capitalStories() : json("editorial/flag-stories.json")).catch(() => null);
    if (t.options.every((id) => cities ? stories?.[id]?.story : stories?.[id])) {
      s.q = q;
      s.answered = true;
      return postcardReview(t, all, stories, answer, correct, next, cities, mixed ? "" : reward(s.s,c,t.mode));
    }
  }
  if (t.mode === "findCountry") {
    s.q = { ...q, prompt: c.nameRu };
    s.answered = answer != null;
    const contents = await mailMap(t, s.local.pick || answer, answer ? c.id : null, all);
    const index = t.options.indexOf(s.local.pick);
    const picks = t.options.map((id,i) => `<button type="button" class="country-key" data-act="country" data-value="${h(id)}"
       aria-label="Страна ${labels[i]}" aria-pressed="${index === i}">${labels[i]}</button>`).join("");
    const verdict = `<div class="country-verdict"><span>${flag(c)}${flagPeriod(c)}</span>${feedback(correct, q.explanation)}</div>`;
    return `<div class="workbench find-country"><div class="material-side"><figure class="sheet"><figcaption>${icon("map")} Контуры стран</figcaption>${contents}</figure></div>
      <section class="task-side"><h2>Найди страну на карте</h2><p class="extras-map-target">${h(c.nameRu)}</p>
      ${answer ? verdict + (mixed ? "" : reward(s.s,c,t.mode)) : `<p role="status" class="map-selection">${index >= 0 ? `Твой выбор — ${labels[index]}.` : "Нажми на страну или выбери её букву."}</p>
      <div class="country-keys" role="group" aria-label="Обозначения на карте">${picks}</div>`}
      ${actions(answer ? button("next", next, true) : button("check", "Проверить ответ", true))}</section></div>`;
  }
  const items = t.options.map((id) => {
    const country = all.get(id);
    return t.mode === "countryToFlag"
      ? { id, html: flag(country) + flagPeriod(country) }
      : {
          id,
          text:
            t.mode === "countryToCapital" ? capital(country) : country.nameRu,
        };
  });
  return finalQuestion(s, q, items, answer, correct, mailCard(c, t.mode), next);
}

function mailCollection(z) {
  return `<dl class="extras-stats">${stat(z.earned.length, "Открыток")}${stat(z.stamps.length, "Геоштемпелей")}</dl>`;
}
async function album(s, z, all) {
  const body = await albumView(z, all, s.id) || `
    <section class="extras-feature"><div class="extras-lead"><h2>Альбом пока пуст</h2>
    <p>Узнай страну по флагу и столице, а затем подбери к ней флаг и столицу. За все четыре задания ты получишь открытку. Найди страну на карте, чтобы поставить геоштемпель.</p>
    ${actions(primaryLink("#/play/mail", "Перейти в Почту"))}</div>${art("front-mail.webp", "book")}</section>`;
  return entry(s, body, "Альбом открыток", "mail");
}

async function mail(s) {
  const z = (s.s ??= await call("mail"));
  const all = await countries(s);
  const route = z.route;
  const round = route?.rounds[route.position];
  if (s.mode === "album") return album(s, z, all);
  if (round && s.id !== "overview") {
    const next =
      route.position + 1 === route.rounds.length
        ? "Завершить маршрут"
        : "Следующее задание";
    const body = await mailQuestion(
      s,
      round,
      route.answer,
      route.correct,
      false,
      next,
    );
    return entry(
      s,
      body,
      mailTitle,
      "mail",
      route.position,
      route.rounds.length,
    );
  }
  const choices = z.introduced
    .filter((id) => all.has(id))
    .sort((a, b) => all.get(a).nameRu.localeCompare(all.get(b).nameRu, "ru"));
  const history = route?.answerHistory;
  const correct = history?.filter(
    (answer, i) =>
      answer.choice === route.rounds[i]?.target && !answer.revealed,
  ).length;
  const missed = round
    ? []
    : (history || []).flatMap((answer, i) => {
        const task = route.rounds[i];
        if (answer.choice === task.target || !all.has(task.target)) return [];
        const country = all.get(task.target);
        const chosen = all.get(answer.choice);
        const note =
          task.mode === "findCountry"
            ? country.hintRu
            : mailExplanation(country, chosen, task.mode);
        const flagImage = task.mode === "countryToFlag" ? flag(country) : "";
        return `<li><strong>${h(country.nameRu)}</strong><p>${h(note)}</p>${flagImage}</li>`;
      });
  const repeatOptions =
    route || z.errors || Object.values(z.marks).some((n) => n > 0);
  return entry(
    s,
    `<section class="extras-feature extras-feature--mail"><div class="extras-lead">
    <h2>${route && !round ? "Маршрут завершён" : "Почтовый маршрут"}</h2>
    <p>${round ? `Текущее задание — ${route.position + 1} из ${route.rounds.length}.` : history?.length ? `Верных ответов с первой попытки — ${correct} из ${history.length}.` : "Доставляй письма, узнавая страны по столицам, флагам и контурам."}</p>
    ${actions(round ? primaryLink("#/play/mail", "Продолжить доставку") : button("mail-start", route ? "Начать новый маршрут" : "Начать доставку", true))}</div>
    ${art("front-mail.webp", "pin")}</section>
    <div class="mail-overview"><section class="extras-panel"><h2>Коллекция</h2>${mailCollection(z)}
    ${recentCards(z, all)}<p>Выполни четыре разных задания о флаге и столице одной страны, чтобы получить открытку. Найди страну на карте и получи геоштемпель.</p>${actions(link("#/play/album", "Открыть альбом"))}</section>
    <section class="extras-panel mail-tools" aria-label="Повторение и настройки">
      <details ${s.local.mailDetails === "repeat" ? "open" : ""}><summary>Повторить</summary>
        ${
          round
            ? "<p>Заверши текущую доставку, чтобы начать повторение.</p>"
            : repeatOptions
              ? actions(
                  z.errors
                    ? button("practice-errors", "Повторить задания с ошибками")
                    : "",
                  button("mail-review", "Маршрут повторения"),
                  button("practice-repeat", "Закрепить пройденное"),
                )
              : "<p>Возможность повторить задания появится после первой доставки.</p>"
        }
        ${missed.length ? `<details class="mail-review"><summary>Разобрать ошибки <span>(${missed.length})</span></summary><ul>${missed.join("")}</ul></details>` : ""}
        ${s.local.mailError ? `<p class="hint-content" role="status">${h(s.local.mailError)}</p>` : ""}
      </details>
      <details ${s.local.mailDetails === "settings" ? "open" : ""}><summary>Настроить</summary>
        <label class="extras-field">Страна для следующего маршрута<select data-wish><option value="">Любая страна</option>${choices
          .map(
            (id) =>
              `<option value="${h(id)}" ${z.wish === id ? "selected" : ""}>${h(all.get(id).nameRu)}</option>`,
          )
          .join("")}</select></label>
        ${actions(button("wish", "Выбрать страну для следующего маршрута"))}
        ${s.local.wishSaved ? `<p role="status">${z.wish ? `Следующий маршрут — с заданиями о стране ${h(all.get(z.wish).nameRu)}.` : "Следующий маршрут — с любой страной."}</p>` : ""}
      </details>
    </section></div>`,
    mailTitle,
    "journal",
  );
}

async function mix(s) {
  const z = (s.s ??= await call("mix"));
  const score = `<dl class="extras-stats mix-stats">${stat(z.streak ?? 0, "Ответов подряд")}${stat(z.best, "Личный рекорд")}</dl>`;
  if (!z.task)
    return entry(
      s,
      `<section class="extras-feature extras-feature--mix"><div class="extras-lead">
    <h2>${z.reason ? "Серия завершена" : "Серия без ошибок"}</h2>
    ${z.reason ? "" : "<p>В одной серии чередуются вопросы атласа, задания Почты и работа с картой. Первая ошибка завершает серию.</p>"}
    ${score}${actions(button("mix-start", z.reason ? "Начать новую серию" : "Начать серию", true))}</div>
    ${art("front-mix.webp", "map")}</section>`,
      mixTitle,
      "trials",
    );
  const t = z.task;
  const correct = z.answer != null && z.reason !== "wrong";
  let body;
  if (t.source === "trial") {
    const bank = await json(BASE + "challenges/catalog.json");
    const q = useLayout(bank.questions.find((question) => question.id === t.sourceId));
    body = finalQuestion(
      s,
      q,
      t.options.map((id) => q.options.find((option) => option.id === id)),
      z.answer?.choice,
      correct,
      s.materials(q),
    );
  } else if (t.source === "legacy") {
    await places(s);
    body = legacyQuestion(
      s,
      s.places.find((p) => p.id === t.target),
      t.mode,
      t.options,
      z.answer?.choice,
      true,
    );
  } else {
    body = await mailQuestion(s, t, z.answer, correct, true);
  }
  const kind = t.source === "trial" ? "География" : t.source === "legacy" ? "Материки и океаны" : ({
    countryToFlag: "Флаги", flagToCountry: "Флаги", countryToCapital: "Столицы",
    capitalToCountry: "Столицы", findCountry: "Контуры стран", match: "Пары", triplet: "Тройки",
  })[t.mode] || "Почта";
  return entry(
    s,
    `<div class="mix-banner">${z.reason === "wrong" ? "<h2>Серия завершена</h2>" : `<span class="mix-kind">${kind}</span>`}${score}</div>${body}`,
    mixTitle,
    "trials",
  );
}
async function voyage(s) {
  const v = (await json(BASE + "voyages/catalog.json")).voyages.find(
    (x) => x.id === s.id,
  );
  const c = v.cards.find((x) => x.id === s.local.chapter) || v.cards[0];
  const { mapMaterial } = await import("./reader.js");
  const { map, locator } = mapMaterial(v, c);
  s.maps.set(map.id, map);
  const choices =
    "<label>Эпизод <select data-chapter>" +
    v.cards
      .map(
        (x) =>
          "<option " +
          (x === c ? "selected" : "") +
          ' value="' +
          h(x.id) +
          '">' +
          h(x.title) +
          "</option>",
      )
      .join("") +
    "</select></label>";
  return s.layout(
    v.title,
    '<div class="workbench"><div class="material-side">' +
      s.sheet(v.id, null, null, locator) +
      '</div><article class="task-side">' +
      choices +
      "<h2>" +
      h(c.title) +
      '</h2><div class="prose">' +
      c.paragraphs.map((p) => "<p>" + h(p) + "</p>").join("") +
      "</div></article></div>",
    0,
    0,
    "#/voyage/" + encodeURIComponent(v.id),
    "Экспедиция",
  );
}

async function atlasGuide(s) {
  await places(s);
  s.s ??= await call("atlas");
  if(!s.local.place && s.places.some(p=>p.id===s.id))s.local.place=s.id;
  const p = s.places.find((place) => place.id === s.local.place) || s.places[0];
  const visited = s.s.visited.includes(p.id);
  const group = (kind, label) =>
    `<optgroup label="${label}">${s.places
      .filter((item) => item.kind === kind)
      .map(
        (item) =>
          `<option value="${h(item.id)}" ${item.id === p.id ? "selected" : ""}>${h(item.title)}</option>`,
      )
      .join("")}</optgroup>`;
  return entry(
    s,
    `<div class="workbench atlas-guide">
    <div class="material-side">${worldMap(s, { active: p })}
      <p class="atlas-help">Выбери точку на карте или место в списке. При увеличении карту можно перетаскивать.</p></div>
    <section class="atlas-card" aria-labelledby="atlas-place-title">
      <label class="extras-field">Выбери место<select data-place>${group("continent", "Материки")}${group("ocean", "Океаны")}</select></label>
      <div class="atlas-place-content"><span class="atlas-kind">${p.kind === "ocean" ? "Океан" : "Материк"}</span>
      <h2 id="atlas-place-title">${h(p.title)}</h2><p class="atlas-location">${h(p.location)}.</p><p>${h(p.description)}</p>
      <ul>${p.facts.map((fact) => `<li>${h(fact)}</li>`).join("")}</ul></div>
      <div class="atlas-card-footer">${visited ? `<p class="atlas-visited" role="status" tabindex="-1">${icon("check")} Прочитано</p>` : button("visit", "Отметить прочитанным")}</div>
    </section></div>`,
    atlasTitle,
    "atlas",
  );
}
async function profile(s) {
  const p = (s.s ??= await call("profile"));
  const current = s.local.profileDraft ?? p;
  const confirming = s.local.confirmReset;
  return entry(
    s,
    `<div class="extras-profile">
    <section class="extras-panel"><h2>Настройки игрока</h2>
      <form class="profile-form">
        <label class="extras-field">Имя или никнейм<input type="text" maxlength="30" autocomplete="nickname" data-name value="${h(current.name)}"></label>
        <label class="extras-field">Обращение<select data-address>${[
          ["neutral", "Нейтральное"],
          ["boy", "Мужской род"],
          ["girl", "Женский род"],
        ]
          .map(
            ([id, label]) =>
              `<option value="${id}" ${current.addressing === id ? "selected" : ""}>${label}</option>`,
          )
          .join("")}</select></label>
        ${actions('<button type="submit" class="btn primary" data-act="profile-save">Сохранить настройки</button>')}
        ${s.local.saved ? '<p class="profile-saved" role="status" tabindex="-1">Настройки сохранены.</p>' : ""}
      </form>
    </section>
    <section class="extras-panel reset-panel"><h2>Удаление прогресса</h2>
      <p tabindex="-1" data-reset-info>${confirming ? "Удалить игровой прогресс на этом устройстве? Ответы, результаты и коллекции нельзя будет восстановить. Имя, настройки, закладки и последняя открытая глава сохранятся." : "Сброс удалит ответы, результаты и коллекции с этого устройства. Имя, настройки, закладки и последняя открытая глава сохранятся."}</p>
      ${confirming ? actions(button("reset-cancel", "Отмена"), button("reset-confirm", "Удалить прогресс")) : actions(button("reset-ask", "Сбросить игровой прогресс"))}
    </section></div>`,
    "Профиль",
  );
}
async function discoveries(s) {
  const [d, post] = await Promise.all([
    call("summary"),
    call("mail").catch(() => null),
  ]);
  const catalog = d.quests.length
    ? await json("editorial/quest-assets/catalog.json").catch(() => null)
    : null;
  const story = (q) => {
    const current = catalog?.stories.find((item) => item.id === q.id);
    const image = current ? storyCover(current.id) : "editorial/map-world_physical.webp";
    return `<article class="discovery-entry"><img src="${image}" alt="" loading="lazy"><div>
      <h3>${h(current?.displayTitle || q.title)}</h3><p>${h(current?.research || q.research)}</p></div></article>`;
  };
  return entry(
    s,
    `<div class="discoveries-grid">
    <section class="extras-panel"><h2>${icon("map")} Атлас</h2>
      <dl class="extras-stats">${stat(d.visited, "Прочитано карточек")}${stat(d.known, "Мест, найденных в заданиях")}</dl>
      ${actions(link("#/play/atlas", "Открыть справочник"))}</section>
    <section class="extras-panel"><h2>${icon("flag")} Испытания</h2>
      ${d.trials.length ? `<ul>${d.trials.map((title) => `<li>${h(title === "Материки и океаны" ? "Викторина по материкам и океанам" : title)}</li>`).join("")}</ul>` : "<p>Пройденных тем пока нет.</p>"}
      ${actions(link("#/trials", "Выбрать испытание"))}</section>
    <section class="extras-panel"><h2>${icon("pin")} Приключения</h2>
      <dl class="extras-stats">${stat(d.quests.length, "Завершено приключений")}</dl>${actions(link("#/quests", "Выбрать приключение"))}</section>
    <section class="extras-panel"><h2>${icon("book")} Почта</h2>
      ${post ? mailCollection(post) : "<p>Коллекция временно недоступна.</p>"}${actions(link("#/play/album", "Открыть альбом"))}</section>
    </div>${d.quests.length ? `<section class="discovery-notes"><h2>Дневник приключений</h2><div>${d.quests.map(story).join("")}</div></section>` : ""}`,
    "Мои открытия",
  );
}

export async function renderExtra(s) {
  if (s.mode === "voyage") return voyage(s);
  if (s.mode === "tests") return legacy(s);
  if (s.mode === "mix") return mix(s);
  if (s.mode === "mail" || s.mode === "album") return mail(s);
  if (s.mode === "atlas") return atlasGuide(s);
  if (s.mode === "profile") return profile(s);
  if (s.mode === "discoveries") return discoveries(s);
  throw Error("Раздел не найден.");
}
const profileFields = (s) => ({
  name: s.querySelector("[data-name]").value,
  addressing: s.querySelector("[data-address]").value,
});
function selectPlace(s, id) {
  s.local.place = id;
  const view = s.local.worldView;
  const p = s.places.find((place) => place.id === id);
  if (view?.scale > 1) {
    view.x = p.px;
    view.y = p.py;
  }
}
async function actMail(s, op) {
  const practice = {
    "practice-errors": "errors",
    "practice-repeat": "reinforcement",
  }[op];
  if (op === "match") {
    const r = s.s.route;
    const t = r.rounds[r.position];
    const picks = matchPicks(s);
    const values = Object.values(picks);
    s.local.matchDraft = picks;
    s.extraFocus = "[data-match=choice]";
    if (values.some((value) => !value)) {
      s.local.matchError = "Выбери все части сочетания.";
      return;
    }
    if (!values.every((id) => id === picks.choice)) {
      const all = await countries(s);
      s.local.matchError = `${capitalFact(all.get(picks.choice))}${picks.flag && picks.flag !== picks.choice ? ` Выбранный флаг принадлежит стране «${all.get(picks.flag).nameRu}».` : ""}`;
      return;
    }
    s.local.matched = [...new Set([...(s.local.matched || []), picks.choice])];
    delete s.local.matchDraft;
    delete s.local.matchError;
    if (s.local.matched.length === t.options.length) {
      s.s = await call("mail", "answer", { value: t.target });
      s.extraFocus = "[data-act=next]";
    }
    return;
  }
  const cmd =
    {
      "mail-start": "start",
      "mail-review": "review",
      check: "answer",
      next: "next",
      wish: "wish",
    }[op] ||
    (practice && "practice");
  if (!cmd) return;
  const value =
    op === "wish"
      ? s.querySelector("[data-wish]").value || null
      : (practice ?? s.local.pick);
  try {
    s.s = await call("mail", cmd, { value, replace: op === "wish" });
  } catch (error) {
    if (!practice && op !== "mail-review") throw error;
    s.local.mailDetails = "repeat";
    s.local.mailError =
      {
        unavailableOrSpacing:
          "Пока мало подходящих заданий для отдельного маршрута. Попробуй вернуться к повторению после следующей доставки.",
        noErrors: "Сейчас нет заданий с ошибками.",
        noMasteredQuestions:
          "Сначала выполни несколько заданий, чтобы было что закрепить.",
      }[error.message] || error.message;
    s.extraFocus = ".mail-tools details:first-child summary";
    return;
  }
  if (op === "wish") {
    s.local = { mailDetails: "settings", wishSaved: true };
    s.extraFocus = "[data-act=wish]";
  } else if (s.id === "overview") {
    location.hash = "#/play/mail";
  } else {
    s.local = {};
    if (op === "check") s.extraFocus = ".feedback";
  }
}
function matchPicks(s) {
  return Object.fromEntries(
    [...s.querySelectorAll(".pair-grid fieldset")].map((column) => [
      column.querySelector("[data-match]").dataset.match,
      column.querySelector(":checked")?.value || "",
    ]),
  );
}

export async function actExtra(s, op, b) {
  if (op === "country") {
    if (!s.answered) {
      s.local.pick = b.dataset.value;
      s.extraFocus = `.${b.matches(".country-key") ? "country-key" : "country"}[data-value="${CSS.escape(b.dataset.value)}"]`;
    }
    return;
  }
  if (op === "place") {
    selectPlace(s, b.dataset.value);
    s.extraFocus = '.place-point[aria-pressed="true"]';
    return;
  }
  if (op === "visit") {
    s.s = await call("atlas", "visit", { id: s.local.place || s.places[0].id });
    s.extraFocus = ".atlas-visited";
    return;
  }
  if (op === "reset-ask" || op === "reset-cancel") {
    s.local.profileDraft = profileFields(s);
    s.local.confirmReset = op === "reset-ask";
    s.extraFocus = s.local.confirmReset
      ? "[data-reset-info]"
      : "[data-act=reset-ask]";
    return;
  }
  if (op === "reset-confirm" && s.local.confirmReset) {
    await call("reset", "confirm");
    clearStudyDrafts();
    for (const key of localStorage.keys()) {
      if (key.startsWith("geoquest.study.") || key.startsWith("geoquest.order.") || ["geoquest.explore.v1","geoquest-fieldwork-v1"].includes(key)) localStorage.removeItem(key);
    }
    location.reload();
    return;
  }
  if (op === "profile-save") {
    s.s = await call("profile", "save", profileFields(s));
    delete s.local.profileDraft;
    s.local.saved = true;
    s.extraFocus = ".profile-saved";
    return;
  }
  if (s.mode === "tests") {
    if (op === "legacy-map" || op === "legacy-choices") {
      s.local = { legacy: op.slice(7) };
      s.s = null;
      return;
    }
    if (op === "hint") {
      s.local.hint = !s.local.hint;
      s.extraFocus = "[data-act=hint]";
      return;
    }
    const cmd = {
      check: "answer",
      next: "next",
      again: "retry",
      "legacy-replay": "restart",
    }[op];
    if (!cmd) return;
    s.s = await call("legacy", cmd, {
      id: s.local.legacy,
      value: s.local.pick,
    });
    delete s.local.pick;
    delete s.local.hint;
    if (op === "check") s.extraFocus = ".feedback";
    else {
      delete s.local.xy;
      delete s.local.worldView;
    }
    return;
  }
  if (s.mode === "mail") return actMail(s, op);
  if (s.mode === "mix") {
    const cmd = {
      "mix-start": "start",
      check: "answer",
      match: "answer",
      next: "next",
    }[op];
    if (!cmd) return;
    const value = op === "match" ? matchPicks(s) : { choice: s.local.pick };
    if (op === "match" && Object.values(value).some((v) => !v)) {
      s.local.matchDraft = value;
      s.local.matchError = "Выбери все части сочетания.";
      s.extraFocus = ".feedback";
      return;
    }
    s.s = await call("mix", cmd, { value });
    if (op === "check") {
      s.extraFocus = ".feedback";
      delete s.local.pick;
    } else {
      s.local = {};
      if (op === "match")
        s.extraFocus = s.s.answer
          ? ".mix-banner h2, [data-act=next]"
          : "[data-match=choice]";
    }
  }
}

function initWorld(s, world) {
  const figure = world.closest(".extras-world");
  const stage = world.closest(".world-stage");
  const playable = world.dataset.world !== "places" && !s.answered;
  const cursor = document.createElement("span");
  cursor.className = "world-cursor";
  cursor.hidden = true;
  cursor.setAttribute("aria-hidden", "true");
  if (playable) stage.querySelector(".world-points").append(cursor);
  const points = [...stage.querySelectorAll("[data-x]")];
  // A wrong answer can lie on the other side of the world from the target.
  if (s.answered && s.local.xy && s.local.xy.id !== s.local.target?.id && stage.querySelector(".revealed"))
    delete s.local.worldView;
  const view = (s.local.worldView ??= {
    scale: 1,
    x: worldWidth / 2,
    y: worldHeight / 2,
  });
  const controls = Object.fromEntries(
    [...figure.querySelectorAll("[data-world-tool]")].map((control) => [
      control.dataset.worldTool,
      control,
    ]),
  );
  const out = figure.querySelector("output");
  const update = () => {
    const w = worldWidth / view.scale;
    const height = worldHeight / view.scale;
    view.x = Math.max(w / 2, Math.min(worldWidth - w / 2, view.x));
    view.y = Math.max(height / 2, Math.min(worldHeight - height / 2, view.y));
    const left = view.x - w / 2;
    const top = view.y - height / 2;
    world.setAttribute("viewBox", `${left} ${top} ${w} ${height}`);
    const label = `${Math.round(view.scale * 100)}%`;
    if (out.textContent !== label) out.textContent = label;
    controls.minus.disabled = view.scale === 1;
    controls.plus.disabled = view.scale === 12;
    controls.fit.disabled = view.scale === 1;
    stage.classList.toggle("world-zoomed", view.scale > 1);
    stage.style.touchAction = view.scale > 1 ? "none" : "pan-y";
    if (!cursor.hidden) {
      cursor.style.left = (cursor.dataset.x - left) * 100 / w + "%";
      cursor.style.top = (cursor.dataset.y - top) * 100 / height + "%";
    }
    for (const point of points) {
      const px = (Number(point.dataset.x) - left) / w;
      const py = (Number(point.dataset.y) - top) / height;
      point.hidden = px < 0 || py < 0 || px > 1 || py > 1;
      point.style.left = `${px * 100}%`;
      point.style.top = `${py * 100}%`;
      point.classList.toggle("label-left", px > 0.5);
      point.classList.toggle("label-down", py < 0.25);
    }
  };
  const zoom = (tool) => {
    if (tool === "fit") view.scale = 1;
    else {
      if (view.scale === 1 && tool === "plus") {
        const point = stage.querySelector('.place-point[aria-pressed="true"], .place-point.revealed, .world-selection');
        if (point) {
          view.x = Number(point.dataset.x);
          view.y = Number(point.dataset.y);
        }
      }
      view.scale = Math.max(
        1,
        Math.min(12, view.scale * (tool === "plus" ? 1.5 : 1 / 1.5)),
      );
    }
    update();
  };
  Object.entries(controls).forEach(([tool, control]) => {
    control.onclick = () => {
      zoom(tool);
      if (control.disabled)
        (tool === "plus" ? controls.minus : controls.plus).focus({
          preventScroll: true,
        });
    };
  });
  stage.onkeydown = (event) => {
    if (event.target !== stage || event.ctrlKey || event.metaKey || event.altKey) return;
    const tool = { "+": "plus", "=": "plus", "-": "minus", 0: "fit" }[
      event.key
    ];
    const offset = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (tool) {
      event.preventDefault();
      if (!cursor.hidden) {
        view.x = Number(cursor.dataset.x);
        view.y = Number(cursor.dataset.y);
      }
      zoom(tool);
    } else if (playable && (offset || event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      const x = cursor.hidden ? s.local.xy?.x ?? view.x : Number(cursor.dataset.x);
      const y = cursor.hidden ? s.local.xy?.y ?? view.y : Number(cursor.dataset.y);
      if (!offset && !cursor.hidden) {
        if (!event.repeat) choose({ x, y }, true);
        return;
      }
      const step = (event.shiftKey ? 3 : 32) / view.scale;
      const u = Math.max(0, Math.min(worldWidth, x + (offset?.[0] || 0) * step));
      const v = Math.max(0, Math.min(worldHeight, y + (offset?.[1] || 0) * step));
      cursor.dataset.x = u;
      cursor.dataset.y = v;
      cursor.hidden = false;
      if (Math.abs(u - view.x) > .46 * worldWidth / view.scale) view.x = u;
      if (Math.abs(v - view.y) > .46 * worldHeight / view.scale) view.y = v;
      update();
    } else if (view.scale > 1 && offset) {
      event.preventDefault();
      view.x += ((offset[0] * worldWidth) / view.scale) * 0.13;
      view.y += ((offset[1] * worldHeight) / view.scale) * 0.13;
      update();
    }
  };
  let drag;
  let dragged = false;
  stage.onpointerdown = (event) => {
    cursor.hidden = true;
    dragged = false;
    if (
      view.scale > 1 &&
      event.button === 0 &&
      !event.target.closest("button")
    ) {
      drag = {
        id: event.pointerId,
        px: event.clientX,
        py: event.clientY,
        x: view.x,
        y: view.y,
      };
    }
  };
  stage.onpointermove = (event) => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.px;
    const dy = event.clientY - drag.py;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    if (!dragged) {
      dragged = true;
      stage.setPointerCapture(event.pointerId);
    }
    const rect = world.getBoundingClientRect();
    view.x = drag.x - (dx * worldWidth) / (rect.width * view.scale);
    view.y = drag.y - (dy * worldHeight) / (rect.height * view.scale);
    update();
  };
  stage.onpointerup =
    stage.onpointercancel =
    stage.onlostpointercapture =
    stage.onpointerleave =
      () => {
        drag = null;
      };
  let pending = false;
  async function choose(p, keyboard) {
    if (!playable || pending || s.answered || s.busy) return;
    pending = true;
    const message = s.querySelector(".map-selection");
    const check = s.querySelector("[data-act=check]");
    if (check) check.disabled = true;
    try {
      const id = await call("hit", "read", { x: p.x, y: p.y, kind: world.dataset.world });
      if (!world.isConnected || s.answered) return;
      if (!id) {
        delete s.local.xy;
        delete s.local.pick;
        stage.querySelector(".world-selection")?.remove();
        message.textContent = world.dataset.world === "ocean"
          ? "Выбери точку в океане или в одном из его морей."
          : "Выбери точку на суше внутри материка.";
        return;
      }
      s.local.xy = { x: p.x, y: p.y, id };
      s.local.pick = id;
      await s.paint();
      if (keyboard) s.querySelector("[data-act=check]")?.focus({ preventScroll: true });
    } catch (error) {
      message.textContent = error.message;
    } finally {
      pending = false;
      if (world.isConnected) s.enable();
    }
  }
  if (playable) {
    world.onclick = (event) => {
      if (dragged) return;
      const matrix = world.getScreenCTM();
      if (matrix) return choose(new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()), false);
    };
  }
  update();
}

export function afterExtra(s) {
  if (s.mode === "album") bindAlbum(s);
  const checkPair = s.querySelector('[data-act="match"]');
  if (checkPair) {
    const update = () => {
      checkPair.disabled = !Object.values(matchPicks(s)).every(Boolean);
    };
    for (const input of s.querySelectorAll("[data-match]")) input.onchange = () => {
      s.querySelector(".mail-match .feedback")?.remove();
      update();
    };
    update();
  }
  // Browsing is local to the review. Do not send another choice to the controller.
  for (const locator of s.querySelectorAll(".city-locator"))
    locator.onclick = () => {
      const full = locator.classList.toggle("whole");
      locator.setAttribute("aria-label", full ? "Приблизить город" : "Показать весь мир");
      locator.querySelector("span").textContent = full ? "Ближе" : "Весь мир";
    };
  const rows = s.querySelectorAll("[data-review-id]");
  for (const option of rows)
    option.onclick = () => {
      for (const row of rows)
        row.setAttribute("aria-pressed", String(row === option));
      for (const panel of s.querySelectorAll("[data-review-panel]"))
        panel.hidden = panel.dataset.reviewPanel !== option.dataset.reviewId;
      if (matchMedia("(max-width: 680px)").matches)
        s.querySelector(".postcard-review").scrollIntoView({block: "start", behavior: "instant"});
    };
  const select = s.querySelector("[data-place]");
  if (select)
    select.onchange = async () => {
      selectPlace(s, select.value);
      s.extraFocus = "[data-place]";
      await s.paint();
    };
  const chapter = s.querySelector("[data-chapter]");
  if (chapter)
    chapter.onchange = async () => {
      s.local.chapter = chapter.value;
      await s.paint();
      s.querySelector("[data-chapter]")?.focus({ preventScroll: true });
    };
  const world = s.querySelector("[data-world]");
  if (world) initWorld(s, world);
  const form = s.querySelector(".profile-form");
  if (form)
    form.onsubmit = (event) => {
      event.preventDefault();
      form.querySelector("[data-act=profile-save]").click();
    };
  const map = s.querySelector(".map-pick");
  if (map && (s.mode === "mail" || s.mode === "mix")) {
    const tags = map.querySelectorAll(".choice-tag");
    for (const [i, country] of map.querySelectorAll(".country").entries()) {
      if (s.answered) {
        const correct = country.dataset.value === s.q.answerId;
        country.classList.toggle("country-correct", correct);
        country.classList.toggle(
          "country-wrong",
          !correct && country.classList.contains("picked"),
        );
        if (correct)
          country.setAttribute(
            "aria-label",
            country.getAttribute("aria-label") + " · верный ответ",
          );
        country.removeAttribute("data-act");
        country.removeAttribute("tabindex");
        country.removeAttribute("role");
      } else {
        country.onfocus = () => tags[i]?.classList.toggle("key-focus", country.matches(":focus-visible"));
        country.onblur = () => tags[i]?.classList.remove("key-focus");
        country.setAttribute(
          "aria-pressed",
          country.classList.contains("picked"),
        );
      }
    }
  }
  if (s.mode === "mix") {
    const banner = s.querySelector(".mix-banner");
    if (banner) s.querySelector(".runbar").append(banner);
  }
  const result = s.mode === "mix" && s.s?.reason === "wrong";
  if (result) {
    const next = s.querySelector("[data-act=next], [data-act=again]");
    if (next) {
      next.dataset.act = "mix-start";
      next.textContent = "Начать новую серию";
    } else
      s.querySelector(".extras-content").insertAdjacentHTML(
        "beforeend",
        actions(button("mix-start", "Начать новую серию", true)),
      );
  }
  for (const point of s.querySelectorAll("svg [data-act][tabindex]")) {
    point.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        point.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }
    };
  }
  if (s.extraFocus) {
    const node = s.querySelector(s.extraFocus);
    if (node && !node.matches("button,input,select,summary,[tabindex]"))
      node.tabIndex = -1;
    node?.focus({ preventScroll: true });
    delete s.extraFocus;
  }
}
