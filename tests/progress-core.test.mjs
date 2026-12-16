import test from 'node:test';
import assert from 'node:assert/strict';
import {progressPeriod,progressScenarioOptions,filterProgressSessions,progressComparison} from '../progress-core.mjs';

const now = new Date(2026, 10, 22, 9, 0);
const session = (daysAgo, hour = 8) => ({
  date: new Date(2026, 10, 22 - daysAgo, hour).toISOString()
});

test('each range counts the same sessions in its totals and date buckets', () => {
  const history = [session(0), session(6), session(7), session(29), session(58), session(89), session(90), session(180), session(0, 10)];
  for (const [days, expected] of [[7, 2], [30, 4], [90, 6], [0, 8]]) {
    const {sessions, buckets} = progressPeriod(history, days, now);
    assert.equal(sessions.length, expected);
    assert.equal(buckets.reduce((sum, b) => sum + b.count, 0), expected);
    assert.ok(buckets.length <= 7);
  }
});

test('seven days shows separate local calendar days, including all of the first day', () => {
  const {buckets} = progressPeriod([session(6, 0), session(0)], 7, now);
  assert.deepEqual(buckets.map(b => b.count), [1, 0, 0, 0, 0, 0, 1]);
  assert.equal(buckets[0].start.getUTCDate(), 16);
  assert.equal(buckets.at(-1).end.getUTCDate(), 22);
});

test('all history covers old sessions and empty histories need no buckets', () => {
  const {buckets} = progressPeriod([session(2000), session(1999)], 0, now);
  assert.deepEqual(buckets.map(b => b.count), [1, 1]);
  assert.equal(buckets[0].start.getUTCFullYear(), new Date(session(2000).date).getFullYear());
  assert.deepEqual(progressPeriod([], 90, now), {sessions: [], buckets: []});
});

test('scenario filters keep matching names from different tools separate', () => {
  const aimLab={tool:'Aim Lab',scenario:' Gridshot '};
  const valorant={tool:'VALORANT',scenario:'Gridshot'};
  const unnamed={tool:'Aim Lab',scenario:''};
  const legacy={tool:'Non précisé'};
  const history=[aimLab,valorant,unnamed,legacy];
  const [aimLabOption,valorantOption]=progressScenarioOptions(history);

  assert.equal(aimLabOption.name,'Gridshot');
  assert.notEqual(aimLabOption.value,valorantOption.value);
  assert.deepEqual(progressScenarioOptions(history,'Aim Lab'),[aimLabOption]);
  assert.deepEqual(filterProgressSessions(history,'',aimLabOption.value),[aimLab]);
  assert.deepEqual(filterProgressSessions(history,'VALORANT',aimLabOption.value),[]);
  assert.deepEqual(filterProgressSessions(history,'Aim Lab',''),[aimLab,unnamed]);
  assert.deepEqual(filterProgressSessions(history,'',''),history);
});

test('accuracy comparison requires six scored sessions of the selected scenario and focus',()=>{
 const rows=Array.from({length:8},(_,i)=>({date:new Date(2026,10,10+i,8).toISOString(),tool:'Aim Lab',scenario:'Microshot',focus:'micro',accuracy:50+i*5}));
 const scenario=progressScenarioOptions(rows)[0].value;
 const different={...rows[7],scenario:'Gridshot',accuracy:100};
 const result=progressComparison([...rows].reverse().concat(different),scenario);
 assert.equal(result.status,'ready');
 assert.equal(result.previous,65);
 assert.equal(result.recent,80);
 assert.equal(result.delta,15);
 assert.equal(result.count,8);
 assert.deepEqual(progressComparison(rows,''),{status:'select'});
 assert.deepEqual(progressComparison(rows.slice(0,5),scenario),{status:'insufficient',count:5});
 const missing=rows.slice(0,6).map((s,i)=>i===0?{...s,accuracy:null}:s);
 assert.deepEqual(progressComparison(missing,scenario),{status:'insufficient',count:5});
 const mixed=rows.map((s,i)=>i===7?{...s,focus:'tracking'}:s);
 assert.equal(progressComparison(mixed,scenario).status,'mixed');
 const otherTool=rows.slice(0,5).concat({...rows[6],tool:'VALORANT'});
 assert.deepEqual(progressComparison(otherTool,scenario),{status:'insufficient',count:5});
 const unscored=rows.slice(0,5).concat({...rows[6],accuracy:101});
 assert.equal(progressComparison(unscored,scenario).status,'insufficient');
});
test('accuracy comparison handles unchanged and lower results without inventing a positive trend',()=>{
 const values=[80,80,80,70,70,70];
 const rows=values.map((accuracy,i)=>({date:new Date(2026,10,i+1,8).toISOString(),tool:'Aim Lab',scenario:'Microshot',focus:'micro',accuracy}));
 const scenario=progressScenarioOptions(rows)[0].value;
 assert.equal(progressComparison(rows,scenario).delta,-10);
 assert.equal(progressComparison(rows.map(s=>({...s,accuracy:75})),scenario).delta,0);
});
