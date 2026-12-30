import {escape as h, call, json, resource} from "./data-service.js";
import {geoStore} from "./storage.js";
import {continueStudy} from "./study-log.js";
import {featured, postalPicture, postalSeal, envelope, successes} from "./mail-collection.js";
import {journalMap} from "./journal-map.js";

const tabs = {map:"Карта открытий",awards:"Мои достижения",voyages:"Экспедиции",album:"Почтовый альбом"};
const link=(tab,demo)=>"#/journal/"+tab+(demo?"/example":"");
const flag=c=>`<img class="log-flag" src="${h(resource(c.flag.asset))}" alt="">`;
const destination=id=>"#/play/mail/"+id;
const read=key=>{try{return JSON.parse(geoStore.getItem(key))||{};}catch{return {};}};
const count=(n,a,b,c)=>n%100>=11&&n%100<=14?c:n%10===1?a:[2,3,4].includes(n%10)?b:c;
const countries=n=>count(n,"Открыта ","Открыты ","Открыто ")+n+" "+count(n,"страна","страны","стран");
const ticks=(n,total)=>`<span class="gq-ticks" aria-hidden="true">${Array.from({length:total},(_,i)=>`<i class="${i<n?"done":""}"></i>`).join("")}</span>`;
const cta=(url,text)=>`<a class="gq-action" href="${url}">${text}　→</a>`;
const choice=(url,text)=>`<a class="gq-link" href="${url}">${text}　→</a>`;
const countriesOf=all=>new Map(all.countries.map(c=>[c.id,c]));
const named={cook:["Вокруг света","Джеймс Кук и «Индевор»"],norge:["Через Северный полюс","Дирижабль «Норвегия»"]};
const filterBar=(list,current)=>`<div class="trial-toggle" role="group" aria-label="Фильтр">${list.map(([key,name,num])=>
  `<button data-filter="${key}" aria-pressed="${key===current}" ${!num?"disabled":""}>${name} · ${num}</button>`).join("")}</div>`;
const note=(eyebrow,title,body,href,action)=>`<div class="log-goal gq-row">
    <div>${eyebrow?`<strong>${eyebrow}</strong>`:""}<h3>${title}</h3><p>${body}</p></div>${cta(href,action)}</div>`;
const demoProfile=()=>{
  // Example mode is a local, read-only fixture. None of its actions invoke
  // the game controller or write any chapter or answer into the real ledger.
  const mail={earned:["jpn","isl","egy"],stamps:["jpn","isl"],marks:{"ken:flagToCountry":1,"ken:capitalToCountry":1}};
  return {mail,explore:{mixCountries:{can:1,ury:1}},best:7};
};
// SharedPreferences strings are themselves JSON encoded. A journal read
// needs only the saved awards, not the banks used to generate a new game.
// Let the controller handle pending resets, migrations or unfamiliar formats.
function savedState(key) {
  const stored=geoStore.getItem("flutter.geoquest."+key);
  if (!stored) return null;
  const raw=JSON.parse(stored);
  return typeof raw==="string"?JSON.parse(raw):raw;
}
async function playerProfile(){
  try {
    const post=savedState("traveler_mail.v2");
    const games=savedState("challenges.v1");
    const oldMail=!post && geoStore.getItem("flutter.geoquest.traveler_mail.v1");
    const pending=geoStore.getItem("flutter.geoquest.progress_reset.pending.v1");
    if (!pending&&!oldMail&&(!games||games.schema===1)&&(!games?.unifiedMix||games.unifiedMix.schema===1)&&
        (!post||(post.schemaVersion===2&&Array.isArray(post.earned)&&Array.isArray(post.stamps)&&post.marks))) {
      return {
        mail:post ? {earned:post.earned,stamps:post.stamps,marks:post.marks} : {earned:[],stamps:[],marks:{}},
        best:games?.unifiedMix?.best||0, explore:read("geoquest.explore.v1"),
      };
    }
  } catch { /* Controller provides recovery and validation. */ }
  const [mail,mix]=await Promise.all([call("mail"),call("mix")]);
  return {mail,best:mix.best,explore:read("geoquest.explore.v1")};
}
export async function travelJournal(path,vs,meta,journal) {
  const tab=Object.hasOwn(tabs,path[0])?path[0]:"map",demo=path[1]==="example";
  const [all,profile]=await Promise.all([json("assets/assets/traveler_mail/catalogue.json"),demo?demoProfile():playerProfile(),
    tab==="map"?import("./globe/index.js"):null]);
  const index=countriesOf(all);
  const {mail,explore,best}=profile;
  const ids=[...new Set([...mail.earned,...mail.stamps,...Object.keys(explore.mixCountries||{}),...Object.keys(explore.countries||{})])].filter(id=>index.has(id));
  const routes=(demo?["nansen","cook","norge"].map(id=>vs.find(v=>v.id===id)):vs).map(v=>{
    const [area,title]=named[v.id]||meta[v.id];
    const read=new Set(explore.chapters?.[v.id]||[]);
    const chapters=v.mainCardIds;
    const n=demo?({nansen:3,cook:6,norge:0})[v.id]:chapters.filter(id=>read.has(id)).length;
    const passed=!demo&&v.activities.length>0&&v.activities.every((_,i)=>explore.checks?.[v.id]?.includes(i));
    const saved=demo||journal.saved?.includes(v.id);
    return {v,n,area,title,total:chapters.length,done:n===chapters.length||passed,saved,
      next:demo?chapters[n]:chapters.find(id=>!read.has(id))};
  });
  const pending=[...index.keys()].filter(id=>!mail.earned.includes(id)&&successes(mail,id)>0);
  const trail=demo&&tab==="voyages"?(await import("./trails/index.js")).trail:null;
  const state={tab,demo,index,ids,mail,explore,best,routes,pending,journal,trail,selected:ids[0],filter:"all"};
  const html=`<div class="shell gq-screen logbook">
    <div class="gq-heading"><h1>Мой журнал</h1>${demo?'<span class="log-example">Пример заполнения</span>':""}
      ${choice(link(tab,!demo),demo?"Выйти из примера":"Посмотреть пример")}</div>
    <nav class="log-tabs" aria-label="Разделы журнала">${Object.entries(tabs).map(([key,text])=>
      `<a href="${link(key,demo)}" ${tab===key?'aria-current="page"':""}>${text}</a>`).join("")}</nav>
    <div class="log-panel"></div>
    ${demo?"":`<div class="log-more">${continueStudy()}<div class="gq-row">${choice("#/journal/diary","Все записи и результаты") }${choice("#/play/profile","Профиль")}</div></div>`}
    <dialog class="log-dialog"><form method="dialog"><button class="gq-link">Закрыть　×</button></form><article></article></dialog>
  </div>`;
  return {html,bind:root=>mount(root.querySelector(".logbook"),state)};
}

function mapPage(s) {
  const {ids,demo,mail,index,selected,pending}=s;
  const filled=ids.length>0;
  const markers=filled?ids:Object.keys(featured);
  const dests=markers.map(id=>index.get(id));
  const c=index.get(selected), postcard=mail.earned.includes(selected);
  const item=country=>`<button data-open="${country.id}" aria-pressed="${country===c}">${flag(country)}${h(country.nameRu)}</button>`;
  const example=demo?"Канада и Уругвай открыты в «Миксе». Открытки приходят только из «Почты».":"В «Миксе» можно открывать страны за верные ответы.";
  const underway=pending.length?`<small>✉　${demo?"Открытка из Кении в пути":h(index.get(pending[0]).nameRu)+" · открытка в пути"} · ${successes(mail,pending[0])} из 4 заданий</small>`:"";
  const pins=dests.map(country=>{
    const id=country.id,control=filled?"button":"a";
    return `<${control} class="log-pin" hidden data-flag="${id}" aria-label="${h(country.nameRu)}" ${filled?`data-open="${id}" aria-pressed="${selected===id}"`:`href="${destination(id)}"`}>${flag(country)}</${control}>`;
  }).join("");
  const details=filled?`<strong>${postcard?"Открыта в «Почте»":s.explore.mixCountries?.[selected]?"Открыта в «Миксе»":"Отмечена в атласе"}</strong><h2 class="log-nation">${h(c.nameRu)}</h2>
    <p>${c.capitals.length>1?"Столицы":"Столица"} · ${c.capitals.map(a=>h(a.nameRu)).join(", ")}</p>
    ${postcard?`<button class="log-flip" data-flip aria-pressed="false">${cardArt(c,mail.stamps.includes(c.id))}
      <span class="log-letter" hidden>${h(featured[c.id]?.letter||c.hintRu||c.nameRu)}</span>
      <span class="gq-link">Перевернуть открытку　→</span></button>`:
      `<div class="log-national">${flag(c)}</div><p>${h(c.hintRu||"")}</p>`}
    <p class="log-fact">${example}</p>
    ${demo?"":choice(postcard?"#/play/album/"+c.id:destination(c.id),postcard?"К открытке":"В Почту")}`:
    `<strong>Открыто 0 стран</strong><h2>Начни с открытки</h2>
    <p>Выбери флаг на карте или страну в списке. Выполни четыре задания в «Почте», чтобы открыть страну и получить открытку.</p>
    <div class="log-destinations">${dests.map(country=>`<a href="${destination(country.id)}">${flag(country)}
      <span>${h(country.nameRu)}<small>${h(featured[country.id].title)}</small></span>${postalPicture(country)}<b>→</b></a>`).join("")}</div>`;
  return `<section class="log-discovery">
    <div><div class="gq-row"><h2>${filled?countries(ids.length):"Куда отправимся?"}</h2>
      ${filled?underway:"<small>4 направления</small>"}</div>
      <div class="log-world"><world-atlas loading="lazy"></world-atlas>${pins}</div>
      ${filled?`<div class="log-places">${dests.map(item).join("")}</div>`:`<div class="gq-row"><small>${example}</small>${choice("#/play/mix","К «Миксу»")}</div>`}
    </div><article>${details}</article></section>`;
}
function cardArt(c,stamped) {
  return `<span class="log-art">${postalPicture(c)}${featured[c.id]?`<b>${h(c.nameRu)}</b>`:""}${stamped?postalSeal(c,true):""}</span>`;
}

function awards(s) {
  const {mail,demo,best,routes}=s;
  const got=mail.earned.length,marked=mail.stamps.length,finished=routes.filter(r=>r.done).length;
  const badges=[
    ["discovery","Первое открытие","Ответь верно на вопрос о стране.","Верный ответ на вопрос о стране.",Object.keys(s.explore.mixCountries||{}).length||got||Object.values(mail.marks).some(v=>v>0),"#/play/mix"],
    ["post","Почтальон","Получи первую открытку.","Первая открытка в альбоме.",got,"#/play/mail/overview"],
    ["cartography","Картограф","Найди страну на карте в «Почте».","Страна найдена на карте в «Почте».",marked,"#/play/mail/overview"],
    ["expert","Знаток","В «Миксе» ответь верно 5 раз подряд.","5 верных ответов подряд в «Миксе».",best>=5,"#/play/mix"],
    ["navigator","Мореплаватель","Пройди одну экспедицию.","Первая экспедиция пройдена.",finished,"#/expeditions"],
    ["collection","Коллекционер","Собери открытки из четырёх стран.","Собраны открытки из четырёх стран.",got>=4,"#/play/mail/overview"],
  ];
  const n=badges.filter(b=>b[4]).length;
  const next=got?badges.find(b=>!b[4]):badges[1];
  const goal=demo?note("Как получить печать «Коллекционер»","В примере не хватает открытки из Кении","Пройдены два задания из четырёх.",link("awards",false),"К моим результатам"):
    !next?note("Все шесть печатей получены","Коллекция собрана","Продолжай отмечать новые страны на карте открытий.",link("map",false),"К карте"):
    note(n?"Следующая цель":"Первая цель",`Получи печать «${next[1]}»`,
      !got?"Выбери страну и ответь на четыре вопроса, чтобы получить открытку.":next[2],next[5],!got?"Выбрать страну":"Продолжить");
  return `<div class="gq-row"><h2>Печати путешественника</h2><div class="gq-meter">${ticks(n,6)}${n} из 6</div></div>
    <div class="log-seals">${badges.map(([id,title,prompt,done,earned,url])=>{
      const el=demo||earned?"div":"a";
      return `<${el} ${el==="a"?`href="${url}"`:""}><img src="editorial/journal-stamps/${id}${earned?"":"-outline"}.svg" alt="">
        <div><h3>${title}${el==="a"?"　›":""}</h3><p>${earned?done:prompt}</p>
        ${earned?"<strong>✓　Печать получена</strong>":id==="collection"&&got?`<strong>Собрано ${got} из 4</strong>`:""}</div></${el}>`;
    }).join("")}</div>${goal}`;
}

function voyages(s) {
  const {routes,demo,filter,journal}=s;
  const shelf=routes.filter(r=>r.saved||r.n||r.done);
  const list=shelf.length?shelf:routes;
  const groups={all:list,active:list.filter(r=>r.n&&!r.done),done:list.filter(r=>r.done),later:list.filter(r=>!r.n&&!r.done)};
  const labels={all:"Все",active:"Читаю",done:"Завершено",later:"На потом"};
  const totals=list.reduce(([n,total],r)=>[n+r.n,total+r.total],[0,0]);
  const recent=!demo&&journal.lastChapter;
  const last=recent&&routes.find(r=>r.v.id===recent.id);
  const chapter=last?.v?.cards.find(c=>c.id===recent.part);
  const intro=demo?"Можешь полистать главы в примере. Твои результаты в журнале не изменятся.":
    shelf.length?"Здесь собраны начатые, пройденные и сохранённые экспедиции.":"Выбери первую экспедицию. Прочитанные главы появятся в журнале.";
  return `<div class="gq-row log-selector"><h2>${shelf.length?`Прочитано ${totals[0]} из ${totals[1]} глав`:"Куда отправимся?"}</h2>
    ${filterBar(Object.keys(groups).map(k=>[k,labels[k],groups[k].length]),filter)}</div>
    <p class="log-intro">${intro}</p>
    ${chapter&&filter==="all"?choice(`#/voyage/${last.v.id}/${chapter.id}/${recent.view||"read"}`,"Продолжить чтение · "+h(chapter.title)):""}
    <div class="log-routes">${groups[filter].map(({v,n,title,area,total,done,next})=>{
      const no=done?0:v.mainCardIds.indexOf(next);
      const text=done?"Рассмотреть маршрут":(demo?"Посмотреть главу ":n?"Продолжить с главы ":"Читать главу ")+(no+1)+"　→";
      const control=demo?`<button data-preview="${v.id}" data-chapter="${no}"`:`<a href="#/voyage/${v.id}/${done?"map":next}"`;
      return `<article><img src="editorial/cover-${v.id}.webp" alt=""><strong>${h(v.periodLabel)} · ${h(area)}</strong>
        <h3>${h(title)}</h3><div class="gq-meter">${ticks(n,total)}${n} из ${total} глав · ${done?"Завершено":n?"Читаю":"На потом"}</div>
        ${control} class="${n&&!done?"gq-action":"log-outline"}">${text}</${demo?"button":"a"}></article>`;
    }).join("")}</div>
    ${demo?"":choice("#/expeditions","Все экспедиции")}`;
}

function album(s) {
  const {mail,demo,index,filter,pending}=s;
  const earned=mail.earned.filter(id=>index.has(id));
  const ids=[...new Set([...Object.keys(featured),...earned,...pending])];
  const groups={all:ids,yes:earned.filter(id=>mail.stamps.includes(id)),no:earned.filter(id=>!mail.stamps.includes(id)),pending};
  const labels={all:"Все",yes:"Со штемпелем",no:"Без штемпеля",pending:"В пути"};
  const first=groups.no[0];
  return `<div class="gq-row log-selector"><h2>В альбоме ${earned.length} из ${ids.length} открыток</h2>
    ${filterBar(Object.keys(groups).map(k=>[k,labels[k],groups[k].length]),filter)}</div>
    <div class="log-album">${groups[filter].map(id=>{
      const c=index.get(id),got=earned.includes(id),stamp=mail.stamps.includes(id),n=successes(mail,id);
      const tag=demo?"button":"a";
      return `<${tag} ${demo?`data-sample="${id}"`:`href="${got?"#/play/album/"+id:destination(id)}"`}>
        <span class="log-card">${got?cardArt(c,stamp):envelope(c)}</span>
        <span class="log-tag">${flag(c)}${h(c.nameRu)}</span>
        <span class="log-title">${h(featured[id]?.title||c.capitals[0]?.nameRu||c.nameRu)}</span>
        <span class="gq-row"><strong>${got?"Рассмотреть":n?"Ход доставки":"Начать"}　→</strong>
          <small>${stamp?"✓ Со штемпелем":got?"Без штемпеля":n?n+" из 4 заданий":""}</small></span>
      </${tag}>`;
    }).join("")}</div>
    ${demo?note("","Как получить штемпель Египта?","В «Почте» получи открытку, а затем найди Египет на карте. В примере первый шаг уже сделан.","#/play/mail","Перейти в свою «Почту»"):
    first?note("","Геоштемпель · "+h(index.get(first).nameRu),"Найди страну на карте, чтобы поставить штемпель на открытку.","#/play/album/"+first,"К открытке"):
    note("","Как пополнить альбом?","Выбери страну и ответь на четыре вопроса. После этого можно поставить геоштемпель.","#/play/mail/overview","Выбрать страну")}`;
}
function mount(root,state) {
  const body=root.querySelector(".log-panel");
  const dialog=root.querySelector("dialog"),article=dialog.querySelector("article");
  function paint() {
    body.innerHTML=({map:mapPage,awards,voyages,album})[state.tab](state);
    if (state.tab==="map") journalMap(body,state.ids.length?state.ids:Object.keys(featured),state.selected);
  }
  dialog.onclose=()=>article.replaceChildren();
  paint();
  root.onclick=e=>{
    const b=e.target.closest("button");
    if (!b) return;
    const {open,filter,preview,chapter,sample}=b.dataset;
    if (open) {
      const flag=b.hasAttribute("data-flag");
      state.selected=open;
      const places=body.querySelector(".log-places"),scroll=places.scrollTop;
      // Keep the background canvas and the index in place during selection.
      const template=document.createElement("template");
      template.innerHTML=mapPage(state);
      body.querySelector("article").replaceWith(template.content.querySelector("article"));
      body.querySelectorAll("[data-open]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.open===open)));
      journalMap(body,state.ids,open);
      places.scrollTop=scroll;
      if (flag) {
        const item=places.querySelector("[aria-pressed=true]");
        places.scrollTop+=item.getBoundingClientRect().top-places.getBoundingClientRect().top-10;
      }
    } else if (b.hasAttribute("data-flip")) {
      const back=b.getAttribute("aria-pressed")!=="true";
      b.setAttribute("aria-pressed",String(back));
      b.querySelector(".log-art").hidden=back;
      b.querySelector(".log-letter").hidden=!back;
      b.querySelector(".gq-link").textContent=back?"К рисунку　→":"Перевернуть открытку　→";
    } else if (filter) {
      state.filter=filter;
      paint();
      body.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    } else if (preview) {
      const route=state.routes.find(r=>r.v.id===preview),v=route.v,n=Number(chapter);
      const card=v.cards.find(c=>c.id===v.mainCardIds[n]);
      if (route.done) {
        article.innerHTML=`<strong>Пример маршрута</strong><h2>${h(route.title)}</h2>${state.trail(v,card,true)}`;
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop=0;
        return;
      }
      const btn=(i,text)=>`<button data-preview="${v.id}" data-chapter="${i}" class="gq-link">${text}</button>`;
      article.innerHTML=`<strong>${h(route.title)} · Глава ${n+1} из ${v.mainCardIds.length}</strong><h2>${h(card.title)}</h2>
        <div class="gq-row">${n?btn(n-1,"‹　Назад"):"<span></span>"}${n+1<route.total?btn(n+1,"Дальше　›"):""}</div>
        ${card.paragraphs.map(p=>`<p>${h(p).replaceAll("**","")}</p>`).join("")}`;
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop=0;
    } else if (sample) {
      const c=state.index.get(sample);
      article.innerHTML=`<h2>${h(c.nameRu)} · ${h(featured[sample].title)}</h2>${state.mail.earned.includes(sample)?
        `<button class="log-flip" data-flip aria-pressed="false">${cardArt(c,state.mail.stamps.includes(sample))}
        <span class="log-letter" hidden>${h(featured[sample].letter)}</span>
        <span class="gq-link">Перевернуть открытку　→</span></button>`:
        `<p>Пройдено ${successes(state.mail,sample)} из 4 заданий. После четвёртого верного ответа на этой странице появится открытка.</p>`}
        ${choice(link("album",false),"В свой альбом")}`;
      dialog.showModal();
    }
  };
}
