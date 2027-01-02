'use strict';

globalThis.Study = (() => {
  const {choose,topics,topic,gradeAnswer,day} = StudyCore;
  const names = {math:'Кенгуру', ru:'Русский медвежонок', 'british-bulldog':'British Bulldog',
    chip:'ЧИП', kit:'КИТ', 'golden-fleece':'Золотое руно'};
  let book, storageKey, run, indices, editions, panelContext, generation=0, timer;
  const keyAt = i=>lessonKey(LESSONS[i]);
  const idOf = key=>key.split('/')[0];
  const setOf = key=>editions.get(idOf(key));
  const caption = set=>names[subjectOf(set)]+' · '+set.year+' · '+set.label;
  const escape = value=>escapeAnswerText(String(value));
  const exam = ()=>run?.mode==='exam'&&!run.submitted;
  const onDesk = () => !$('studyDesk').hidden;
  const position = () => run?.keys.indexOf(keyAt(task));
  const status = {wrong:'Ошибка',correct:'Верно',opened:'С разбором',skip:'Пропуск'};
  const quantity=(n,one,few,many)=>n+' '+(n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many);
  const note = 'Сохраняется в этом браузере. На общий рейтинг не влияет.';
  const btn = (text,action,value='',kind='') =>
    `<button type="button" class="learn-btn ${kind}" data-learn="${action}" data-value="${escape(value)}">${text}</button>`;
  const options = (items,value)=>items.map(([k,v])=>`<option value="${escape(k)}" ${k==value?'selected':''}>${escape(v)}</option>`).join('');
  const gradeList = value=>options(Array.from({length:11},(_,i)=>[i+1,(i+1)+' класс']),value);
  const field = (title,id,items)=>`<label>${title}<select id="${id}">${items}</select></label>`;
  let journal, conflict=false, expiryTimer;
  const journals=new Map();
  function storageStatus(){
    $('studyWarning').hidden=!journal.pending.size;
  }
  function changedElsewhere(){
    clearInterval(timer);
    conflict=true;
    panel('Работа изменилась в другой вкладке','<p>Чтобы сохранить ответы из другой вкладки, мы остановили запись здесь. Открой последнюю сохранённую версию.</p>'+btn('Обновить работу','refresh','','solid')+btn('На главную','home'));
  }
  function save(){
    if(conflict || globalThis.KenguruAccount?.locked)return false;
    try {
      if(!journal.save(book,run)){changedElsewhere();return false;}
      storageStatus();
    } catch {
      $('studyWarning').hidden=false;
    }
    return true;
  }
  const attempts=()=>journal.runs().filter(a=>a.keys.length && a.keys.every(k=>indices.has(k)));
  function readBook(){
    book=journal.load();
    if(!Number.isInteger(book.grade)||book.grade<1||book.grade>11)book.grade=4;
    const all=attempts();
    book.run=all.find(a=>!a.submitted)||all[0];
    journal.ensureLegacyCopy(book.run);
    storageStatus();
  }
  function profile(){
    generation++;
    run=null;
    conflict=false;
    clearInterval(timer);
    clearTimeout(expiryTimer);
    $('studyDialog').close();
    storageKey='olympiads:study:1:'+(activeProfileId||'guest');
    if(!journals.has(storageKey))journals.set(storageKey,new StudyJournal(storageKey));
    journal=journals.get(storageKey);
    readBook();
  }
  function geoProgress(){
    const prefix=(activeProfileId?'olympiads:geo:'+activeProfileId+':':'')+'geoquest.study.';
    const logs=[];
    try{
      for(const key of Object.keys(localStorage)){
        if(!key.startsWith(prefix))continue;
        const [mode,id]=key.slice(prefix.length).split('.');
        if(!['quest','challenge'].includes(mode)||!id)continue;
        const entry=JSON.parse(localStorage.getItem(key));
        if(entry?.title && Number.isInteger(entry.position) && Number.isInteger(entry.total))
          logs.push({...entry,url:'/#geoquest/play/'+mode+'/'+encodeURIComponent(id)});
      }
    }catch{}
    const recent=logs.sort((a,b)=>b.time-a.time).find(a=>a.position<a.total);
    return {recent,completed:logs.filter(a=>a.position>=a.total).length};
  }
  function guestGeoKeys(){
    if(!activeProfileId)return [];
    try {
      const keys=Object.keys(localStorage);
      const prefix='olympiads:geo:'+activeProfileId+':';
      if(keys.some(k=>k.startsWith(prefix)))return [];
      const guest=keys.filter(k=>/^(?:geoquest[.\-]|flutter\.geoquest\.)/.test(k));
      return guest.some(k=>k.startsWith('geoquest.study.')||k==='geoquest.web.journal.v1')?guest:[];
    }catch{return [];}
  }
  function copyGuestGeo(){
    const keys=guestGeoKeys();
    if(!keys.length || !confirm('Скопировать гостевой журнал Геоквеста в профиль «'+accountProfile.name+'» в этом браузере? Гостевая копия останется.'))return;
    const added=[];
    try{
      for(const k of keys){
        const target='olympiads:geo:'+activeProfileId+':'+k;
        const value=localStorage.getItem(k);
        if(value==null||localStorage.getItem(target)!=null)throw Error();
        localStorage.setItem(target,value);
        added.push(target);
      }
      if(onDesk())home();
      stats();
    }catch{
      for(const k of added)localStorage.removeItem(k);
      panel('Не удалось скопировать журнал','<p>Гостевые записи сохранены. Проверь доступное место в браузере.</p>');
    }
  }
  function voyageLink(){
    const prefix=activeProfileId?'olympiads:geo:'+activeProfileId+':':'';
    try {
      const log=JSON.parse(localStorage.getItem(prefix+'geoquest.web.journal.v1'));
      const progress=JSON.parse(localStorage.getItem(prefix+'geoquest.explore.v1')) || {};
      const last=log?.lastChapter;
      if(!last?.part || !last.id)return '';
      const path=[last.id,last.part].map(encodeURIComponent).join('/');
      const title=escape(last.voyage || 'Экспедиция');
      const complete=last.checks && progress.checks?.[last.id]?.length>=last.checks;
      const read=last.total && progress.chapters?.[last.id]?.length>=last.total;
      const detail=complete?'Все ответы верны':read?'Все главы прочитаны':escape(last.title || 'Продолжить чтение');
      return `<a class="geo-continue" href="/#geoquest/voyage/${path}">${title} · ${detail} →</a>`;
    }catch{return '';}
  }
  function geoCard(){
    const {recent}=geoProgress();
    return `<section class="geo-card" aria-label="Геоквест">
      <h2><a href="/#geoquest">Геоквест</a></h2>
      <p>Экспедиции, интерактивный атлас и приключения с Зайкой</p>
      <div class="study-actions"><a class="geo-start" href="/#geoquest">Открыть Геоквест →</a>
      ${recent?`<a class="geo-continue" href="${escape(recent.url)}">Продолжить · ${escape(recent.title)} · ${recent.position+1} из ${recent.total}</a>`:''}${voyageLink()}</div>
    </section>`;
  }
  function historyPanel(){
    panel('История занятий',`<p>В этом браузере · ${escape(accountProfile?.name||'Гость')}</p>`+attempts().map(a=>{
      const expired=!a.submitted && a.end && a.end<=Date.now();
      const label=a.submitted?'Итоги':expired?'Посмотреть результат':'Продолжить';
      const score=Object.values(a.results).filter(r=>r.result==='correct').length;
      const info=a.submitted?'Верных ответов — '+score:expired?'Время вышло':'Задание '+(a.pos+1)+' из '+a.keys.length;
      return `<div class="result-line"><div><strong>${escape(a.title)}</strong><small>${new Date(a.started||Number(a.id)).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'})} · ${info}</small></div>${btn(label,'attempt',a.id)}</div>`;
    }).join(''));
  }
  function panel(title,html,wide=false){
    pause();
    stopListNavigation();
    const dialog=$('studyDialog');
    dialog.classList.toggle('wide',wide);
    $('studyPanel').innerHTML='<h2 id="panelTitle" tabindex="-1">'+escape(title)+'</h2>'+html;
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    $('panelTitle').focus({preventScroll:true});
  }
  // Keep native scrolling, including keyboard navigation, for the complete list.
  // Set the initial viewport to end just after a full row whenever possible.
  let stopListNavigation=()=>{};
  function listNavigation(selector,forms){
    const dialog=$('studyDialog'), body=$('studyPanel');
    const items=[...body.querySelectorAll(selector)].filter(el=>!el.hidden);
    if(!items.length)return;
    const bar=document.createElement('button');
    bar.type='button';
    bar.className='list-advance';
    const close=dialog.querySelector('.studyClose');
    body.prepend(close);
    dialog.append(bar);
    let next;
    function update(){
      if(bar.hidden)return;
      const edge=bar.getBoundingClientRect().top+1;
      const index=items.findIndex(item=>item.getBoundingClientRect().bottom>edge);
      next=items[index];
      const label=next?'Ещё '+quantity(items.length-index,...forms)+' ↓':'В начало ↑';
      if(bar.textContent!==label)bar.textContent=label;
    }
    function fit(){
      body.style.removeProperty('max-height');
      bar.hidden=true;
      if(dialog.scrollHeight<=dialog.clientHeight)return;
      bar.hidden=false;
      const top=body.getBoundingClientRect().top-body.scrollTop;
      const limit=dialog.clientHeight-bar.offsetHeight-10;
      const heights=items.map(el=>el.getBoundingClientRect().bottom-top);
      const last=heights.filter(h=>h<=limit).at(-1);
      body.style.maxHeight=Math.floor((last||limit)+10)+'px';
      dialog.scrollTop=0;
      update();
    }
    bar.onclick=()=>{
      const target=next||$('panelTitle');
      const control=target.querySelector('button')||target;
      body.scrollTop=next?body.scrollTop+target.getBoundingClientRect().top-body.getBoundingClientRect().top-12:0;
      control.focus({preventScroll:true});
      update();
    };
    fit();
    body.addEventListener('scroll',update);
    window.addEventListener('resize',fit);
    stopListNavigation=()=>{
      bar.remove();
      dialog.prepend(close);
      body.style.removeProperty('max-height');
      body.removeEventListener('scroll',update);
      window.removeEventListener('resize',fit);
      dialog.removeEventListener('close',stopListNavigation);
      stopListNavigation=()=>{};
    };
    dialog.addEventListener('close',stopListNavigation);
  }
  function header(home){
    $('studyHome').hidden=home;
    $('editionMenu').hidden=home||!!run;
    document.querySelector('.homeArchive').hidden=!home;
    $('studyDesk').hidden=!home;
    $('lessonPage').hidden=home;
    document.body.classList.toggle('desk-view',home);
    document.body.classList.toggle('training',!!run);
    document.body.classList.toggle('in-exam',!!exam());
  }
  function release(){
    conflict=false;clearTimeout(expiryTimer);
    generation++;
    navigationRequest++;
    $('studyDialog').close();
    if($('detailZoom').open) $('detailZoom').close();
    $('listeningAudio').pause();
    finishMark();
    pause();
    if(run){
      run=null;
      restoreProgress();
      workspaceTask=null;
      resetFruitWorkspace();
    }
    clearInterval(timer);
  }
  function route(){
    release();
    if(/^#geoquest(?:\/|$)/.test(location.hash)){
      const geo=new URL('assets/geoquest/',document.baseURI);
      geo.hash=location.hash.slice(9)||'/';
      return location.replace(geo.href);
    }
    const dest=taskInUrl();
    if(dest>=0) return selectTask(dest,'replaceState');
    readBook();
    if(location.hash==='#study' && book.run)return resume();
    if(location.hash.startsWith('#study=')){
      const selected=attempts().find(a=>String(a.id)===location.hash.slice(7));
      if(selected)return resume(selected);
    }
    home();
    if(location.hash==='#profile')stats();
  }
  function toHome(){
    if(location.hash) history.pushState(null,'',location.pathname+location.search);
    route();
    window.scrollTo(0,0);
  }
  function taskPosition(set,index){
    const visible=visibleTasks(set);
    const first=LESSONS[index].matching?.start ?? LESSONS[index].number;
    return [visible.findIndex(i=>LESSONS[i].number===first)+1,visible.length];
  }
  function home(){
    document.title='Olympiads.pro';
    header(true);
    clearTimeout(expiryTimer);
    const all=attempts();
    const latest=all.find(a=>a.submitted);
    const expired=book.run?.end && book.run.end<=Date.now();
    if(book.run?.end && !expired && !book.run.submitted)
      expiryTimer=setTimeout(()=>{if(onDesk())home();},Math.min(2147483647,book.run.end-Date.now()+50));
    const last=savedTaskIndex();
    const currentSet=last>=0?setOf(keyAt(last)):null;
    const archive='/archive.html#grades-'+archiveGradeGroup(book.grade);
    document.querySelector('.homeArchive').href=archive;
    const recent=!!currentSet;
    const finished=recent&&book.lastRegular===currentSet.id;
    const open=book.run&&!book.run.submitted;
    const due=pending().filter(k=>book.errors[k].due<=day()).length;
    const active=open||recent;
    const headline=open?book.run.title:recent?names[subjectOf(currentSet)]:'С чего начнём?';
    const sub=open&&expired?'Время вышло':open?'Задание '+(book.run.pos+1)+' из '+book.run.keys.length:
      finished?`${currentSet.year} · ${currentSet.label} · Вариант завершён`:
      recent?`${currentSet.year} · ${currentSet.label} · Задача ${taskPosition(currentSet,last).join(" из ")}`:
      'Выбери класс и открой олимпиаду по любимому предмету.';
    const cards=Object.entries(names).map(([subject,name])=>{
      const set=choose(CATALOG,subject,book.grade);
      const fallback=book.grade<set.grades[0]||book.grade>set.grades.at(-1);
      const label=fallback?'Ближайший вариант':['chip','kit'].includes(subject)?'Последний доступный':'';
      return `<button class="subject-card" type="button" data-learn="subject" data-value="${set.id}">
        <img alt="" src="assets/study/${subject}.svg"><span><strong>${subjectNames[subject]}</strong>
        <span>${name}</span><small>${label?label+'<br>':''}${set.year} · ${set.label}</small></span><b aria-hidden="true">→</b></button>`;
    }).join('');
    $('studyDesk').innerHTML=`
      <section class="desk-intro"><div><div class="desk-kicker">${!open&&finished?'Результаты':active?'Продолжить занятие':'Школьные олимпиады'}</div>
        <h1>${escape(headline)}</h1><p>${escape(sub)}</p>
        <div class="study-actions">${!open&&finished?btn('Итоги варианта →','regular-last',book.lastRegular,'solid'):active?btn(open?(expired?'Посмотреть результат →':'Продолжить →'):'К задаче '+LESSONS[last].number+' →',open?'resume':'go',last,'solid'):field('Мой класс','homeGrade',gradeList(book.grade))}
        ${btn('Выбрать вариант','setup')}</div></div></section>
      <div class="desk-tools">
        ${[['topics','По темам','Тренировка на 10 минут'],['exam','Пробная олимпиада','С таймером или без'],['errors','Мои ошибки',due?'Пора повторить · '+due:'Повторение по дням'],['stats','Мой прогресс','Итоги за неделю']].map(([id,title,desc])=>`<button data-learn="${id}" type="button"><i class="tool-${id}" aria-hidden="true"></i><span><strong>${title}</strong><small>${desc}</small></span></button>`).join('')}
      </div>
      <div class="desk-row"><h2>Предметы</h2>${active?field('Мой класс','homeGrade',gradeList(book.grade)):`<a href="${archive}">Все годы и классы →</a>`}</div>
      <div class="subjects">${cards}</div>
      ${geoCard()}
      <div class="study-actions">
      ${all.length?btn('История занятий · '+all.length,'history'):''}
      ${active&&open&&recent?btn('Вернуться к варианту · '+caption(currentSet),'go',last):''}
      ${latest?btn('Последний результат · '+escape(latest.title),'attempt',latest.id):''}
      ${book.lastRegular&&(!finished||open)?btn('Итоги варианта · '+caption(editions.get(book.lastRegular)),'regular-last',book.lastRegular):''}
      </div><p class="study-small">${escape(accountProfile?.name||'Гость')} · Журнал, пробные работы и Геоквест сохраняются в этом браузере. ${activeProfileId?'Обычные решения также сохраняются в аккаунте.':'Войди в аккаунт для синхронизации решений и участия в рейтинге.'}</p>
      ${!activeProfileId && (recent||book.run)?btn('Очистить гостевой журнал','clear'):''}`;
  }
  function setup(trial=false,subject='math',selected=''){
    const set=editions.get(selected)||choose(CATALOG,subject,book.grade);
    const grade=set.grades[0]<=book.grade&&book.grade<=set.grades.at(-1)?book.grade:set.grades[0];
    panelContext={trial,subject};
    panel(trial?'Пробная олимпиада':'Выбрать вариант',`<div class="study-fields">
      ${field('Предмет и конкурс','studySubject',options(Object.entries(names).map(([id,name])=>[id,subjectNames[id]+' · '+name]),subject))}
      ${field('Класс','studyGrade',gradeList(grade)+'<option value="0">Все классы</option>')}
      ${field('Год и вариант','studySet','')}
      </div>
      ${trial?`<div class="study-fields study-timer"><label>Время в минутах<input id="minutes" inputmode="numeric" type="number" min="1" max="360" aria-describedby="timerTip" placeholder="Без ограничения"></label>
        <small id="timerTip">Оставь поле пустым для работы без таймера.</small></div>`:''}
      <div id="rules" aria-live="polite"></div><p id="audioCheck" role="status"></p>
      <div class="study-actions">${btn(trial?'Начать пробную':'Перейти к задачам','begin','','solid')}${trial?'':btn('Пробная олимпиада','convert')}</div>
      ${trial?`<small class="trial-note">${note}</small>`:''}`);
    fillSets(set.id);
  }
  function fillSets(selected){
    const subject=panelContext.subject=$('studySubject').value;
    const grade=Number($('studyGrade').value);
    const list=CATALOG.filter(s=>subjectOf(s)===subject && (!grade || (s.grades[0]<=grade&&grade<=s.grades.at(-1))))
      .sort((a,b)=>b.year-a.year||a.grades[0]-b.grades[0]);
    const select=$('studySet');
    select.disabled=!list.length;
    select.innerHTML=options(list.map(s=>[s.id,s.year+' · '+s.label]),selected||select.value);
    if(!list.length){
      $('rules').textContent='Для этого класса нет выпусков. Выбери другой класс или «Все классы».';
      $('audioCheck').textContent='';
      $('studyPanel').querySelector('[data-learn=begin]').disabled=true;
      return;
    }
    checkSet();
  }
  async function checkSet(){
    const id=$('studySet').value, trial=panelContext.trial, target=$('rules');
    const start=$('studyPanel').querySelector('[data-learn=begin]');
    start.disabled=true;
    const audio=$('audioCheck');
    audio.textContent='';
    const set=editions.get(id);
    const guidance=trial?'Можно менять ответы и отмечать задания. Разбор откроется после сдачи.'+
      (subjectOf(set)==='golden-fleece'?' Можно искать сведения в источниках.':''):'';
    const showRules=total=>{
      const pairs=total!==set.indices.length;
      target.innerHTML=`<strong>${quantity(total,'задание','задания','заданий')}</strong>${
        pairs?' · <strong>'+quantity(set.indices.length,'ответ','ответа','ответов')+'</strong>. Каждая пара оценивается отдельно.':''}
        ${guidance?'<span>'+guidance+'</span>':' · '+escape(caption(set))}`;
    };
    showRules(set.indices.length);
    try{
      if(trial||subjectOf(set)==='golden-fleece') {
        await loadEdition(id);
        if(!target.isConnected||$('studySet').value!==id)return;
        showRules(visibleTasks(set).length);
      }
      if(trial){
        if(!target.isConnected||$('studySet').value!==id)return;
        const tracks=new Set(set.indices.map(i=>LESSONS[i].audio).filter(Boolean));
        for(const url of tracks){
          audio.textContent='Проверяем запись…';
          await new Promise((resolve,reject)=>{
            const player=new Audio();
            const stop=setTimeout(reject,12000);
            player.onloadeddata=()=>{clearTimeout(stop);resolve();};
            player.onerror=()=>{clearTimeout(stop);reject();};
            player.preload='auto';player.src=url;
          });
          if(!target.isConnected||$('studySet').value!==id)return;
          audio.textContent='Запись для аудирования доступна.';
        }
      }
      start.disabled=false;
    }catch{
      if(target.isConnected&&$('studySet').value===id) audio.innerHTML='Не удалось загрузить вариант или запись. '+btn('Повторить','retry');
    }
  }
  function startSelected(){
    const set=editions.get($('studySet').value);
    if(!panelContext.trial) return go(set.indices[0]);
    const time=$('minutes');
    if(!time.reportValidity())return;
    launch('exam',caption(set),visibleTasks(set).map(keyAt),Number(time.value));
  }
  function themes(grade=book.grade){
    const subjects=new Set();
    const list=topics.map((t,i)=>{
      const set=setOf(t.keys[0]);
      if(!t.keys.every(k=>setOf(k).grades[0]<=grade&&setOf(k).grades.at(-1)>=grade))return '';
      const subject=subjectOf(set);
      subjects.add(subject);
      return `<button class="study-item" data-topic-subject="${subject}" data-learn="topic" data-value="${i}">
        <strong class="topic-title">${escape(t.title)}</strong>
        <b class="topic-level">${escape(t.level)}</b>
        <b class="topic-count">${quantity(t.keys.length,'задание','задания','заданий')}</b>
        <span class="topic-skill">${escape(t.skill)}</span>
        <small>${names[subject]}&nbsp;· ${escape(set.label)}</small>
      </button>`;
    });
    const count=quantity(list.filter(Boolean).length,'тренировка','тренировки','тренировок');
    panel('Тренировки по темам',`<div class="topic-tools">${field('Класс','themeGrade',gradeList(grade))}
        ${subjects.size>1?btn('Все · '+count,'filter-topic'):count}</div>
      ${subjects.size>1?'<div class="topic-filter">'+[...subjects].map(id=>
        btn(`<img src="assets/study/${id}.svg" alt="">${subjectNames[id]}`,'filter-topic',id)).join('')+'</div>':''}
      <h3 class="topic-heading">Выбери тему</h3>
      <div class="study-grid">${list.join('')}</div><small class="trial-note">${note}</small>`,true);
    filterTopics('');
  }
  function filterTopics(id){
    stopListNavigation();
    for(const item of $('studyPanel').querySelectorAll('[data-topic-subject]'))
      item.hidden=!!id&&item.dataset.topicSubject!==id;
    for(const button of $('studyPanel').querySelectorAll('[data-learn=filter-topic]'))
      button.setAttribute('aria-pressed',String(id===button.dataset.value));
    listNavigation('[data-topic-subject]',['тренировка','тренировки','тренировок']);
  }
  function pending(){
    return Object.keys(book.errors).filter(k=>indices.has(k)&&!book.errors[k].done).sort((a,b)=>book.errors[a].due-book.errors[b].due);
  }
  const dateLabel=n=>new Date(n*86400000).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
  function errors(){
    const keys=pending(),due=keys.filter(k=>book.errors[k].due<=day());
    const done=Object.values(book.errors).filter(x=>x.done).length;
    const headline=due.length?'На сегодня · '+quantity(due.length,'задание','задания','заданий'):
      keys.length?'Сегодня повторов нет':'Сейчас повторять нечего';
    panel('Мои ошибки',`<div class="study-highlight">
        <strong>${headline}</strong>
        ${!due.length&&keys.length?`<span>Ближайший повтор · ${dateLabel(book.errors[keys[0]].due)}</span>`:''}
        <span>Закреплено · <b>${done}</b></span>
        ${keys.length?btn('Повторить '+(due.length?'сегодня':'сейчас')+' · '+Math.min(5,due.length||keys.length),'repeat-due','','solid'):''}
      </div>
      <p>Первый повтор — на следующий день. Ещё один через неделю закрепит результат. Можно потренироваться и раньше.</p>
      <small>${note}</small>${keys.map(k=>{
        const e=book.errors[k];
        return `<div class="result-line"><div><strong>${topic(k)?.title||names[subjectOf(setOf(k))]} · № ${k.split('/')[1]}</strong>
        <small>${caption(setOf(k))} · ${dateLabel(e.day)} · ${e.first==null?'Открыт разбор':'Ошибка'}<br>Повтор ${e.wins+1} из 2 · ${e.due<=day()?'сегодня':dateLabel(e.due)}</small></div>${btn('Решить','repeat-one',k)}</div>`;
      }).join('')}`);
  }
  function warmup(keys){
    const todo=repeatList(keys);
    if(todo.length===keys.length)return repeat(keys);
    panel('Порядок повторения','<ol>'+todo.map(k=>'<li>'+(keys.includes(k)?'Повтор':'Разминка')+' · '+
      escape(caption(setOf(k)))+' · № '+k.split('/')[1]+'</li>').join('')+'</ol>'+
      btn('Начать с разминки','mistakes',keys.join(','),'solid')+btn('Только мои ошибки','no-warmup',keys.join(',')));
  }
  function repeatList(keys){
    const seen=new Set(Object.values(book.history).flatMap(row=>Object.keys(row)));
    return StudyCore.sequence(keys,seen);
  }
  function repeat(keys){
    const todo=repeatList(keys);
    launch('repeat','Работа над ошибками',todo,0,keys);
  }
  function stats(){
    const rows=new Map();
    let opened=0,repeats=0,weeklyTotal=0,weeklyCorrect=0;
    for(const [when,events] of Object.entries(book.history)){
      const ago=day()-Number(when);
      if(ago<0||ago>=14)continue;
      for(const [key,[total,correct,views=0,again=0]] of Object.entries(events)){
        if(ago<7){
          opened+=views;repeats+=again;
          weeklyTotal+=total;weeklyCorrect+=correct;
        }
        if(!total)continue;
        if(!indices.has(key))continue;
        const set=setOf(key),group=subjectNames[subjectOf(set)]+' · '+set.label;
        const title=topic(key)?.title, name=group+(title?' · '+title:'');
        if(!rows.has(name))rows.set(name,{group,title,counts:[0,0,0,0]});
        const row=rows.get(name).counts, offset=ago<7?0:2;
        row[offset]+=correct;row[offset+1]+=total;
      }
    }
    // The daily totals include trials and repeated answers. Only regular
    // lessons keep the first check and its correction as separate fields.
    const initial=Object.values(book.results).filter(r=>r.result==='correct'||r.result==='wrong');
    const corrected=initial.filter(r=>r.corrected).length;
    const first=initial.filter(r=>r.result==='correct').length;
    const score=(a,b)=>b?`<b>${a} из ${b}</b>`+
      (b>1?` <span>(${Math.round(a*100/b)}%)</span>`:''):'<span>Нет ответов</span>';
    const history=Array.from(rows.values(),({group,title,counts:[a,b,c,d]})=>`<div class="study-row">
        <div>${title?'<small>'+escape(group)+'</small>':''}<strong>${escape(title||group)}</strong></div>
        <dl class="week-scores">
          <div><dt>Верно за 7 дней</dt><dd>${score(a,b)}</dd></div>
          <div><dt>Неделей ранее</dt><dd>${score(c,d)}</dd></div>
        </dl></div>`).join('');
    const start=`<div class="study-highlight">
        <strong>${initial.length?'За две недели нет ответов':'Как получить первый результат'}</strong>
        <span>Реши задачу и нажми «Проверить ответ».</span>
        ${btn('Выбрать вариант','setup','','solid')}</div>`;
    panel('Мой прогресс',`<small>${escape(accountProfile?.name||'Гость')} · В этом браузере</small>
      <h3>Олимпиады</h3>
      ${rows.size===0?start:''}
      ${initial.length?`<div class="first-scores"><h4>За всё время · обычные варианты</h4>
        <span>Верно с первого раза <b>${first} из ${initial.length}</b></span>
        <span>Исправлено ошибок <b>${corrected}</b></span></div>`:''}
      <div class="week-counts">
        <h4>За последние 7 дней</h4>
        ${weeklyTotal?`<div class="week-total">Верно <b>${weeklyCorrect} из ${weeklyTotal}</b></div>`:''}
        <div class="week-activity">
          <span>Повторы <b>${repeats}</b></span>
          <span>Разборы без ответа <b>${opened}</b></span>
        </div>
      </div>
      ${opened?'<small>Разборы без ответа не снижают результат.</small>':''}
      ${history?'<h4 class="topics-heading">По предметам и темам</h4>'+history:''}
      ${activeProfileId?'<p>Общий рейтинг · '+formatRatingPoints(getProfileRating().points)+'</p>':''}
      <div class="study-actions stats-actions">${btn('Мои ошибки','errors')}${attempts().length?btn('История занятий','history'):''}
      ${activeProfileId?'':btn('Войти в аккаунт','signin')}</div>
      <h3>Геоквест</h3>
      <div class="geo-count"><b>${geoProgress().completed}</b><span>Завершено приключений и испытаний</span></div>
      <small>Результаты не влияют на рейтинг олимпиад.</small>
      <div class="study-actions stats-actions">${voyageLink()}<a href="/#geoquest/journal">Мой журнал →</a></div>
      ${guestGeoKeys().length?'<p>Если раньше ты занимался без входа, можно скопировать свой гостевой журнал Геоквеста в этот профиль.</p>'+btn('Скопировать гостевой журнал','copy-geo'):''}`);
  }
  const groupKey=k=>{
    const lesson=LESSONS[indices.get(k)];
    return lesson.matching?idOf(k)+'/'+lesson.matching.start:k;
  };
  const parts=k=>{
    const l=LESSONS[indices.get(k)];
    return l.matching?setOf(k).indices.filter(i=>LESSONS[i].matching?.start===l.matching.start).map(keyAt):[k];
  };
  function go(i){
    release();
    selectTask(Number(i));
    window.scrollTo(0,0);
  }
  async function launch(mode,title,keys,minutes=0,originals=[]){

    const next={id:crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),started:Date.now(),mode,title,keys,originals,answers:{},steps:{},results:{},flags:{},pos:0};
    await resume(next,minutes);
  }
  async function resume(next=book.run,minutes=0){
    if(!next)return toHome();
    release();
    const version=generation;
    panel('Подготовка заданий','<p role="status">Загружаем материалы…</p>');
    try {
      await Promise.all([...new Set(next.keys.map(idOf))].map(loadEdition));
    }catch{
      if(version===generation)panel('Материалы недоступны','<p>Проверь подключение и попробуй снова.</p>'+btn('На главную','home'));
      return;
    }
    if(version!==generation||!$('studyDialog').open)return;
    $('studyDialog').close();
    if(minutes){next.minutes=minutes;next.end=Date.now()+minutes*60000;}
    run=book.run=next;
    journal.snapshot=run.revision?JSON.stringify(run):null;
    run.keys=[...new Set(run.keys.map(groupKey))];
    run.pos=Math.min(run.pos,run.keys.length-1);
    workspaceTask=null;
    resetFruitWorkspace();
    for(const k of run.keys.flatMap(parts)){
      const i=indices.get(k);
      Object.assign(states[i],{selected:run.answers[k]??null,step:exam()?0:run.steps[k]||0,
        seen:false,elapsed:0,frame:0});
    }
    accountResume=false;
    jump(run.pos);
    if(run.submitted) summary();
    else if(run.end){timer=setInterval(tick,500);tick();}
  }
  function tick(){
    if(!exam()||!run.end)return;
    const left=Math.max(0,Math.ceil((run.end-Date.now())/1000));
    if($('timeLeft'))$('timeLeft').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    if(!left) submit(true);
  }
  function jump(n){
    if(n<0)return;
    if(n>=run.keys.length)return exam()?confirmSubmit():summary();
    $('studyDialog').close();
    run.pos=n;
    if(!save())return;
    selectTask(indices.get(run.keys[n]));
    if(exam()){
      const condition=$('taskCondition').querySelector('summary');
      condition.setAttribute('aria-label',`Задание ${n+1} из ${run.keys.length}. Условие задачи`);
      condition.focus({preventScroll:true});
    }
    window.scrollTo(0,0);
  }
  function saveAnswer(index){
    if(run.submitted)return;
    if(exam()&&run.end&&Date.now()>=run.end)return submit(true);
    const k=keyAt(index);
    run.answers[k]=states[index].selected;
    run.steps[k]=states[index].step;
    save();
  }
  function firstStep(advance){
    // Another tab can have submitted the same regular lesson since we opened
    // it. Read and commit all its parts under one per-profile lock.
    const token=generation, request=navigationRequest, index=task;
    const apply=()=>{
      if(token!==generation || request!==navigationRequest || index!==task ||
         current().step!==0 || run || conflict || globalThis.KenguruAccount?.locked)return;
      book=journal.load();
      advance();
    };
    return navigator.locks ? navigator.locks.request(storageKey,apply) : apply();
  }
  function record(index){
    const k=keyAt(index);
    const store=run||book;
    if(store.results[k]||run?.submitted||conflict)return false;
    const value=states[index].selected;
    const result=gradeAnswer(LESSONS[index],value);
    store.results[k]={result,value};
    if(run?.originals.includes(k)&&result==='correct'&&book.results[k]?.result==='wrong')
      book.results[k].corrected=true;
    StudyCore.record(book,k,result,value,!!run?.originals.includes(k));
    return save();
  }
  function confirmSubmit(){
    const answers=run.keys.flatMap(parts);
    const empty=answers.filter(k=>run.answers[k]==null).length;
    const missing=run.keys.filter(k=>parts(k).some(p=>run.answers[p]==null));
    const flags=run.keys.filter(k=>run.flags[k]);
    const jumpTo=(keys,title,kind)=>{
      const index=run.keys.indexOf(keys[0]);
      const label=`<span>${title}</span><b>${keys.length}</b>`;
      return keys.length?btn(label+`<span>К задаче № ${index+1} →</span>`,'jump',index,kind):`<div>${label}</div>`;
    };
    panel('Сдать работу?',`<div class="submit-totals">Ответов дано <b>${answers.length-empty} из ${answers.length}</b></div>
      ${answers.length!==run.keys.length?`<small>Осталось ответов — ${empty}. Учитывается каждая пара.</small>`:''}
      <div class="submit-checks">
        ${jumpTo(missing,answers.length!==run.keys.length?'Неполные задания':'Пропуски','missing')}
        ${jumpTo(flags,'С флажком','flagged')}
      </div>
      <p>После сдачи откроются ответы и разборы. Изменить результат уже не получится.</p>
      <div class="study-actions">${btn('Сдать работу','submit','','solid')}${missing.length?'':btn('Проверить ещё раз','close')}</div>`);
  }
  function submit(expired=false){
    if(!exam())return;
    if(conflict||journal.changed(run))return changedElsewhere();
    clearInterval(timer);
    for(const k of run.keys.flatMap(parts)){
      const index=indices.get(k);
      states[index].selected=run.answers[k]??null;
      if(states[index].selected!==null)record(index);
    }
    run.submitted=true;
    run.expired=expired;
    save();
    if($('detailZoom').open)$('detailZoom').close();
    header(false);
    render();
    summary();
  }
  function displayValue(k,v){
    const lesson=LESSONS[indices.get(k)];
    return v==null?'—':lesson.textAnswer!==undefined||Number.isInteger(lesson.numericAnswer)?
      escape(v):escape((setOf(k).answerLetters||LETTERS)[v]);
  }
  function summary(){
    if(exam())return confirmSubmit();
    const keys=run?run.keys.flatMap(parts):activeSet().indices.map(keyAt);
    const entries=keys.map(k=>{
      const i=indices.get(k),l=LESSONS[i];
      let row=(run||book).results[k];
      if(!row&&!run){
        const saved=readProgress(k);
        if(saved?.reviewOpened||saved?.seen||saved?.step>0){
          const value=saved.selected;
          row={result:gradeAnswer(l,value),value};
        }
      }
      return {k,l,i,result:row?.result||'skip',value:row?.value};
    });
    const counts=Object.fromEntries(Object.keys(status).map(s=>[s,entries.filter(e=>e.result===s).length]));
    const missed=entries.find(e=>e.result==='skip');
    const wrong=entries.filter(e=>e.result==='wrong').map(e=>e.k);
    if(run&&!run.submitted&&!missed){run.submitted=true;save();}
    if(!run&&!missed){book.lastRegular=selectedDataset;save();}
    const info=run?.expired?'Время вышло. Работа сдана. ':'';
    const title=run?.title??caption(activeSet());
    const more=run?.mode==='topic' && !missed && StudyCore.followUp(run.keys);
    const actions=[
      more?btn('Сложнее · '+escape(more.title),'topic',topics.indexOf(more),'solid'):'',
      missed&&!run?.submitted?btn('К пропуску','inspect',missed.k,'solid'):'',
      wrong.length?btn('Повторить ошибки','mistakes',wrong.join(','))+
        (repeatList(wrong).length>wrong.length?`<details class="warmup-order"><summary>Сначала разминка · Порядок заданий</summary><ol>${repeatList(wrong).map(k=>`<li>${wrong.includes(k)?'Повтор':'Разминка'} · ${escape(caption(setOf(k)))} · № ${k.split('/')[1]}</li>`).join('')}</ol>${btn('Только мои ошибки','no-warmup',wrong.join(','))}</details>`:''):'',
      run?.submitted?btn('Решить заново','retry-run'):run?btn('Завершить','complete'):'',
      !run&&missed?btn('Завершить вариант','finish-regular'):'',
      !run?btn('Решить заново','retry-set'):'',
      btn('На главную','home')].join('');
    panel('Итоги',`<p>${info}${escape(title)}${entries.length!==new Set(keys.map(groupKey)).size?' · Каждая пара считается отдельно.':''}</p>
      <div class="study-score"><strong>${counts.correct} из ${entries.length} верно</strong>
      <div class="score-counts"><span>Ошибок · ${counts.wrong}</span><span>Пропущено · ${counts.skip}</span>
        ${counts.opened?'<span>Разбор без ответа · '+counts.opened+'</span>':''}</div></div>
      <p class="study-small">${run?note:'Учтена первая проверка каждого задания.'}${activeProfileId?' Общий рейтинг · '+formatRatingPoints(getProfileRating().points):''}</p>
      <div class="study-actions">${actions}</div>
      ${entries.map(({k,l,result,value})=>{
        const accepted=l.acceptedNumericAnswers??l.acceptedAnswers??[l.textAnswer??l.numericAnswer??l.answer];
        const reveal=result!=='skip'||run?.submitted;
        const mark={correct:'✓',wrong:'×',skip:'–',opened:'?'}[result];
        return `<div class="result-line ${result}"><div><strong>№ ${l.number} · ${escape(l.title)}</strong>
          <small><b class="result-mark"><span aria-hidden="true">${mark}</span> ${status[result]}</b>
            ${!run&&book.results[k]?.corrected?'<span>Исправлено при повторе</span>':''}
            ${reveal?`${value!=null?'<span>Твой ответ '+displayValue(k,value)+'</span>':''}<span>Ключ ${accepted.map(v=>displayValue(k,v)).join(' / ')}</span>`:''}</small></div>
          ${btn(reveal?'Разбор':'Решить',reveal?'explain':'inspect',k)}</div>`;
      }).join('')}`);
    listNavigation('.result-line',['задание','задания','заданий']);
  }
  function inspect(k,explain){
    const key=groupKey(k);
    if(run)jump(run.keys.indexOf(key));else go(indices.get(key));
    if(explain) navigate(lastStep());
  }
  function finishStep(){
    if(run){jump(run.pos+1);return true;}
    if(task===visibleTasks(activeSet()).at(-1)){summary();return true;}
    return false;
  }
  function list(){
    panel('Задания',`<p>Галочка означает, что ответ выбран. К отмеченным заданиям можно вернуться позже.</p><div class="study-grid">${run.keys.map((k,i)=>{
      const label=LESSONS[indices.get(k)].title;
      return btn((i+1)+'. '+escape(label)+(parts(k).every(p=>run.answers[p]!=null)?' ✓':'')+(run.flags[k]?' · отмечено':''),'jump',i,i===run.pos?'solid':'');
    }).join('')}</div>`,true);
  }
  function decorate(){
    if(onDesk())return;
    const set=activeSet(), k=keyAt(task);
    const bar=$('studyBar');
    bar.hidden=false;
    const last=run?position()===run.keys.length-1:task===visibleTasks(set).at(-1);
    $('nextTask').textContent=last?'Подвести итоги':'Следующая задача →';
    $('next').disabled=false;
    $('skipInvalid').hidden=true;
    $('next').textContent=exam()?(last?'Сдать работу':'Следующая →'):current().step?'Далее →':'Проверить ответ';
    if(exam()){
      $('feedback').textContent='Ответ можно изменить до сдачи.';
      $('chapters').replaceChildren();
    }
    if(!exam())$('taskCondition').querySelector('summary').removeAttribute('aria-label');
    if(!current().step){
      const basic=LESSONS[task].steps[0];
      if(exam()||/самостоятельно/.test(basic[1])||basic[2]==='Выбери ответ и нажми «Далее».'){
        $('sceneTitle').hidden=true;
        $('sceneText').hidden=true;
      }
      if(!exam()){
        $('feedback').textContent=LESSONS[task].matching?matchingProgress():'';
        updateCheck();
      }
    }
    const extra=run?`${btn((run.pos+1)+' / '+run.keys.length+' ▾','list')}
      ${run.pos?btn('← Назад','prev'):''}
      ${exam()?btn(run.flags[k]?'Отмечено':'Отметить','flag',k,run.flags[k]?'marked':''):''}
      <strong id="timeLeft" role="timer"></strong>`:btn('Пробная олимпиада','this-exam');
    bar.innerHTML=`<span>${run?escape(run.title):'<b>'+taskPosition(set,task).join(' / ')+'</b> · '+names[subjectOf(set)]}</span>
      ${extra}${btn(exam()?'Сдать работу':'Итоги','summary','','bar-end')}`;
    bar.querySelector('[data-learn=flag]')?.setAttribute('aria-pressed',String(!!run.flags[k]));
    if(exam()&&run.end> Date.now())tick();
    $('lessonPage').classList.toggle('opening',!current().step);
    const locked=!!run?.submitted;
    $('numericAnswer').disabled=locked;
    if(locked){
      document.querySelectorAll('[data-answer],[data-match]').forEach(input=>input.disabled=true);
      if(!current().step)$('feedback').textContent='Работа сдана. Ответы сохранены.';
    }
    const notice=$('answerVerdict');
    const play=$('play');
    if (play.parentElement!==$('chapterSlot')) $('chapterSlot').append(play);
    if(current().step && notice.previousElementSibling)$('studyResponse').prepend(notice);
    notice.hidden=!current().step||exam();
    if(!notice.hidden){
      const items=parts(k);
      const marks=items.map(p=>gradeAnswer(LESSONS[indices.get(p)],states[indices.get(p)].selected));
      const right=marks.filter(v=>v==='correct').length;
      const viewed=marks.every(v=>v==='opened');
      const ok=right===items.length;
      const corrected=!run && items.length===1 && book.results[k]?.corrected;
      const label=corrected?'Исправлено при повторе':items.length>1?'Верных пар — '+right+' из '+items.length:ok?'Верно!':viewed?(locked?'Ответ пропущен':'Разбор без ответа'):'Пока неверно';
      const different=!run && items.some(p=>book.results[p] && book.results[p].value!==states[indices.get(p)].selected);
      notice.className=corrected||ok?'success':viewed?'viewed':'incorrect';
      notice.innerHTML='<strong>'+label+'</strong>'+
        (corrected?'<span>Здесь показана первая попытка. Её балл сохранён.</span>'+
          (last?btn('Итоги','summary'):btn('К задаче № '+LESSONS[nextTaskIndex()].number,'go',nextTaskIndex())):
        different?'<span>В журнале сохранён первый ответ.</span>':'')+(locked||ok||corrected?'':btn(viewed?'Решить самому':'Ещё раз','again'));
      $('repeat').hidden=locked || !!notice.querySelector('[data-learn=again]');
    }
    if(locked && !current().step)$('next').textContent='К разбору →';
    if(!current().step&&compactNavigation.matches) $('studyResponse').append($('lessonSupplement'));
    if(current().step&&$('lessonPlayer').getBoundingClientRect().top < -40 && !playing)
      $('lessonPlayer').scrollIntoView({block:'start'});
    $('afterStudy').innerHTML=btn('Сообщить об ошибке','report');
  }
  function updateCheck(){
    if(exam()||current().step||run?.submitted)return;
    const invalid=!$('numericEntry').hidden && $('numericAnswer').getAttribute('aria-invalid')==='true';
    $('skipInvalid').hidden=!invalid;
    $('next').disabled=invalid;
    $('next').textContent=!invalid&&current().selected===null&&!LESSONS[task].matching?'Открыть разбор':'Проверить ответ';
  }
  function report(){
    const version=new URL(document.baseURI).pathname.match(/_releases\/([a-f0-9]+)/)?.[1]||'локальная сборка';
    const body=[caption(activeSet()),'Задание № '+LESSONS[task].number+' · '+LESSONS[task].title,
      'https://olympiads.pro/'+taskHash(task),'Шаг '+(current().step+1),'Выпуск '+version].join('\n');
    const url='https://github.com/alex-mt1-lgtm/Kenguru/issues/new?'+new URLSearchParams({title:'Задание '+keyAt(task),body:body+'\n\nЧто нужно исправить?\n'});
    panel('Сообщить об ошибке','<p>Скопируй данные задания или открой форму на GitHub. Сообщение будет публичным. Не указывай личные данные.</p><pre>'+escape(body)+'</pre><a target="_blank" rel="noopener noreferrer" href="'+escape(url)+'">Открыть форму на GitHub →</a>');
  }
  function init(switchingProfile=false){
    indices=new Map(LESSONS.map((l,i)=>[lessonKey(l),i]));
    editions=new Map(CATALOG.map(s=>[s.id,s]));
    // An authenticated start routes only after switchProfile selects its journal.
    if(!switchingProfile)profile();
    window.addEventListener('kenguru:profilelocked',()=>{
      generation++;
      navigationRequest++;
      conflict=true;
      clearInterval(timer);
      clearTimeout(expiryTimer);
    });
    $('studyHome').onclick=toHome;
    $('taskNavigation').addEventListener('toggle',event=>{
      if(event.target.open&&$('studyBar').getBoundingClientRect().top<0)
        $('lessonPage').scrollIntoView({block:'start'});
    });
    $('retryStudySave').onclick=()=>save();
    window.addEventListener('beforeunload',event=>{
      if(globalThis.KenguruAccount?.locked)return;
      for(const store of journals.values()){
        if(store.pending.size)store.flush();
        if(store.pending.size){
          event.preventDefault();
          event.returnValue=true;
          return;
        }
      }
    });
    window.addEventListener('focus',()=>{
      if(journal.pending.size && !conflict)save();
    });
    $('studyDialog').querySelector('.studyClose').onclick=()=>conflict?toHome():$('studyDialog').close();
    document.addEventListener('change',e=>{
      if(e.target.id==='homeGrade'){
        book.grade=Number(e.target.value);save();home();$('homeGrade').focus({preventScroll:true});
      }
      if(e.target.id==='themeGrade')themes(Number(e.target.value));
      if(['studySubject','studyGrade'].includes(e.target.id)) fillSets();
      if(e.target.id==='studySet') checkSet();
    });
    document.addEventListener('click',e=>{
      const button=e.target.closest('[data-learn]');
      if(!button||button.disabled)return;
      const {learn,value:v}=button.dataset;
      switch(learn){
        case 'copy-geo':copyGuestGeo();break;
        case 'attempt':resume(attempts().find(a=>String(a.id)===v));break;
        case 'refresh':location.reload();break;
        case 'history':historyPanel();break;
        case 'signin':$('studyDialog').close();$('accountOpen').click();break;
        case 'again': {
          const key=groupKey(keyAt(task));
          launch('practice',LESSONS[task].title,[key],0,parts(key));
          break;
        }
        case 'go':go(Number(v));break;
        case 'regular-last':{
          const index=editions.get(v).indices[0];
          release();
          Promise.resolve(selectTask(index)).then(()=>{if(task===index)summary();});
          break;
        }
        case 'finish-regular':book.lastRegular=selectedDataset;save();toHome();break;
        case 'retry-run':launch(run.mode,run.title,run.keys,run.minutes||0,run.originals);break;
        case 'retry-set':launch('practice',caption(activeSet()),visibleTasks(activeSet()).map(keyAt));break;
        case 'clear':
          if(!activeProfileId && confirm('Удалить гостевые ответы, пробные работы и журнал ошибок по олимпиадам в этом браузере? Геоквест сохранится.')){
            try { journal.clear();location.reload(); }
            catch { panel("Журнал недоступен","<p>Проверь настройки хранения данных в браузере.</p>"); }
          }
          break;
        case 'home':toHome();break;
        case 'subject':go(editions.get(v).indices[0]);break;
        case 'setup':setup();break;
        case 'exam':setup(true);break;
        case 'this-exam':$('editionMenu').open=false;setup(true,subjectOf(activeSet()),selectedDataset);break;
        case 'convert':setup(true,panelContext.subject,$('studySet').value);break;
        case 'retry':checkSet();break;
        case 'begin':startSelected();break;
        case 'topics':themes();break;
        case 'filter-topic':filterTopics(v);break;
        case 'topic':launch('topic',topics[v].title,topics[v].keys);break;
        case 'errors':errors();break;
        case 'repeat-due':{
          const keys=pending(), due=keys.filter(k=>book.errors[k].due<=day());
          warmup((due.length?due:keys).slice(0,5));break;
        }
        case 'repeat-one':launch('repeat','Работа над ошибками',[v],0,[v]);break;
        case 'no-warmup':launch('repeat','Работа над ошибками',v.split(','),0,v.split(','));break;
        case 'mistakes':repeat(v.split(','));break;
        case 'stats':$('profileMenu').open=false;stats();break;
        case 'close':$('studyDialog').close();break;
        case 'resume':case 'last':resume();break;
        case 'jump':jump(Number(v));break;
        case 'list':list();break;
        case 'prev':jump(run.pos-1);break;
        case 'flag':{
          const marked=run.flags[v]=!run.flags[v];
          if(!save())break;
          button.textContent=marked?'Отмечено':'Отметить';
          button.classList.toggle('marked',marked);
          button.setAttribute('aria-pressed',String(marked));
          break;
        }
        case 'summary':summary();break;
        case 'submit':submit();break;
        case 'complete':run.submitted=true;save();summary();break;
        case 'inspect':case 'explain':inspect(v,learn==='explain');break;
        case 'report':report();break;

      }
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!globalThis.KenguruAccount?.locked)tick();});
    window.addEventListener('storage',event=>{
      if(globalThis.KenguruAccount?.locked)return;
      if(event.key!==storageKey&&!event.key?.startsWith(storageKey+':'))return;
      if(run && !run.submitted && event.key===journal.prefix+run.id && journal.changed(run))changedElsewhere();
      else if(onDesk() && !run){readBook();home();}
    });
    $('studyDialog').addEventListener('cancel',e=>{if(conflict)e.preventDefault();});
    window.addEventListener('pageshow',e=>{if(e.persisted&&!globalThis.KenguruAccount?.locked&&onDesk()){readBook();home();}});
    if(!switchingProfile)route();
  }
  return {attemptId:()=>run?.id,init,profile,home,onDesk,route,updateCheck,saveAnswer,firstStep,record,decorate,exam,finishStep,
    routeProfile(){if(taskInUrl()>=0)return false;route();return true;},
    activate(){header(false);},loading(){header(false);},
    submitted:()=>!!run?.submitted,move:offset=>jump(run.pos+offset),draftId:()=>run?run.id+':':'',
    isolated:()=>!!run,grade:()=>book.grade,
    guestRead:key=>book.guest[key],guestWrite(key,v){book.guest[key]=v;save();}};
})();
