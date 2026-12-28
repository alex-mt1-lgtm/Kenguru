import { escape as h, resource, json } from "./data-service.js";

// Marks count attempts, but a postcard takes one success in each direction.
const directions = [
  ["countryToCapital", "Столица по стране"],
  ["capitalToCountry", "Страна по столице"],
  ["countryToFlag", "Флаг по стране"],
  ["flagToCountry", "Страна по флагу"],
];
const marked = (mail, id, key) => mail.marks?.[id + ":" + key] > 0;
const successes = (mail, id) => directions.filter(([key]) => marked(mail, id, key)).length;
const flag = c => `<img loading="lazy" src="${h(resource(c.flag.asset))}" alt="">`;
const seal = c => `<span class="ink-seal" aria-label="Геоштемпель"><b>${h(c.iso2.toUpperCase())}</b></span>`;
const count = n => `${n} из ${directions.length}`;

function progress(mail, id) {
  return `<span class="card-marks" aria-hidden="true">${directions.map(([key]) =>
    `<i class="${marked(mail, id, key) ? "marked" : ""}"></i>`).join("")}</span>`;
}

export function reward(mail, c, mode) {
  const id = c.id;
  const earned = mail.earned.includes(id);
  const stamp = mode === "findCountry" && mail.stamps.includes(id);
  if (!stamp && !earned && !successes(mail, id)) return "";
  const text = stamp ? "Геоштемпель в альбоме" : earned ? "Открытка в альбоме" : "Собрано для открытки · " + count(successes(mail, id));
  return `<a class="earned-note" href="#/play/album/${h(id)}">${stamp ? seal(c) : flag(c)}<span>${text}${!earned && !stamp ? progress(mail, id) : ""}</span><b aria-hidden="true">→</b></a>`;
}

export function recentCards(mail, all) {
  const ids = [...new Set([...mail.earned, ...mail.stamps])].filter(id => all.has(id)).slice(-5);
  if (!ids.length) return "";
  return `<div class="recent-post">${ids.map(id => `<a href="#/play/album/${id}" aria-label="Открыть в альбоме — ${h(all.get(id).nameRu)}">${flag(all.get(id))}</a>`).join("")}</div>`;
}

export async function albumView(mail, all, focus) {
  const ids = [...all.keys()].filter(id => mail.earned.includes(id) || mail.stamps.includes(id) || successes(mail, id));
  if (!ids.length) return "";
  const byName = (a,b) => all.get(a).nameRu.localeCompare(all.get(b).nameRu, "ru");
  ids.sort(byName);
  const [flags, capitals] = await Promise.all(["flag-stories", "capital-stories"].map(file =>
    json(`editorial/${file}.json`).catch(() => ({}))));
  const cards = ids.map(id => {
    const c = all.get(id);
    const earned = mail.earned.includes(id);
    const stamped = mail.stamps.includes(id);
    const flagInfo = flags[id]?.text;
    const desc = earned ? "Открытка" : "Собрано " + count(successes(mail, id));
    return `<details class="post-piece" data-collected="${earned}" data-stamped="${stamped}" data-card="${h(id)}" ${id === focus ? "open" : ""}>
      <summary>
        <span class="postal-strip">${flag(c)}${stamped ? seal(c) : ""}</span>
        <strong>${h(c.nameRu)}</strong>
        <span>${h(c.capitals.map(x=>x.nameRu).join(" / "))}</span>
        <span class="post-status">${desc}${stamped ? " · Геоштемпель" : ""}</span>
        ${earned ? "" : progress(mail, id)}
      </summary>
      <div class="post-reverse">
        ${!earned ? '<ul>'+directions.map(([key, title]) => `<li>${marked(mail, id, key) ? "✓" : "○"} ${title}</li>`).join("")+'</ul>' : ""}
        ${c.flagScopeRu ? `<p>${h(c.flagScopeRu)}</p>` : ""}
        ${flagInfo ? `<p>${h(flagInfo)}</p>` : ""}
        ${capitals[id] ? `<p>${h(capitals[id])}</p>` : ""}
        <a class="textlink" href="#/atlas/globe/${id}">Показать в атласе →</a>
      </div>
    </details>`;
  }).join("");
  const partial = ids.filter(id => !mail.earned.includes(id)).length;
  const filters = [["all","Все",ids.length], ["cards","Открытки",mail.earned.length],
    ["stamps","Геоштемпели",mail.stamps.length], ["partial","В процессе",partial]];
  return `<div class="album-overview"><div class="filters" role="group" aria-label="Коллекция">${filters.map(([key,title,n]) =>
    `<button type="button" class="filter" data-post-filter="${key}" aria-pressed="${key === "all"}" ${n ? "" : "disabled"}>${title} · ${n}</button>`).join("")}</div>
    <a class="btn" href="#/play/mail">Вернуться в Почту</a></div>
    <div class="post-collection">${cards}</div>`;
}

export function bindAlbum(session) {
  const filters = session.querySelectorAll("[data-post-filter]");
  for (const filter of filters) filter.onclick = () => {
    const type = filter.dataset.postFilter;
    for (const button of filters) button.setAttribute("aria-pressed", String(button === filter));
    for (const card of session.querySelectorAll("[data-card]")) {
      const {collected, stamped} = card.dataset;
      card.hidden = type === "cards" ? collected !== "true" : type === "stamps" ? stamped !== "true" : type === "partial" && collected === "true";
    }
  };
  if (session.id) session.querySelector(".post-piece[open]")?.scrollIntoView({block:"center"});
}
