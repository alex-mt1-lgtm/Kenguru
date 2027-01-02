import { geoStore as localStorage } from "../storage.js";
import { layouts } from "./layouts.js";
import { escape as h, resource } from "../data-service.js";

const entries = Object.values;
const letters = "АБВГ";
const pref = "geoquest.map-answers.v1";
export function isMapQuestion(q) {
  return !!(q?.material?.mapId && layouts[q.id]);
}
export function mapMode() {
  try {
    return localStorage.getItem(pref) === "memory" ? "memory" : "map";
  } catch {
    return "map";
  }
}
export function useLayout(q) {
  const scene = layouts[q.id];
  if (!scene) return q;
  const options = q.options.map((o, i) => ({
    ...o,
    text: scene.names?.[i] || o.text,
  }));
  return {
    ...q,
    options,
    prompt: scene.prompt || q.prompt,
    hint: scene.hint || q.hint,
    explanation: scene.explanation || q.explanation,
  };
}
function leader(label, x, y) {
  const dx = x - label.x,
    dy = y - label.y;
  const f =
    1 / Math.max(1, (Math.abs(dx) * 2) / label.w, (Math.abs(dy) * 2) / label.h);
  return `M${x} ${y}L${Math.round(label.x + dx * f)} ${Math.round(label.y + dy * f)}`;
}
const references = (scene) =>
  scene.refs
    .map((r) => {
      const [x, y] = r.pts[0];
      return `<g class="terrain-reference">
        <path d="${leader(r, x, y)}" stroke="#6d3042" stroke-width="1.8"/>
        <circle cx="${x}" cy="${y}" r="6.7" stroke="white" stroke-width="2.6" fill="#872f4b"/>
        <text x="${r.x}" y="${r.y + 5.6}" stroke-linejoin="round" font-size="16" stroke="#fffef2"
          stroke-width="4.5" paint-order="stroke" fill="#4c2030">${h(r.lines[0])}</text></g>`;
    })
    .join("");
function background(s) {
  const grid = s.polar
    ? Array.from(
        { length: 12 },
        (_, i) =>
          `<path d="M560 280V-440" transform="rotate(${30 * i} 560 280)" stroke="#205667" opacity=".66" stroke-width="1.2" stroke-dasharray="5 3.5" vector-effect="non-scaling-stroke"/>`,
      ).join("") + '<circle class="terrain-pole" cx="560" cy="280" fill="#12424e" stroke="#fffdf2" stroke-width="1.5" r="7"/>'
    : s.frame === "norilsk"
      ? ""
      : `<g transform="translate(1071 48)" fill="#193f3b"><circle r="30" fill="#fffef5" fill-opacity=".93"/><text y="-11" font-size="13">С</text><path d="M0 -7L-9 17 0 12 9 17Z"/><path d="M0 -7L0 12 9 17Z" fill="#749489"/></g>`;
  const eq = s.equator
    ? `<g class="terrain-equator" transform="translate(0 ${s.equator})">
        <path d="M0 0H1120" stroke="#fffef2" stroke-width="3" opacity=".8"/>
        <path d="M0 0H1120" stroke="#66382c" stroke-width="1.6" stroke-dasharray="6 4"/>
        <text x="${s.arrows?560:54}" y="-9" font-size="15" paint-order="stroke" stroke-linejoin="round" stroke="#fffef2" stroke-width="4" fill="#60312d">Экватор</text>
      </g>`
    : "";
  const line = s.line
    ? `<path d="${s.line}" stroke="#146290" stroke-width="4" fill="none" stroke-linejoin="round"/>${s.arrow ? '<path d="M0 -8L18 0 0 8Z" fill="#146290" transform="translate(993 395) rotate(-4.5)"/>' : ""}`
    : "";
  const scale = s.legend
    ? `<g transform="translate(20 483)"><rect width="260" height="63" fill="#fffef5" rx="8"/>${["#88bdab", "#cfdea8", "#ebdfa8", "#bc7d5c", "#9d715e", "#dfd7cc"].map((c, i) => `<rect x="${10 + 40 * i}" y="12" width="40" height="17" fill="${c}"/>`).join("")}<g fill="#183c3a" font-size="14"><text x="23" y="51">0 м</text><text x="123" y="51">1 000</text><text x="222" y="51">5 000 м</text></g></g>`
    : "";
  const river = s.refs
    .map((r) =>
      r.path
        ? `<path d="${r.path}" stroke="#156692" stroke-width="3.2" stroke-linejoin="round" fill="none"/>`
        : "",
    )
    .join("");
  return grid + eq + scale + river + line + references(s);
}
function pin(a, idx, chosen, answer, locked, arrow) {
  const good = locked && answer === a.id,
    bad = locked && chosen === a.id && !good;
  const action = locked
    ? ""
    : `role="button" tabindex="0" data-act="pin" data-value="${a.id}" aria-pressed="${chosen === a.id}"`;
  const txt = a.lines
    .map(
      (l, i) =>
        `<text x="11" y="${(i - (a.lines.length - 1) / 2) * 21 + 6}" font-size="18">${h(l)}</text>`,
    )
    .join("");
  return `<g class="terrain-tag${good ? " right" : bad ? " wrong" : ""}" ${action} aria-label="${h(a.lines.join(" "))}${good ? ", правильный ответ" : bad ? ", твой ответ" : ""}">
 <g class="terrain-pin">${a.pts.map(([x, y]) => `<path d="${leader(a, x, y)}" stroke="white" stroke-width="4"/><path d="${leader(a, x, y)}" stroke="#204941" stroke-width="1.8"/><circle cx="${x}" cy="${y}" r="6" stroke="white" stroke-width="2.2" fill="#154941"/><circle cx="${x}" cy="${y}" r="12" fill="#fff" fill-opacity="0"/>`).join("")}</g>
 <g transform="translate(${a.x} ${a.y})"><rect class="terrain-face" x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w}" height="${a.h}" rx="9" fill="#fffef7" stroke="#356456" stroke-width="1.5"/>
 <g fill="#163a39" class="terrain-type"><text x="${20 - a.w / 2}" y="5" font-size="${arrow ? 21 : 16}">${good ? "✓" : bad ? "×" : arrow || letters[idx]}</text>${txt}</g></g></g>`;
}
export function drawing(scene, items, chosen, answer, locked, memory, hint) {
  const show = !memory || locked;
  const overlay =
    hint && scene.focus
      ? `<circle cx="${scene.focus[0]}" cy="${scene.focus[1]}" r="16" fill="none" stroke="white" stroke-width="5"/><circle cx="${scene.focus[0]}" cy="${scene.focus[1]}" r="16" fill="none" stroke="#862844" stroke-width="2"/>`
      : "";
  const byId = entries(scene.pins);
  const water = byId
    .filter((a) => a.path)
    .map(
      (a) =>
        `<path class="terrain-stream" data-stream="${a.id}" d="${a.path}" stroke="${locked && a.id === answer ? "#00504a" : "#145f94"}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
    )
    .join("");
  const marks = show
    ? byId
        .map((a, i) =>
          pin(
            a,
            items.findIndex((o) => o.id === a.id),
            chosen,
            answer,
            locked,
            scene.arrows?.[i],
          ),
        )
        .join("")
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 ${scene.height}" font-family="Liberation Sans, Arial, sans-serif" font-weight="bold" text-anchor="middle" role="group" aria-label="Карта задания">${background(scene)}${water}${overlay}${marks}</svg>`;
}
export function terrainTask(session, q, items, chosen, correct, action, hint) {
  const scene = layouts[q.id],
    locked = session.answered,
    possible = !!entries(scene.pins).length;
  const memory = possible && (session.terrainMode ??= mapMode()) === "memory";
  const atlas = session.maps.get(q.material.mapId);
  const toggle = possible
    ? `<div class="terrain-mode" role="group" aria-label="Способ ответа">${["map", "memory"].map((key, i) => `<button type="button" data-act="map-mode" data-value="${key}" aria-pressed="${i === Number(memory)}" ${locked ? "disabled" : ""}>${i ? "По памяти" : "На карте"}</button>`).join("")}</div>`
    : "";
  const instructions = memory
    ? "Выбери ответ под картой. Подписи появятся после проверки."
    : !possible
      ? "Изучи карту и выбери ответ под ней."
      : scene.pair
        ? "У каждой пары две точки. Выбери подходящую пару на карте."
        : "Выбери ответ прямо на карте.";
  const expanded = !!session.local.hint && !locked;
  const mode = memory || !possible ? " below" : "";
  const choices = items
    .map(
      ({ id, text }, i) =>
        `<button class="terrain-option${locked && id === q.answerId ? " right" : locked && id === chosen ? " wrong" : ""}" data-act="pin" data-value="${id}" aria-pressed="${chosen === id}" ${locked ? "disabled" : ""}><b>${letters[i]}</b> ${h(text)}</button>`,
    )
    .join("");
  const material = drawing(
    scene,
    items,
    chosen,
    q.answerId,
    locked,
    memory,
    expanded,
  );
  const message = locked
    ? `<div role="status" class="feedback${correct ? "" : " bad"}"><strong>${correct ? "Верно!" : "Правильный ответ — " + h(items.find((o) => o.id === q.answerId).text) + "."}</strong> ${h(q.explanation)}</div>`
    : hint
      ? `<button class="hint-toggle" data-act="hint" aria-expanded="${expanded}">${expanded ? "Скрыть подсказку" : "Подсказка"}</button>${expanded ? `<p role="status">${h(hint)}</p>` : ""}`
      : "";
  return `<section class="terrain-task${scene.pair ? " paired" : ""}${mode}${locked ? " reviewed" : ""}" aria-label="Задание с картой">
 <div class="terrain-head"><div><h2>${h(q.prompt)}</h2><p>${locked ? "Сверь ответ с картой." : instructions}</p></div>${toggle}</div>
 <div class="terrain-scroll"><div class="terrain-frame" style="aspect-ratio:1120 / ${scene.height}">
 <img src="editorial/terrain/${scene.frame}.webp" alt="" width="1120" height="${scene.height}" decoding="sync" fetchpriority="high">${material}</div></div>
 <div class="terrain-options" role="group" aria-label="Варианты ответа">${choices}</div>
 <div class="answer-actions"><div class="terrain-note">${message}</div>${action}</div>
 <div class="terrain-credit"><a href="${h(resource(atlas.asset))}" target="_blank" rel="noopener">Исходная карта из атласа ↗</a><span>Рельеф · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a> · Natural Earth</span></div>
 </section>`;
}
export function terrainAction(session, op, b) {
  if (op !== "map-mode" && op !== "pin") return false;
  if (session.answered || !session.q || (session.mode !== "challenge" && !isMapQuestion(session.q))) return true;
  const value = b.dataset.value;
  if (op === "pin") {
    if (!session.q.options.some((o) => o.id === value)) return true;
    session.local.pick = value;
    session
      .querySelectorAll("[data-act=pin]")
      .forEach((p) =>
        p.setAttribute("aria-pressed", String(p.dataset.value === value)),
      );
    session
      .querySelectorAll("[data-stream]")
      .forEach((p) => p.classList.toggle("marked", p.dataset.stream === value));
    session.enable();
    return true;
  }
  if (session.terrainMode === value) return true;
  session.terrainMode = value;
  try {
    localStorage.setItem(pref, value);
  } catch {}
  delete session.local.pick;
  session.extraFocus = "[data-act=map-mode][aria-pressed=true]";
  return false;
}
