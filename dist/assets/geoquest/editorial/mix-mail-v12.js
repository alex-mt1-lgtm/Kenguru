import { escape as h, json, resource } from "./data-service.js";
import { flagDescription } from "./flag-description.js";
import { button, labels } from "./sessions.js";
import { project, worldPreview as worldAsset, worldHeight, worldWidth } from "./world-geometry.js";

const art = "editorial/mix-mail-art/";
export const capName = c => c.capitals.map(city => city.nameRu).join(" / ");
export const unit = (direction, title) => `<a class="mail-v12-link" href="${h(direction)}">${h(title)} <span aria-hidden="true">→</span></a>`;
export const v12Flag = (country, reveal = true) => {
  const src = { ury: art + "flag-ury.svg", blz: art + "flag-blz.svg" }[country.id] || resource(country.flag.asset);
  const alt = reveal ? "Флаг — " + country.nameRu : flagDescription(country.id);
  return `<img class="v12-flag" src="${h(src)}" alt="${h(alt)}">`;
};
const period = c => c.flagScopeRu ? `<small class="v12-period">${h(c.flagScopeRu)}</small>` : "";

export function pageV12(title, content, { back, note = "", right = "", modifier = "" } = {}) {
  document.title = title + " · Геоквест";
  return `<div class="shell fieldbook mix-mail-page ${modifier}">
    <div class="runbar v12-runbar">
      ${back ? `<a class="v12-breadcrumb" href="${h(back[0])}"><span aria-hidden="true">‹</span> ${h(back[1])}</a>` : ""}
      <h1>${h(title)}</h1>${note ? `<span class="v12-bar-note">${h(note)}</span>` : ""}
      ${right ? `<div class="v12-bar-right">${right}</div>` : ""}
    </div>
    <div class="extras-content v12-content">${content}</div>
    <div class="session-error" aria-live="polite"></div>
  </div>`;
}

export function verdict(correct, wrong = "", good = "Верно!") {
  return `<div class="feedback v12-verdict ${correct ? "" : "bad"}" role="status">
    <span class="v12-verdict-symbol" aria-hidden="true">${correct ? "✓" : "×"}</span>
    <strong>${h(correct ? good : wrong || "Пока неверно")}</strong></div>`;
}

export function continueRow(answer, next, note = "", award = "") {
  return `${award}<div class="v12-answer-row">
    ${note ? `<p>${h(note)}</p>` : ""}
    ${answer ? `<button type="button" class="btn primary" data-act="next">${h(next)} <span aria-hidden="true">→</span></button>` : button("check", "Проверить ответ", true)}
  </div>`;
}

function chooseItem(c, i, { answer, target, picked, position, card, option, secondary, showFlag, active }) {
  const correct = c.id === target;
  const wrong = answer === c.id && !correct;
  const selected = picked === c.id;
  const reading = active === c.id;
  const letter = `<span class="v12-letter">${labels[i]}</span>`;
  const photo = showFlag ? v12Flag(c, !!answer) : "";
  const state = answer
    ? correct ? "✓ Верно" : wrong ? "Твой ответ" : ""
    : selected ? "Твой выбор" : "";
  const label = option ? `<span class="v12-choice-label">${h(option)}${secondary ? `<small>${h(secondary)}</small>` : ""}${(answer || showFlag) ? period(c) : ""}</span>` : "";
  const accessible = !answer && card ? ` aria-label="${labels[i]} · ${h(flagDescription(c.id))}"` : "";
  return `<button type="button" class="v12-choice ${card ? "v12-flag-choice" : "v12-row-choice"} ${answer ? correct ? "solution" : wrong ? "rejected" : "" : selected ? "picked" : ""}"
    ${answer ? `data-review-id="${h(c.id)}" aria-pressed="${reading}"` : `data-act="mail-option" data-value="${h(c.id)}" aria-pressed="${selected}"`}${accessible}>
    ${card ? `<span class="v12-flag-image">${photo}</span>` : ""}
    <span class="v12-choice-line">${letter}${card ? "" : photo}${label}
    <span class="v12-choice-state">${h(state)}</span>${answer && c.id !== target && !wrong && position === "grid" ? '<span class="v12-reading-note">Читаю</span>' : ""}</span>
  </button>`;
}

const flagStories = {
  ury: {
    text: "Девять полос — в честь первых девяти областей Уругвая. Их называют департаментами. Майское солнце на флагах Уругвая и Аргентины напоминает о Майской революции 1810 года в Буэнос-Айресе.",
  },
  alb: {
    title: "Откуда на флаге двуглавый орёл?",
    text: "В XV веке Скандербег возглавил борьбу албанцев против османских войск. На его красном знамени был двуглавый орёл. Сегодня эта птица украшает и флаг, и герб Албании.",
  },
  blz: {
    title: "Почему на гербе Белиза дерево?",
    text: "За спинами лесорубов растёт красное дерево. Из его прочной древесины делали мебель. Долгие годы корабли увозили этот ценный груз из Белиза в Европу.",
  },
};

function flagHistory(c, details, card) {
  const { title, text, question, detail } = { ...details, ...flagStories[c.id] };
  const caption = title || (card ? "Что изображено на флаге?" : c.nameRu);
  const comparison = c.id === "ury" ? `<div class="v12-suns">
    <figure><img src="${art}sun-ury.svg" alt="Майское солнце Уругвая"><figcaption>Уругвай <b>16 лучей</b></figcaption></figure>
    <figure><img src="${art}sun-arg.svg" alt="Майское солнце Аргентины"><figcaption>Аргентина <b>32 луча</b></figcaption></figure>
  </div>` : "";
  const arms = c.id === "blz" && card ? `<img class="v12-coat" src="${art}arms-blz.svg" alt="Герб Белиза с красным деревом">` : "";
  return `<article class="v12-review-panel" data-review-panel="${h(c.id)}">
    ${card ? "" : `<div class="v12-main-flag v12-main-flag--review">${v12Flag(c)}${period(c)}</div>`}
    <div class="v12-flag-history">${arms}<div>
      ${card ? `<p class="postal-eyebrow">${h(c.nameRu)} · История флага</p>` : ""}
      <h3>${h(caption)}</h3><p>${h(text || flagDescription(c.id))}</p>
      ${question && detail && !comparison && !title ? `<details><summary>${h(question)}</summary><p>${h(detail)}</p></details>` : ""}
    </div></div>${comparison}</article>`;
}

// The inset needs just the visible polygons. Fall back to the source map if
// an individual region isn't available (e.g. an interrupted deployment).
async function region(id) {
  return json(`editorial/globe/capital-regions/${id}.json`)
    .catch(() => json("editorial/globe/geographic.json")).catch(() => null);
}

const cityColors = ["#e3dfbd", "#eaddbc", "#d7dfc2", "#f1e7ca"];
const regionNames = {
  africa: "Африка", asia: "Азия", europe: "Европа", north_america: "Северная Америка",
  south_america: "Южная Америка", oceania: "Океания",
};
const wideFactor = 4;
// Alternative label positions for close-ups where the atlas label lies off screen.
const nearbyWaters = {
  "Тихий океан": [[-176,-21], [154,3], [177,4.5], [172,-4], [177,11], [141,10], [166,-6], [-174,-12]],
  "Атлантический океан": [[-53,10.45], [-45,9.6], [-25,60.5], [-69,36.5]],
  "Индийский океан": [[84,3], [53,-23], [60,-8]],
  "Тасманово море": [[157,-36], [167,-40]],
  "Тиморское море": [[125,-12]],
  "Карибское море": [[-66,14]],
};

function cityView(c, factor = 1) {
  const balkan = c.id === "mne";
  const w = 720, height = 390;
  const latRadius = (balkan ? 3.12 : 6.3) * factor;
  const lonRadius = latRadius * (w / height) / Math.max(.38, Math.cos(c.lat * Math.PI / 180));
  const lon = balkan ? 19.27 : c.lon;
  const lat = balkan ? 42.58 : c.lat;
  return { west: lon - lonRadius, east: lon + lonRadius, north: lat + latRadius, south: lat - latRadius, w, height };
}

function cityMap(c, geo, factor = 1) {
  return flatMap(geo, cityView(c, factor), "city-region", `${c.capital} и окрестности`,
    id => id === c.id ? "#80c1a5" : cityColors[(id.charCodeAt(0) + id.charCodeAt(1)) % cityColors.length]);
}

// Project label anchors separately so zooming never scales the type or padding.
function cityLabels(c, context, all) {
  const {west, east, north, south} = cityView(c);
  const label = (name, lon, lat, style = "", area = null) => {
    const offset = 360 * Math.round((c.lon - lon) / 360);
    const x = (lon + offset - west) / (east - west) - .5;
    const y = (north - lat) / (north - south) - .5;
    if (Math.max(Math.abs(x), Math.abs(y)) > wideFactor / 2) return "";
    const size = area == null ? "" : ` data-area="${area / ((east - west) * (north - south))}"`;
    return `<span class="${style}" data-x="${x}" data-y="${y}"${size}>${h(name)}</span>`;
  };
  const names = [label(c.capital, c.lon, c.lat, "v12-city-location")];
  if (context) {
    const points = Object.entries(context.anchors).filter(([id]) => all.has(id));
    points.sort(([a, p], [b, q]) => (b === c.id) - (a === c.id)
      || c.neighbors.includes(b) - c.neighbors.includes(a) || p[2] - q[2]);
    for (const [id, [lon, lat, , area]] of points) {
      names.push(label(all.get(id).nameRu, lon, lat, id === c.id ? "v12-city-target" : "", area));
    }
  }
  if (c.id === "mne") {
    names.push(label("Косово", 21, 42.54, "", .9), label("Адриатическое море", 16, 42.45, "v12-city-water"));
  }
  if (c.id === "guy") {
    names.push(label("Бразилия", -54.6, 1.55), label("Венесуэла", -65.9, 6.25),
      label("Французская Гвиана", -53, 3.9, "v12-city-territory", 7));
  }
  if (c.id === "usa" || c.id === "can") {
    names.push(label("США", -82.4, 40), label("Канада", -71, 48.6));
  }
  for (const [lon, lat, name] of context?.water || []) names.push(label(name, lon, lat, "v12-city-water"));
  for (const [name, locations] of Object.entries(nearbyWaters)) {
    for (const [lon, lat] of locations) names.push(label(name, lon, lat, "v12-city-water"));
  }
  return `<div class="v12-city-names" aria-hidden="true">${names.join("")}</div>`;
}

function flatMap(data, view, className, alt, fill, overlays = "", fullTerrain = true) {
  const { west, east, north, south, w, height } = view;
  const dx = w / (east - west), dy = height / (north - south);
  const shift = (a) => 360 * Math.round(((west + east) / 2 - a) / 360);
  const parts = [];
  for (const [id, , , , , areas] of data.countries) {
    const layer = [];
    for (const [[x1, y1, x2, y2], shape] of areas) {
      const adjust = shift((x1 + x2) / 2);
      if (x1 + adjust >= east || x2 + adjust <= west || y1 >= north || y2 <= south) continue;
      layer.push(`<path class="${id === "kos" ? "v12-disputed" : ""}" d="${shape}" ${adjust ? `transform="translate(${adjust} 0)"` : ""}/>`);
    }
    if (layer.length) parts.push(`<g fill="${fill(id, parts.length)}">${layer.join("")}</g>`);
  }
  const terrain = fullTerrain ? [-360, 0, 360].filter(a => -180 + a < east && 180 + a > west).map(a =>
    `<image decoding="async" href="editorial/globe/terrain.webp" x="${a - 180}" y="-90" width="360" height="180" preserveAspectRatio="none"/>`).join("") : "";
  return `<svg class="${className}" viewBox="0 0 ${w} ${height}" role="img" aria-label="${h(alt)}">
    <g class="v12-city-shapes" transform="translate(${-west * dx} ${north * dy}) scale(${dx} ${dy})">${parts.join("")}
    ${terrain ? `<g class="v12-city-terrain">${terrain}</g>` : ""}</g>${overlays}</svg>`;
}

function cityPanel(c, geo, active, context, all) {
  const name = c.capital;
  const [x, y] = project(c.lon, c.lat);
  const regional = geo ? cityMap(c, geo) : "";
  const overview = `<svg class="city-overview" viewBox="-12 0 ${worldWidth + 24} ${worldHeight}" role="img" aria-label="${h(name)} на карте мира">
    <image decoding="async" width="${worldWidth}" height="${worldHeight}" ${regional ? "" : `href="${worldAsset}"`}/><circle cx="${x}" cy="${y}" r="20" class="v12-world-city-dot"/></svg>`;
  const locator = context ? `<svg class="v12-city-locator" viewBox="0 0 256 128" aria-hidden="true">
    <path d="${context.land}"/><circle cx="${256*x/worldWidth}" cy="${128*y/worldHeight}" r="10"/></svg>` : "";
  return `<article data-review-panel="${h(c.id)}" ${active ? "" : "hidden"}>
    <div class="v12-city-map">
      <div class="v12-city-viewport ${regional ? "" : "whole"}">${regional}${regional ? cityLabels(c, context, all) : ""}${overview}</div>
      ${regional ? `<div class="v12-city-tools" role="group" aria-label="Масштаб карты">
        <button data-city-zoom="in" type="button" aria-label="Приблизить">+</button>
        <button data-city-zoom="out" type="button" aria-label="Отдалить">−</button>
        <button data-city-zoom="reset" type="button" aria-label="Исходный масштаб" disabled>⌂</button>
      </div><span class="v12-city-status" role="status" hidden>Загружаем карту…</span>` : ""}
    </div>
    <div class="v12-city-caption">
      <div><span class="v12-city-region">${h(regionNames[c.region])}</span><h3>${h(name)} <span class="v12-city-country">${h(c.name)}</span></h3></div>
      ${regional ? `<button type="button" data-city-world aria-pressed="false">${locator}<span>Весь мир</span></button>` : ""}
    </div>
    ${c.capitalNote ? `<p class="v12-small-note">${h(c.capitalNote)}</p>` : ""}<p>${h(c.story || c.fact)}</p>
    ${c.id === "mne" ? '<p class="v12-small-note v12-border-note">╌╌╌　Независимость Косово признают не все страны.</p>' : ""}
  </article>`;
}

function cityFront(c) {
  const podgorica = c.id === "mne";
  return `<div class="v12-capital-front ${podgorica ? "v12-podgorica" : ""}">
    ${podgorica ? `<img src="${art}podgorica.webp" alt="">` : ""}
    <p>${h(capName(c))}</p>
  </div>`;
}

export async function countryQuestion(s, task, all, answer, correct, next, award = "") {
  const c = all.get(task.target);
  const flagCards = task.mode === "countryToFlag";
  const flagPrompt = task.mode === "flagToCountry";
  const cityPrompt = task.mode === "capitalToCountry";
  const cityAnswer = task.mode === "countryToCapital";
  const cities = cityPrompt || cityAnswer;
  const ordinary = c.capitals[0]?.roleRu === "столица";
  const question = flagCards ? `Какой флаг у ${countryCase(c)}?` :
    flagPrompt ? "Какой стране принадлежит этот флаг?" :
    cityPrompt ? ordinary ? "Какой страны это столица?" : "С какой страной связано это место?" :
    ordinary ? "Выбери столицу" : "Выбери место";
  const explanation = answer && !correct ? `Правильный ответ — ${cityAnswer ? capName(c) : c.nameRu}.` : "";
  s.q = { prompt: question, answerId: task.target };
  s.answered = answer != null;
  const rows = task.options.map((id, i) => {
    const a = all.get(id);
    return chooseItem(a, i, {
      answer, target: c.id, picked: s.local.pick, position: flagCards ? "grid" : "row", card: flagCards,
      option: flagCards && !answer ? "" : cityAnswer ? capName(a) : a.id === "cod" && flagCards ? "Демократическая Республика Конго" : a.nameRu,
      secondary: answer && cities ? cityAnswer ? a.nameRu : capName(a) : "",
      showFlag: flagCards || !!answer, active: c.id,
    });
  }).join("");
  let panels = "";
  if (answer) {
    if (cities) {
      // Show the verdict and let the player continue even on a slow map request.
      panels = '<div class="v12-city-viewport v12-city-loading" hidden>Загружаем карту…</div>';
      s.renderReview = async (id,painted,active) => {
        if (!task.options.includes(id)) return "";
        const [geo, capitals, places, context] = await Promise.all([
          region(id), json("editorial/capital-stories.json").catch(() => ({})),
          json("editorial/globe/countries.json").catch(() => []),
          json("editorial/globe/capital-context.json").catch(() => null), painted,
        ]);
        if (!active()) return "";
        const country = all.get(id);
        const city = places.find(place => place.id === id);
        return city ? cityPanel({ ...city, region: country.region, story: capitals[id] }, geo, true, context, all) :
          `<article data-review-panel="${h(id)}"><h3>${h(capName(country))} · ${h(country.nameRu)}</h3><p>${h(capitals[id] || country.hintRu)}</p></article>`;
      };
    } else {
      panels = '<p class="v12-flag-loading" hidden>Загружаем историю флага…</p>';
      s.renderReview = async (id,painted,active) => {
        if (!task.options.includes(id)) return "";
        const f = await json("editorial/flag-stories.json").catch(() => ({}));
        await painted;
        if (!active()) return "";
        return flagHistory(all.get(id), f[id], flagCards);
      };
    }
  }
  if (flagCards) {
    return `<section class="v12-flag-board ${answer ? "v12-answered" : ""}">
      <div class="v12-board-heading"><h2>${h(question)}</h2>${answer ? "<p>Выбери флаг, чтобы прочитать его историю.</p>" : ""}</div>
      <div class="v12-flag-grid" role="group" aria-label="Флаги">${rows}</div>
      ${answer ? `<div class="v12-grid-verdict">${verdict(correct, explanation)}</div><div class="v12-review-bottom">
        <div class="v12-review-content" aria-live="polite">${panels}</div>${continueRow(answer, next, "", award)}</div>`
        : continueRow(answer, next, "Выбери один из четырёх флагов.", award)}</section>`;
  }
  const clue = flagPrompt
    ? `<div class="v12-main-flag">${v12Flag(c, false)}${period(c)}</div>${s.mode === "mix" ? '<p class="v12-small-note">Каждый верный ответ даёт один балл. Первая ошибка завершает серию.</p>' : ""}`
    : cityPrompt ? cityFront(c) : `<div class="v12-capital-front v12-country-front"><p>${h(c.nameRu)}</p></div>`;
  return `<section class="v12-split">
      <div class="v12-material">${answer ? `<div class="v12-review-content" aria-live="polite">${panels}</div>` : clue}</div>
      <div class="v12-task">
        ${answer ? verdict(correct, explanation) : cityPrompt ? '<p class="postal-eyebrow">Города мира</p>' : ""}
        <h2>${answer ? cities ? "Страны и столицы" : "Истории флагов" : h(question)}</h2>
        ${answer && !cities ? '<p class="v12-task-hint">Выбери флаг, чтобы прочитать его историю.</p>' : ""}
        <div class="v12-option-list" role="group" aria-label="${answer ? "Варианты для разбора" : "Варианты ответа"}">${rows}</div>
        ${continueRow(answer, next, answer ? cities ? "Выбери страну, чтобы увидеть её на карте." : "" :
          cityPrompt ? `После ответа увидишь ${c.id === "mne" ? "Подгорицу" : "город"} на карте.` : "До проверки можно изменить выбор.", award)}
      </div>
    </section>`;
}

function countryCase(c) {
  return { alb: "Албании", jpn: "Японии", isl: "Исландии", egy: "Египта", ken: "Кении", ury: "Уругвая" }[c.id] || `страны «${c.nameRu}»`;
}

export async function contextMap(id) {
  if (id !== "irl" && id !== "lca") return "";
  const geo = await region("inset-" + id);
  if (!geo) return "";
  const ireland = id === "irl";
  const w = 354, height = 160;
  const view = ireland
    ? { west: -14.5, east: 3.65, north: 56.7, south: 50.65, w, height }
    : { west: -89, east: -56.22, north: 25.5, south: 10.26, w, height };
  const context = ireland
    ? `<text x="81" y="87">Ирландия</text><text x="252" y="66">Великобритания</text><text x="102" y="20">Северная Ирландия</text><text x="81" y="145">Ирландское море</text>
    <path d="M146 49L123 26H79M185 83L162 141H143" fill="none" stroke="#315451"/><g fill="#315451"><circle cx="146" cy="49" r="3.4"/><circle cx="185" cy="83" r="3.4"/></g>`
    : `<text x="104" y="37">Куба</text><text x="208" y="147">Южная Америка</text><text x="147" y="102" font-style="italic">Карибское море</text>
    <rect x="280" y="91" width="53" height="52" fill="none" stroke="#843724" stroke-width="1.8"/>`;
  return flatMap(geo, view, "v12-context-map", ireland ? "Ирландское море между Ирландией и Великобританией" : "Малые Антильские острова на востоке Карибского моря",
    code => code === "irl" ? "#9ac8a7" : "#f8efd6", `<g class="v12-city-labels">${context}</g>`, false);
}

// Reserve room for the pin, controls and higher-priority country names first.
// Measure in CSS pixels, after projection, including on narrow screens.
function positionCityLabels(area, zoom) {
  const bounds = area.getBoundingClientRect();
  if (!bounds.width) return;
  const mapPixels = zoom ** 2 * bounds.width * bounds.height;
  const visible = [];
  for (const node of area.querySelectorAll(".v12-city-names span")) {
    const x = .5 + zoom * Number(node.dataset.x);
    const y = .5 + zoom * Number(node.dataset.y);
    // Skip names that would cover a small island completely.
    node.hidden = x <= 0 || x >= 1 || y <= 0 || y >= 1 || Number(node.dataset.area ?? 1) * mapPixels < 480;
    if (node.hidden) continue;
    node.style.left = x * 100 + "%";
    node.style.top = y * 100 + "%";
    visible.push(node);
  }
  const [city, ...places] = visible.map(node => node.getBoundingClientRect());
  if (!city) return;
  const pinX = (city.left + city.right) / 2;
  const pinY = bounds.top + bounds.height * (.5 + zoom * Number(visible[0].dataset.y));
  const occupied = [area.querySelector(".v12-city-tools").getBoundingClientRect(), city,
    { left: pinX - 6, top: city.bottom, right: pinX + 6, bottom: pinY + 6 }];
  // Keep the highlighted country clear even when its own label had to yield to the pin.
  const target = area.querySelector(".v12-city-target");
  const targetX = target && bounds.left + bounds.width * (.5 + zoom * Number(target.dataset.x));
  const targetY = target && bounds.top + bounds.height * (.5 + zoom * Number(target.dataset.y));
  const placed = new Set();
  for (const [i, box] of places.entries()) {
    const node = visible[i + 1];
    const coversTarget = target && node !== target && targetX > box.left - 8 && targetX < box.right + 8 &&
      targetY > box.top - 8 && targetY < box.bottom + 8;
    const tooWide = node.dataset.area && Number(node.dataset.area) * mapPixels < box.width * box.height;
    node.hidden = coversTarget || tooWide || box.left < bounds.left + 7 || box.right > bounds.right - 7 ||
      box.top < bounds.top + 7 || box.bottom > bounds.bottom - 7 || placed.has(node.textContent) ||
      occupied.some(r => box.left < r.right + 9 && box.right > r.left - 9 &&
        box.top < r.bottom + 5 && box.bottom > r.top - 5);
    if (!node.hidden) {
      occupied.push(box);
      placed.add(node.textContent);
    }
  }
}

export function bindV12Review(s) {
  for (const area of s.querySelectorAll(".v12-city-map:not([data-city-bound])")) {
    area.dataset.cityBound = "";
    const viewport = area.querySelector(".v12-city-viewport");
    let regional = viewport.querySelector(".city-region");
    if (!regional) continue;
    const panel = area.closest("[data-review-panel]");
    const world = panel.querySelector("[data-city-world]");
    const status = area.querySelector(".v12-city-status");
    const plus = area.querySelector('[data-city-zoom="in"]');
    const minus = area.querySelector('[data-city-zoom="out"]');
    const reset = area.querySelector('[data-city-zoom="reset"]');
    const scales = [0, 1 / wideFactor, .5, 1, 1.4, 1.9, 2.5];
    const home = scales.indexOf(1);
    let level = home, extent = 1, drawnZoom = 1;
    const redraw = () => {
      if (level) positionCityLabels(area, drawnZoom);
    };
    new ResizeObserver(redraw).observe(area);
    async function show(next) {
      level = next;
      const zoom = scales[next];
      const whole = !zoom;
      plus.disabled = level === scales.length - 1;
      minus.disabled = whole;
      reset.disabled = level === home;
      world.setAttribute("aria-pressed", String(whole));
      world.querySelector("span").textContent = whole ? "К городу" : "Весь мир";
      viewport.classList.toggle("whole", whole);
      status.hidden = true;
      if (whole) {
        const image = viewport.querySelector(".city-overview image");
        if (!image.hasAttribute("href")) image.setAttribute("href", worldAsset);
        return;
      }
      // Local packets stop at the original edges. Only an explicit zoom-out
      // needs wider polygons; keep the current region visible while loading.
      if (zoom < 1 && extent === 1) {
        status.hidden = false;
        try {
          const [geo, cities] = await Promise.all([
            json("editorial/globe/geographic.json"), json("editorial/globe/countries.json"),
          ]);
          if (!area.isConnected || next !== level || extent !== 1) return;
          const city = cities.find(c => c.id === panel.dataset.reviewPanel);
          regional.outerHTML = cityMap(city, geo, wideFactor);
          regional = viewport.querySelector(".city-region");
          extent = wideFactor;
        } catch {
          if (next === level && area.isConnected) show(0);
          return;
        }
        status.hidden = true;
      }
      const w = 720 / (zoom * extent), height = 390 / (zoom * extent);
      regional.setAttribute("viewBox", `${(720 - w) / 2} ${(390 - height) / 2} ${w} ${height}`);
      drawnZoom = zoom;
      redraw();
    }
    plus.onclick = () => show(level + 1);
    minus.onclick = () => show(level - 1);
    reset.onclick = () => show(home);
    world.onclick = () => show(level ? 0 : home);
    redraw();
  }
}
