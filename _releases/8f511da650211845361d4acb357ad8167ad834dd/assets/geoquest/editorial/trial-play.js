import { escape as h } from "./data-service.js";
import { meter, trialHeader } from "./trial-catalog.js";
import { studyAttempt } from "./study-log.js";
import { shuffled, attemptSeed } from "./order.js";
import { drawing, mapMode } from "./terrain/index.js";
import { layouts } from "./terrain/layouts.js";

const station="continents_oceans_03";
const prompt=q=>q.id===station?"Какое море омывает берег Антарктиды у станции «Прогресс»?":h(q.prompt);
const option=(q,id)=>h(q.options.find(o=>o.id===id)?.text||"");
const label=(q,id)=>q.id===station ? option(q,id).replace(/^Море /,"море ") : option(q,id);
const title=s=>s.id==="russia_overview"?"Россия":h(s.pack.title);
const log=s=>studyAttempt("challenge",s.id) || {};
const action=(id,text,extra="")=>`<button class="gq-action" data-act="${id}" ${extra}>${text}</button>`;
const row=(id,text,current)=>`<button data-act="map-mode" data-value="${id}" aria-pressed="${current===id}">${text}</button>`;
const explained=(q,pick)=>{
  if (q.id!==station) return `<p>${h(q.explanation)}</p>`;
  const direction={a:"Море Росса ищи внизу карты, у края шельфового ледника Росса.",b:"Море Уэдделла лежит у Антарктического полуострова, вверху слева.",d:"Море Амундсена находится у берегов Западной Антарктиды, слева от моря Росса."};
  return `<p>«Прогресс» стоит на берегу залива Прюдс, который входит в море Содружества.</p>${direction[pick]?`<p>${direction[pick]}</p>`:""}`;
};

// Coordinates use the same polar projection as the source relief. The labels
// stay vector-sharp and move with the geography when the student zooms in.
function polar(q,chosen,locked,show,hint) {
  const labels = {a:[565,432,143],b:[414,114,146],c:[773,160,170],d:[386,380,156]};
  const tags = Object.values(layouts[q.id].pins).map(pin=>{
    const [cx,cy,w]=labels[pin.id], [x,y]=pin.pts[0], good=locked&&pin.id===q.answerId,
      bad=locked&&!good&&chosen===pin.id, selected=chosen===pin.id;
    const text=option(q,pin.id);
    const mark=good?"✓　":bad?"×　":"";
    const width=w+(mark?13:0);
    return `<g class="terrain-tag${good?" right":bad?" wrong":""}" ${locked?"":`data-act="pin" data-value="${pin.id}" role="button" tabindex="0" aria-pressed="${selected}"`} aria-label="${text}${good?", правильный ответ":bad?", твой ответ":""}">
      <path d="M${x} ${y}L${cx} ${cy}" stroke="#183e43" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="3" fill="#134942" stroke="white"/>
      <rect class="terrain-face" rx="6" x="${cx-width/2}" y="${cy-20}" width="${width}" height="40" fill="#fffef9" stroke="#345455"/>
      <circle class="trial-choice-dot" cx="${cx-width/2+12}" cy="${cy}" r="3.2" fill="#fff"/>
      <text class="terrain-type" x="${cx}" y="${cy+5.5}" font-size="15" fill="#164943">${mark}${text}</text></g>`;
  });
  return `<svg viewBox="245 65 640 436" role="group" aria-label="Побережье Антарктиды" text-anchor="middle" font-weight="600">
    ${show?tags.join(""):""}
    <circle class="station-dot" cx="686" cy="250" r="6" fill="#932743" stroke="white" stroke-width="2"/>
    ${hint?'<circle cx="686" cy="250" r="13" fill="none" stroke="#932743" stroke-width="2"/>':""}
    <text class="station-name" x="669" y="255" font-size="16" text-anchor="end" fill="#6b263a" paint-order="stroke" stroke="white" stroke-width="4">Станция «Прогресс»</text>
    ${locked?`<path d="M691 252l29 28h13M558 317L582 343M560 280v19h-47" stroke="#24505b" stroke-width="1.4" fill="none"/>
    <g font-size="14" font-weight="500" fill="#214649" paint-order="stroke" stroke="white" stroke-width="4">
      <text text-anchor="start" x="739" y="285">залив Прюдс</text>
      <text text-anchor="end" x="507" y="304">Южный полюс</text>
      <text text-anchor="start" x="590" y="346">шельфовый<tspan x="590" dy="15">ледник Росса</tspan></text>
    </g>`:""}</svg>`;
}
function mapFigure(s,q,items,chosen,memory,hint) {
  const scene=layouts[q.id], south=q.id===station;
  if (!scene) return `<div class="trial-data">${s.materials(q)}</div>`;
  const madagascar=scene.refs?.some(r=>r.lines[0]==="Мадагаскар");
  let view=madagascar?{...scene,refs:scene.refs.map(r=>({...r,x:957,w:146}))}:scene;
  // Approach the two capes from the Pacific; the strait has its own
  // callout to the east. All three anchors stay at the source coordinates.
  if (scene.frame==="pacific" && scene.pair) {
    const pins=Object.fromEntries(Object.entries(scene.pins).map(([id,pin])=>
      [id,pin.pts[0][0]===918 ? {...pin,x:716,y:501} : pin]));
    const refs=scene.refs.map(r=>r.lines[0]==="Пролив Дрейка"?{...r,x:1022}:r);
    view={...scene,pins,refs};
  }
  if (q.id==="rivers_lakes_10")
    view={...scene,pins:{...scene.pins,b:{...scene.pins.b,y:303}}};
  const svg=south?polar(q,chosen,s.answered,!memory||s.answered,hint):drawing(view,items,chosen,q.answerId,s.answered,memory,hint);
  const atlas=s.maps.get(q.material?.mapId);
  const caption=south?"Антарктида · Полярная проекция":atlas?.title || "Карта задания";
  return `<figure class="trial-map ${south?"polar":madagascar?"madagascar":""}" style="--ratio:${south?"640 / 436":"1120 / "+scene.height}">
    <div class="trial-port" tabindex="0" aria-label="Карта задания, масштаб можно изменить под картой"><div class="trial-layer" data-question="${h(q.id)}" data-order="${items.map(o=>h(o.id)).join(" ")}">
      <img src="editorial/terrain/${scene.frame}.webp" draggable="false" alt="${h(caption)}">${svg}</div></div>
    <figcaption class="gq-row"><details><summary><span>${h(caption)}</span><span class="trial-about">О карте</span></summary><small>
      ${atlas?`<a href="#/atlas/world/${atlas.id}">К атласу ↗</a> · `:""}<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Terrain Tiles</a> · Natural Earth</small></details>
      <div class="trial-zoom"><button data-scale="-1" aria-label="Уменьшить">−</button><output>100%</output><button data-scale="1" aria-label="Увеличить">+</button><button data-scale="0" aria-label="Показать карту целиком">⛶</button></div></figcaption>
    <div class="trial-fallback" hidden>Карта не загрузилась. Выбери ответ из списка.${atlas?` <a href="#/atlas/world/${atlas.id}">К атласу</a>`:""}</div>
  </figure>`;
}
const list=(items,chosen)=>`<div class="trial-list">${items.map((o,i)=>`<button data-act="pin" data-value="${h(o.id)}" aria-pressed="${chosen===o.id}"><b>${"АБВГДЕ"[i]}</b> ${h(o.text)}</button>`).join("")}</div>`;

function question(s,order,index,answer) {
  const q=s.q=s.bank.questions.find(item=>item.id===order[index]);
  const locked=s.answered=answer!=null;
  const chosen=answer??s.local.pick;
  const good=answer===q.answerId;
  const possible=!!Object.keys(layouts[q.id]?.pins||{}).length;
  const practice=!!s.practice;
  const hint=s.local.hint&&!locked;
  const memory=possible&&(practice?!hint:(s.terrainMode??=mapMode())==="memory");
  const mode=memory?"memory":"map";
  // In map mode the four Antarctic callouts form the same two rows as
  // the mobile controls. Hidden names still use the independent deck.
  const items=q.id===station && !memory
    ? [...q.options].sort((a,b)=>"bcda".indexOf(a.id)-"bcda".indexOf(b.id))
    : shuffled(q.options,attemptSeed(s.mode,s.id)+q.id+(practice?"repeat":""));
  const choices=list(items,chosen);
  const hidden=q.id===station?"Названия морей скрыты":"Варианты на карте скрыты";
  const toggle=possible?practice?`<div class="trial-memory">По памяти <span>${locked||hint?"Подписи открыты":hidden}</span></div>`:
    `<fieldset class="trial-toggle" aria-label="Способ ответа" ${locked?"disabled":""}>${row("map","На карте",mode)}${row("memory","По памяти",mode)}</fieldset>`:"";
  const help=layouts[q.id]?.pair?"У каждой пары две точки. Выбери подходящую пару.":q.id===station?"Выбери название моря на карте.":"Выбери подходящий ответ на карте.";
  const feedback=`<div class="trial-feedback" role="status"><strong class="${good?"":"miss"}">${good?"Верно!":"Ошибка · Твой ответ — "+label(q,answer)}</strong>
    <h3>${q.id===station?"Здесь "+label(q,q.answerId):option(q,q.answerId)}</h3>${explained(q,answer)}</div>`;
  const selection=`<div class="trial-pick"><strong>Твой ответ</strong><div data-chosen aria-live="polite" data-help="${help}">${chosen?picked(option(q,chosen)):help}</div></div>`;
  const footer=locked?`<small>${!good&&!practice?"Добавлено к повтору":""}</small>${action("next",index+1===order.length?(practice?"К разбору":"К результатам"):"Дальше　→")}`:
    `<button class="gq-link" data-act="hint" aria-expanded="${!!hint}">${practice&&possible?(hint?"Скрыть названия":"Показать на карте"):hint?"Скрыть подсказку":"Подсказка"}</button>${action("check","Проверить ответ","disabled")}`;
  return trialHeader(practice?"Работа над ошибками":title(s),meter(order.length,index,locked))+`<div class="trial-field ${q.id===station?"with-pole":""}">
    ${mapFigure(s,q,items,chosen,memory,hint)}
    <article class="trial-question">${toggle}<h2>${prompt(q)}</h2>
    ${locked?feedback:possible&&!memory?selection+`<div class="trial-mobile">${choices}</div>`:choices}
    ${hint?`<p class="trial-hint" role="status">${h(q.hint)}</p>`:practice&&memory&&!locked?"<small>Подсказка откроет названия на карте.</small>":""}
    <div class="trial-controls gq-row">${footer}</div></article></div>`;
}
function picked(text) {
  return `<div class="gq-row trial-current">${text}<button type="button" data-clear-pick>Изменить на карте</button></div>`;
}

function recap(s) {
  const {attempts={},picks={}}=log(s);
  const questions=s.s.order.map(id=>s.bank.questions.find(q=>q.id===id));
  const wrong=questions.filter(q=>attempts[q.id]===false), count=wrong.length;
  const complete=questions.every(q=>typeof attempts[q.id]==="boolean");
  const all=!count||s.local.all;
  const repeat=count===1?"одно задание":count<5?["","","два задания","три задания","четыре задания"][count]:count+" заданий";
  const active=s.local.open===undefined?wrong[0]?.id:s.local.open;
  const marker=(q,i)=>`<span class="trial-marker ${attempts[q.id]==null?"unknown":attempts[q.id]?"":"miss"}">${i+1}</span>`;
  const recapRow=(q,i)=>`<details name="trial-recap" ${active===q.id?"open":""} data-recap="${q.id}">
    <summary>${marker(q,i)}${prompt(q)}</summary><div>
    ${attempts[q.id]===false&&picks[q.id]?`<span class="miss">×　Твой ответ — ${label(q,picks[q.id])}</span>`:""}
    <b>✓　${option(q,q.answerId)}</b>${explained(q,picks[q.id])}
    ${layouts[q.id]?`<button type="button" class="gq-link" data-inspect="${q.id}">Посмотреть на карте　→</button>`:""}</div></details>`;
  return trialHeader(title(s),`<a class="gq-link" href="#/trials/topics/${s.id}">Выбрать тему　→</a>`)+`<div class="trial-summary">
    <section class="trial-first"><strong>${complete?"С первой попытки":"Викторина завершена"}</strong>
      <h2>${complete?(questions.length-count)+" из "+questions.length:"Разбор ответов"}</h2>
      <div class="trial-dots">${questions.map((q,i)=>`<button aria-label="Вопрос ${i+1}${attempts[q.id]===false?", с ошибкой":attempts[q.id]?", верно":""}" data-dot="${q.id}" aria-pressed="${active===q.id}">${marker(q,i)}</button>`).join("")}</div>
      <small>${count?"Крестиком отмечены ошибки. ":""}Выбери номер, чтобы разобрать вопрос.</small>
      ${count?`<p>${s.practiceScore || "Можно повторить "+repeat+"."} Первый результат сохранится.</p>${action("practice","Повторить "+repeat+"　→")}`:`<p>${complete?"Все ответы верны.": "Для части вопросов не сохранился первый ответ."}</p><a class="gq-action" href="#/trials/topics">Выбрать тему　→</a>`}
    </section>
    <section class="trial-review"><h2>Разбор викторины</h2>
      <div class="trial-toggle">${count?`<button data-filter="errors" aria-pressed="${!all}">С ошибками · ${count}</button>`:""}<button data-filter="all" aria-pressed="${all}">Все вопросы · ${questions.length}</button></div>
      ${questions.map((q,i)=>all||attempts[q.id]===false?recapRow(q,i):"").join("")}</section></div>
    <dialog class="trial-dialog"><form method="dialog"><button class="gq-link" aria-label="Закрыть">Закрыть　×</button></form><h2></h2><div data-model-map></div></dialog>`;
}
export function renderTrial(s) {
  const state=s.practice||s.s;
  const html=state.index===state.order.length?recap(s):question(s,state.order,state.index,state.answer);
  return `<div class="shell gq-screen trial-page">${html}<div class="session-error" aria-live="polite"></div></div>`;
}
// A repeat is deliberately independent of the first score and the saved pack.
export async function practiceAction(s,op) {
  if (op==="practice") {
    const {attempts={}}=log(s);
    const order=s.s.order.filter(id=>attempts[id]===false);
    if (!order.length) return true;
    s.practice={index:0,order,answer:null,right:0};
    s.local={};
  } else if (!s.practice) return false;
  else if (op==="hint") s.local.hint=!s.local.hint;
  else if (op==="check"&&s.local.pick&&!s.answered) {
    s.practice.answer=s.local.pick;
    if (s.local.pick===s.q.answerId) s.practice.right++;
  } else if (op==="next"&&s.answered) {
    const p=s.practice;
    s.local={};
    p.answer=null;
    if (++p.index===p.order.length) {
      s.practiceScore=`При повторе верно ${p.right} из ${p.order.length}.`;
      s.practice=null;
    }
  } else return true;
  s.extraFocus=op==="check"?".trial-feedback":op==="hint"?"[data-act=hint]":".gq-heading h1";
  await s.paint();
  if (op==="next"||op==="practice") s.querySelector(".gq-heading")?.scrollIntoView({block:"nearest",behavior:"instant"});
  return true;
}
export function updatePick(s) {
  const current=s.querySelector("[data-chosen]");
  if (current) current.innerHTML=picked(option(s.q,s.local.pick));
}
// Keep the full map at 100%. On small screens a letter links each callout
// to the same shuffled answer in the list. Zoom brings the full names back.
function compactPins(layer) {
  const svg=layer.querySelector('svg');
  if (!svg || layer.querySelector('.trial-letter')) return;
  const {x,y,width,height}=svg.viewBox.baseVal;
  const radius=width*.043, order=layer.dataset.order.split(' '), placed=[];
  const clamp=(v,lo,size)=>Math.max(lo+radius+3,Math.min(v,lo+size-radius-3));
  const scene=layouts[layer.dataset.question];
  const points=Array.from(svg.querySelectorAll('.terrain-reference circle,.terrain-pin circle[r="6"],.terrain-tag > circle:not(.trial-choice-dot)'),
    d=>[d.cx.baseVal.value,d.cy.baseVal.value]);
  // A peak and its mountain range can be only a pixel apart. Share
  // a two-colour symbol at that scale while retaining both true anchors.
  const shared=[];
  for(const ref of svg.querySelectorAll(".terrain-reference")) {
    const dot=ref.querySelector("circle");
    const x=dot.cx.baseVal.value, y=dot.cy.baseVal.value;
    const pin=Array.from(svg.querySelectorAll('.terrain-pin circle[r="6"]')).find(d=>
      Math.hypot(d.cx.baseVal.value-x,d.cy.baseVal.value-y)<8);
    if(!pin)continue;
    shared.push(pin);
    pin.classList.add("terrain-shared");
    ref.classList.add("terrain-shared-ref");
  }
  const links=[];
  const markerSize=(x,y)=>points.some(([px,py])=>Math.hypot(px-x,py-y)>0 && Math.hypot(px-x,py-y)<24) ? 7 : width*.009;
  for (const pin of layer.querySelectorAll('.terrain-tag[data-value]')) {
    const face=pin.querySelector('.terrain-face');
    const center=face.parentNode===pin ? [face.x.baseVal.value+face.width.baseVal.value/2,face.y.baseVal.value+face.height.baseVal.value/2] :
      [face.parentNode.transform.baseVal.getItem(0).matrix.e,face.parentNode.transform.baseVal.getItem(0).matrix.f];
    // Keep the Canadian Arctic and the Atlantic gap unobscured.
    if (layer.dataset.question==="continents_oceans_07" && pin.dataset.value==="c") {
      center[0]=128; center[1]=161;
    }
    if(scene?.arrows) {
      const [px,py]={a:[146,285],b:[989,285],c:[560,93],d:[560,475]}[pin.dataset.value];
      center[0]=px;center[1]=py;
    }
    if(scene?.frame==="pacific") {
      const first=scene.pins[pin.dataset.value].pts[0][0];
      if(first===918)center[0]=1033;
      if(first===538)center[1]=151;
    }
    const candidates=[];
    for(const dx of [0,-1,1,-2,2,-3,3])for(const dy of [0,-1,1,-2,2,-3,3]){
      const cx=clamp(center[0]+dx*radius,x,width),cy=clamp(center[1]+dy*radius,y,height);
      if(placed.every(([a,b])=>Math.hypot(cx-a,cy-b)>2.1*radius))
        candidates.push([cx,cy,Math.hypot(cx-center[0],cy-center[1])+
          (points.some(([a,b])=>Math.hypot(cx-a,cy-b)<1.43*radius)?width:0)]);
    }
    const [cx,cy]=candidates.sort((a,b)=>a[2]-b[2])[0]||center;
    placed.push([cx,cy]);
    const letter='АБВГДЕ'[order.indexOf(pin.dataset.value)];
    const dots=pin.querySelectorAll('.terrain-pin circle:first-of-type, .terrain-pin circle[r="6"], :scope > circle:not(.trial-choice-dot)');
    const lines=Array.from(dots,d=>{
      const x=d.getAttribute('cx'), y=d.getAttribute('cy');
      links.push([+x,+y,cx,cy]);
      return `<path stroke="#fffdf3" stroke-width="${width*.009}" d="M${x} ${y}L${cx} ${cy}"/>
        <path stroke="#204941" stroke-width="${width*.004}" d="M${x} ${y}L${cx} ${cy}"/>
        <circle class="${shared.includes(d)?"terrain-shared":""}" cx="${x}" cy="${y}" r="${markerSize(+x,+y)}" stroke="#fffdf3" stroke-width="${width*.003}" fill="#164940"/>`;
    }).join('');
    pin.insertAdjacentHTML('afterbegin',`<g class="trial-letter">${lines}
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="transparent" stroke="transparent" stroke-width="20" vector-effect="non-scaling-stroke"/>
      <circle class="terrain-face" cx="${cx}" cy="${cy}" r="${radius}" fill="#fffef7" stroke="#204941" stroke-width="4"/>
      <text x="${cx}" y="${cy+radius*.37}" font-size="${radius*1.1}" font-weight="700" fill="#183e43">${letter}</text></g>`);
  }
  if(shared.length) {
    const id="terrain-joint-"+layer.dataset.question;
    svg.insertAdjacentHTML("afterbegin",`<defs><radialGradient id="${id}">
      <stop offset="45%" stop-color="#154941"/><stop offset="46%" stop-color="#fffdf3"/>
      <stop offset="61%" stop-color="#fffdf3"/><stop offset="62%" stop-color="#8e2447"/>
    </radialGradient></defs>`);
    svg.querySelectorAll(".terrain-shared").forEach(dot=>dot.setAttribute("fill",`url(#${id})`));
  }
  if(!scene || layer.closest(".polar") || svg.querySelector(".terrain-tag:not([data-value])")) return;
  compactReferences(svg,scene,points,placed,links,markerSize);
}

// At phone scale the original atlas type would shrink to 4–5 pixels.
// Reflow place names around the actual point and the four letter buttons.
// A second SVG layer lets CSS switch back to full labels on zoom.
function compactReferences(svg,scene,points,placed,links,markerSize) {
  const crosses=([x0,y0,x1,y1],{x,y,w,h})=>
    Math.max(x0,x1)>=x-w && Math.min(x0,x1)<=x+w &&
    Math.max(y0,y1)>=y-h && Math.min(y0,y1)<=y+h &&
    Math.abs((x-x0)*(y1-y0)-(y-y0)*(x1-x0))<=w*Math.abs(y1-y0)+h*Math.abs(x1-x0);
  const refs=Array.from(svg.querySelectorAll(".terrain-reference"));
  if(!refs.length && !scene.equator) return;
  const measure=document.createElement("canvas").getContext("2d");
  measure.font="bold 36px Arial";
  const occupied=[
    ...points.map(([x,y])=>({x,y,w:14,h:14})),
    ...placed.map(([x,y])=>({x,y,w:57,h:57})),
    {x:1071,y:48,w:36,h:36}
  ];
  // Preserve the entire island, including the coast south of the anchor.
  if (scene.frame==="africa" && refs.some(r=>r.querySelector("text").textContent==="Мадагаскар"))
    occupied.push({x:800,y:410,w:47,h:62});
  if(scene.equator) {
    const eq=svg.querySelector(".terrain-equator");
    const x=[scene.arrows?560:108,278,843,1011,560].find(x=>
      !occupied.some(b=>Math.abs(x-b.x)<94+b.w && Math.abs(scene.equator-33-b.y)<25+b.h))||108;
    eq.classList.add("has-compact");
    eq.insertAdjacentHTML("beforeend",`<text class="terrain-caption" x="${x}" y="-16" font-size="36"
      stroke="#fffef2" stroke-width="9" paint-order="stroke" stroke-linejoin="round" fill="#60312d">Экватор</text>`);
    occupied.push({x,y:scene.equator-33,w:94,h:25});
  }
  for(const ref of refs) {
    const dot=ref.querySelector("circle"), name=ref.querySelector("text").textContent;
    const x=dot.cx.baseVal.value, y=dot.cy.baseVal.value;
    const lines=name.split(" ");
    const variants=[[name],...lines.slice(1).map((_,i)=>[lines.slice(0,i+1).join(" "),lines.slice(i+1).join(" ")])];
    let best,score=Infinity;
    for(const words of variants) {
      const w=Math.max(...words.map(line=>measure.measureText(line).width))/2+12, h=words.length*20+3;
      for(let ny=h+2;ny<scene.height-h;ny+=16) for(let nx=w+6;nx<1120-w;nx+=16) {
        const dx=x-nx,dy=y-ny;
        const distance=Math.hypot(dx,dy)+(words.length-1)*35;
        if(distance>=score || occupied.some(b=>Math.abs(nx-b.x)<w+b.w && Math.abs(ny-b.y)<h+b.h))continue;
        const t=1/Math.max(1,Math.abs(dx)/w,Math.abs(dy)/h);
        const link=[x,y,nx+dx*t,ny+dy*t];
        const cost=distance + (name==="Мадагаскар" ? Math.abs(ny-y)*3 : 0) + (name==="Гренландия" ? Math.abs(ny-25)*8+Math.abs(nx-563)*3 : 0) + (name==="Пролив Дрейка" ? Math.abs(ny-y)*4 : 0) + (scene.equator&&Math.abs(ny-scene.equator)<h+12?200:0)
          + (Math.abs(dx)>w&&Math.abs(dy)>h?12:0)
          + (occupied.some(b=>(b.x!==x||b.y!==y)&&crosses(link,b))?350:0)
          + (links.some(l=>crosses(l,{x:nx,y:ny,w,h}))?350:0);
        if(cost<score) {
          best={x:nx,y:ny,w,h,words,path:`M${x} ${y}L${nx+dx*t} ${ny+dy*t}`};
          score=cost;
        }
      }
    }
    if(!best) continue;
    occupied.push(best);
    links.push([x,y,best.x,best.y]);
    const title=best.words.map((line,i)=>`<tspan x="${best.x}" y="${best.y+12+(i-(best.words.length-1)/2)*39}">${h(line)}</tspan>`).join("");
    ref.classList.add("has-compact");
    ref.insertAdjacentHTML("beforeend",`<g class="terrain-caption">
      <path d="${best.path}" stroke="#fffef2" stroke-width="9"/><path d="${best.path}" stroke="#692039" stroke-width="4"/>
      <circle cx="${x}" cy="${y}" r="${markerSize(x,y)}" stroke="#fffef2" stroke-width="4" fill="#8e2447"/>
      <text font-size="36" stroke="#fffef2" stroke-width="9" stroke-linejoin="round" paint-order="stroke" fill="#592033">${title}</text></g>`);
  }
}
function bindMap(container,state) {
  const port=container.querySelector(".trial-port");
  if (!port) return;
  const layer=port.firstElementChild, image=layer.querySelector("img");
  compactPins(layer);
  const controls=container.querySelector(".trial-zoom");
  const resize=(n,initial=false)=>{
    // A first zoom into the Greenland question should keep the strait
    // in view. Subsequent zooms always respect the reader's pan position.
    const arctic = !initial && n>state.scale && layer.dataset.question==="continents_oceans_07" && port.clientWidth<=600;
    const x=initial ? state.x : arctic && state.scale===1 ? .335 : (port.scrollLeft+port.clientWidth/2)/layer.offsetWidth;
    const y=initial ? state.y : arctic && port.scrollTop<1 ? .145 : (port.scrollTop+port.clientHeight/2)/layer.offsetHeight;
    state.scale=n;
    layer.style.width=(n*100)+"%";

    controls.querySelector("output").textContent=Math.round(n*100)+"%";
    controls.firstElementChild.disabled=n<=1;
    controls.querySelector('[data-scale="1"]').disabled=n>=3;
    port.scrollLeft=(x??.5)*layer.offsetWidth-port.clientWidth/2;
    port.scrollTop=(y??.5)*layer.offsetHeight-port.clientHeight/2;
  };
  controls.onclick=e=>{
    const button=e.target.closest("[data-scale]");
    if (!button) return;
    const step=Number(button.dataset.scale);
    state.fit=step===0;
    resize(step?Math.min(3,Math.max(1,(state.scale||1)+step*.5)):1);
  };
  port.onscroll=()=>{
    if (!port.isConnected) return;
    state.x=(port.scrollLeft+port.clientWidth/2)/layer.offsetWidth;
    state.y=(port.scrollTop+port.clientHeight/2)/layer.offsetHeight;
  };
  let drag;
  port.onpointerdown=e=>{
    if (e.pointerType!=="mouse"||e.target.closest("[data-act]")||e.button!==0) return;
    drag=[e.clientX+port.scrollLeft,e.clientY+port.scrollTop];
    port.setPointerCapture(e.pointerId);
  };
  port.onpointermove=e=>{if(drag){port.scrollLeft=drag[0]-e.clientX;port.scrollTop=drag[1]-e.clientY;}};
  port.onlostpointercapture=()=>{drag=null;};
  image.onerror=()=>{
    port.hidden=controls.hidden=true;
    container.querySelector(".trial-fallback").hidden=false;
    container.classList.add("trial-no-map");
  };
  if (image.complete&&!image.naturalWidth) image.onerror();
  resize(state.scale||1,true);
}
export function bindTrial(s) {
  if (s.zoomState?.question!==s.q?.id) s.zoomState={question:s.q?.id};
  if (s.q) {
    bindMap(s,s.zoomState||{});
    const chosen=s.querySelector("[data-chosen]");
    if (chosen) chosen.onclick=e=>{
      if (!e.target.closest("[data-clear-pick]")) return;
      const selected=s.querySelector('[data-act=pin][aria-pressed=true]');
      s.local.pick=null;
      s.querySelectorAll("[data-act=pin]").forEach(b=>b.setAttribute("aria-pressed","false"));
      s.querySelectorAll(".marked").forEach(p=>p.classList.remove("marked"));
      chosen.textContent=chosen.dataset.help;
      selected?.focus({preventScroll:true});
      s.enable();
    };
    return;
  }
  const dialog=s.querySelector(".trial-dialog");
  s.querySelector(".trial-summary").onclick=async e=>{
    const button=e.target.closest("button");
    if (!button) return;
    const {filter,dot,inspect}=button.dataset;
    if (inspect) {
      const q=s.bank.questions.find(x=>x.id===inspect);
      dialog.querySelector("h2").textContent=q.prompt;
      dialog.querySelector("[data-model-map]").innerHTML=mapFigure({maps:s.maps,answered:true},q,q.options,log(s).picks?.[q.id],false,false);
      dialog.showModal();
      bindMap(dialog,{});
    } else if (filter||dot) {
      s.local.all=filter?filter==="all":s.local.all||log(s).attempts?.[dot]!==false;
      s.local.open=dot||null;
      await s.paint();
      s.querySelector(dot?`[data-recap="${dot}"] summary`:`[data-filter="${filter}"]`)?.focus({preventScroll:!dot});
    }
  };
  s.querySelectorAll("[data-recap]").forEach(d=>d.ontoggle=()=>{
    if (!d.open||!d.isConnected) return;
    s.local.open=d.dataset.recap;
    s.querySelectorAll("[data-dot]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.dot===d.dataset.recap)));
  });
}
