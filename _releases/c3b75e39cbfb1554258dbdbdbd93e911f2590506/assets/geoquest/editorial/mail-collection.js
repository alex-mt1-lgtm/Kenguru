import { escape as h, resource, json } from "./data-service.js";

const directions = [
  ["countryToCapital", "Столица по стране"],
  ["capitalToCountry", "Страна по столице"],
  ["countryToFlag", "Флаг по стране"],
  ["flagToCountry", "Страна по флагу"],
];
export const featured = {
  jpn: {
    title: "Гора Фудзи",
    art: "fuji.webp",
    alt: "Фудзи над озером, красные ворота у воды и две лодки",
    stamp: "Штемпель с Фудзи",
    front: "Фудзи — самая высокая гора Японии. А что за красные ворота стоят у воды? В письме есть ответ.",
    letter: "Сегодня я увидела ворота, за которыми нет стены. Здесь их называют тории. Они отмечают вход на священную землю. С лодки казалось, что через них можно проплыть прямо к Фудзи!",
    back: "Вернись к рисунку и присмотрись к тории. Где стоят опоры ворот — на берегу или в воде?",
    locate: "Японские острова лежат в Тихом океане к востоку от Корейского полуострова.",
  },
  isl: {
    title: "Северное сияние",
    art: "aurora.svg",
    alt: "Зелёное сияние в ночном небе над заснеженными горами и церковью",
    stamp: "Штемпель с северным сиянием",
    front: "Длинной зимней ночью над Исландией можно заметить северное сияние. Откуда берётся его свет?",
    letter: "Ночью над горами загорелась зелёная лента. Так светится газ в верхних слоях атмосферы, когда туда попадают частицы из космоса. Чаще всего такое видно близ полярных областей.",
    back: "Найди на рисунке два источника света. Один возник высоко в небе, другой включил человек.",
    locate: "Исландия лежит на севере Атлантики, между Гренландией и Норвегией.",
  },
  egy: {
    title: "Пирамиды Гизы",
    art: "giza.webp",
    alt: "Пирамиды и пальмы за рекой с парусными лодками",
    stamp: "Штемпель с пирамидами",
    front: "На плато Гиза сохранились три большие пирамиды. За тысячи лет город подошёл к самому плато.",
    letter: "С западного берега Нила я добралась до плато. Самая высокая из трёх больших пирамид построена для фараона Хуфу. В русских книгах его часто называют Хеопсом.",
    back: "Сравни пирамиды на рисунке. Какая из них кажется выше? Подумай, как расстояние до наблюдателя меняет видимый размер.",
    locate: "Египет расположен на северо-востоке Африки. Суэцкий канал лежит между основной частью страны и Синайским полуостровом.",
  },
  ken: {
    title: "Саванна",
    art: "savanna.svg",
    alt: "Раскидистое дерево в саванне на закате",
    stamp: "Штемпель с саванной",
    front: "В кенийской саванне деревья растут среди открытых травянистых пространств. Что меняется с началом дождей?",
    letter: "У акации такая широкая крона, что под ней легко укрыться от солнца. Когда начинаются дожди, высохшая трава быстро зеленеет. Сезон дождей меняет всю картину саванны.",
    back: "Найди на открытке место, где в полдень было бы больше всего тени.",
    locate: "Кения находится в Восточной Африке. Через неё проходит экватор, а на юго-востоке страна выходит к Индийскому океану.",
  },
};
const marked = (mail, id, key) => mail.marks?.[id + ":" + key] > 0;
export const successes = (mail, id) => directions.filter(([key]) => marked(mail, id, key)).length;
const count = n => `${n} из ${directions.length}`;
const flag = c => `<img class="mail-small-flag" src="${h(resource(c.flag.asset))}" alt="">`;

function progress(mail, id) {
  return `<span class="card-marks" aria-hidden="true">${directions.map(([key]) =>
    `<i class="${marked(mail, id, key) ? "marked" : ""}"></i>`).join("")}</span>`;
}

export function postalSeal(c, earned) {
  const motifs = {
    jpn: '<circle cx="76" cy="45" r="9" fill="currentColor" stroke="none"/><path d="M30 71Q47 61 54 44L64 44Q74 62 92 71ZM43 61L53 56L51 63L59 53L61 58L65 54L73 58M34 76H87M41 81H79M49 86H71"/>',
    isl: '<path d="M28 69L45 49 54 56 64 43 91 69M39 43Q52 31 68 40T93 32M33 82h54M41 88h39"/>',
    egy: '<path d="M24 76L46 46 67 76ZM53 67L73 40 96 76H67M46 46L52 76M73 40L80 76M30 84H90"/>',
    ken: '<path d="M32 52Q43 39 50 45Q60 37 68 45Q84 41 91 55Q77 61 69 55Q52 63 32 52ZM60 56v27m0-17L48 53m12 18l14-15M33 84H89"/>',
  };
  return `<svg class="mail-v12-seal ${earned ? "earned" : ""}" role="img" aria-label="${h(featured[c.id]?.stamp || "Геоштемпель")}" viewBox="0 0 122 122" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">
    <circle cx="61" cy="61" r="58" stroke-width="2.2"/><circle cx="61" cy="61" r="55" stroke-dasharray="1 2.7"/><circle cx="61" cy="61" r="38"/><circle cx="61" cy="61" r="36" stroke-width=".65"/>
    <g text-anchor="middle" font-family="Roboto,sans-serif" fill="currentColor" stroke="none" font-size="10" font-weight="700" letter-spacing="1.3"><text x="61" y="18">ГЕОКВЕСТ</text><text x="61" y="110">${h(c.nameRu.length < 12 ? c.nameRu.toUpperCase() : c.iso2.toUpperCase())}</text></g>
    <circle cx="13" cy="61" r="2" fill="currentColor"/><circle cx="109" cy="61" r="2" fill="currentColor"/>
    ${motifs[c.id] || '<circle cx="61" cy="61" r="23"/><ellipse cx="61" cy="61" rx="11" ry="23"/><path d="M38 61H84M44 48H78M44 74H78"/>'}
  </svg>`;
}

export function reward(mail, c, mode) {
  const id = c.id;
  const earned = mail.earned.includes(id);
  const stamp = mode === "findCountry" && mail.stamps.includes(id);
  if (!stamp && !earned && !successes(mail, id)) return "";
  const text = stamp ? "Геоштемпель в альбоме" : earned ? "Открытка в альбоме" : "Собрано для открытки · " + count(successes(mail, id));
  return `<a class="earned-note" href="#/play/album/${h(id)}">${stamp ? postalSeal(c, true) : flag(c)}<span>${text}${!earned && !stamp ? progress(mail, id) : ""}</span><b aria-hidden="true">→</b></a>`;
}

export function recentCards(mail, all) {
  const ids = [...new Set([...mail.earned, ...mail.stamps])].filter(id => all.has(id)).slice(-5);
  if (!ids.length) return "";
  return `<div class="recent-post">${ids.map(id => `<a href="#/play/album/${id}" aria-label="Открыть в альбоме — ${h(all.get(id).nameRu)}">${flag(all.get(id))}</a>`).join("")}</div>`;
}

export function postalPicture(c) {
  const post = featured[c.id];
  return post ? `<img class="postal-picture" src="editorial/mix-mail-art/${post.art}" alt="${h(post.alt)}">` :
    `<div class="postal-flag-picture">${flag(c)}<strong>${h(c.nameRu)}</strong></div>`;
}

export function envelope(c) {
  return `<div class="postal-envelope">${postalPicture(c)}<div class="postal-flap" aria-hidden="true"><span>${h(c.iso2.toUpperCase())}</span></div></div>`;
}

const countryLink = c => "#/play/mail/" + h(c.id);
const titleOf = c => featured[c.id]?.title || c.nameRu;

export async function albumView(mail, all, focus) {
  if (focus && all.has(focus) && mail.earned.includes(focus)) {
    const c = all.get(focus);
    const post = featured[focus];
    const [flags, capitals] = await Promise.all(["flag-stories", "capital-stories"].map(file =>
      json(`editorial/${file}.json`).catch(() => ({}))));
    const stamped = mail.stamps.includes(focus);
    const front = post?.front || flags[focus]?.text || c.hintRu;
    const back = post?.letter || capitals[focus] || flags[focus]?.detail || c.hintRu;
    const after = post?.back || flags[focus]?.question || "";
    const stamp = post?.stamp || "Геоштемпель";
    const capitalName = c.capitals.map(city => city.nameRu).join(" / ");
    const seal = stamped ? postalSeal(c, true) : "";
    return `<div class="mail-detail" data-mail-detail>
      <div class="mail-split">
        <div class="postal-table">
          <div class="postal-card-front" data-post-face="front">${postalPicture(c)}${seal}</div>
          <div class="postal-card-back" data-post-face="back" hidden>
            <div><h3>Привет из путешествия!</h3>${focus === "jpn" ? '<h3 class="postal-greeting">Привет из Японии!</h3>' : ""}
            <p>${h(back)}</p><em>До встречи в пути!</em></div>
            <div class="postal-address"><div class="postal-frank">${flag(c)}${seal}</div>
              <p><span>Страна</span> ${h(c.nameRu)}</p><p><span>Столица</span> ${h(capitalName)}</p>
            </div>
          </div>
        </div>
        <div class="postal-copy">
          <p class="postal-eyebrow">${focus === "jpn" ? "Из Японии · " : ""}${mail.earned.length} ${mail.earned.length === 1 ? "открытка" : mail.earned.length > 1 && mail.earned.length < 5 ? "открытки" : "открыток"} в альбоме</p>
          <h2>${h(titleOf(c))}</h2>
          <p data-post-face="front">${h(front)}</p><p data-post-face="back" hidden>${h(after)}</p>
          <button class="btn" type="button" data-post-flip>↻ <span>Прочитать письмо</span></button>
          <div class="postal-detail-award">
            <h3>${h(stamp)}${stamped ? " получен" : ""}</h3>
            <a href="${stamped ? "#/journal" : countryLink(c)}">${stamped ? `Найти в журнале · ${h(c.nameRu)}` : "Найти страну на карте"} <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </div>
    </div>`;
  }
  const ids = [...new Set([...Object.keys(featured), ...mail.earned, ...mail.stamps, ...all.keys()].filter(id =>
    all.has(id) && (id in featured || mail.earned.includes(id) || mail.stamps.includes(id) || successes(mail, id))))];
  const cards = ids.map(id => {
    const c = all.get(id);
    const earned = mail.earned.includes(id);
    const stamped = mail.stamps.includes(id);
    const pending = successes(mail, id);
    return `<article class="postal-album-card" data-card="${h(id)}" data-collected="${earned}" data-stamped="${stamped}" data-partial="${pending > 0 && !earned}">
      <a href="${earned ? "#/play/album/" + h(id) : countryLink(c)}" aria-label="${h((earned ? "Открыть открытку — " : "За открыткой — ") + c.nameRu)}">
        ${earned ? `<div class="postal-card-front">${postalPicture(c)}${stamped ? postalSeal(c, true) : ""}</div>` : envelope(c)}
        <div class="postal-country">${flag(c)}${h(c.nameRu)}</div>
        <h3>${h(titleOf(c))}</h3>
        <div class="postal-card-link">
          <span>${earned ? "Рассмотреть" : pending ? `Собрано ${count(pending)}` : "За открыткой"}</span><span aria-hidden="true">→</span>
        </div>
      </a>
    </article>`;
  }).join("");
  const filters = [["all","Все",ids.length], ["cards","Открытки",mail.earned.length],
    ["stamps","Геоштемпели",mail.stamps.length], ["partial","В процессе",ids.filter(id => !mail.earned.includes(id) && successes(mail, id)).length]];
  return `<div class="postal-album">
    <div class="postal-album-line"><h2>${mail.earned.length ? "Коллекция открыток" : "Какую открытку получим первой?"}</h2><p>${mail.stamps.length ? `Геоштемпелей · ${mail.stamps.length}` : "Пока нет штемпелей"}</p></div>
    ${mail.earned.length || ids.length > Object.keys(featured).length ? `<div class="filters" role="group" aria-label="Коллекция">${filters.map(([key,title,n]) =>
      `<button type="button" class="filter" data-post-filter="${key}" aria-pressed="${key === "all"}" ${n ? "" : "disabled"}>${title} · ${n}</button>`).join("")}</div>` : ""}
    <div class="postal-album-grid">${cards}</div>
    <section class="postal-album-help"><h3>Как пополнить альбом</h3><p>Ответь на четыре вопроса о стране, чтобы открыть рисунок. Найди страну на карте, чтобы получить штемпель.</p></section>
  </div>`;
}

export function bindAlbum(session) {
  const filters = session.querySelectorAll("[data-post-filter]");
  for (const filter of filters) filter.onclick = () => {
    const type = filter.dataset.postFilter;
    for (const button of filters) button.setAttribute("aria-pressed", String(button === filter));
    for (const card of session.querySelectorAll("[data-card]")) {
      const {collected, stamped, partial} = card.dataset;
      card.hidden = type === "cards" ? collected !== "true" : type === "stamps" ? stamped !== "true" : type === "partial" && partial !== "true";
    }
  };
  const flip = session.querySelector("[data-post-flip]");
  if (flip) flip.onclick = () => {
    const back = session.querySelector(".postal-card-back").hidden;
    for (const face of session.querySelectorAll("[data-post-face]")) {
      face.hidden = face.dataset.postFace !== (back ? "back" : "front");
    }
    flip.querySelector("span").textContent = back ? "К рисунку" : "Прочитать письмо";
  };
}
