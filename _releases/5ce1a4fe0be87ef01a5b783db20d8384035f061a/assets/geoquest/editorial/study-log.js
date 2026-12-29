import { geoStore as localStorage } from "./storage.js";
import {escape as h} from "./data-service.js";

const prefix = "geoquest.study.";
const key = (mode, id) => prefix + mode + "." + id;

// One snapshot per controller. Repainting the same step does not create a
// revision. Even a restart on step zero must invalidate older controllers.
const pending = new Map();
const changed = "Занятие изменилось в другой вкладке. Открой последнюю сохранённую версию.";
function disk(name) {
  const value = localStorage.getItem(name);
  try { return JSON.parse(value); } catch { return null; }
}
const version = log => log?.revision ?? log?.time ?? null;

function read(name) {
  const saved = disk(name);
  const draft = pending.get(name);
  return draft && draft.base === version(saved) ? draft.log : saved;
}

export function bindStudy(session) {
  if (!["quest", "challenge"].includes(session.mode)) return;
  session.studyKey = key(session.mode, session.id);
  session.studyVersion = version(read(session.studyKey));
}

export function currentStudy(session) {
  return !session.studyKey || version(read(session.studyKey)) === session.studyVersion;
}

function warnBeforeLeaving(event) {
  event.preventDefault();
  event.returnValue = true;
}

function status() {
  let notice = document.getElementById("geo-save-warning");
  if (!pending.size) {
    notice?.remove();
    window.removeEventListener("beforeunload", warnBeforeLeaving);
    return;
  }
  if (notice) return;
  notice = document.createElement("div");
  notice.id = "geo-save-warning";
  notice.className = "shell notice";
  notice.setAttribute("role", "status");
  notice.innerHTML = 'Часть результатов пока хранится только в этой вкладке. Освободи место и повтори сохранение перед выходом. <button type="button" class="btn">Повторить сохранение</button>';
  notice.querySelector("button").onclick = retryStudy;
  document.getElementById("content").before(notice);
  window.addEventListener("beforeunload", warnBeforeLeaving);
}

function persist(name) {
  const draft = pending.get(name);
  if (version(disk(name)) !== draft.base) {
    pending.delete(name);
    status();
    return false;
  }
  try {
    localStorage.setItem(name, JSON.stringify(draft.log));
    pending.delete(name);
  } catch { /* Keep the whole attempt in memory until storage recovers. */ }
  status();
  return true;
}

export function retryStudy() {
  for (const name of pending.keys()) {
    if (!persist(name)) {
      const session = document.querySelector("geo-session");
      if (session?.studyKey === name) session.fail(new Error(changed));
    }
  }
}

export function clearStudyDrafts() {
  pending.clear();
  status();
}

// The game owns progress. Keep a separate record of first attempts for the review.
export function recordStudy(session, firstTry, restart = false) {
  const {mode, s, pack, story, studyKey: name} = session;
  const quest = mode === "quest";
  const position = quest ? s.step : s.index;
  if (position < 0) return;
  const previous = read(name);
  if (session.studyVersion !== version(previous) || (!restart && previous?.position > position))
    throw new Error(changed);
  const total = quest ? story.questions.length : s.order.length;
  const attempts = restart ? {} : {...previous?.attempts};
  const picks = restart ? {} : {...previous?.picks};
  if (firstTry !== undefined && session.q && !(session.q.id in attempts)) {
    attempts[session.q.id] = firstTry;
    if (!quest && s.answer != null) picks[session.q.id] = s.answer;
  }
  const checked = quest && !restart && session.local?.answer != null ?
    {id: story.questions[position]?.id, answer: session.local.answer,
      correct: session.local.correct, pick: session.local.pick} : null;
  if (!restart && previous?.position === position && previous.total === total &&
      JSON.stringify(attempts) === JSON.stringify(previous.attempts) &&
      JSON.stringify(checked) === JSON.stringify(previous.checked ?? null)) {
    if (pending.has(name) && !persist(name)) throw new Error(changed);
    return;
  }
  const log = {
    title: quest ? story.displayTitle : pack.title,
    position, total, attempts, picks, time: Date.now(), checked,
    revision: crypto.randomUUID?.() ?? Date.now() + "-" + Math.random().toString(36).slice(2),
  };
  const base = pending.has(name) ? pending.get(name).base : session.studyVersion;
  pending.set(name, {base, log});
  session.studyVersion = log.revision;
  if (!persist(name)) throw new Error(changed);
}

export function continueStudy() {
  const active = [];
  try {
    for (const name of new Set([...localStorage.keys(), ...pending.keys()])) {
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

export function studyStatus(mode,id,total) {
  try {
    const item = read(key(mode,id));
    if (item && item.total === total) {
      const done = item.position >= total;
      const count = Object.values(item.attempts || {}).filter(Boolean).length;
      return done ? "С первой попытки — " + count + " из " + total
        : "Продолжить · " + (item.position + 1) + " из " + total;
    }
  } catch { /* show the catalog without progress if the profile is unavailable */ }
  return "";
}


export function studyAttempt(mode, id) {
  try { return read(key(mode, id)); }
  catch { return null; }
}
