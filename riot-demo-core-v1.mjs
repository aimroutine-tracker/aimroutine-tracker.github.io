/* Synthetic review fixture. No network, storage, credentials or real player data. */
export const DEMO_ID='Demo#AIM';
import {AGENTS,WEAPONS,RANKED_ROTATION,AGENT_ROLES,ROLE_NAMES} from './valorant-catalog-v1.mjs';
// Deterministic fictional matches; every current map, agent and weapon is selectable.
export const DEMO_MATCHES=Object.freeze(AGENTS.map((agent,i)=>{
 const won=i%3!==0,opposing=8+i%5,rounds=13+opposing;
 return Object.freeze({id:'demo-'+(i+1),day:i+1,playedOn:'2026-12-'+String(1+Math.floor(i/3)).padStart(2,'0'),map:RANKED_ROTATION.maps[i%RANKED_ROTATION.maps.length],
  agent,weapon:WEAPONS[i%WEAPONS.length],won,score:won?'13–'+opposing:opposing+'–13',rounds,
  kills:15+(i*7)%13,deaths:12+(i*3)%10,assists:3+i%7,
  head:12+(i*5)%14,body:25+i%12,leg:2+i%4,damage:rounds*(128+(i*11)%48),
  combat:rounds*(192+(i*17)%90),phase:i<AGENTS.length/2?'before':'after'});
}));
const ratio=(a,b)=>b>0?a/b:null;
export function matchMetrics(rows){
 const sums=rows.reduce((s,r)=>{for(const k of ['kills','deaths','head','body','leg','rounds','damage','combat'])s[k]+=r[k];s.wins+=Number(r.won);return s;},{kills:0,deaths:0,head:0,body:0,leg:0,rounds:0,damage:0,combat:0,wins:0});
 return {count:rows.length,kd:ratio(sums.kills,sums.deaths),hs:ratio(sums.head*100,sums.head+sums.body+sums.leg),acs:ratio(sums.combat,sums.rounds),adr:ratio(sums.damage,sums.rounds),winRate:ratio(sums.wins*100,rows.length)};
}
export function filterMatches(rows,{map='',agent='',weapon=''}={}){
 return rows.filter(r=>(!map||r.map===map)&&(!agent||r.agent===agent)&&(!weapon||r.weapon===weapon));
}
export function matchGroups(rows,key,min=1){
 if(!['map','agent','weapon'].includes(key))return [];
 const groups=new Map();
 for(const r of rows){const a=groups.get(r[key])??[];a.push(r);groups.set(r[key],a);}
 return [...groups].filter(([,xs])=>xs.length>=min).map(([label,xs])=>({label,...matchMetrics(xs)})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
}
export function demoProfile(query,linked,publicOptIn){
 return linked&&publicOptIn&&String(query).trim().toLowerCase()===DEMO_ID.toLowerCase()?{id:DEMO_ID,...matchMetrics(DEMO_MATCHES)}:null;
}

/* Known synthetic fixture IDs only; no real roster is generated. */
export function demoScoreboard(id){
 const r=DEMO_MATCHES.find(m=>m.id===id);if(!r)return null;
 const split=(n,o)=>Array.from({length:5},(_,i)=>Math.floor(n/5)+Number((i+o)%5<n%5));
 const base=AGENTS.indexOf(r.agent);
 const allies=[{self:true,agent:r.agent,id:0,kills:r.kills,deaths:r.deaths,assists:r.assists,acs:r.combat/r.rounds}];
 for(let i=1;i<5;i++)allies.push({agent:AGENTS[(base+i)%AGENTS.length],id:i,kills:10+(r.day*3+i*5)%9,deaths:10+(r.day+i*7)%10,assists:2+(r.day+i*3)%9,acs:150+(r.day*13+i*29)%135});
 const sum=k=>allies.reduce((n,p)=>n+p[k],0),ek=split(sum('deaths'),r.day%5),ed=split(sum('kills'),(r.day+2)%5);
 const opponents=ek.map((kills,i)=>({agent:AGENTS[(base+i+5)%AGENTS.length],id:i+1,kills,deaths:ed[i],assists:2+(r.day+i*3)%9,acs:150+(r.day*13+i*29+43)%135}));
 const sort=(a,b)=>b.acs-a.acs||b.kills-a.kills||a.id-b.id;
 return {allies:allies.sort(sort),opponents:opponents.sort(sort)};
}

/* Round-level synthetic examples for the 30 known demo matches only.
   These events are not reconstructed from real match totals. */
export function demoRounds(id){
 const m=DEMO_MATCHES.find(r=>r.id===id);if(!m)return null;
 const [wins]=m.score.split('–').map(Number),n=m.rounds;
 const rows=Array.from({length:n},(_,i)=>({round:i+1,kills:0,assists:0,died:false,won:false,firstBlood:false,firstDeath:false,traded:false,clutch:0}));
 const order=rows.slice().sort((a,b)=>((a.round*17+m.day*7)%n)-((b.round*17+m.day*7)%n)||a.round-b.round);
 // Keep the final round consistent with the final match result.
 rows[n-1].won=m.won;
 for(const r of order.filter(r=>r.round!==n).slice(0,wins-Number(m.won)))r.won=true;
 let remaining=m.kills;
 const pattern=[1,0,2,1,3,0,1,2,0,4,1,0,2,5];
 for(const [i,r] of order.entries()){r.kills=Math.min(remaining,pattern[(i+m.day)%pattern.length]);remaining-=r.kills;}
 for(const r of order){const add=Math.min(remaining,5-r.kills);r.kills+=add;remaining-=add;}
 for(const r of order.slice().reverse().slice(0,m.deaths))r.died=true;
 for(const r of order.slice(0,m.assists))r.assists=1;
 for(const r of rows){
  r.firstBlood=r.kills>0&&(r.round+m.day)%4===0;
  r.firstDeath=r.died&&!r.firstBlood&&(r.round+m.day)%5===0;
  r.traded=r.died&&(r.round*3+m.day)%4===0;
  if(r.won&&!r.died&&r.kills>0&&(r.round+m.day)%5===0)r.clutch=Math.min(r.kills,3);
 }
 return rows;
}
export function advancedDemoMetrics(matches){
 const rounds=matches.flatMap(m=>demoRounds(m.id)??[]);
 const count=fn=>rounds.filter(fn).length;
 const clutchWins=count(r=>r.clutch>0);
 return {rounds:rounds.length,kast:ratio(100*count(r=>r.kills>0||r.assists>0||!r.died||r.traded),rounds.length),
  firstBlood:count(r=>r.firstBlood),firstDeath:count(r=>r.firstDeath),clutchWins,
  doubleKills:count(r=>r.kills===2),tripleKills:count(r=>r.kills===3),quadKills:count(r=>r.kills===4),aces:count(r=>r.kills===5)};
}

/* Entirely fictional rank history. This illustrative ladder is not Riot's RR algorithm. */
export const DEMO_ACT='V26-6';
const demoTiers=['Platinum 1','Platinum 2','Platinum 3','Diamond 1','Diamond 2','Diamond 3','Ascendant 1','Ascendant 2','Ascendant 3'];
export function demoRankHistory(act=DEMO_ACT){
 if(act!==DEMO_ACT)return [];
 let points=350;
 return DEMO_MATCHES.map(m=>{
  const delta=m.won?19+m.day%8:-(15+m.day%6),previous=points;
  points=Math.max(0,Math.min(demoTiers.length*100-1,points+delta));
  return {id:m.id,day:m.day,rank:demoTiers[Math.floor(points/100)],tier:Math.floor(points/100),rr:points%100,points,delta:points-previous,previous};
 });
}
export function demoRankSummary(act=DEMO_ACT){
 const history=demoRankHistory(act);if(!history.length)return null;
 return {current:history.at(-1),peak:history.reduce((a,b)=>a.points>=b.points?a:b),net:history.at(-1).points-history[0].previous,history};
}

/* Fictional weapon-level allocations; real weapon usage requires event data. */
export function demoWeaponBreakdown(id){
 const m=DEMO_MATCHES.find(r=>r.id===id);if(!m)return [];
 const others=WEAPONS.filter(w=>w!==m.weapon&&w!=='Tactical Knife');
 const names=[m.weapon,others[m.day%others.length],others[(m.day+7)%others.length]];
 const split=n=>{const a=Math.floor(n*.65),b=Math.floor((n-a)*.65);return [a,b,n-a-b];};
 const rows=names.map(weapon=>({weapon,kills:0,head:0,body:0,leg:0,damage:0}));
 for(const k of ['kills','head','body','leg','damage'])split(m[k]).forEach((value,i)=>rows[i][k]=value);
 return rows;
}
export function demoWeaponStats(matches){
 const groups=new Map();
 for(const m of matches)for(const row of demoWeaponBreakdown(m.id)){
  const g=groups.get(row.weapon)??{weapon:row.weapon,matches:0,kills:0,head:0,body:0,leg:0,damage:0};
  g.matches++;for(const k of ['kills','head','body','leg','damage'])g[k]+=row[k];groups.set(row.weapon,g);
 }
 return [...groups.values()].map(g=>({...g,hits:g.head+g.body+g.leg,hs:ratio(g.head*100,g.head+g.body+g.leg)})).sort((a,b)=>b.kills-a.kills||a.weapon.localeCompare(b.weapon));
}
/* Original goal-attainment index, not a population ranking or Riot metric.
   Four fixed reference targets, capped independently; missing data is not zero. */
export const SCORE_TARGETS=Object.freeze([{key:'kd',target:1.5,weight:30},{key:'hs',target:40,weight:25},{key:'acs',target:250,weight:25},{key:'adr',target:160,weight:20}].map(Object.freeze));
export function aimPerformanceScore(rows){
 const m=matchMetrics(rows),parts=SCORE_TARGETS.map(t=>({...t,value:m[t.key],points:Number.isFinite(m[t.key])?Math.min(1,Math.max(0,m[t.key]/t.target))*t.weight:null}));
 return {count:m.count,score:parts.every(p=>p.points!==null)?Math.round(parts.reduce((s,p)=>s+p.points,0)*10):null,parts};
}

/* Additional explicitly fictional comparison profiles, never real Riot accounts.
   All samples use the same synthetic act, maps and days as the main fixture. */
export const DEMO_PEERS=Object.freeze(['DemoAlpha#AIM','DemoBravo#AIM']);
export function demoPeerMatches(id,linked,publicOptIn){
 if(!linked||!publicOptIn)return [];
 const index=DEMO_PEERS.findIndex(x=>x.toLowerCase()===String(id).trim().toLowerCase());if(index<0)return [];
 return DEMO_MATCHES.map((m,i)=>({...m,id:'peer-'+index+'-'+m.id,kills:Math.max(0,m.kills+(index===0?2:-2)+(i%3)-1),deaths:Math.max(1,m.deaths+(index===0?-1:2)),head:Math.max(0,m.head+(index===0?3:-3)),combat:Math.max(0,m.combat+(index===0?12:-12)*m.rounds),damage:Math.max(0,m.damage+(index===0?7:-7)*m.rounds)}));
}
export function searchDemoProfiles(query,linked,publicOptIn){
 if(!linked||!publicOptIn)return [];
 const q=String(query).trim().toLowerCase();if(!q)return [];
 return [DEMO_ID,...DEMO_PEERS].filter(id=>id.toLowerCase().includes(q)).map(id=>({id,...matchMetrics(id===DEMO_ID?DEMO_MATCHES:demoPeerMatches(id,linked,publicOptIn))}));
}

/* Classify only known agents; ratios are calculated from the selected match totals. */
export function roleMetrics(matches){
 return ROLE_NAMES.map(role=>{
  const rows=matches.filter(m=>AGENT_ROLES[m.agent]===role),m=matchMetrics(rows),sum=k=>rows.reduce((n,r)=>n+r[k],0),wins=rows.filter(r=>r.won).length;
  return {role,...m,wins,losses:rows.length-wins,kda:ratio(sum('kills')+sum('assists'),sum('deaths'))};
 });
}
export function hitDistribution(head,body,leg){
 const counts=[head,body,leg];
 if(counts.some(n=>!Number.isFinite(n)||n<0))return null;
 const total=counts.reduce((a,b)=>a+b,0);
 return {total,head:ratio(head*100,total),body:ratio(body*100,total),leg:ratio(leg*100,total)};
}

/* Rank display policy: only explicit public leaderboard observations can supply RR
   or position at Immortal/Radiant. Internal simulation points are never public RR.
   This presentation adapter does not fetch or fabricate leaderboard observations. */
export function publicRankRecord(record){
 if(!record||typeof record.rank!=='string'||!record.rank.trim())return null;
 const rank=record.rank.trim(),data=record.leaderboard;
 const eligible=/^(Immortal(?: [123])?|Radiant)$/i.test(rank)&&data?.public===true;
 const rr=eligible&&Number.isInteger(data.rankRating)&&data.rankRating>=0?data.rankRating:null;
 const position=eligible&&Number.isInteger(data.leaderboardRank)&&data.leaderboardRank>0?data.leaderboardRank:null;
 return {rank,day:record.day,rr,position};
}
export function rankPresentation(summary){
 if(!summary)return null;
 const current=publicRankRecord(summary.current),peak=publicRankRecord(summary.peak);
 if(!current)return null;
 const history=Array.isArray(summary.history)?summary.history.map(publicRankRecord):[];
 // Only a known current public RR can enable an RR chart. Retain null gaps;
 // never interpolate through a lower, anonymous or unavailable rank.
 const series=current.rr===null?[]:history.map(r=>r?.rr??null);
 const hasChart=series.filter(n=>n!==null).length>=2;
 return {current,peak,history,series:hasChart?series:[],hasChart};
}

/* Calendar dates on the fixture are entirely fictional. Unknown dates remain unknown. */
export function groupMatchesByDate(rows){
 const groups=new Map();
 for(const r of rows){
  const value=r.playedOn,date=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?new Date(value+'T00:00:00Z'):null;
  const key=date&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:null;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 return [...groups].sort(([a],[b])=>a===b?0:a===null?1:b===null?-1:b.localeCompare(a)).map(([date,matches])=>{
  const wins=matches.filter(r=>r.won).length;
  return {date,matches,wins,losses:matches.length-wins,...matchMetrics(matches)};
 });
}

/* Trailing sample aggregate: weighted K/D, hit and round ratios, not means
   of percentages. Null points are preserved when a denominator is absent. */
export function performanceSeries(rows,metric,window=5){
 if(!['kd','hs','acs','adr','winRate'].includes(metric)||!Number.isInteger(window)||window<1)return [];
 return rows.map((r,i)=>{
  const sample=rows.slice(Math.max(0,i-window+1),i+1);
  return {id:r.id,day:r.day,value:matchMetrics([r])[metric],rolling:matchMetrics(sample)[metric],count:sample.length};
 });
}
export function sortedWeaponStats(rows,metric='kills'){
 const key=['kills','matches','hs','damage','hits'].includes(metric)?metric:'kills';
 return demoWeaponStats(rows).sort((a,b)=>(b[key]??-Infinity)-(a[key]??-Infinity)||a.weapon.localeCompare(b.weapon));
}

/* The fixture contains one platform, queue and act only. Other selections
   must remain empty; never relabel PC competitive observations. */
export function demoScopeAvailable(platform,playlist,act){
 return platform==='pc'&&playlist==='competitive'&&act===DEMO_ACT;
}
