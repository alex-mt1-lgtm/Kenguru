import { escape as h } from "../data-service.js";

const books = {
  lotr: ["Дж. Р. Р. Толкин", "Проследи путь от Шира до Мордора"],
  narnia: ["Клайв С. Льюис", "Найди замок у Великой реки"],
  chasodei: ["Наталья Щерба", "Рассмотри Эфлару и Осталу"],
  ankh_morpork: ["Терри Пратчетт", "Отыщи мосты через Анк"],
  echo_city: ["Макс Фрай", "Найди Гребень Ехо над Хуроном"],
  echo_world: ["Макс Фрай", "Сравни материки и моря"],
  echo_kingdom: ["Макс Фрай", "Отыщи столицу королевства"],
};

function entry(map, showAuthor) {
  const [author, description] = books[map.id] ?? ["", map.description];
  const src = `editorial/book-${h(map.id)}.webp`;
  const bridge = map.id === 'ankh_morpork'
    ? `<g fill="none" stroke="#fff7da" stroke-width="3" transform="rotate(19 590 224)">
        <ellipse cx="590" cy="224" rx="16" ry="7"/><ellipse cx="590" cy="224" rx="16" ry="7" stroke="#13463d" stroke-width="1.5"/>
      </g>` : '';
  const caption = bridge
    ? `<g class="folio-cover-caption"><rect x="504" y="243" width="92" height="21" fill="#15544c" stroke="#fff7da" rx="3"/>
      <text x="550" y="258" text-anchor="middle" fill="#fff9ee" font-family="Spectral, Georgia, serif" font-size="13" font-weight="600">Водный мост</text></g>` : '';
  const chasodei = map.id === 'chasodei'
    ? `<g fill="#263b33" stroke="#f3e8bd" stroke-width="19" stroke-linejoin="round" paint-order="stroke" font-family="Spectral, Georgia, serif" font-size="91" font-weight="700" text-anchor="middle"><text x="522" y="424">Эфлара</text><text x="1065" y="303">Остала</text></g>` : '';
  // Zoom into each engraving while keeping the original map coordinates for labels.
  const sourceBox = bridge ? "472 155 218 130" : "118 142 1248 742";
  const box = bridge ? "495 160 180 107" : "215 167 1100 655";
  const [x, y, w, height] = sourceBox.split(" ");
  const cover = bridge || chasodei
    ? `<svg viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g${bridge ? ' class="folio-cover-bridge"' : ''}><image href="${src}" x="${x}" y="${y}" width="${w}" height="${height}" preserveAspectRatio="none"/>${bridge}${chasodei}</g>${caption}</svg>`
    : `<img alt="" src="${src}">`;
  return `<a class="folio-library-card" href="#/atlas/books/${encodeURIComponent(map.id)}">
    <div class="folio-library-cover">${cover}</div>
    ${showAuthor ? '<small>' + h(author) + '</small>' : ''}
    <h3>${h(bridge ? map.title.replace('-', '‑') : map.title)}&nbsp;<span aria-hidden="true">→</span></h3><p>${h(description)}</p>
  </a>`;
}

export function bookShelf(all) {
  const main = all.filter(map => !map.id.startsWith("echo_"));
  const echo = ["echo_city", "echo_world", "echo_kingdom"].map(id => all.find(map => map.id === id)).filter(Boolean);
  return `<section class="folio-library-v12">
    <div class="folio-library-stories">${main.map(map => entry(map, true)).join("")}</div>
    <div class="folio-library-group"><h2>Мир Ехо</h2><small>Макс Фрай · ${echo.length} карты</small></div>
    <div class="folio-library-trio">${echo.map(map => entry(map, false)).join("")}</div>
  </section>`;
}

export function echoPlate(map) {
  if (!map.id.startsWith("echo_")) return null;
  return {
    ratio: map.width / map.height,
    personal: true,
    printedLabels: true,
    origin: map.title,
    artwork: `<img src="assets/${h(map.asset)}" width="${map.width}" height="${map.height}" alt="${h(map.title)}" draggable="false">`,
  };
}

// Fractions of the printed sheet, measured on the artwork. Numbering follows
// the two engraved keys on the left (places) and right (bridges).
const printed = {
  ankh_morpork: [
    ["1 · Бугор", .337, .253], ["2 · Озеро Морт", .456, .229],
    ["3 · Саторская площадь", .524, .289], ["4 · Незримый Университет", .529, .318],
    ["5 · Дворец Патриция", .590, .360], ["6 · Ипподром", .338, .437],
    ["7 · Остров Богов", .520, .495], ["8 · Гад-парк", .404, .648],
    ["9 · Тени", .546, .754], ["10 · Скотный рынок", .574, .830],
    ["11 · Деревянный мост", .520, .212], ["12 · Водный мост", .490, .251],
    ["13 · Мост Возможностей", .465, .315], ["14 · Плаксивый мост", .440, .392],
    ["15 · Новый мост", .474, .444], ["16 · Медный мост", .576, .434],
    ["17 · Бриджевый мост", .594, .485], ["18 · Мост Понс", .528, .541],
    ["19 · Мост Презрения", .460, .581], ["20 · Анкский мост", .498, .728],
    ["Места в городе", .115, .50], ["Мосты Анка", .888, .50],
  ],
  echo_city: [
    ["Дом Макса", .627, .196], ["Дом Мелифаро", .136, .447],
    ["Иафах", .271, .140], ["Площадь Побед Турига VII", .605, .470],
    ["Порт", .673, .740], ["Сумеречный рынок", .845, .791],
    ["Университет", .850, .385], ["Холоми", .441, .289], ["Хурон", .443, .410],
  ],
  echo_kingdom: [
    ["Великое Средиземное море", .832, .636, 2], ["Гажин", .502, .800],
    ["Ехо", .514, .727], ["Залив Гокки", .527, .840], ["Кеттари", .396, .606],
    ["Нумбана", .470, .395], ["Пустые земли", .153, .252],
  ],
  echo_world: [
    ["Арварох", .892, .700], ["Великое Средиземное море", .335, .526],
    ["Конхона", .145, .709], ["Нирухта", .381, .093],
    ["Соединённое Королевство", .187, .542], ["Ундук", .596, .790],
  ],
};

export function placePicker(map) {
  return `<folio-finder data-id="${h(map.id)}"></folio-finder>`;
}

class FolioFinder extends HTMLElement {
  connectedCallback() {
    const plate = this.closest(".book-plate");
    const names = [...plate.querySelectorAll(".folio-names text")];
    const places = printed[this.dataset.id] || [];
    const choices = names.length ? names.map(name => name.textContent) : places.map(([name]) => name);
    const prompt = "Найти на карте";
    this.innerHTML = `<select aria-label="${prompt}"><option value="">${prompt}</option>${choices
      .map((name, i) => [name, i]).sort(([a],[b]) => names.length ? a.localeCompare(b, "ru") : 0)
      .map(([name,i]) => `<option value="${i}">${h(name)}</option>`).join("")}</select>`;
    const select = this.firstChild;
    const fit = plate.querySelector('[data-zoom="fit"]');
    fit.addEventListener("click", () => { select.value = ""; });
    select.onchange = () => {
      if (!select.value) return fit.click();
      const index = Number(select.value);
      const scroll = plate.querySelector(".mapscroll");
      const image = plate.querySelector(".mapcanvas img");
      const zoomIn = plate.querySelector('[data-zoom="plus"]');
      const target = names.length ? names[index] : image;
      fit.click();
      const initial = target.getBoundingClientRect();
      // Keep long names visible on narrow screens. Zoom in the same steps as
      // the viewer to preserve its keyboard controls and fit-to-page state.
      const [,fx,fy,zoom = 3.2] = places[index] || ["",.5,.5];
      const desired = names.length ? Math.max(2, 29 / initial.height) : zoom;
      for (let n = 0; n < 6 && !zoomIn.disabled; n++) {
        const rect = target.getBoundingClientRect();
        if (rect.height >= initial.height * desired ||
           (names.length && rect.width * 1.5 > scroll.clientWidth * .95)) break;
        zoomIn.click();
      }
      select.value = String(index);
      const bounds = target.getBoundingClientRect();
      const frame = scroll.getBoundingClientRect();
      // In fullscreen the image has object-fit:contain; exclude letterboxing.
      const ratio = Number(plate.closest(".folio-page").style.getPropertyValue("--ratio"));
      const x = .5 + (fx-.5) * Math.min(1, ratio * bounds.height / bounds.width);
      const y = .5 + (fy-.5) * Math.min(1, bounds.width / (ratio * bounds.height));
      scroll.scrollBy({
        left: bounds.left + bounds.width*x - frame.left - scroll.clientWidth/2,
        top: bounds.top + bounds.height*y - frame.top - scroll.clientHeight/2,
        behavior: "instant",
      });
      if (names.length && plate.classList.contains("hide-names")) plate.querySelector("[data-names]").click();
    };
  }
}

customElements.define("folio-finder", FolioFinder);
