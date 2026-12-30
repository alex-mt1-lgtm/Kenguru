'use strict';

// Deliberately curated, independent of the points used by the leaderboard.
globalThis.StudyCore = (() => {
  const topics = [
    ['Площади фигур','Сравниваем части и считаем клетки','Старт',['2024-3-4/1','2011-3-4/11','2012-3-4/3','2024-3-4/3']],
    ['Фигуры из частей','Достраиваем квадрат и ищем нужную деталь','Практика',['2025-3-4/16','2025-3-4/13','2024-3-4/8']],
    ['Кубики','Считаем грани и восстанавливаем постройки','Вызов',['2025-3-4/5','2024-3-4/7','2024-3-4/24']],
    ['Значение слова','Выбираем слово по контексту','Старт',[1,2,3,4].map(n=>'2025-medvezhonok-4-5/'+n)],
    ['Состав слова','Ищем корни, приставки и постфиксы','Практика',[19,25,27].map(n=>'2025-medvezhonok-4-5/'+n)],
    ['Ударение','Сравниваем произношение слов','Вызов',['2022-medvezhonok-4-5/22','2007-medvezhonok-4-5/10','2006-medvezhonok-4-5/5']],
    ['Listening','Слушаем разговор и замечаем детали','Старт',[1,2,3,4,5].map(n=>'2025-british-bulldog-3-4/'+n)],
    ['Reading','Находим в тексте сведения о Лондоне','Практика',[6,7,8,9,10].map(n=>'2025-british-bulldog-3-4/'+n)],
    ['Verbs in context','Выбираем форму глагола по смыслу','Практика',[11,12,13,14,15].map(n=>'2025-british-bulldog-3-4/'+n)],
    ['Слова и коды','Восстанавливаем последовательности букв','Практика',[3,9,10,12].map(n=>'2024-kit-4-5/'+n)],
    ['Архитектура','Сравниваем постройки и их детали','Вызов',[24,25,26,27].map(n=>'2025-golden-fleece-3-4/'+n)],
    ['Материки и океаны','Ориентируемся по берегам материков','Старт',['2020-chip-3-4/2','2019-chip-3-4/2','2017-chip-3-4/2','2018-chip-3-4/2']],
  ].map(([title,skill,level,keys])=>({title,skill,level,keys}));
  topics.push(...(globalThis.StudyTopics||[]));
  const followUp = keys => {
    const first = topics.find(t=>t.keys.length===keys.length&&t.keys.every((k,i)=>k===keys[i]));
    if (!first || first.level==='Вызов') return;
    const edition = first.keys[0].split('/')[0];
    return topics.find(t=>t.level==='Вызов' && t.keys.every(k=>k.startsWith(edition+'/') && !keys.includes(k)));
  };
  const topic = key => topics.find(t=>t.keys.includes(key));
  function choose(catalog, subject, grade) {
    const distance = entry => Math.max(entry.grades[0]-grade,grade-entry.grades.at(-1),0);
    return catalog.filter(x=>(x.subject || 'math')===subject)
      .sort((a,b)=>distance(a)-distance(b)||b.year-a.year||a.grades.length-b.grades.length)[0];
  }
  function gradeAnswer(lesson,value) {
    if(value == null) return 'opened';
    const accepted = lesson.acceptedNumericAnswers ?? lesson.acceptedAnswers ??
      [lesson.textAnswer ?? lesson.numericAnswer ?? lesson.answer];
    return accepted.includes(value) ? 'correct' : 'wrong';
  }
  const day = (now=new Date()) => Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
  function record(book,key,result,value,repeat=false,today=day()) {
    const prior = book.errors[key];
    const row = book.history[today] ??= {};
    const counts = row[key] ??= [0,0];
    if(result==='opened'){
      counts[2]=(counts[2]||0)+1;
      return;
    }
    if(repeat && prior){
      counts[2]??=0;
      counts[3]=(counts[3]||0)+1;
    }
    counts[0]++;
    if(result==='correct') counts[1]++;
    if(result!=='correct') {
      if(!prior || prior.done) book.errors[key]={first:value,day:today};
      Object.assign(book.errors[key],{wins:0,due:today+1});
    } else if(repeat && prior && !prior.done && today>=prior.due) {
      prior.wins++;
      prior.done=prior.wins>=2;
      prior.due=today+7;
    }
  }
  function sequence(keys, visited) {
    const list=[];
    for (const key of keys) {
      const other=topic(key)?.keys.find(k=>!visited.has(k)&&!keys.includes(k)&&!list.includes(k));
      if(other) list.push(other);
      list.push(key);
    }
    return list;
  }
  return {topics,topic,followUp,choose,gradeAnswer,day,record,sequence};
})();
