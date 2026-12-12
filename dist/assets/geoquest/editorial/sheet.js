import { escape as h, resource } from "./data-service.js";
export const symbols = {
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  fit: "M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6",
  expand:
    "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 8 3 3m13 5 5-5M8 16l-5 5m13-5 5 5",
  map: "m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15",
  light: "M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7m-8 0h8m-7 4h6m-5 3h4",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  back: "m13 5-7 7 7 7",
  check: "m4 12 5 5 11-11",
  flag: "M5 22V3c5-3 8 4 15 0v11c-8 4-10-3-15 0",
  book: "M3 4c4-1 6 0 9 2 3-2 5-3 9-2v15c-4-1-6 0-9 2-3-2-5-3-9-2zM12 6v15",
  pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z",
};
export const icon = (k) =>
  '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  symbols[k] +
  '"/></svg>';
let nextSheetId = 0;
class GeoSheet extends HTMLElement {
  haloId = "map-halo-" + (++nextSheetId);
  disconnectedCallback() {
    this.resize?.disconnect();
  }
  set material(v) {
    this.showHint = null;
    this.info = v;
    this.draw();
  }
  set hint(v) {
    this.showHint = v;
    this.mark();
  }
  draw() {
    delete this.dataset.ready;
    const { map: m, viewport } = this.info;
    const noun = m.illustration ? "рисунок" : "карту";
    const w = m.width,
      hg = m.height;
    this.scale = 1;
    this.center = [0.5, 0.5];
    this.bounds = viewport;
    this.resize?.disconnect();
    this.autoFrame = !!m.frame;
    this.innerHTML = `<figure class="sheet"><figcaption>${icon("map")}<span>${h(m.title)}</span><button type="button" class="sheet-action" data-tool="expand" aria-label="Открыть ${noun} на весь экран" title="На весь экран">${icon("expand")}</button></figcaption><div class="sheet-stage"><svg class="raster-stage" tabindex="0" role="img" aria-label="${h(m.title)}. Масштаб меняется кнопками плюс и минус." viewBox="0 0 ${w} ${hg}"><image width="${w}" height="${hg}"></image><g class="locator" aria-hidden="true"></g></svg><span class="sheet-error" aria-live="polite"></span><div class="sheet-tools"><button data-tool="minus" aria-label="Уменьшить ${noun}">${icon("minus")}</button><output>100%</output><button data-tool="plus" aria-label="Увеличить ${noun}">${icon("plus")}</button><button data-tool="fit" aria-label="Показать ${noun} целиком" title="Показать целиком">${icon("fit")}</button></div></div></figure>`;
    if (m.legend && this.closest(".map-panel")) {
      this.querySelector(".sheet-stage").insertAdjacentHTML("beforeend",
        `<div class="map-legend"><span>Условные обозначения</span><svg viewBox="${m.legend}" role="img" aria-label="Шкала высот и глубин в метрах"><image href="${h(resource(m.asset))}" width="${w}" height="${hg}"></image></svg><small>В метрах</small></div>`);
    }
    if (this.closest(".map-panel")) {
      this.querySelector("figcaption").insertBefore(this.querySelector(".sheet-tools"), this.querySelector(".sheet-action"));
      this.style.setProperty("--map-ratio", w / hg);
    }
    this.svg = this.querySelector(".raster-stage");
    if (this.closest(".voyage-map")) {
      const caption = this.querySelector("figcaption");
      const tools = this.querySelector(".sheet-tools");
      caption.insertBefore(tools, this.querySelector(".sheet-action"));
      if (m.frame) {
        const [l,t,r,b] = m.frame;
        this.style.setProperty("--frame-ratio", Math.min(2.55, Math.max(1.1, (r-l)/(b-t))));
        tools.insertAdjacentHTML("beforeend",
          `<button data-tool="locate" aria-label="Вернуться к месту главы" title="Вернуться к месту главы">${icon("pin")}</button>`);
      }
    }
    const image = this.svg.querySelector("image");
    image.addEventListener("load", () => {
      this.dataset.ready = "true";
      this.dispatchEvent(new Event("map-ready", { bubbles: true }));
    });
    image.addEventListener("error", () => {
      this.dataset.ready = "false";
      this.querySelector(".sheet-error").innerHTML =
        'Не удалось загрузить изображение. <button data-tool="reload">Повторить</button>';
      this.dispatchEvent(new Event("map-ready", { bubbles: true }));
    });
    image.setAttribute("href", m.url || resource(m.asset));
    if (viewport) {
      const [l, t, r, b] = viewport;
      this.scale = Math.min(m.initialZoomLimit ?? 9, 1 / Math.max(r - l, b - t));
      this.center = [(l + r) / 2, (t + b) / 2];
    }
    this.update();
    this.mark();
    this.resize = new ResizeObserver(() => this.update());
    this.resize.observe(this.svg);
    this.onclick = async (e) => {
      const tool = e.target.closest("[data-tool]")?.dataset.tool;
      if (!tool) return;
      if (tool === "reload") {
        this.draw();
        return;
      }
      if (tool === "expand") {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
          return;
        }
        if (this.classList.contains("sheet-expanded")) {
          this.classList.remove("sheet-expanded");
          return;
        }
        try {
          await this.requestFullscreen();
        } catch {
          this.classList.add("sheet-expanded");
        }
        return;
      }
      this.change(tool);
    };
    this.onkeydown = (e) => {
      if (e.key === "Escape") {
        this.classList.remove("sheet-expanded");
        return;
      }
      if (e.target !== this.svg) return;
      const s = { "+": "plus", "=": "plus", "-": "minus", 0: "fit" }[e.key];
      if (s) {
        e.preventDefault();
        this.change(s);
      } else if (/^Arrow/.test(e.key)) {
        e.preventDefault();
        this.autoFrame = false;
        const step = 0.1 / this.scale;
        this.center[0] += { ArrowLeft: -step, ArrowRight: step }[e.key] || 0;
        this.center[1] += { ArrowUp: -step, ArrowDown: step }[e.key] || 0;
        this.update();
      }
    };
    this.svg.onpointerdown = (e) => {
      if (this.scale <= 1 || e.button !== 0) return;
      this.drag = [e.clientX, e.clientY, ...this.center];
      this.svg.setPointerCapture(e.pointerId);
    };
    this.svg.onpointermove = (e) => {
      if (!this.drag) return;
      this.autoFrame = false;
      const unit = this.svg.getScreenCTM()?.a;
      if (!unit) return;
      this.center = [
        this.drag[2] - (e.clientX - this.drag[0]) / unit / w,
        this.drag[3] - (e.clientY - this.drag[1]) / unit / hg,
      ];
      this.update();
    };
    this.svg.onlostpointercapture = () => {
      this.drag = null;
    };
    if (m.illustration) {
      this.svg.onclick = (event) => {
        if (this.scale !== 1) return;
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(this.svg.getScreenCTM().inverse());
        this.center = [point.x / w, point.y / hg];
        this.change("plus");
      };
    } else {
      this.svg.ondblclick = () => this.change(this.scale === 1 ? "plus" : "fit");
    }
  }
  change(tool) {
    this.autoFrame = tool === "locate";
    if (this.autoFrame) {
      this.update();
      return;
    }
    if (tool === "fit") {
      this.scale = 1;
      this.center = [0.5, 0.5];
    } else
      this.scale = Math.max(
        1,
        Math.min(12, this.scale * (tool === "plus" ? 1.5 : 1 / 1.5)),
      );
    this.update();
  }
  update() {
    const m = this.info.map;
    const rect = this.svg.getBoundingClientRect();
    const ratio = rect.width && rect.height ? rect.width / rect.height : m.width / m.height;
    // At 100% the entire sheet fits. Account for the actual visible
    // rectangle, including letterboxing, when clamping pan and zoom.
    const fullW = Math.max(1, ratio * m.height / m.width);
    const fullH = Math.max(1, m.width / (ratio * m.height));
    if (this.autoFrame) {
      const [l,t,r,b] = m.frame;
      this.center = [(l+r)/1200, (t+b)/800];
      this.scale = Math.max(1, Math.min(12, fullW*600/(r-l), fullH*400/(b-t)));
      // A narrow inset can have neighbouring pictures on either side.
      // Mask those instead of showing slivers of the adjoining panels.
      if (m.inset) {
        const padX = Math.max(0, 50 * (1 - (r-l)*this.scale/(600*fullW)));
        const padY = Math.max(0, 50 * (1 - (b-t)*this.scale/(400*fullH)));
        this.svg.style.clipPath = `inset(${padY}% ${padX}%)`;
      }
    } else if (m.inset) {
      this.svg.style.clipPath = "";
    }
    const width = fullW / this.scale;
    const height = fullH / this.scale;
    const clamp = (v, span) => span >= 1 ? .5 : Math.max(span/2, Math.min(1-span/2, v));
    // For a masked inset, clamp only when the user starts navigating.
    // Otherwise a wide or tall fullscreen viewport shifts the inset out of its mask.
    if (!(this.autoFrame && m.inset)) {
      this.center = [clamp(this.center[0], width), clamp(this.center[1], height)];
    }
    this.svg.setAttribute("viewBox", [
      (this.center[0]-width/2)*m.width, (this.center[1]-height/2)*m.height,
      width*m.width, height*m.height,
    ].join(" "));
    // Hold the pin at a constant on-screen size, even in fullscreen.
    const radius = this.info.locator ? 7 : Math.min(7, rect.width * .011);
    this.pointRadius = radius * width * m.width / (rect.width || m.width);
    this.svg.querySelector(".locator circle")?.setAttribute("r", this.pointRadius);
    this.classList.toggle("zoomed", this.scale > 1);
    this.querySelector("output").textContent =
      Math.round(100 * this.scale) + "%";
    this.querySelector("[data-tool=minus]").disabled = this.scale <= 1;
    this.querySelector("[data-tool=plus]").disabled = this.scale >= 12;
    this.svg.style.cursor = this.scale > 1 ? "grab" : m.illustration ? "zoom-in" : "default";
    this.svg.style.touchAction = this.scale > 1 ? "none" : "pan-y";
  }
  mark() {
    if (!this.svg) return;
    const { map: m } = this.info,
      v = this.info.locator ?? this.showHint,
      mark = this.svg.querySelector(".locator");
    mark.innerHTML = "";
    if (!v || v.mapId !== m.id) return;
    if (v.type === "route") {
      mark.innerHTML = `<path transform="scale(${m.width/600} ${m.height/400})" d="${h(v.path)}" vector-effect="non-scaling-stroke"/>`;
    } else if (v.type === "area") {
      const [l, t, r, b] = v.bounds;
      // Scope the gradient to this sheet. Several maps may share a page.
      const rx = (r-l)*m.width/2, ry = (b-t)*m.height/2;
      mark.innerHTML = `<ellipse cx="${(l+r)*m.width/2}" cy="${(t+b)*m.height/2}" rx="${rx}" ry="${ry}" fill="url(#${this.haloId})" vector-effect="non-scaling-stroke"/>
        <defs><radialGradient id="${this.haloId}"><stop stop-color="#ffcc54" stop-opacity=".48"/><stop offset="1" stop-color="#ffcc54" stop-opacity="0"/></radialGradient></defs>`;
    } else if (v.type === "point") {
      mark.innerHTML = `<circle cx="${v.x * m.width}" cy="${v.y * m.height}" r="${this.pointRadius}" vector-effect="non-scaling-stroke"/>`;
    }
  }
}
customElements.define("geo-sheet", GeoSheet);
