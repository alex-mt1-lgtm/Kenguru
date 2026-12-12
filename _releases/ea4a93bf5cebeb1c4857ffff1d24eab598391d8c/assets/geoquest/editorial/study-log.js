import { geoStore as localStorage } from "./storage.js";
import {escape as h} from "./data-service.js";

const prefix = "geoquest.study.";
const key = (mode, id) => prefix + mode + "." + id;

function read(name) {
  try {
    return JSON.parse(localStorage.getItem(name));
  } catch {
    return null;
  }
}

// The game owns progress. Keep a separate record of first attempts for the review.
export function recordStudy(session, firstTry, restart = false) {
  const {mode, id, s, pack, story} = session;
  const quest = mode === "quest";
  const position = quest ? s.step : s.index;
  if (position < 0) return;
  const name = key(mode, id);
  const total = quest ? story.questions.length : s.order.length;
  const previous = restart ? null : read(name);
  const attempts = previous?.attempts || {};
  if (firstTry !== undefined && session.q) attempts[session.q.id] ??= firstTry;
  try {
    localStorage.setItem(name, JSON.stringify({
      title: quest ? story.displayTitle : pack.title,
      position, total, attempts, time: Date.now(),
      checked: quest && !restart && session.local?.answer != null ?
        {id: story.questions[position]?.id, answer: session.local.answer,
          correct: session.local.correct, pick: session.local.pick} : null,
    }));
  } catch {
    // Reading and answering still work when the extra journal is unavailable.
  }
}

export function continueStudy() {
  const active = [];
  try {
    for (const name of localStorage.keys()) {
      if (!name.startsWith(prefix)) continue;
      const [mode, id] = name.slice(prefix.length).split(".");
      const log = read(name);
      if (!log || log.position >= log.total || !["challenge", "quest"].includes(mode)) continue;
      active.push({ ...log, mode, id });
    }
  } catch {
    return "";
  }
  if (!active.length) return "";
  const links = active.sort((a, b) => b.time - a.time).map(item =>
    `<a class="resume-item" href="#/play/${item.mode}/${encodeURIComponent(item.id)}">
      <strong>${h(item.title)}</strong><span>Задание ${Number(item.position)+1} из ${Number(item.total)}</span></a>`);
  return '<section class="section study-resume"><h2>Продолжить занятие</h2>' +
    links[0] + (links.length > 1 ? '<details><summary>Другие начатые занятия</summary>' +
    links.slice(1).join("") + '</details>' : "") + '</section>';
}

export function review(session, questions) {
  const attempts = read(key(session.mode, session.id))?.attempts || {};
  const wrong = questions.filter(q => attempts[q.id] === false);
  const count = questions.filter(q => attempts[q.id] === true).length;
  if (!count && !wrong.length) return "";
  const result = count + wrong.length === questions.length
    ? `<p class="first-score">С первой попытки <b>${count} из ${questions.length}</b></p>` : "";
  if (!wrong.length) return result;
  return result + '<details class="review"><summary>Разобрать ошибки (' + wrong.length +
    ')</summary>' + wrong.map(q => {
      const answer = q.flowChain ? q.flowChain.correct.map(id =>
        q.flowChain.cards.find(card => card.id === id).label).join(" → ")
        : q.options[q.correct] ?? q.options.find(o => o.id === q.answerId)?.text;
      return '<div><h3>' + h(q.prompt) + '</h3><b>' + h(answer) +
        '</b><p>' + h(q.explanation) + '</p></div>';
    }).join("") + '</details>';
}

export function restoreCheck(session) {
  const log = read(key("quest", session.id));
  const step = session.s.step;
  const q = session.story.questions[step];
  if (q && log?.position === step && log.checked?.id === q.id) {
    const {pick, answer, correct} = log.checked;
    Object.assign(session.local, {pick, answer, correct});
  }
}
