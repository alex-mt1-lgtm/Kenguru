import { expeditionTrails } from "./tracks.js";
import { lineworkPath, loadLinework, terrain } from "./basemap.js";
import { gridPath, height, measuredPath, path, progressAt, projection, width } from "./geometry.js";

const voyageCatalog = new Map();
const routeColors = ["#a84127", "#1f6670", "#765488", "#6d642b"];
const consecutive = new Set(["columbus", "marco_polo", "norge", "erik_vinland"]);
const markers = {
  ship: '<path d="M3 16h18l-4 4H7zM11.5 3v13M10 5l-5 8h5m3-8 5 8h-5"/>',
  kayak: '<path d="M2 15c5-3 15-3 20 0-4 4-16 4-20 0Zm7 5 7-15m-6 4 5 3m0-7 1-2m-8 19 1-2"/>',
  sled: '<path d="M3 18h15c3 0 4-2 4-3M5 8h12v6H5zM8 14v4m7-4v4m-6-10V5h5v3"/>',
  airship: '<path d="M2 11c0-3 4-5 10-5s10 2 10 5-4 5-10 5S2 14 2 11Zm7 5 1 3h5l1-3M2 11h20"/>',
  caravan: '<path d="M3 17h15l2-6 2-2-3-2-2 5-3-3-2 3-2-3-2 3H5l-2 5Zm4 0-1 4m10-4 1 4"/>',
  walk: '<circle cx="13" cy="5" r="2"/><path d="m8 21 3-6 1-5m-6 4 5-3 3 4 4 1m-5-1 3 6"/>',
};

const labels = {
  nansen: [["ШПИЦБЕРГЕН", 20, 77], ["ЗЕМЛЯ ФРАНЦА-ИОСИФА", 63, 80.4], ["КАРСКОЕ МОРЕ", 66, 76.5], ["СИБИРЬ", 107, 64.5]],
  cook: [["ТИХИЙ ОКЕАН", -130, -1], ["ИНДИЙСКИЙ ОКЕАН", 78, -8], ["АТЛАНТИКА", -34, 32], ["АВСТРАЛИЯ", 131, -24]],
  magellan_elcano: [["ТИХИЙ ОКЕАН", -154, -30], ["ИНДИЙСКИЙ ОКЕАН", 78, -11], ["ЮЖНАЯ АМЕРИКА", -60, -12], ["АФРИКА", 17, 5]],
  marco_polo: [["АЗИЯ", 86, 52], ["ИНДИЙСКИЙ ОКЕАН", 79, 12], ["АРАВИЙСКОЕ МОРЕ", 60, 15], ["ТАКЛА-МАКАН", 87, 34]],
  amundsen_scott: [["ШЕЛЬФОВЫЙ ЛЕДНИК РОССА", -179, -80.5], ["АНТАРКТИДА", 128, -82.1], ["МОРЕ РОССА", 175, -74]],
  bering_chirikov: [["КАМЧАТКА", 161, 59], ["АЛЯСКА", -146, 64], ["ТИХИЙ ОКЕАН", -172, 40], ["БЕРИНГОВО МОРЕ", -174, 58.7]],
  humboldt_bonpland: [["АТЛАНТИЧЕСКИЙ ОКЕАН", -43, 21], ["ЮЖНАЯ АМЕРИКА", -64, -8], ["КАРИБСКОЕ МОРЕ", -72, 18], ["АНДЫ", -77, -8]],
  zheng_he: [["ИНДИЙСКИЙ ОКЕАН", 76, -3], ["АРАВИЙСКОЕ МОРЕ", 66, 10.5], ["ИНДИЯ", 78.5, 21], ["КИТАЙ", 113, 33]],
  columbus: [["АТЛАНТИЧЕСКИЙ ОКЕАН", -44, 41], ["КАРИБСКОЕ МОРЕ", -76, 12], ["ИСПАНИЯ", -3, 41], ["АФРИКА", -9, 23]],
  norge: [["СЕВЕРНЫЙ ЛЕДОВИТЫЙ ОКЕАН", 95, 73], ["ШПИЦБЕРГЕН", 28, 76], ["АЛЯСКА", -150, 65], ["ЕВРОПА", 0, 49]],
  erik_vinland: [["ГРЕНЛАНДИЯ", -40, 69], ["ИСЛАНДИЯ", -18, 67], ["ЛАБРАДОР", -66, 55], ["СЕВЕРНАЯ АТЛАНТИКА", -39, 53]],
};

const esc = (value) => String(value ?? "").replace(
  /[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
);

const chapterUrl = (voyage, chapter, mode = "") =>
  `#/voyage/${encodeURIComponent(voyage)}/${encodeURIComponent(chapter)}${mode ? "/" + mode : ""}`;

function stopsFor(routes) {
  return routes.flatMap(([, points], route) =>
    points.flatMap((point, index) => point.chapters ? [{ ...point, route, index }] : []),
  );
}

function chapterOptions(voyage) {
  const options = (cards) => cards.map((chapter) =>
    `<option value="${esc(chapter.id)}">${esc(chapter.title)}</option>`,
  ).join("");
  const main = voyage.mainCardIds.map((id) => voyage.cards.find((chapter) => chapter.id === id));
  const extra = voyage.cards.filter((chapter) => chapter.kind === "extra");
  return `<optgroup label="Основные главы">${options(main)}</optgroup><optgroup label="Дополнительные истории">${options(extra)}</optgroup>`;
}

const icon = (content) => `<svg viewBox="0 0 24 24" aria-hidden="true">${content}</svg>`;
const left = icon('<path d="m14 6-6 6 6 6"/>');
const right = icon('<path d="m10 6 6 6-6 6"/>');
const play = icon('<path d="m8 5 11 7-11 7z"/>');
const pause = icon('<path d="M9 6v12m6-12v12"/>');

export function trail(voyage, current, preview = false) {
  const design = expeditionTrails[voyage.id];
  if (!design) return "";
  voyageCatalog.set(voyage.id, voyage);
  return `<geo-expedition-trail ${preview ? "preview" : ""} data-voyage="${esc(voyage.id)}" data-current="${esc(current.id)}">
    <div class="trail-header">
      <span>${esc(design.region)}</span>
      <div class="trail-views" aria-label="Масштаб маршрута">
        <button type="button" data-view="overview" aria-pressed="true">Весь путь</button>
        <button type="button" data-view="detail" aria-pressed="false">Участок</button>
      </div>
    </div>
    <div class="trail-board">
      <svg class="trail-chart" viewBox="0 0 ${width} ${height}" role="group" aria-label="Карта маршрута экспедиции">
        <g class="trail-background"></g><g class="trail-grid"></g><g class="trail-linework"></g><g class="trail-outline"></g>
        <g class="trail-route-base"></g><g class="trail-route-active"></g><g class="trail-points"></g>
        <g class="trail-vehicle" aria-hidden="true"></g>
      </svg>
    </div>
    <div class="trail-key">
      <ul aria-label="Линии маршрута">
        ${design.routes.map(([title], i) =>
          `<li style="--route-color:${routeColors[i]}">${esc(title)}</li>`,
        ).join("")}
      </ul>
      <span>Приблизительный маршрут · Natural Earth</span>
    </div>
    <div class="trail-chronicle">
      <div class="trail-chronicle-controls" aria-label="Ход путешествия">
        <button class="trail-navigation" type="button" data-step="-1" aria-label="Предыдущая глава">${left}</button>
        <ol class="trail-stops" aria-label="Главы маршрута">
          ${voyage.mainCardIds.map((id, index) => {
            const chapter = voyage.cards.find((card) => card.id === id);
            return `<li><button type="button" data-chapter="${esc(id)}" aria-label="Глава ${index + 1}. ${esc(chapter.title)}" title="${esc(chapter.title)}" aria-pressed="false">${index + 1}</button></li>`;
          }).join("")}
        </ol>
        <button class="trail-navigation" type="button" data-step="1" aria-label="Следующая глава">${right}</button>
        <button class="trail-navigation trail-play" type="button" data-play aria-label="Проиграть маршрут" aria-pressed="false" title="Проиграть маршрут">${play}</button>
      </div>
      <label class="trail-select"><span>Глава</span><select aria-label="Выбрать главу экспедиции">${chapterOptions(voyage)}</select></label>
    </div>
    <div class="trail-place" aria-live="polite"></div>
  </geo-expedition-trail>`;
}

function chartLabels(voyage, project) {
  return labels[voyage].map(([title, lon, lat]) => {
    const [x, y] = project.point([lon, lat]);
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${title}</text>`;
  }).join("");
}

// Keep the route stationary. Only shift a label if it touches a stop or another label.
function positionNames(outline,points) {
  const used = [...points.querySelectorAll('.trail-point')].map(pin=>{
    const {e:x,f:y}=pin.transform.baseVal.getItem(0).matrix;
    return {x:x-16,y:y-16,width:32,height:32};
  });
  const names=[...outline.querySelectorAll('text')].map(node=>[node,node.getBBox()]);
  for (const [node,b] of names) {
    const x=Math.max(4,Math.min(b.x,width-b.width-4));
    for (const dy of [0,-21,21,-42,42,-63,63,-84,84]) {
      const y=b.y+dy;
      if (y<4 || y+b.height>height-4 || used.some(r=>x<r.x+r.width+4 && x+b.width+4>r.x && y<r.y+r.height+4 && y+b.height+4>r.y)) continue;
      node.setAttribute("transform",`translate(${x-b.x},${dy})`);
      used.push({x,y,width:b.width,height:b.height});
      break;
    }
  }
}

function markersSvg(main, places, project, chosen) {
  return places
    .filter((place) => place === chosen || place.chapters.some((id) => main.includes(id)))
    .sort((a, b) => Number(a === chosen) - Number(b === chosen))
    .map((place) => {
      const i = main.findIndex((id) => place.chapters.includes(id));
      const id = place === chosen ? chosen.selectedChapter : (main[i] || place.chapters[0]);
      const [x, y] = project.point(place.coordinates);
      if (x < 18 || x > width - 18 || y < 18 || y > height - 18) return "";
      return `<g class="trail-point${place === chosen ? " trail-point-current" : ""}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" style="--route-color:${routeColors[place.route]}"
          tabindex="0" role="button" aria-label="${esc(place.name)}" aria-pressed="${place === chosen}" data-chapter="${esc(id)}">
        <circle class="trail-pin-hit" r="21"/><circle class="trail-pin" r="10"/>
        ${i >= 0 ? `<text y="4">${i + 1}</text>` : ""}
      </g>`;
    }).join("");
}

function trailPath(points, project) {
  return project.copies(points).map((shift) => path(points, shift)).join("");
}

function placeDetails(voyage, chapter, at, current, routeLabel) {
  const role = chapter.kind === "extra" ? chapter.locationTimeLabel.replace(/\*\*/g, "") : at.date;
  return `<div class="trail-place-top">
      <span><i style="--route-color:${routeColors[at.route]}"></i>${esc(routeLabel)}</span>
      <time>${esc(role)}</time>
    </div>
    <h3>${esc(at.name)}</h3><p>${esc(at.description)}</p>
    <div class="trail-links">
      <a href="${chapterUrl(voyage, chapter.id)}">Читать главу ${right}</a>
      ${chapter.id !== current ? `<a href="${chapterUrl(voyage, chapter.id, "map")}">Открыть главу на карте ${right}</a>` : ""}
    </div>`;
}

if (typeof customElements !== "undefined" && !customElements.get("geo-expedition-trail")) {
  customElements.define("geo-expedition-trail", class extends HTMLElement {
    connectedCallback() {
      this.voyage = voyageCatalog.get(this.dataset.voyage);
      if (!this.voyage) return;
      this.design = expeditionTrails[this.voyage.id];
      this.mapFrame = null;
      this.places = stopsFor(this.design.routes);
      this.chart = this.querySelector(".trail-chart");
      this.layers = Object.fromEntries(
        ["background", "grid", "linework", "outline", "route-base", "route-active", "points", "vehicle"].map(
          (name) => [name, this.querySelector(".trail-" + name)],
        ),
      );
      this.addEventListener("click", this.handleClick);
      this.addEventListener("change", this.handleChange);
      this.chart.addEventListener("keydown", this.handleKey);
      this.show(this.dataset.current);
      loadLinework().then((linework) => {
        if (!this.isConnected) return;
        this.linework = linework;
        this.drawLinework();
      }).catch(() => {
        // The terrain includes the coast even when the overlay is unavailable.
      });
    }

    disconnectedCallback() {
      this.removeEventListener("click", this.handleClick);
      this.removeEventListener("change", this.handleChange);
      this.chart?.removeEventListener("keydown", this.handleKey);
      cancelAnimationFrame(this.frame);
      clearTimeout(this.playTimer);
    }

    handleClick = (event) => {
      const button = event.target.closest("[data-chapter], [data-view], [data-step], [data-play]");
      if (!button || !this.contains(button)) return;
      if (button.hasAttribute("data-play")) {
        this.playing ? this.stopPlaying() : this.startPlaying();
        return;
      }
      this.stopPlaying();
      if (button.dataset.chapter) this.selectChapter(button.dataset.chapter);
      if (button.dataset.step) this.step(Number(button.dataset.step));
      if (button.dataset.view) {
        const detail = button.dataset.view === "detail";
        if (detail === Boolean(this.detail)) return;
        this.detail = detail;
        this.show(this.selectedChapter);
      }
    };

    handleKey = (event) => {
      const id = event.target.dataset.chapter;
      if (id && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        this.stopPlaying();
        this.selectChapter(id);
      }
    };

    handleChange = (event) => {
      if (event.target.matches(".trail-select select")) {
        this.stopPlaying();
        this.selectChapter(event.target.value);
      }
    };

    selectChapter(id) {
      if (this.playing) return this.show(id);
      if (this.hasAttribute("preview") || id === this.dataset.current) return this.syncChapter(id);
      location.hash = chapterUrl(this.voyage.id, id, "map");
    }

    syncChapter(id) {
      this.stopPlaying();
      const focusPin = this.chart.contains(document.activeElement);
      this.dataset.current = id;
      this.show(id, focusPin);
    }

    show(id, focusPin = false) {
      const at = this.places.find((place) => place.chapters.includes(id));
      if (!at) return;

      cancelAnimationFrame(this.frame);
      const previous = this.at;
      const hadFocus = previous && this.wasDetail;
      this.selectedChapter = id;
      this.at = at;
      at.selectedChapter = id;
      const chapter = this.voyage.cards.find((card) => card.id === id);
      const main = this.voyage.mainCardIds;
      const position = main.indexOf(id);
      this.wasDetail = this.detail;
      this.project = projection(this.design.view, this.detail && at.coordinates);
      this.measured = this.design.routes.map(([, points]) =>
        measuredPath(this.project.line(points.map((point) => point.coordinates || point))),
      );

      this.querySelector("select").value = id;
      this.querySelectorAll(".trail-stops button").forEach((button, i) => {
        button.setAttribute("aria-pressed", button.dataset.chapter === id);
        button.classList.toggle("trail-stop-visited", position > i);
      });
      this.querySelector('[data-step="-1"]').disabled = position === 0;
      this.querySelector('[data-step="1"]').disabled = position === main.length - 1;
      this.querySelectorAll(".trail-views button").forEach((button) => {
        button.setAttribute("aria-pressed", (button.dataset.view === "detail") === Boolean(this.detail));
      });

      const frame = this.detail ? at.coordinates.join(",") : "overview";
      if (frame !== this.mapFrame) {
        this.mapFrame = frame;
        this.drawBasemap();
      }
      this.layers["route-base"].innerHTML = this.measured.map(({ points }, i) =>
        `<path style="--route-color:${routeColors[i]}" d="${trailPath(points, this.project)}"/>`,
      ).join("");
      this.layers["route-active"].innerHTML = this.measured.map((_, i) =>
        `<path style="--route-color:${routeColors[i]}"/>`,
      ).join("");

      this.layers.points.innerHTML = markersSvg(main, this.places, this.project, at);
      if (!this.detail) positionNames(this.layers.outline,this.layers.points);
      if (focusPin) this.layers.points.querySelector("[aria-pressed='true']")?.focus({ preventScroll: true });

      this.querySelector(".trail-place").innerHTML = placeDetails(
        this.voyage.id, chapter, at, this.dataset.current, this.design.routes[at.route][0],
      );

      const type = at.vehicle || this.design.vehicle;
      this.layers.vehicle.innerHTML =
        `<circle class="trail-vehicle-shadow" r="19"/><circle class="trail-vehicle-badge" r="16"/><g transform="translate(-11 -11)">${markers[type]}</g>`;
      this.layers.vehicle.style.setProperty("--route-color", routeColors[at.route]);
      const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const distances = this.measured[at.route].distances;
      const end = distances[at.index];
      const canAnimate = !hadFocus && !this.detail;
      const from = !canAnimate ? end : previous?.route === at.route
        ? distances[previous.index]
        : distances[previous ? 0 : Math.max(0, at.index - 1)];
      if (from === end || reducedMotion) {
        this.drawProgress(end);
        return;
      }
      const start = performance.now();
      const animate = (time) => {
        const part = Math.min(1, (time - start) / 730);
        const eased = part * part * (3 - 2 * part);
        this.drawProgress(from + (end - from) * eased);
        if (part < 1) this.frame = requestAnimationFrame(animate);
      };
      this.drawProgress(from);
      this.frame = requestAnimationFrame(animate);
    }

    drawBasemap() {
      this.layers.background.innerHTML = terrain(this.project, this.detail);
      this.layers.grid.innerHTML = `<path d="${gridPath(this.project, this.design.view, this.detail)}"/>`;
      this.layers.outline.innerHTML = this.detail ? "" : chartLabels(this.voyage.id, this.project);
      this.drawLinework();
    }

    drawLinework() {
      if (!this.linework) return;
      const minSize = this.detail ? 0.05 : 0.19;
      const lines = [["coast", minSize], ["lakes", minSize]];
      if (this.detail || this.project.scale >= 8) lines.push(["rivers", 0.22]);
      this.layers.linework.innerHTML = lines.map(([name, threshold]) =>
        `<path class="trail-${name}" d="${lineworkPath(this.linework[name], this.project, threshold)}"/>`,
      ).join("");
    }

    drawProgress(distance) {
      const { route, index } = this.at;
      const current = this.measured[route];
      const { start, point } = progressAt(current, distance);
      const paths = this.layers["route-active"].children;
      for (let i = 0; i < paths.length; i++) {
        const prior = i < route && consecutive.has(this.voyage.id);
        const full = this.measured[i].points;
        const points = i === route ? [...full.slice(0, start + 1), point] : prior ? full : [];
        paths[i].setAttribute("d", points.length > 1 ? trailPath(points, this.project) : "");
      }
      const [x, y] = this.project.marker(point);
      const markerY = start === index && distance === current.distances[index] ? y - 24 : y - 19;
      this.layers.vehicle.setAttribute("transform", `translate(${x.toFixed(1)} ${Math.max(19, markerY).toFixed(1)})`);
    }

    step(direction) {
      const main = this.voyage.mainCardIds;
      const position = main.indexOf(this.selectedChapter);
      const next = position === -1 ? (direction > 0 ? 0 : main.length - 1) : position + direction;
      if (main[next]) this.selectChapter(main[next]);
    }

    startPlaying() {
      this.playing = true;
      const button = this.querySelector("[data-play]");
      button.setAttribute("aria-pressed", "true");
      button.setAttribute("aria-label", "Пауза");
      button.title = "Пауза";
      button.innerHTML = pause;
      if (this.detail) {
        this.detail = false;
        this.show(this.selectedChapter);
      }
      const main = this.voyage.mainCardIds;
      if (main.indexOf(this.selectedChapter) < 0 || this.selectedChapter === main.at(-1)) this.show(main[0]);
      const advance = () => {
        if (this.selectedChapter === main.at(-1)) {
          this.stopPlaying();
          return;
        }
        this.step(1);
        this.playTimer = setTimeout(advance, 1600);
      };
      this.playTimer = setTimeout(advance, 850);
    }

    stopPlaying() {
      clearTimeout(this.playTimer);
      if (!this.playing) return;
      this.playing = false;
      const button = this.querySelector("[data-play]");
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", "Проиграть маршрут");
      button.title = "Проиграть маршрут";
      button.innerHTML = play;
    }
  });
}
