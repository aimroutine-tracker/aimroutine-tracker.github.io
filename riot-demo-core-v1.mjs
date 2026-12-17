/* Synthetic review fixture. No network, storage, credentials or real player data. */
export const DEMO_ID='Demo#AIM';
import {AGENTS,WEAPONS,RANKED_ROTATION} from './valorant-catalog-v1.mjs';
// Deterministic fictional matches; every current map, agent and weapon is selectable.
export const DEMO_MATCHES=Object.freeze(AGENTS.map((agent,i)=>{
 const won=i%3!==0,opposing=8+i%5,rounds=13+opposing;
 return Object.freeze({id:'demo-'+(i+1),day:i+1,map:RANKED_ROTATION.maps[i%RANKED_ROTATION.maps.length],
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
