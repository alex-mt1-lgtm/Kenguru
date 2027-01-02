import { escape as h } from "./data-service.js";
import { storyCover } from "./fieldguide.js";
import { questArt } from "./quest-art.js";
import { icon } from "./sheet.js";
import { review } from "./study-log.js";
import { baikalOrder } from "./quest-baikal-state.js";

const plates = "editorial/baikal/";
const mapRoot = "assets/assets/quests/baikal/";
const route = "Байкал → Ангара → Енисей → Карское море";
const letters = ["А", "Б", "В"];

const questions = {
  b1_v3: {
    name: "Иркутск",
    caption: "Байкал и Иркутск",
    plate: "irkutsk",
    map: "lake",
    note: "Я отметила Иркутск красной точкой. Мысленно проведи через неё линию с севера на юг.",
    prompt: "Как эта линия разделит Байкал?",
    options: ["Западная часть будет больше", "Восточная часть будет больше", "Обе части будут примерно равны"],
    explanation: "Пунктиром показан меридиан Иркутска. Почти всё озеро лежит справа от него, то есть к востоку.",
    diary: "Бо́льшая часть Байкала лежит к востоку от Иркутска.",
  },
  b6_v3: {
    name: "Форма озера",
    caption: "Берега Байкала",
    plate: "shore",
    map: "lake",
    note: "Хочу зарисовать Байкал в дневнике. Проследи за линией берега от южного конца озера до северного.",
    prompt: "Какой контур у Байкала?",
    options: ["Узкий изогнутый контур", "Широкий вытянутый контур", "Широкий округлый контур"],
    order: [1, 0, 2],
    diary: "Байкал похож на узкий полумесяц. Он вытянут с юго-запада на северо-восток.",
  },
  b5_v2: {
    name: "Лёд у пристани",
    note: "Мне нужны два рисунка с одной точки. Проверь, совпадают ли ориентиры и указаны ли оба месяца.",
    prompt: "Какая пара подходит для сравнения льда в январе и апреле?",
    options: [
      "Первая пара · Разные берега, январь и апрель",
      "Третья пара · Один берег, без дат",
      "Вторая пара · Один берег, январь и апрель",
    ],
    order: [0, 2, 1],
    explanation: "На обоих рисунках пары Б видны одна и та же пристань, домик и склон. В январе лёд сплошной, а в апреле между льдинами видна вода. Наблюдай за льдом с берега.",
    diary: "Зайка рисовала с одного места. В апреле у этой пристани между льдинами уже видна вода.",
  },
  b3_v2: {
    name: "Запас воды",
    caption: "Вода в Байкале · Условная модель за неделю",
    plate: "balance",
    map: "lake",
    note: "Для простоты учтём только две реки. Будем считать воду одинаковыми порциями.",
    options: ["Уменьшился на две порции", "Увеличился на двенадцать порций", "Увеличился на две порции"],
    hint: "Из семи порций, которые принесла Селенга, вычти пять порций, которые унесла Ангара.",
    explanation: "В озеро поступило семь порций, а вытекло пять. В озере стало на две порции больше.",
    diary: "В нашем примере за неделю поступило 7 порций, ушло 5. В озере стало на 2 порции больше.",
  },
  b2_v2: {
    name: "Две реки",
    caption: "Байкал и реки Сибири",
    plate: "rivers",
    map: "rivers",
    note: "Как вода из Байкала попадает в море?",
    mapCue: "Стрелки показывают направление течения.",
    prompt: "Проследи путь воды",
    instruction: "Выбери две реки по порядку.",
    flowChain: {
      cards: [
        { id: "yenisei", label: "Енисей" },
        { id: "selenga", label: "Селенга" },
        { id: "angara", label: "Ангара" },
      ],
      correct: ["angara", "yenisei"],
    },
    diary: "Из Байкала вода течёт по Ангаре в Енисей. Кораблик остановила бы плотина в Иркутске.",
  },
  b4_v2: {
    name: "У моря",
    caption: "Енисей и Карское море",
    plate: "bay",
    map: "sea",
    note: "Плотина в Иркутске преградила бы путь кораблику. А вода течёт дальше. Проследи её путь от капли по стрелкам.",
    prompt: "В какой из трёх заливов впадает Енисей?",
    options: ["Залив В", "Залив А", "Залив Б"],
    order: [1, 2, 0],
    hint: "Найди русло Енисея и следуй вдоль него на север до Карского моря.",
    explanation: "Енисей впадает в Енисейский залив, отмеченный буквой В. Залив находится в Карском море.",
    diary: "Енисей впадает в Енисейский залив. Оттуда вода попадает в Карское море — часть Северного Ледовитого океана.",
  },
};

export function baikalStory(story, version) {
  return {
    ...story,
    intro: "Зайка сидит на льду Байкала. Что станет с водой, когда лёд растает? Может ли капля из озера добраться до Северного Ледовитого океана?",
    dialogue: "Давай проследим путь воды по карте! Бумажный кораблик поможет нам в пути.",
    questions: baikalOrder(story.questions, version).map(q => ({ ...q, ...questions[q.id] })),
  };
}

const mapAlt = {
  irkutsk: "Байкал и Иркутск, отмеченный красной точкой к северо-западу от южного края озера",
  meridian: "Карта Байкала с меридианом через Иркутск и стрелкой на восток",
  shore: "На карте Байкал узкий, вытянут с юго-запада на северо-восток",
  balance: "За неделю по Ангаре вышло пять порций воды, по Селенге пришло семь",
  rivers: "На карте Байкал, Селенга, Ангара и Енисей. Стрелки показывают течение воды.",
  bay: "Карское море и три залива. Стрелки показывают, куда течёт Енисей.",
  result: "Путь воды от Байкала по Ангаре и Енисею до Карского моря, через плотину в Иркутске",
  diary: "Путь воды от Байкала до Карского моря, мимо плотины в Иркутске и Дудинки",
};

const button = (action, label, { primary = false, arrow = false, cls = "" } = {}) =>
  `<button type="button" class="btn ${primary ? "primary" : ""} ${cls}" data-act="${action}">${label}${arrow ? icon("arrow") : ""}</button>`;
const back = (label, action) => action
  ? `<button type="button" class="baikal-link" data-act="${action}">${icon("back")}${label}</button>`
  : `<a class="baikal-link" href="#/quests">${icon("back")}${label}</a>`;
const ticket = label => `<div class="baikal-ticket"><img src="${plates}boat.svg" alt="">${label}</div>`;
const dot = label => `<span class="baikal-dot">${label}</span>`;
const note = (prose, cue, instruction) => `<div class="baikal-speech"><img src="${questArt("baikal").portrait}" alt="Зайка"><p>${h(prose)}${cue
  ? ` <span class="map-cue">${h(cue)}</span><strong class="short-instruction">${h(instruction)}</strong>`
  : ""}</p></div>`;
const page = (name, body) =>
  `<div class="shell baikal-page baikal-${name}">${body}<div class="session-error" aria-live="polite"></div></div>`;

function map(session, plate, raster, caption, frame) {
  const id = "baikal-" + plate;
  const content = {
    id, url: mapRoot + raster + ".webp", title: caption, width: 700, height: 500,
    overlay: session.baikalArt[plate], description: mapAlt[plate], bay: plate === "bay",
  };
  // Balance shares the corrected shoreline and longitude grid.
  if (plate === "balance") content.overlay = session.baikalArt.shore + content.overlay;
  session.maps.set(id, content);
  return `<div class="map-panel baikal-map">${session.sheet(id, frame)}</div>`;
}

export function mountBaikalArt(session, sheet, material) {
  const { map } = material;
  const install = () => {
    const svg = sheet.querySelector(".raster-stage");
    if (!svg || svg.querySelector(".baikal-overlay")) return;
    svg.setAttribute("aria-label", map.description);
    if (map.bay) svg.setAttribute("role", "group");
    svg.querySelector(".locator").insertAdjacentHTML("beforebegin",
      `<g class="baikal-overlay">${map.overlay}</g>`);
    // Set units separately so the five figures stay legible at phone widths.
    for (const label of svg.querySelectorAll('.baikal-overlay text[y="4"]')) {
      const parts = /^(\d+°)( в\. д\.)$/.exec(label.textContent);
      if (!parts) continue;
      label.setAttribute("class", "baikal-longitude");
      const unit = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
      unit.textContent = parts[2];
      label.replaceChildren(parts[1], unit);
    }
    setBaikalMarkers(session);
  };
  sheet.addEventListener("map-ready", install);
  install();
  if (map.bay) {
    const select = event => {
      const marker = event.target.closest("[data-baikal-pick]");
      if (!marker || session.answered || (event.type === "keydown" && ![" ", "Enter"].includes(event.key))) return;
      const choice = session.querySelector(`input[name="geo-answer"][value="${marker.dataset.baikalPick}"]`);
      if (choice && !choice.disabled) {
        event.preventDefault();
        choice.click();
      }
    };
    // Marker taps select answers. Let the map capture only drags that start elsewhere.
    sheet.addEventListener("pointerdown", event => {
      if (event.target.closest("[data-baikal-pick]")) event.stopPropagation();
    }, {capture: true});
    sheet.addEventListener("click", select);
    sheet.addEventListener("keydown", select);
  }
}

export function setBaikalMarkers(session) {
  const selected = session.local.answer ?? session.local.pick;
  for (const marker of session.querySelectorAll("[data-baikal-pick]")) {
    marker.setAttribute("aria-pressed", String(marker.dataset.baikalPick === selected));
    marker.setAttribute("aria-disabled", String(session.answered));
  }
}

const pairLabels = [
  ["Январь", "Домик и пристань слева"],
  ["Апрель", "Домик и берег справа"],
  ["Январь", "Домик и пристань слева, сплошной лёд"],
  ["Апрель", "Домик и та же пристань слева, между льдинами видна вода"],
  ["Без даты", "Домик и берег справа, сплошной лёд"],
  ["Без даты", "Домик и берег справа, видна вода"],
];

function icePair(pair) {
  const indexes = [pair * 2, pair * 2 + 1];
  return indexes.map(i => {
    const [month, alt] = pairLabels[i];
    return `<figure><img src="${plates}ice-${i + 1}.svg" alt="${alt}"><figcaption>${month}</figcaption></figure>`;
  }).join("");
}

function choiceMarkup(session, q, style = "") {
  const chosen = session.local.answer ?? session.local.pick;
  const checked = session.answered;
  return `<fieldset class="baikal-choices ${style}"><legend class="sr">Варианты ответа</legend>
    ${(q.order ?? q.options.map((_, i) => i)).map((id, i) => {
      const letter = letters[i];
      const selected = chosen === String(id);
      const result = checked && selected ? (session.local.correct ? " correct" : " incorrect") : "";
      const markup = style === "outline"
        ? `<img src="${plates}outline-${i + 1}.svg" alt="${h(q.options[id])}">${dot(letter)}`
        : style === "ice"
          ? `<span class="baikal-pair-name">${dot(letter)}${["Первая пара", "Вторая пара", "Третья пара"][i]}</span><div class="baikal-pair">${icePair(i)}</div>`
          : style === "bay" ? letter : `${dot(letter)}<span>${h(q.options[id])}</span>`;
      const label = style === "ice" ? `${letter}. ${["Первая пара", "Вторая пара", "Третья пара"][i]}` : `${letter}. ${q.options[id]}`;
      return `<label class="baikal-choice${result}"><input type="radio" name="geo-answer" value="${id}" aria-label="${h(label)}" ${selected ? "checked" : ""} ${checked ? "disabled" : ""}>${markup}
        ${session.local.correct && selected && !style ? icon("check") : ""}</label>`;
    }).join("")}
  </fieldset>`;
}

function flowMarkup(session, q) {
  const rivers = session.s.draft || [];
  const cardNames = new Map(q.flowChain.cards.map(card => [card.id, card.label]));
  return `<div class="baikal-flows">${q.flowChain.cards.map(card =>
      `<button type="button" class="btn" data-act="flow" data-value="${card.id}" ${rivers.length >= 2 || rivers.includes(card.id) || session.answered ? "disabled" : ""}>${card.label}</button>`).join("")}</div>
    <ol class="baikal-slots" aria-label="Порядок рек">
      ${["Байкал", ...[0, 1].map(i => cardNames.get(rivers[i]) ?? "")].map((name, index) =>
        `<li class="${name ? "filled" : ""}"><span>${index + 1}</span> ${name}</li>`).join("")}
    </ol>
    <div class="baikal-flow-status"><small aria-live="polite">Выбрано ${rivers.length} из 2 рек</small>
      ${rivers.length && !session.answered ? '<button type="button" class="baikal-link" data-act="undoflow">Убрать последнюю</button>' : ""}</div>`;
}

function actions(session, q) {
  if (session.answered) {
    const correct = session.local.correct;
    return `<div class="baikal-feedback feedback${correct ? "" : " bad"}" role="status" tabindex="-1">
      <strong>${correct ? "Верно!" : "Пока неверно"}</strong>${h(correct ? q.explanation : q.hint)}
    </div><div class="baikal-actions answer-actions">
      ${correct ? "<small>Записано в дневник</small>" : ""}
      ${correct ? button("next", session.s.step + 1 === session.story.questions.length ? "Открыть итог" : "Дальше", {primary: true, arrow: true})
        : button("again", "Попробовать ещё раз", {primary: true})}
    </div>`;
  }
  const hint = session.local.hint;
  return `<div class="baikal-actions answer-actions">
    <button type="button" class="baikal-link baikal-hint" data-act="hint" aria-expanded="${!!hint}" aria-controls="baikal-hint">${icon("light")}${hint ? "Скрыть подсказку" : "Подсказка"}</button>
    ${button("check", "Проверить ответ")}
  </div><p id="baikal-hint" class="hint-content" ${hint ? "" : "hidden"}>${h(q.hint)}</p>`;
}

function task(session, title) {
  const { step } = session.s;
  const q = session.story.questions[step];
  session.q = q;
  session.answered = session.local.answer != null;
  const isIce = q.id === "b5_v2";
  const style = { b6_v3: "outline", b4_v2: "bay" }[q.id] ?? "";
  const steps = `<ol class="baikal-steps" aria-label="Задание ${step + 1} из 6">${session.story.questions.map((_, i) =>
    `<li ${i === step ? 'aria-current="step"' : ""} class="${i < step ? "complete" : ""}" aria-label="Задание ${i + 1}${i < step ? " пройдено" : ""}">${i < step ? icon("check") : i + 1}</li>`).join("")}</ol>`;
  const bar = `<div class="baikal-bar baikal-task-bar">${back("Байкал", "baikal-cover")}<h1>${h(title)}</h1>${steps}
    <button type="button" class="baikal-link" data-act="baikal-diary">${icon("book")}Дневник Зайки</button></div>`;
  if (isIce) {
    return page("task", bar + `<section class="baikal-ice">
      <div class="baikal-ice-head">${note(q.note)}<h2>${h(q.prompt)}</h2></div>
      ${choiceMarkup(session, q, "ice")}${actions(session, q)}</section>`);
  }

  const key = q.id === "b1_v3" && session.local.correct ? "meridian" : q.plate;
  const frame = key === "bay" ? [0, 0, 1/1.36, 1/1.36] : null;
  const explanation = {
    outline: "Озёра показаны в разном масштабе. Север вверху.",
    bay: "Выбери букву на карте или под вопросом.",
  }[style];
  return page("task", bar + `<div class="baikal-desk">
    ${map(session, key, q.map, q.caption, frame)}
    <section class="baikal-question" data-question="${q.id}">
      ${note(q.note, q.mapCue, q.instruction)}<h2>${h(q.prompt)}</h2>
      ${q.instruction ? `<p>${q.instruction}</p>` : ""}
      ${q.flowChain ? flowMarkup(session, q) : choiceMarkup(session, q, style)}
      ${explanation ? `<p class="baikal-option-note">${explanation}</p>` : ""}
      ${actions(session, q)}
    </section></div>`);
}

function intro(session, title) {
  const begun = session.s.step >= 0;
  return page("intro", `<div class="baikal-bar">${back("Все приключения")}</div><div class="baikal-intro-grid">
    <img class="baikal-cover" src="${storyCover("baikal")}" width="762" height="508" alt="Зайка на льду Байкала">
    <section>${ticket("Байкал · 6 заданий")}<h1>${h(title)}</h1>
      <p>${h(session.story.intro)}</p>${note(session.story.dialogue)}
      ${button(begun ? "baikal-continue" : "begin", begun ? "Продолжить исследование" : "Начать исследование", {primary: true, arrow: true})}
    </section></div>`);
}

function finish(session) {
  const summary = document.createElement("template");
  summary.innerHTML = review(session, session.story.questions);
  const score = summary.content.querySelector(".first-score b")?.textContent;
  const mistakes = summary.content.querySelector("details.review")?.outerHTML ?? "";
  const routeStops = [["Байкал", "озеро"], ["Ангара", "река"], ["Енисей", "река"], ["Карское море", "Северный Ледовитый океан"]];
  return page("finish", `<div class="baikal-bar">${back("Все приключения")}
    ${score ? `<p class="baikal-score">Верно с первой попытки <b>${h(score)}</b></p>` : ""}</div>
    <div class="baikal-desk">${map(session, "result", "sea", route)}
      <section>${ticket("Байкал · Дневник Зайки")}<h1>От Байкала до океана</h1>
        <p><strong>Вода доберётся до океана!</strong> По Ангаре и Енисею она дойдёт до Енисейского залива Карского моря. Через плотину в Иркутске вода проходит, а для бумажного кораблика это преграда.</p>
        <ol class="baikal-route">${routeStops.map(([place, kind], i) =>
          `<li>${dot(i + 1)}<b>${place}</b><small>${kind}</small></li>`).join("")}</ol>
        <div class="baikal-result-actions"><a class="btn primary" href="#/quests">К приключениям ${icon("arrow")}</a>
        ${button("restart", "Пройти заново", {cls: "baikal-link"})}</div>
      </section>
    </div>
    <div class="baikal-diary-link"><h2>Дневник Зайки · 6 записей</h2>
      <button type="button" class="baikal-link" data-act="baikal-diary">Открыть дневник ${icon("arrow")}</button></div>
    ${mistakes}`);
}

function diary(session) {
  const total = session.story.questions.length;
  const count = Math.max(0, session.s.step) + (session.local.correct ? 1 : 0);
  const entries = session.story.questions.slice(0, count);
  const showRoute = count >= total;
  const tally = (label, n, joined = 0) => `<div><span>${label}</span>${Array.from({length: n}, (_, i) =>
    `<i aria-hidden="true" class="${i >= n - joined ? "extra" : ""}"></i>`).join("")}
    ${joined ? `<b>+${joined}</b>` : ""}</div>`;
  return page("diary", `<div class="baikal-bar">${back(showRoute && session.s.step === total ? "К итогам" : "К заданию", "baikal-close-diary")}
    <h1>Дневник Зайки</h1><p class="baikal-score">${count} ${count === 1 ? "запись" : count >= 2 && count <= 4 ? "записи" : "записей"} из ${total}</p></div>
    <div class="baikal-diary-grid${showRoute ? "" : " in-progress"}">
      ${showRoute ? `<section><h2>Путь воды</h2><p class="baikal-route-words">${route}</p>
        ${map(session, "diary", "sea", "От истока Ангары до моря")}</section>` : ""}
      <div class="baikal-entries">${entries.length ? entries.map((q, i) => `<section><h2>${dot(i + 1)}${h(q.name)}</h2><p>${h(q.diary)}</p>
          ${q.id === "b5_v2" ? `<div class="baikal-pair">${icePair(1)}</div>` : ""}
          ${q.id === "b3_v2" ? `<div class="baikal-tally" aria-label="Поступило семь порций, ушло пять">${tally("Поступило", 7, 2)}${tally("Ушло", 5)}</div>` : ""}
        </section>`).join("") : '<p>Здесь будут появляться записи после каждого решённого задания.</p>'}</div>
    </div>`);
}

export function renderBaikal(session) {
  const title = session.story.displayTitle.split(" · ")[1];
  document.title = `${session.baikalDiary ? "Дневник Зайки" : title} · Геоквест`;
  if (session.baikalDiary) return diary(session);
  if (session.baikalCover || session.s.step === -1) return intro(session, title);
  if (session.s.step >= session.story.questions.length) return finish(session);
  return task(session, title);
}
