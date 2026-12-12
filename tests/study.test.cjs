'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const context = {};
for (const path of ['editions/index.js','study-core.js']) {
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
  assert.deepEqual([...book.history[0].task],[2,1]);
});
test('trial scoring respects zero, alternate keys and skipped answers',()=>{
  assert.equal(core.gradeAnswer({answer:0},0),'correct');
  assert.equal(core.gradeAnswer({acceptedAnswers:[0,1]},1),'correct');
  assert.equal(core.gradeAnswer({acceptedNumericAnswers:[12,21]},21),'correct');
  assert.equal(core.gradeAnswer({textAnswer:'B'},'A'),'wrong');
  assert.equal(core.gradeAnswer({answer:0},null),'opened');
});
