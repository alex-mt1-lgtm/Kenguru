import {escape as h} from "./data-service.js";
import {studyAttempt} from "./study-log.js";

const topics = [
  ["#/trials/topics","front-tests","Викторины по темам","Выбери тему и ответь на десять вопросов с картами."],
  ["#/lab","front-lab-puzzle","Практикум","Сравни страны, собери карту или пройди маршрут."],
  ["#/play/tests","front-lab-country","Найди на карте","Исследуй карту мира с лупой. Найди материки и океаны по подсказкам."],
  ["#/play/mix","front-mix","Микс","Флаги, столицы и карты. Сколько верных ответов дашь подряд?"],
];
const frames = ["globe","ural","nile","northAmerica","southAmerica","aus","ural","karelia","southAmerica","africa"];
const name = pack => pack.id==="russia_overview" ? "Россия" : h(pack.title);
const url = pack => "#/play/challenge/"+encodeURIComponent(pack.id);
const position = pack => Math.min(pack.log?.position || 0, pack.questionIds.length);
const ordinal = ["первого","второго","третьего","четвёртого","пятого","шестого","седьмого","восьмого","девятого","десятого"];
function score(pack) {
  const n=pack.questionIds.length, p=position(pack);
  if (p<n) return p ? `Пройдено ${p} из ${n}` : "";
  const first = Object.values(pack.log?.attempts || {});
  return first.length===n ? `✓　Верно ${first.filter(Boolean).length} из ${n}` : "✓　Пройдено";
}
export function meter(total,index,checked=false,history=false) {
  return `<div class="gq-meter"><span class="gq-ticks" aria-hidden="true">${Array.from({length:total},(_,i)=>
    `<i class="${i<index+Number(checked)?"done":!history&&i===index?"now":""}"></i>`).join("")}</span>
    ${history?"Пройдено "+index:"Вопрос "+(index+1)} из ${total}</div>`;
}
export function trialHeader(title,right="") {
  return `<div class="gq-heading"><a class="gq-link" href="#/trials">‹　Испытания</a><h1>${title}</h1>${right}</div>`;
}
function action(pack) {
  const p=position(pack);
  return `<a class="gq-action" href="${url(pack)}">${p===pack.questionIds.length?"Разобрать ответы":p?"Продолжить с "+ordinal[p]+" вопроса":"Начать викторину"}　→</a>`;
}
function modes(packs) {
  const last = packs.filter(p=>p.log && position(p)<p.questionIds.length).sort((a,b)=>b.log.time-a.log.time)[0];
  return `<div class="gq-heading"><h1>Испытания</h1></div>
    <nav class="trial-doors" aria-label="Режимы испытаний">${topics.map(([link,img,title,desc])=>
      `<a href="${link}"><img src="editorial/${img}.webp" alt=""><h2>${title}&nbsp;<span aria-hidden="true">→</span></h2><p>${desc}</p></a>`).join("")}</nav>
    ${last?`<section class="trial-last gq-row">
      <img src="editorial/terrain/${frames[packs.indexOf(last)]}.webp" alt="">
      <div><strong>Последняя викторина</strong><h2>${name(last)}</h2></div>
      ${meter(last.questionIds.length,position(last),false,true)}${action(last)}</section>`:""}`;
}
const path = `<svg viewBox="0 0 740 370" aria-hidden="true" fill="#194643" stroke="white" stroke-width="3">
  <path d="M186 123 Q290 71 375 93" stroke-width="7" fill="none"/>
  <path d="M186 123 Q290 71 375 93" stroke="#113b38" stroke-width="3" stroke-dasharray="7 5" fill="none"/>
  <circle cx="186" cy="123" r="7"/><circle cx="375" cy="93" r="7"/>
  <g font-size="17" font-weight="600" paint-order="stroke" stroke-width="4" stroke-linejoin="round">
  <text x="50" y="95">Северная Америка</text><text x="390" y="95">Европа (часть Евразии)</text></g></svg>`;
function packView(packs,questions,id) {
  const pack=packs.find(p=>p.id===id)||packs[0], idx=packs.indexOf(pack);
  const p=position(pack), full=pack.questionIds.length;
  const q=idx===0?"Через какой океан проходит этот маршрут?":h(questions.find(item=>item.id===pack.questionIds[0]).prompt);
  return trialHeader("Викторины по темам","<small>По 10 заданий в каждой теме</small>")+`
    <div class="trial-themes"><article class="trial-teaser">
      <figure><img src="editorial/terrain/${frames[idx]}.webp" alt="">${idx===0?path:""}
      <figcaption><strong>Пример вопроса</strong><h2>${q}</h2></figcaption></figure>
      <div class="gq-row"><h2>${name(pack)}</h2><small>${score(pack)||full+" вопросов"}</small></div>
      <progress value="${p}" max="${full}" aria-label="Пройдено вопросов"></progress>
      <div class="gq-row">${action(pack)}${pack.log&&(p||Object.keys(pack.log.attempts||{}).length)?`<button type="button" class="gq-link" data-restart-topic="${pack.id}">Начать заново</button>`:""}</div>
    </article>
    <nav class="trial-index" aria-label="Темы викторин">${packs.map((v,i)=>{
      const section = {0:"Мир",6:"Россия",8:"Природные объекты"}[i];
      return (section?`<h3>${section}</h3>`:"")+`<a href="#/trials/topics/${v.id}" ${pack===v?'aria-current="page"':""}>
        <span>${String(i+1).padStart(2,"0")}</span>${name(v)}<small>${score(v)}</small><b>›</b></a>`;
    }).join("")}</nav></div>`;
}
export function trialCatalog(data,view,id) {
  const packs=data.packs.map(pack=>({...pack,log:studyAttempt("challenge",pack.id)}));
  return `<div class="shell gq-screen trials-page">${view==="topics"?packView(packs,data.questions,id):modes(packs)}</div>`;
}

export async function restartTopic(pack) {
  const [{call},{bindStudy,recordStudy},{runStudyAction},{attemptSeed}] = await Promise.all([
    import("./data-service.js"),import("./study-log.js"),import("./storage.js"),import("./order.js"),
  ]);
  const session={mode:"challenge",id:pack.id,pack};
  bindStudy(session);
  await runStudyAction(session.studyKey,async()=>{
    const {currentStudy}=await import("./study-log.js");
    if (!currentStudy(session)) throw Error("Занятие изменилось в другой вкладке. Обнови страницу.");
    await call("challenge","read",{id:pack.id});
    session.s=await call("challenge","restart",{id:pack.id});
    attemptSeed("challenge",pack.id,true);
    recordStudy(session,undefined,true);
  });
}
