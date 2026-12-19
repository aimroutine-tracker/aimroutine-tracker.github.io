import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize, scenarioKey, coachingCsv, trainingDays, rangeFor, impact} from '../social-analysis.mjs';
import {reportRows} from '../social-coaching.mjs';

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

test('daily series count real samples and keep missing or invalid precision separate from scores', () => {
  const rows=[result(4,100),result(1,0),result(1,20),result(2,120),result(3,null),result(5,30)];
  const [s]=summarize(rows,{from:day(1),to:day(4)}).scenarios;
  assert.deepEqual(s.daily,[{date:day(1),value:10,count:2},{date:day(2),value:120,count:1},{date:day(4),value:100,count:1}]);
  assert.equal(s.average,60);
  assert.equal(s.variation,Math.sqrt(2600));
  assert.equal(s.alternate.metric,'accuracy');
  assert.equal(s.alternate.count,3);
  assert.equal(s.alternate.average,40);
  assert.equal(s.alternate.change,null);
  assert.equal(summarize([result(3,10),result(4,12)]).scenarios[0].variation,null);
});

test('changes never split a tied day at either boundary or mix difficulty and protocols', () => {
  const series=days=>days.map((n,i)=>result(n,i*10));
  for (const days of [[1,2,3,3,4,5],[1,1,2,3,4,5,6],[1,1,1,2,2,2]]) {
    const [s]=summarize(series(days).reverse()).scenarios;
    assert.equal(s.change,null);
    assert.equal(s.previousMean,null);
    assert.equal(s.alternate.change,null);
  }
  const rows=series([1,1,2,3,4,4]);
  const summary=summarize([...rows,{...rows[0],difficulty:2},{...rows[0],protocol:'B'}]);
  assert.equal(summary.scenarios.length,3);
  assert.equal(summary.scenarios[0].change,30);
  assert.equal(summary.scenarios[0].previousMean,10);
  assert.equal(summary.scenarios[0].recentMean,40);
});

test('report respects the active metric, limits advice to the selected scope and omits superseded notes', () => {
  const current=summarize(Array.from({length:6},(_,i)=>({...result(i+1,60),accuracy:80+i})));
  const range={from:day(1),to:day(6)};
  const member={id:'a',name:'A',current,programs:[],routines:0,completed:0,goals:0,missed:0};
  const note={kind:'report',id:'n',player:'a',author_name:'Coach',period_start:day(1),period_end:day(6),topic:'Review',comment:'Old'};
  const feedback=[note,{...note,id:'r',previous:'n',comment:'Updated'},{...note,id:'b',player:'b',comment:'Other'},
    {...note,id:'c',period_start:day(7),period_end:day(7),comment:'Outside'}];
  const focus={player:'a',key:current.scenarios[0].key,metric:'accuracy'};
  const data={summaries:[member],range,previous:range,software:'Aim Lab'};
  const rows=reportRows(data,feedback,focus);
  assert.deepEqual(rows.find(row=>row[1]==='Aim Lab' && row[2]==='Precision').slice(6,13),
    ['Précision (%)',6,6,85,82.5,current.scenarios[0].alternate.variation,3]);
  assert.ok(rows.flat().includes('Updated'));
  assert.ok(!rows.flat().some(value=>['Old','Outside','Other'].includes(value)));
  const pdf=reportRows(data,feedback,focus,'pdf');
  assert.ok(pdf.every(row=>row.length<=10));
  assert.ok(pdf.flat().includes('+3 pts'));
  assert.ok(!reportRows({...data,summaries:[]},feedback,focus).flat().includes('Updated'));
});

test('rolling calendar periods include both endpoints and reject inverted custom ranges', () => {
  const today = '2026-03-01';
  assert.deepEqual(rangeFor(7,today), {from:'2026-02-23',to:today});
  assert.deepEqual(rangeFor(1,today), {from:today,to:today});
  assert.throws(()=>rangeFor('custom',today,'2026-03-01','2026-01-01'));
  assert.throws(()=>rangeFor('custom',today,'2026-02-29','2026-03-01'));
});

test('CSV exports escape spreadsheet formulas, delimiters, newlines and embedded quotes', () => {
  assert.equal(coachingCsv([['\tdanger',' ＝SUM(A1)','+3',-3]]), '\ufeff"\'\tdanger";"\' ＝SUM(A1)";"\'+3";"-3"');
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
