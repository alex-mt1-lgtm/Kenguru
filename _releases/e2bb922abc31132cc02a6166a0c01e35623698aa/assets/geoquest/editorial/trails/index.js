import { expeditionTrails } from "./tracks.js";
import { lineworkPath, loadLinework, terrain } from "./basemap.js";
import { gridPath, height, measuredPath, path, progressAt, projection, width } from "./geometry.js";

const voyageCatalog = new Map();
const routeColors = ["#a84127", "#1f6670", "#765488", "#6d642b"];
const framColors = ["#ad3516", "#153f88"];
const routeColor = (id, i) => (id === "nansen" ? framColors : routeColors)[i];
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
        <g class="trail-background"></g><g class="trail-grid"></g><g class="trail-linework"></g><g class="trail-inset" aria-hidden="true"></g><g class="trail-outline"></g>
        <g class="trail-route-base"></g><g class="trail-route-active"></g><g class="trail-points"></g>
        <g class="trail-vehicle" aria-hidden="true"></g>
      </svg>
    </div>
    <div class="trail-key">
      <ul aria-label="Линии маршрута">
        ${design.routes.map(([title], i) =>
          `<li style="--route-color:${routeColor(voyage.id,i)}">${voyage.id==="nansen" ? `<span>${esc(title)}</span><b>${i?"4–6":"1–3"}</b>` : esc(title)}</li>`,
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
            const branch = voyage.id==="nansen" ? ` style="--route-color:${framColors[index<3?0:1]}"` : "";
            return `<li${branch}><button type="button" data-chapter="${esc(id)}" aria-label="Глава ${index + 1}. ${esc(chapter.title)}" title="${esc(chapter.title)}" aria-pressed="false">${index + 1}</button></li>`;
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

// The projection never moves. Place numbered callouts in screen space, leaving
// the original coordinates visible at the end of each leader.
function crosses([ax,ay,bx,by], {x,y,w,h}) {
  if (Math.max(ax,bx)<x-w || Math.min(ax,bx)>x+w ||
      Math.max(ay,by)<y-h || Math.min(ay,by)>y+h) return false;
  const dx=bx-ax, dy=by-ay;
  return Math.abs((x-ax)*dy-(y-ay)*dx)<=w*Math.abs(dy)+h*Math.abs(dx);
}

function* offsets(step,count) {
  yield [0,0];
  for (let n=1;n<=count;n++) {
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      yield [Math.cos(a)*step*n,Math.sin(a)*step*n];
    }
  }
}

// At overview scale the winter camp and Cape Flora are only a few pixels
// apart. Reuse the same relief, coastline and live track in a scale inset.
// Neither the source coordinates nor the full route are displaced.
let nextChart = 0;
const arcticPins = [[515,227],[463,72],[402,98],[339,130]];
const arcticLabels = [
  [222,280,"Шпицберген"],[220,49,"5–6 · Земля\nФранца-Иосифа"],
  [534,290,"Карское\nморе"],[547,151,"Сибирь"]
];
function archipelago(chart) {
  const cx=220, cy=161, zoom=5;
  const x=384, y=214;
  const layers=["background","linework","route-base","route-active"];
  const content=layers.map(name=>`<use href="#${chart.dataset.layerId}-${name}"/>`).join("");
  chart.querySelector(".trail-inset").innerHTML=`
    <rect x="134" y="20" width="172" height="223" rx="5" fill="${framColors[1]}" stroke="${framColors[1]}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
    <svg x="136" y="81" width="168" height="160" overflow="hidden">
      <g transform="translate(${cx-136} ${cy-81}) scale(${zoom}) translate(${-x} ${-y})">${content}</g>
    </svg>`;
  return ([u,v])=>[cx+(u-x)*zoom,cy+(v-y)*zoom];
}

// Keep the chapter range above the dashes on the overview only. The inset
// reuses the unbroken course and shows the individual stops at full scale.
function insetMarker(scale) {
  return `<g aria-hidden="true" transform="translate(385 214) scale(${scale})">
    <rect x="-17" y="-11" width="34" height="22" rx="6" fill="${framColors[1]}" stroke="#fffdf2" stroke-width="2"/>
    <text y="4.5" fill="white" font-size="13" font-weight="700" text-anchor="middle">5–6</text>
  </g>`;
}

// Course arrows belong to the overview, outside the enlarged inset.
// Derive their bearings from the projected segments, keeping the chart
// coordinates and direction of the original tracks.
function framArrows(measured,scale,enlarge) {
  const positions=[[0,2,.4],[0,9,.48],[0,18,.55],[0,21,.58],[1,10,.46],[1,7,.5,true]];
  return positions.map(([route,index,t,inset])=>{
    const points=measured[route].points;
    const [x,y]=points[index], [u,v]=points[index+1];
    const bearing=Math.atan2(v-y,u-x)*180/Math.PI;
    const position=[x+t*(u-x),y+t*(v-y)];
    const [cx,cy]=inset ? enlarge(position) : position;
    return `<path transform="translate(${cx} ${cy}) rotate(${bearing}) scale(${scale})"
      d="M6 0L-5 -4.8 -3 0 -5 4.8Z" stroke-linejoin="round" paint-order="stroke"
      fill="${framColors[route]}" stroke="#fffcf1" stroke-width="2.2" pointer-events="none"/>`;
  }).join("");
}

function positionTrail(chart, voyage, places, project, measured, chosen, detail) {
  const main=voyage.mainCardIds;
  const arctic=voyage.id==="nansen"&&!detail;
  const pixels=chart.getBoundingClientRect().width || width;
  const span=arctic ? Math.min(width,Math.max(510,pixels*1.28)) : width;
  const left=(width-span)/2;
  chart.setAttribute("viewBox", `${left} 0 ${span} ${height}`);
  chart.style.aspectRatio=span+"/"+height;
  const unit=span/pixels, scale=Math.max(1,unit);
  const inside=({x,y,w,h})=>x-w>=left+4 && x+w<=left+span-4 && y-h>=4 && y+h<=height-4;
  const boxes=[];
  const touches=b=>boxes.some(r=>Math.abs(r.x-b.x)<r.w+b.w && Math.abs(r.y-b.y)<r.h+b.h);
  const segments=[];
  for (const {points} of measured)
    for (const shift of project.copies(points))
      for(let i=1;i<points.length;i++)
        segments.push([points[i-1][0]+shift,points[i-1][1],points[i][0]+shift,points[i][1]]);
  const onPath=b=>segments.some(s=>crosses(s,b));
  chart.querySelector(".trail-inset").replaceChildren();
  const enlarge=arctic && archipelago(chart);
  if(arctic) boxes.push({x:385,y:214,w:19*scale,h:13*scale});
  const visible=places.map(place=>{
    const i=main.findIndex(id=>place.chapters.includes(id));
    const point=project.point(place.coordinates);
    const inset=enlarge && Math.hypot(point[0]-384,point[1]-214)<16;
    const [x,y]=inset ? enlarge(point) : point;
    return {place,i,x,y};
  }).filter(p=>(p.i>=0 || p.place===chosen) && p.x>=left && p.x<=left+span && p.y>=0 && p.y<=height);
  const radius=12*scale;
  const pins=[],leaders=[];
  let active;
  for (const pin of visible) {
    const {place,i,x,y}=pin;
    const current=place===chosen;
    const id=current ? chosen.selectedChapter : (main[i] || place.chapters[0]);
    const color=routeColor(voyage.id,place.route);
    const near=visible.some(q=>q!==pin && Math.hypot(x-q.x,y-q.y)<radius*2.5);
    let best=null, score=Infinity;
    const preset=arctic && (arcticPins[i] || (i===4?[266,119]:i===5?[174,200]:null));
    for (const [dx,dy] of offsets(radius,9)) {
      const preferred=preset && dx===0 && dy===0;
      const [cx,cy]=preferred?preset:[x+dx,y+dy];
      const b={x:cx,y:cy,w:radius+2*scale,h:radius+2*scale};
      if (!inside(b) || touches(b)) continue;
      const length=Math.hypot(dx,dy);
      if (!preferred && near && length<radius*1.85) continue;
      const line=[x,y,cx,cy];
      const cost=length+(length && onPath(b)?radius*2:0)
        +(boxes.some(r=>crosses(line,r))?radius*8:0)
        +(visible.some(q=>q!==pin && Math.hypot(cx-q.x,cy-q.y)<radius*1.4)?radius*6:0);
      if (cost<score) {best=b;score=cost;}
      if (preferred||cost===0||length>score+radius) break;
    }
    if (!best) continue;
    boxes.push(best);
    const {x:cx,y:cy}=best;
    if(current) active=best;
    if (Math.hypot(cx-x,cy-y)>radius) {
      leaders.push(`<g class="trail-leader" stroke="${color}">
        <path d="M${x} ${y}L${cx} ${cy}" stroke="#fffdf2" stroke-width="3"/>
        <path d="M${x} ${y}L${cx} ${cy}" stroke-width="1.35"/>
        <circle cx="${x}" cy="${y}" r="${3*scale}" fill="${color}" stroke="#fffdf2"/></g>`);
      segments.push([x,y,cx,cy]);
    }
    pins.push(`<g class="trail-point${current?" trail-point-current":""}" transform="translate(${cx} ${cy}) scale(${scale})" style="--route-color:${color}"
        tabindex="0" role="button" aria-label="${i>=0?"Глава "+(i+1)+". ":""}${esc(place.name)}" aria-pressed="${current}" data-chapter="${esc(id)}">
      <circle class="trail-pin-hit" r="18"/><circle class="trail-pin" r="12"/>
      <text y="4.6">${i>=0?i+1:"•"}</text>
    </g>`);
  }
  chart.querySelector(".trail-points").innerHTML=(arctic?framArrows(measured,scale,enlarge)+insetMarker(scale):"")+leaders.join("")+pins.join("");
  const outline=chart.querySelector(".trail-outline");
  outline.replaceChildren();
  if (!detail) {
    const size=Math.max(14,11.6*unit);
    const names=labels[voyage.id].map(([title,lon,lat],i)=>{
      let [x,y]=project.point([lon,lat]);
      if(arctic) [x,y,title]=arcticLabels[i];
      else if (unit>1.3) {
        title=(title[0]+title.slice(1).toLowerCase())
          .replace(" америка"," Америка").replace(" росса"," Росса").replace(" атлантика"," Атлантика")
          .replace(" ледовитый"," Ледовитый");
        if (title.length>15) title=title.replace(/ ([^ ]+)$/, "\n$1");
      }
      const lines=title.split("\n");
      const html=lines.map((line,k)=>`<tspan x="0" y="${(k-(lines.length-1)*.5+.34)*size*1.1}">${esc(line)}</tspan>`).join("");
      outline.insertAdjacentHTML("beforeend",`<text style="font-size:${size}px">${html}</text>`);
      if(arctic && i===1) outline.lastElementChild.classList.add("trail-inset-title");
      return {node:outline.lastElementChild,x,y,i};
    });
    const dimensions=names.map(({node})=>node.getBBox());
    names.forEach(({node,x,y,i})=>{
      const b=dimensions[i];
      const w=b.width/2+4*scale,h=b.height/2+4*scale;
      let placed=false;
      // A label is optional if there is no room close to its geographic feature.
      for(const [dx,dy] of offsets(8*scale,arctic?8:4)) {
        const r={x:x+dx,y:y+dy,w,h};
        if(!inside(r)||touches(r)||onPath(r))continue;
        node.setAttribute("transform",`translate(${r.x} ${r.y})`);
        boxes.push(r);
        if (arctic && (i===0 || i===2)) {
          const [tx,ty]=[[327,248],[382,213],[435,264]][i];
          const fromX=r.x+Math.sign(tx-r.x)*(r.w-2*scale);
          const leader=`M${fromX} ${r.y}L${tx} ${ty}`;
          outline.insertAdjacentHTML("afterbegin",`<g class="trail-geography-link"><path d="${leader}" stroke="#fefef4" stroke-width="3"/>
            <path d="${leader}" stroke="#21494e"/><circle cx="${tx}" cy="${ty}" r="${2.4*scale}" fill="#21494e" stroke="#fefef4"/></g>`);
          segments.push([fromX,r.y,tx,ty]);
        }
        placed=true;
        break;
      }
      if(!placed)node.remove();
    });
  }
  // At rest the vessel occupies its own space next to the active number.
  // The first stop has its own leader beside the Kara Sea label. Only show
  // the ship in motion or on the enlarged section here.
  if(!active || (arctic && chosen.selectedChapter===main[0])) return {scale};
  let backup;
  // Keep the sled and kayak fully inside the inset for chapters 5 and 6.
  const chapter=main.indexOf(chosen.selectedChapter);
  const berth=arctic && (chapter===4 ? [266,180] : chapter===5 ? [174,139] : chapter===3 ? [339,69] : null);
  for(const [dx,dy] of offsets(12*scale,16)) {
    if(berth && !dx && !dy) {
      const r={x:berth[0],y:berth[1],w:18*scale,h:18*scale};
      if(inside(r)&&!touches(r)&&!onPath(r)) {backup=r; break;}
    }
    const r={x:active.x+dx,y:active.y+dy,w:18*scale,h:18*scale};
    if(!inside(r)||touches(r))continue;
    const link=[active.x,active.y,r.x,r.y];
    const free=!boxes.some(box=>box!==active && crosses(link,box));
    backup ||= r;
    if(!onPath(r) && free) {backup=r; break;}
    if (Math.hypot(dx,dy)>scale*48) break;
  }
  if (backup) {
    const line=`M${active.x} ${active.y}L${backup.x} ${backup.y}`;
    chart.querySelector(".trail-points").insertAdjacentHTML("afterbegin",
      `<g class="trail-leader trail-vehicle-link"><path d="${line}" stroke="#fffdf2" stroke-width="4"/>
        <path d="${line}" stroke="${routeColor(voyage.id,chosen.route)}" stroke-width="2"/></g>`);
  }
  return {...backup,scale};
}

function trailPath(points, project) {
  return project.copies(points).map((shift) => path(points, shift)).join("");
}

function placeDetails(voyage, chapter, at, current, routeLabel) {
  const role = chapter.kind === "extra" ? chapter.locationTimeLabel.replace(/\*\*/g, "") : at.date;
  return `<div class="trail-place-top">
      <span><i style="--route-color:${routeColor(voyage,at.route)}"></i>${esc(routeLabel)}</span>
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
      this.chart.dataset.layerId="trail-"+(++nextChart);
      for(const name of ["background","linework","route-base","route-active"]) {
        this.layers[name].id=this.chart.dataset.layerId+"-"+name;
      }
      this.addEventListener("click", this.handleClick);
      this.addEventListener("change", this.handleChange);
      this.chart.addEventListener("keydown", this.handleKey);
      this.show(this.dataset.current);
      this.layoutObserver=new ResizeObserver(()=>{
        if (this.isConnected && this.chart.clientWidth!==this.lastWidth) this.layout();
      });
      this.layoutObserver.observe(this.chart);
      document.fonts.ready.then(()=>{ if (this.isConnected) this.layout(); });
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
      this.layoutObserver?.disconnect();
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
      const fram=this.voyage.id==="nansen";
      // Keep the two tracks in separate paint layers. Each white casing
      // interrupts the lower line even in gaps between the upper dashes.
      const base=this.layers["route-base"], active=this.layers["route-active"];
      base.innerHTML = this.measured.map(({ points }, i) => {
        const line=trailPath(points, this.project);
        const color=routeColor(this.voyage.id,i);
        if (!fram) return `<path style="--route-color:${color}" d="${line}"/>`;
        return `<g class="fram-track" style="--route-color:${color}">
          <path class="fram-casing" d="${line}"/><path d="${line}"/><path class="fram-progress"/>
        </g>`;
      }).join("");
      active.innerHTML = fram ? "" : this.measured.map((_, i) =>
        `<path style="--route-color:${routeColors[i]}"/>`,
      ).join("");
      this.progressPaths=fram ? base.querySelectorAll(".fram-progress") : active.children;

      this.layout();
      if (focusPin) this.layers.points.querySelector("[aria-pressed='true']")?.focus({ preventScroll: true });

      this.querySelector(".trail-place").innerHTML = placeDetails(
        this.voyage.id, chapter, at, this.dataset.current, this.design.routes[at.route][0],
      );

      const type = at.vehicle || this.design.vehicle;
      this.layers.vehicle.innerHTML =
        `<circle class="trail-vehicle-shadow" r="19"/><circle class="trail-vehicle-badge" r="16"/><g transform="translate(-11 -11)">${markers[type]}</g>`;
      this.layers.vehicle.style.setProperty("--route-color", routeColor(this.voyage.id,at.route));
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

    layout() {
      this.lastWidth=this.chart.clientWidth;
      this.vehiclePosition=positionTrail(this.chart,this.voyage,this.places,this.project,this.measured,this.at,this.detail);
      this.drawProgress(this.measured[this.at.route].distances[this.at.index]);
    }

    drawBasemap() {
      this.layers.background.innerHTML = terrain(this.project, this.detail);
      this.layers.grid.innerHTML = `<path d="${gridPath(this.project, this.design.view, this.detail)}"/>`;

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
      const paths = this.progressPaths;
      for (let i = 0; i < paths.length; i++) {
        const prior = i < route && consecutive.has(this.voyage.id);
        const full = this.measured[i].points;
        const points = i === route ? [...full.slice(0, start + 1), point] : prior ? full : [];
        paths[i].setAttribute("d", points.length > 1 ? trailPath(points, this.project) : "");
      }
      const [x, y] = this.project.marker(point);
      const parked=distance===current.distances[index];
      const {x:cx,y:cy,scale}=this.vehiclePosition;
      const connection=this.layers.points.querySelector(".trail-vehicle-link");
      if(connection) connection.style.visibility=parked?"":"hidden";
      this.layers.vehicle.style.visibility=parked && cx==null ? "hidden" : "";
      this.layers.vehicle.setAttribute("transform",
        `translate(${parked?cx??x:x} ${parked?cy??y:y}) scale(${scale*.9})`);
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
