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
