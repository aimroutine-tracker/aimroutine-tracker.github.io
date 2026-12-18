import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize, scenarioKey, coachingCsv, trainingDays, rangeFor, impact} from '../social-analysis.mjs';

const day = n => '2026-12-' + String(n).padStart(2,'0');
const result = (n, score, exercise = 'Precision', software = 'Aim Lab') =>
  ({date:day(n),software,exercise,durationSeconds:60,accuracy:score,score});

test('comparable samples require an identical title, trainer and protocol', () => {
  const games = Array.from({length:6}, (_, i) => result(i + 1, i * 10));
  const other = result(7, 99, 'Precision', 'Oblivity');
  const longer = {...games[0], durationSeconds:90};
  assert.notEqual(scenarioKey(games[0]), scenarioKey(other));
  assert.notEqual(scenarioKey(games[0]), scenarioKey(longer));
  const summary = summarize([...games,other,longer]);
  assert.equal(summary.seconds, 510);
  assert.equal(summary.scenarios.length, 3);
  assert.equal(summary.scenarios[0].change, 30);
  assert.equal(summary.scenarios[0].record, 50);
  assert.equal(summary.scenarios[1].change, null);
  assert.equal(summarize([result(3, null)]).scenarios[0].record, null);
  assert.equal(summarize([result(3, 0)]).scenarios[0].record, 0);
});

test('multiple sessions per day count once for regularity, never extrapolate from missing days', () => {
  const stats = summarize([result(2, 0),result(2, 0),result(3, null),result(5, 96)]);
  assert.equal(stats.days, 3);
  assert.equal(stats.longest, 2);
  assert.deepEqual(trainingDays(stats.rows).map(row=>row.seconds), [120,60,60]);
  assert.equal(summarize([]).longest, 0);
  assert.equal(summarize([]).seconds, 0);
});

test('rolling calendar periods include both endpoints and reject inverted custom ranges', () => {
  const today = '2026-03-01';
  assert.deepEqual(rangeFor(7,today), {from:'2026-02-23',to:today});
  assert.deepEqual(rangeFor(1,today), {from:today,to:today});
  assert.throws(()=>rangeFor('custom',today,'2026-03-01','2026-01-01'));
  assert.throws(()=>rangeFor('custom',today,'2026-02-29','2026-03-01'));
});

test('CSV exports escape spreadsheet formulas, delimiters, newlines and embedded quotes', () => {
  assert.equal(coachingCsv([[' =danger', 'hello;"quote"', 'a\nb', -1, null]]), '\ufeff"\' =danger";"hello;""quote""";"a\nb";"-1";""');
});

test('impact comparison partitions by map, agent, mode, tier and requires observations on each side', () => {
  const matches = Array.from({length:10}, (_,i)=>({date:day(i+1),map:'Ascent',agent:'Jett',mode:'competitive',tier:'Gold',kills:12,deaths:10,rounds:20,damage:2800,combatScore:4200,headshots:3,bodyshots:7,legshots:0,win:i%2===0}));
  const secondMap = {...matches[9],map:'Haven'};
  const study = impact([...matches, secondMap],day(6));
  assert.equal(study.length,2);
  assert.equal(study[0].before.kd,1.2);
  assert.equal(study[0].after.adr,140);
  assert.equal(study[0].after.hs,30);
  assert.equal(study[0].comparable,true);
  assert.equal(study[1].comparable,false);
  assert.equal(study[1].before.kd,null);
  assert.deepEqual(impact([],day(6)),[]);
});
