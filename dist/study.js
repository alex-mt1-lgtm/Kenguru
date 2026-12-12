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
  const note = 'Сохраняется в этом браузере. На общий рейтинг не влияет.';
  const btn = (text,action,value='',kind='') =>
    `<button type="button" class="learn-btn ${kind}" data-learn="${action}" data-value="${escape(value)}">${text}</button>`;
  const options = (items,value)=>items.map(([k,v])=>`<option value="${escape(k)}" ${k==value?'selected':''}>${escape(v)}</option>`).join('');
  const gradeList = value=>options(Array.from({length:11},(_,i)=>[i+1,(i+1)+' класс']),value);
  const field = (title,id,items)=>`<label>${title}<select id="${id}">${items}</select></label>`;
  function save(){
    try {
      localStorage.setItem(storageKey, JSON.stringify(book));
      $('studyWarning').hidden=true;
    } catch {
      $('studyWarning').textContent='Браузер не сохранил журнал занятий. Не закрывай вкладку до конца работы.';
      $('studyWarning').hidden=false;
    }
  }
  function profile(){
    generation++;
    run=null;
    clearInterval(timer);
    $('studyDialog').close();
    storageKey='olympiads:study:1:'+(activeProfileId||'guest');
    let data;
    try { data=JSON.parse(localStorage.getItem(storageKey)); } catch {}
    book={grade:4,guest:{},history:{},errors:{},results:{},...data};
    if(!Number.isInteger(book.grade)||book.grade<1||book.grade>11) book.grade=4;
    if(book.run && !book.run.keys?.every(k=>indices.has(k))) delete book.run;
  }
  function panel(title,html,wide=false){
    pause();
    const dialog=$('studyDialog');
    dialog.classList.toggle('wide',wide);
    $('studyPanel').innerHTML='<h2 id="panelTitle" tabindex="-1">'+escape(title)+'</h2>'+html;
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    $('panelTitle').focus({preventScroll:true});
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
    if(location.hash==='#study' && book.run) return resume();
    home();
  }
  function toHome(){
    if(location.hash) history.pushState(null,'',location.pathname+location.search);
    route();
    window.scrollTo(0,0);
  }
  function home(){
    header(true);
    const last=savedTaskIndex();
    const currentSet=last>=0?setOf(keyAt(last)):null;
    const recent=!!currentSet;
    const open=book.run&&!book.run.submitted;
    const due=pending().filter(k=>book.errors[k].due<=day()).length;
    const active=open||recent;
    const headline=open?book.run.title:recent?names[subjectOf(currentSet)]:'С чего начнём?';
    const sub=open?'Задание '+(book.run.pos+1)+' из '+book.run.keys.length:
      recent?`${currentSet.year} · ${currentSet.label} · Задача ${LESSONS[last].number} из ${currentSet.indices.length}`:
      'Выбери класс и открой олимпиаду по любимому предмету.';
    const cards=Object.entries(names).map(([subject,name])=>{
      const set=choose(CATALOG,subject,book.grade);
      const fallback=book.grade<set.grades[0]||book.grade>set.grades.at(-1);
      return `<button class="subject-card" type="button" data-learn="subject" data-value="${set.id}">
        <img alt="" src="assets/study/${subject}.svg"><span><strong>${subjectNames[subject]}</strong>
        <span>${name}</span><small>${fallback?'Ближайший вариант · ':''}${set.year} · ${set.label}</small></span><b aria-hidden="true">→</b></button>`;
    }).join('');
    $('studyDesk').innerHTML=`
      <section class="desk-intro"><div><div class="desk-kicker">${active?'Продолжить занятие':'Школьные олимпиады'}</div>
        <h1>${escape(headline)}</h1><p>${escape(sub)}</p>
        <div class="study-actions">${active?btn(open?'Продолжить →':'К задаче '+LESSONS[last].number+' →',open?'resume':'go',last,'solid'):field('Мой класс','homeGrade',gradeList(book.grade))}
        ${btn('Выбрать вариант','setup')}</div></div></section>
      <div class="desk-tools">
        ${[['topics','По темам','Тренировка на 10 минут'],['exam','Пробная олимпиада','С таймером или без'],['errors','Мои ошибки',due?'Пора повторить · '+due:'Повторение по дням'],['stats','Мой прогресс','Итоги за неделю']].map(([id,title,desc])=>`<button data-learn="${id}" type="button"><i class="tool-${id}" aria-hidden="true"></i><span><strong>${title}</strong><small>${desc}</small></span></button>`).join('')}
      </div>
      <div class="desk-row"><h2>Предметы</h2>${active?field('Мой класс','homeGrade',gradeList(book.grade)):'<a href="/archive.html">Все годы и классы →</a>'}</div>
      <div class="subjects">${cards}</div>
      ${active&&open&&recent?btn('Вернуться к варианту · '+caption(currentSet),'go',last):''}
      ${book.run?.submitted?btn('Последний результат · '+escape(book.run.title),'last'):''}
      ${book.lastRegular?btn('Итоги варианта · '+caption(editions.get(book.lastRegular)),'regular-last',book.lastRegular):''}
      <p class="study-small">Журнал занятий и пробные работы хранятся в этом браузере. ${activeProfileId?'Обычные решения также сохраняются в аккаунте.':'Войди в аккаунт для синхронизации решений и участия в рейтинге.'}</p>
      ${!activeProfileId && (recent||book.run)?btn('Очистить гостевой журнал','clear'):''}`;
  }
  function setup(trial=false,subject='math',selected=''){
    const set=editions.get(selected)||choose(CATALOG,subject,book.grade);
    const list=CATALOG.filter(s=>subjectOf(s)===subject).sort((a,b)=>b.year-a.year||a.grades[0]-b.grades[0]);
    const preferred=list.filter(s=>s.grades[0]<=book.grade&&s.grades.at(-1)>=book.grade);
    const opt=s=>[s.id,s.year+' · '+s.label];
    panelContext={trial,subject};
    panel(trial?'Пробная олимпиада':'Выбрать вариант',`<div class="study-fields">
      ${field('Конкурс','studySubject',options(Object.entries(names),subject))}
      ${field('Вариант','studySet',`<optgroup label="Для ${book.grade} класса">${options(preferred.map(opt),set.id)}</optgroup><optgroup label="Другие классы">${options(list.filter(s=>!preferred.includes(s)).map(opt),set.id)}</optgroup>`)}
      ${trial?'<label>Время в минутах<input id="minutes" inputmode="numeric" type="number" min="1" max="360" placeholder="Без ограничения"></label>':''}</div>
      <p id="rules"></p><p id="audioCheck" role="status"></p>
      <div class="study-actions">${btn(trial?'Начать пробную':'Перейти к задачам','begin','','solid')}${trial?'':btn('Пробная олимпиада','convert')}</div>`);
    checkSet();
  }
  async function checkSet(){
    const id=$('studySet').value, trial=panelContext.trial, target=$('rules');
    const start=$('studyPanel').querySelector('[data-learn=begin]');
    start.disabled=true;
    const audio=$('audioCheck');
    audio.textContent='';
    const set=editions.get(id);
    target.textContent=caption(set)+' · Заданий по буклету — '+set.indices.length+'. '+(trial?
      'Можно менять ответы и отмечать задания. Разбор откроется после сдачи. '+(subjectOf(set)==='golden-fleece'?'Можно искать сведения в источниках. ':'')+'Оставь поле пустым для работы без таймера. '+note:'');
    try{
      if(trial) {
        await loadEdition(id);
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
  function themes(){
    const list=topics.map((t,i)=>{
      const set=setOf(t.keys[0]);
      return `<button class="study-item" data-learn="topic" data-value="${i}"><strong>${t.title}</strong>
        <span>${t.skill}</span><small>${names[subjectOf(set)]} · ${set.label} · ${t.level} · Заданий — ${t.keys.length}</small></button>`;
    });
    panel('Тренировки по темам','<p>Выбери короткую подборку. '+note+'</p><div class="study-grid">'+list.join('')+'</div>',true);
  }
  function pending(){
    return Object.keys(book.errors).filter(k=>indices.has(k)&&!book.errors[k].done).sort((a,b)=>book.errors[a].due-book.errors[b].due);
  }
  const dateLabel=n=>new Date(n*86400000).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
  function errors(){
    const keys=pending(),due=keys.filter(k=>book.errors[k].due<=day());
    const done=Object.values(book.errors).filter(x=>x.done).length;
    panel('Мои ошибки',`<p>Первый повтор — на следующий день. Ещё один через неделю закрепит результат. Можно потренироваться и раньше. ${note}</p>
      ${keys.length?btn('Повторить '+(due.length?'сегодня':'сейчас')+' · '+Math.min(5,due.length||keys.length),'repeat-due','','solid'):'<p>Сейчас повторять нечего.</p>'}
      <p>Закреплено · ${done}</p>${keys.map(k=>{
        const e=book.errors[k];
        return `<div class="result-line"><div><strong>${topic(k)?.title||names[subjectOf(setOf(k))]} · № ${k.split('/')[1]}</strong>
        <small>${caption(setOf(k))} · ${dateLabel(e.day)} · ${e.first==null?'Открыт разбор':'Ошибка'}<br>Повтор ${e.wins+1} из 2 · ${e.due<=day()?'сегодня':dateLabel(e.due)}</small></div>${btn('Решить','repeat-one',k)}</div>`;
      }).join('')}`);
  }
  function repeat(keys){
    const seen=new Set(Object.values(book.history).flatMap(row=>Object.keys(row)));
    const todo=StudyCore.sequence(keys,seen);
    launch('repeat','Работа над ошибками',todo,0,keys);
  }
  function stats(){
    const rows=new Map();
    for(const [when,events] of Object.entries(book.history)){
      const ago=day()-Number(when);
      if(ago<0||ago>=14)continue;
      for(const [key,[total,correct]] of Object.entries(events)){
        if(!indices.has(key))continue;
        const set=setOf(key),name=subjectNames[subjectOf(set)]+' · '+set.label+(topic(key)?' · '+topic(key).title:'');
        if(!rows.has(name))rows.set(name,[0,0,0,0]);
        const row=rows.get(name), offset=ago<7?0:2;
        row[offset]+=correct;row[offset+1]+=total;
      }
    }
    const ratio=(a,b)=>b?a+' из '+b+' ('+Math.round(a*100/b)+'%)':'—';
    panel('Мой прогресс',`<p>Верные ответы из всех проверок за последние 7 дней и неделю до этого. Учитываются повторы, пробные работы и открытые разборы. Данные этого браузера.</p>
      ${rows.size?Array.from(rows,([name,[a,b,c,d]])=>`<div class="study-row"><strong>${name}</strong><small>Сейчас · ${ratio(a,b)}　Раньше · ${ratio(c,d)}</small><progress max="${b||1}" value="${a}"></progress></div>`).join(''):'<p>После первой проверки здесь появится результат.</p>'}
      ${activeProfileId?'<p>Общий рейтинг · '+formatRatingPoints(getProfileRating().points)+'</p>':''}
      ${btn('Мои ошибки','errors')}`);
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
    if(book.run&&!book.run.submitted&&!confirm('Начать новую тренировку? Текущая незавершённая тренировка будет заменена.'))return;
    const next={id:Date.now(),mode,title,keys,originals,answers:{},steps:{},results:{},flags:{},pos:0};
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
    if(minutes) next.end=Date.now()+minutes*60000;
    run=book.run=next;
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
    save();
    selectTask(indices.get(run.keys[n]));
    window.scrollTo(0,0);
  }
  function saveAnswer(index){
    if(exam()&&run.end&&Date.now()>=run.end)return submit(true);
    const k=keyAt(index);
    if(!run.submitted) run.answers[k]=states[index].selected;
    run.steps[k]=states[index].step;
    save();
  }
  function record(index){
    const k=keyAt(index);
    const store=run||book;
    if(store.results[k]||run?.submitted)return;
    const value=states[index].selected;
    const result=gradeAnswer(LESSONS[index],value);
    store.results[k]={result,value};
    StudyCore.record(book,k,result,value,!!run?.originals.includes(k));
    save();
  }
  function confirmSubmit(){
    const missing=run.keys.filter(k=>parts(k).some(p=>run.answers[p]==null));
    const flags=run.keys.filter(k=>run.flags[k]).length;
    panel('Сдать работу?',`<p>Без полного ответа · ${missing.length}. С флажком · ${flags}.</p>
      <p>После сдачи откроются ответы и разборы. Изменить результат уже не получится.</p>
      <div class="study-actions">${btn('Сдать работу','submit','','solid')}${missing.length?btn('К пропуску','jump',run.keys.indexOf(missing[0])):btn('Проверить ещё раз','close')}</div>`);
  }
  function submit(expired=false){
    if(!exam())return;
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
    const actions=[
      missed&&!run?.submitted?btn('К пропуску','inspect',missed.k,'solid'):'',
      wrong.length?btn('Повторить ошибки','mistakes',wrong.join(',')):'',
      run&&!run.submitted?btn('Завершить','complete'):'',
      !run&&missed?btn('Завершить вариант','finish-regular'):'',
      !run?btn('Решить заново','retry-set'):'',
      btn('На главную','home')].join('');
    panel('Итоги',`<p>${info}${escape(title)}${entries.length!==new Set(keys.map(groupKey)).size?' · Каждая пара считается отдельно.':''}</p>
      <div class="study-score"><strong>${counts.correct} из ${entries.length} верно</strong>
      <span>Ошибок — ${counts.wrong} · Разбор без ответа — ${counts.opened} · Пропущено — ${counts.skip}</span></div>
      <p class="study-small">${run?note:'Учтена первая проверка каждого задания.'}${activeProfileId?' Общий рейтинг · '+formatRatingPoints(getProfileRating().points):''}</p>
      <div class="study-actions">${actions}</div>
      ${entries.map(({k,l,result,value})=>{
        const accepted=l.acceptedNumericAnswers??l.acceptedAnswers??[l.textAnswer??l.numericAnswer??l.answer];
        const reveal=result!=='skip'||run?.submitted;
        return `<div class="result-line ${result}"><div><strong>№ ${l.number} · ${escape(l.title)}</strong>
          <small>${status[result]}${reveal?' · Твой ответ '+displayValue(k,value)+' · Ключ '+accepted.map(v=>displayValue(k,v)).join(' / '):''}</small></div>
          ${btn(reveal?'Разбор':'Решить',reveal?'explain':'inspect',k)}</div>`;
      }).join('')}`);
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
    $('next').textContent=exam()?(last?'Сдать работу':'Следующая →'):current().step?'Далее →':'Проверить ответ';
    if(exam()){
      $('feedback').textContent='Ответ можно изменить до сдачи.';
      $('chapters').replaceChildren();
    }
    if(!current().step){
      const basic=LESSONS[task].steps[0];
      if(exam()||/самостоятельно/.test(basic[1])||basic[2]==='Выбери ответ и нажми «Далее».'){
        $('sceneTitle').hidden=true;
        $('sceneText').hidden=true;
      }
      if(!exam()){
        $('feedback').textContent=LESSONS[task].matching?'Подбери ответ к каждому рисунку.':'';
        updateCheck();
      }
    }
    const extra=run?`${btn((run.pos+1)+' / '+run.keys.length+' ▾','list')}
      ${run.pos?btn('← Назад','prev'):''}
      ${exam()?btn(run.flags[k]?'Отмечено':'Отметить','flag',k,run.flags[k]?'marked':''):''}
      <strong id="timeLeft" role="timer"></strong>`:btn('Пробная олимпиада','this-exam');
    bar.innerHTML=`<span>${run?escape(run.title):'<b>'+LESSONS[task].number+' / '+set.indices.length+'</b> · '+names[subjectOf(set)]}</span>
      ${extra}${btn(exam()?'Сдать работу':'Итоги','summary','','bar-end')}`;
    $('lessonPage').classList.toggle('opening',!current().step);
    if(!current().step&&compactNavigation.matches) $('studyResponse').append($('lessonSupplement'));
    if(current().step&&$('lessonPlayer').getBoundingClientRect().top < -40 && !playing)
      $('lessonPlayer').scrollIntoView({block:'start'});
    $('afterStudy').innerHTML=btn('Сообщить об ошибке','report');
  }
  function updateCheck(){
    if(exam()||current().step)return;
    $('next').textContent=current().selected===null&&!LESSONS[task].matching?'Открыть разбор':'Проверить ответ';
  }
  function report(){
    const version=new URL(document.baseURI).pathname.match(/_releases\/([a-f0-9]+)/)?.[1]||'локальная сборка';
    const body=[caption(activeSet()),'Задание № '+LESSONS[task].number+' · '+LESSONS[task].title,
      'https://olympiads.pro/'+taskHash(task),'Шаг '+(current().step+1),'Выпуск '+version].join('\n');
    const url='https://github.com/alex-mt1-lgtm/Kenguru/issues/new?'+new URLSearchParams({title:'Задание '+keyAt(task),body:body+'\n\nЧто нужно исправить?\n'});
    panel('Сообщить об ошибке','<p>Скопируй данные задания или открой форму на GitHub. Сообщение будет публичным. Не указывай личные данные.</p><pre>'+escape(body)+'</pre><a target="_blank" rel="noopener noreferrer" href="'+escape(url)+'">Открыть форму на GitHub →</a>');
  }
  function init(){
    indices=new Map(LESSONS.map((l,i)=>[lessonKey(l),i]));
    editions=new Map(CATALOG.map(s=>[s.id,s]));
    profile();
    $('studyHome').onclick=toHome;
    $('studyDialog').querySelector('.studyClose').onclick=()=>$('studyDialog').close();
    document.addEventListener('change',e=>{
      if(e.target.id==='homeGrade'){
        book.grade=Number(e.target.value);save();home();$('homeGrade').focus({preventScroll:true});
      }
      if(e.target.id==='studySubject') setup(panelContext.trial,e.target.value);
      if(e.target.id==='studySet') checkSet();
    });
    document.addEventListener('click',e=>{
      const button=e.target.closest('[data-learn]');
      if(!button||button.disabled)return;
      const {learn,value:v}=button.dataset;
      switch(learn){
        case 'go':go(Number(v));break;
        case 'regular-last':{
          const index=editions.get(v).indices[0];
          release();
          Promise.resolve(selectTask(index)).then(()=>{if(task===index)summary();});
          break;
        }
        case 'finish-regular':book.lastRegular=selectedDataset;save();toHome();break;
        case 'retry-set':launch('practice',caption(activeSet()),visibleTasks(activeSet()).map(keyAt));break;
        case 'clear':
          if(!activeProfileId && confirm('Удалить гостевые ответы, статистику и журнал ошибок в этом браузере?')){
            try { localStorage.removeItem(storageKey);location.reload(); }
            catch { panel("Журнал недоступен","<p>Проверь настройки хранения данных в браузере.</p>"); }
          }
          break;
        case 'home':toHome();break;
        case 'subject':go(editions.get(v).indices[0]);break;
        case 'setup':setup();break;
        case 'exam':setup(true);break;
        case 'this-exam':setup(true,subjectOf(activeSet()),selectedDataset);break;
        case 'convert':setup(true,panelContext.subject,$('studySet').value);break;
        case 'retry':checkSet();break;
        case 'begin':startSelected();break;
        case 'topics':themes();break;
        case 'topic':launch('topic',topics[v].title,topics[v].keys);break;
        case 'errors':errors();break;
        case 'repeat-due':{
          const keys=pending(), due=keys.filter(k=>book.errors[k].due<=day());
          repeat((due.length?due:keys).slice(0,5));break;
        }
        case 'repeat-one':repeat([v]);break;
        case 'mistakes':repeat(v.split(','));break;
        case 'stats':stats();break;
        case 'close':$('studyDialog').close();break;
        case 'resume':case 'last':resume();break;
        case 'jump':jump(Number(v));break;
        case 'list':list();break;
        case 'prev':jump(run.pos-1);break;
        case 'flag':run.flags[v]=!run.flags[v];save();decorate();break;
        case 'summary':summary();break;
        case 'submit':submit();break;
        case 'complete':run.submitted=true;save();summary();break;
        case 'inspect':case 'explain':inspect(v,learn==='explain');break;
        case 'report':report();break;

      }
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
    route();
  }
  return {init,profile,home,onDesk,route,updateCheck,saveAnswer,record,decorate,exam,finishStep,
    routeProfile(){if(taskInUrl()>=0)return false;route();return true;},
    activate(){header(false);},loading(){header(false);},
    submitted:()=>!!run?.submitted,move:offset=>jump(run.pos+offset),draftId:()=>run?run.id+':':'',
    isolated:()=>!!run,grade:()=>book.grade,
    guestRead:key=>book.guest[key],guestWrite(key,v){book.guest[key]=v;save();}};
})();
