'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const context = {};
for (const path of ['editions/index.js','study-topics.js','study-core.js']) {
  runInNewContext(readFileSync(require.resolve('../dist/' + path),'utf8'), context);
}
const {StudyCore:core, KENGURU_EDITION_INDEX:rows} = context;
const catalog = rows.map(([id,year,grades,,numbers,,subject])=>({id,year,grades,numbers,subject}));

test('a grade can fall in different contest bands',()=>{
  assert.equal(core.choose(catalog,'math',4).id,'2026-3-4');
  assert.equal(core.choose(catalog,'ru',4).id,'2025-medvezhonok-4-5');
  assert.equal(core.choose(catalog,'golden-fleece',6).id,'2026-golden-fleece-5-7');
});
test('practice topics point to real distinct tasks and offer unseen examples',()=>{
  const keys = new Set(catalog.flatMap(row=>row.numbers.map(n=>row.id+'/'+n)));
  const all = core.topics.flatMap(t=>t.keys);
  assert.equal(new Set(all).size,all.length);
  for (const key of all) assert.ok(keys.has(key),key);
  for (const {keys:[a,b,c]} of core.topics) {
    assert.deepEqual([...core.sequence([a],new Set([b]))],[c,a]);
  }
});
test('a first error needs a successful repeat tomorrow and a week later',()=>{
  const book = {errors:{},history:{}};
  const tryAt = (d,ok)=>core.record(book,'task',ok?'correct':'wrong',ok?1:0,true,d);
  tryAt(0,false);
  tryAt(0,true);
  assert.equal(book.errors.task.first,0);
  assert.equal(book.errors.task.wins,0);
  tryAt(1,true);
  assert.equal(book.errors.task.due,8);
  tryAt(7,true);
  assert.equal(book.errors.task.done,false);
  tryAt(8,true);
  assert.equal(book.errors.task.done,true);
  assert.deepEqual([...book.history[0].task],[2,1,0,1]);
});
test('trial scoring respects zero, alternate keys and skipped answers',()=>{
  assert.equal(core.gradeAnswer({answer:0},0),'correct');
  assert.equal(core.gradeAnswer({acceptedAnswers:[0,1]},1),'correct');
  assert.equal(core.gradeAnswer({acceptedNumericAnswers:[12,21]},21),'correct');
  assert.equal(core.gradeAnswer({textAnswer:'B'},'A'),'wrong');
  assert.equal(core.gradeAnswer({answer:0},null),'opened');
});
test('every available subject has a compatible practice for grades 1–11',()=>{
  for(let grade=1;grade<=11;grade++){
    const matches=e=>e.grades[0]<=grade && e.grades.at(-1)>=grade;
    const subjects=new Set(catalog.filter(matches).map(e=>e.subject||'math'));
    for(const topic of core.topics){
      const sets=topic.keys.map(k=>catalog.find(e=>e.id===k.split('/')[0]));
      if(sets.every(matches))subjects.delete(sets[0].subject||'math');
    }
    assert.deepEqual([...subjects],[],String(grade));
  }
});
test('opening explanations does not create a mistake or count as a check',()=>{
  const book={history:{},errors:{}};
  core.record(book,'a','opened',null,false,2);
  assert.deepEqual([...book.history[2].a],[0,0,1]);
  assert.equal(book.errors.a,undefined);
});
test('profile storage isolates attempts, merges edits and rejects a stale revision',()=>{
  const localStorage={};
  Object.defineProperties(localStorage,{
    getItem:{value:key=>localStorage[key]??null},
    setItem:{value:(key,value)=>localStorage[key]=value},
    removeItem:{value:key=>delete localStorage[key]},
  });
  const env={localStorage,structuredClone};
  runInNewContext(readFileSync(require.resolve('../dist/study-journal.js'),'utf8'),env);
  for(const id of ['guest','account:22']){
    const a=new env.StudyJournal(id), b=new env.StudyJournal(id);
    const one=a.load(),two=b.load();
    const run={id:1,keys:['task'],answers:{task:0}};
    one.guest.task='saved';
    assert.ok(a.save(one,run));
    const copy=b.runs()[0];
    two.grade=7;
    two.guest.other='also saved';
    b.save(two);
    run.answers.task=2;
    a.save(one,run);
    assert.equal(b.save(two,copy),false);
    assert.equal(b.runs()[0].answers.task,2);
    assert.equal(a.load().grade,7);
    assert.equal(b.load().guest.task,'saved');
    assert.equal(a.load().guest.other,'also saved');
    run.submitted=true;
    a.save(one,run);
    a.save(one,{id:2,keys:['another']});
    assert.equal(b.runs().length,2);
    assert.equal(b.runs().find(r=>r.id===1).submitted,true);
  }
});

test('the rating index prices every scored answer, including free text',()=>{
  const catalog=JSON.parse(readFileSync(require.resolve('../dist/api/rating-catalog.json'),'utf8'));
  for(const [id,,,,numbers,points] of rows){
    numbers.forEach((n,i)=>{
      const key=id+'/'+n;
      assert.equal(points[i],String(catalog[key]?.[1]??'.'),key);
    });
  }
});

function journalFixture(){
  let full=false;
  const localStorage={};
  Object.defineProperties(localStorage,{
    getItem:{value:key=>localStorage[key]??null},
    setItem:{value:(key,value)=>{
      if(full)throw new Error('QuotaExceeded');
      localStorage[key]=value;
    }},
    removeItem:{value:key=>delete localStorage[key]},
  });
  const env={localStorage,structuredClone};
  runInNewContext(readFileSync(require.resolve('../dist/study-journal.js'),'utf8'),env);
  return {store:localStorage,open:()=>new env.StudyJournal('student'),quota:value=>{full=value;}};
}

test('failed writes survive navigation and flush without double-counting',()=>{
  const {open,quota}=journalFixture();
  const journal=open(),book=journal.load();
  const run={id:'abc',keys:['a','b'],pos:0,answers:{},flags:{},end:123456};
  journal.save(book,run);
  quota(true);
  run.answers.a=0;
  run.flags.a=true;
  run.pos=1;
  core.record(book,'a','correct',0,false,3);
  journal.save(book,run);
  assert.ok(journal.pending.size);
  const loaded=journal.load();
  const copy=journal.runs()[0];
  assert.deepEqual(structuredClone(copy),run);
  quota(false);
  assert.ok(journal.save(loaded,copy));
  assert.equal(journal.pending.size,0);
  const reloaded=open();
  assert.deepEqual(structuredClone(reloaded.runs()[0]),run);
  assert.deepEqual([...reloaded.load().history[3].a],[1,1]);
});

test('offline changes never overwrite a concurrent attempt revision',()=>{
  const {open,quota}=journalFixture();
  const a=open(),b=open(),one=a.load(),two=b.load();
  const run={id:'a',keys:['x'],pos:0};
  a.save(one,run);
  const other=b.runs()[0];
  quota(true);
  run.pos=1;
  a.save(one,run);
  quota(false);
  other.pos=2;
  b.save(two,other);
  assert.equal(a.save(one,run),false);
  assert.equal(b.runs()[0].pos,2);
});

test('old and new releases can resume the same attempt without removing the others',()=>{
  const {open,store}=journalFixture();
  const old={id:1,keys:['a','b'],answers:{a:4},flags:{a:true},pos:1,end:12345};
  store.student=JSON.stringify({run:old});
  const journal=open(),book=journal.load();
  const run=journal.runs()[0];
  journal.save(book,{...old,id:2});
  run.answers.b=3;
  journal.save(book,run);
  const legacy=JSON.parse(store.student);
  assert.deepEqual(legacy.run,structuredClone(run));
  legacy.run.answers.b=1;
  store.student=JSON.stringify(legacy);
  const returned=open();
  returned.load();
  assert.equal(returned.runs().length,2);
  const updated=returned.runs().find(a=>a.id===1);
  assert.equal(updated.answers.b,1);
  assert.equal(updated.end,12345);
  assert.equal(updated.flags.a,true);
  assert.equal(journal.save(book,{...run,pos:0}),false);
});

test('quota retry preserves another lesson, grade and daily totals without a false trial conflict',()=>{
  const {open,quota,store}=journalFixture();
  const a=open(),one=a.load();
  const run={id:'trial',keys:['a','b'],pos:0,answers:{},flags:{}};
  a.save(one,run);
  const b=open(),two=b.load();
  quota(true);
  run.answers.a=4;
  run.flags.a=true;
  run.pos=1;
  core.record(one,'a','correct',4,false,3);
  a.save(one,run);
  quota(false);
  two.grade=9;
  two.guest.b='saved';
  core.record(two,'b','wrong',0,false,3);
  b.save(two);
  assert.ok(a.save(one,run));
  assert.ok(a.save(one,run));
  assert.equal(a.pending.size,0);
  const other=open(),book=other.load();
  assert.equal(book.grade,9);
  assert.equal(book.guest.b,'saved');
  assert.deepEqual([...book.history[3].a],[1,1]);
  assert.deepEqual([...book.history[3].b],[1,0]);
  assert.deepEqual(structuredClone(other.runs()[0]),run);
  assert.deepEqual(JSON.parse(store.student).run,run);
});

test('the first regular result wins across tabs, including a delayed quota retry',()=>{
  for(const delayed of [false,true])for(const correct of [false,true]){
    const {open,quota}=journalFixture();
    const a=open(),b=open(),one=a.load(),two=b.load();
    const answer=(book,ok,day)=>{
      const result=ok?'correct':'wrong',value=ok?4:0;
      book.results.x={result,value};
      core.record(book,'x',result,value,false,day);
    };
    answer(two,!correct,4);
    if(delayed){
      quota(true);
      b.save(two);
      quota(false);
    }
    answer(one,correct,3);
    a.save(one);
    assert.ok(b.save(two));
    assert.equal(b.pending.size,0);
    const saved=open().load();
    assert.equal(saved.results.x.value,correct?4:0);
    assert.equal(!!saved.errors.x,!correct);
    assert.deepEqual(structuredClone(saved.history),{3:{x:[1,Number(correct)]}});
  }
});

test('each senior grade has a harder follow-up for every subject without repeated tasks',()=>{
  const set = key=>catalog.find(row=>row.id===key.split('/')[0]);
  for(let grade=6;grade<=11;grade++){
    const subjects=new Set();
    for(const t of core.topics){
      const edition=set(t.keys[0]);
      if(grade<edition.grades[0] || grade>edition.grades.at(-1))continue;
      const more=core.followUp(t.keys);
      if(!more)continue;
      assert.equal(more.level,'Вызов');
      assert.ok(more.keys.every(k=>set(k).id===edition.id && !t.keys.includes(k)));
      subjects.add(edition.subject||'math');
    }
    assert.equal(subjects.size,6);
  }
});
