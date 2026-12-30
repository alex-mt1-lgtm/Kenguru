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

const cityColors = ["#d0b28e", "#b4c6a4", "#d5c28e", "#acbfa6", "#deb699"];
const countryLabel = {
  hrv: ["Хорватия", 15.4, 44.4], bih: ["Босния и Герцеговина", 17.8, 44.6],
  srb: ["Сербия", 21.0, 43.9], kos: ["Косово", 21, 42.65], alb: ["Албания", 20, 41.3],
  mkd: ["Северная Македония", 21.7, 41.8], mne: ["Черногория", 19.3, 43.02],
};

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

function cityPanel(c, geo, active) {
  const name = c.capital;
  const balkan = c.id === "mne";
  const w = 720, height = 390;
  const latRadius = balkan ? 3.12 : 6.3;
  const lonRadius = latRadius * (w / height) / Math.max(.38, Math.cos(c.lat * Math.PI / 180));
  const centerLon = balkan ? 19.27 : c.lon;
  const centerLat = balkan ? 42.58 : c.lat;
  const view = {
    west: centerLon - lonRadius, east: centerLon + lonRadius,
    north: Math.min(90, centerLat + latRadius), south: Math.max(-90, centerLat - latRadius),
    w, height,
  };
  const px = lon => (lon - view.west) * w / (view.east - view.west);
  const py = lat => (view.north - lat) * height / (view.north - view.south);
  const [x, y] = project(c.lon, c.lat);
  const cityX = px(c.lon), cityY = py(c.lat);
  const bx = Math.max(65, cityX - 64), by = Math.min(height - 31, cityY + 63);
  const labelWidth = Math.min(200, Math.max(86, name.length * 8 + 14));
  const labels = balkan ? Object.entries(countryLabel).map(([id, [label, lon, lat]]) =>
    `<text x="${px(lon)}" y="${py(lat)}" class="${id === c.id ? "v12-city-target" : ""}">${h(label)}</text>`).join("") : "";
  const overlays = `<g class="v12-city-labels">${labels}${balkan ? `<text class="v12-city-water" x="${px(16)}" y="${py(42.45)}" transform="rotate(23 ${px(16)} ${py(42.45)})">Адриатическое море</text>` : ""}</g>
    <g class="v12-city-location"><path d="M${cityX} ${cityY}L${bx} ${by}" fill="none"/><circle cx="${cityX}" cy="${cityY}" r="5"/>
    <rect x="${bx - labelWidth / 2}" y="${by - 14}" width="${labelWidth}" height="31" rx="4"/><text x="${bx}" y="${by + 6}">${h(name)}</text></g>`;
  const regional = geo ? flatMap(geo, view, "city-region", `${name} и окрестности`,
    (id, i) => id === c.id ? "#d5a07c" : cityColors[i % cityColors.length], overlays) : "";
  const overview = `<svg class="city-overview" viewBox="0 0 ${worldWidth} ${worldHeight}" role="img" aria-label="Положение города на карте мира">
    <image decoding="async" width="${worldWidth}" height="${worldHeight}" ${regional ? "" : `href="${worldAsset}"`}/><circle cx="${x}" cy="${y}" r="20" class="v12-world-city-dot"/></svg>`;
  return `<article data-review-panel="${h(c.id)}" ${active ? "" : "hidden"}>
    <div class="v12-city-map">
      <div class="v12-city-viewport ${regional ? "" : "whole"}">${regional}${overview}</div>
      ${regional ? '<div class="v12-city-tools" role="group" aria-label="Масштаб карты"><button data-city-zoom="in" type="button" aria-label="Приблизить">+</button><button data-city-zoom="out" type="button" aria-label="Отдалить">−</button><button data-city-zoom="reset" type="button" aria-label="Исходный масштаб">⌂</button></div>' : ""}
    </div>
    <div class="v12-city-caption"><h3>${h(name)} · ${h(c.name)}</h3>${regional ? '<button type="button" data-city-world class="btn" aria-pressed="false">Весь мир</button>' : ""}</div>
    ${c.capitalNote ? `<p class="v12-small-note">${h(c.capitalNote)}</p>` : ""}<p>${h(c.story || c.fact)}</p>
    ${balkan ? '<p class="v12-small-note v12-border-note">╌╌╌　Независимость Косово признают не все страны.</p>' : ""}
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
        const [geo, capitals, places] = await Promise.all([
          region(id), json("editorial/capital-stories.json").catch(() => ({})),
          json("editorial/globe/countries.json").catch(() => []), painted,
        ]);
        if (!active()) return "";
        const country = all.get(id);
        const city = places.find(place => place.id === id);
        return city ? cityPanel({ ...city, story: capitals[id] }, geo, true) :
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
    : `<text x="104" y="37">Куба</text><text x="263" y="150">Южная Америка</text><text x="147" y="102" font-style="italic">Карибское море</text>
    <rect x="280" y="91" width="53" height="52" fill="none" stroke="#843724" stroke-width="1.8"/>`;
  return flatMap(geo, view, "v12-context-map", ireland ? "Ирландское море между Ирландией и Великобританией" : "Малые Антильские острова на востоке Карибского моря",
    code => code === "irl" ? "#9ac8a7" : "#f8efd6", `<g class="v12-city-labels">${context}</g>`, false);
}

export function bindV12Review(s) {
  for (const area of s.querySelectorAll(".v12-city-map:not([data-city-bound])")) {
    area.dataset.cityBound = "";
    const viewport = area.querySelector(".v12-city-viewport");
    const regional = viewport.querySelector(".city-region");
    if (!regional) continue;
    const w = regional.viewBox.baseVal.width, height = regional.viewBox.baseVal.height;
    let zoom = 1;
    area.querySelectorAll("[data-city-zoom]").forEach(control => {
      control.onclick = () => {
        const direction = control.dataset.cityZoom;
        zoom = direction === "reset" ? 1 : Math.max(1, Math.min(2.25, zoom * (direction === "in" ? 1.25 : 0.8)));
        const width = w / zoom, scaledHeight = height / zoom;
        regional.setAttribute("viewBox", `${(w - width) / 2} ${(height - scaledHeight) / 2} ${width} ${scaledHeight}`);
      };
    });
    const world = area.parentElement.querySelector("[data-city-world]");
    world.onclick = () => {
      const all = viewport.classList.toggle("whole");
      const image = viewport.querySelector(".city-overview image");
      if (all && image && !image.hasAttribute("href")) image.setAttribute("href", worldAsset);
      world.setAttribute("aria-pressed", String(all));
      world.textContent = all ? "Ближе" : "Весь мир";
      area.querySelector(".v12-city-tools").hidden = all;
    };
  }
}
