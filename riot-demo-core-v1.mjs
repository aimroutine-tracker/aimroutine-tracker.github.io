/* Synthetic review fixture. No network, storage, credentials or real player data. */
export const DEMO_ID='Demo#AIM';
export const DEMO_MATCHES=Object.freeze([
 {id:'demo-1',day:1,map:'Ascent',agent:'Sova',weapon:'Vandal',won:false,score:'9–13',rounds:22,kills:17,deaths:19,assists:5,head:12,body:26,leg:2,damage:2860,combat:4400,phase:'before'},
 {id:'demo-2',day:2,map:'Haven',agent:'Jett',weapon:'Phantom',won:true,score:'13–10',rounds:23,kills:21,deaths:17,assists:4,head:16,body:29,leg:3,damage:3358,combat:5290,phase:'before'},
 {id:'demo-3',day:3,map:'Ascent',agent:'Sova',weapon:'Vandal',won:false,score:'11–13',rounds:24,kills:18,deaths:20,assists:8,head:14,body:28,leg:3,damage:3264,combat:4896,phase:'before'},
 {id:'demo-4',day:4,map:'Haven',agent:'Jett',weapon:'Vandal',won:true,score:'13–8',rounds:21,kills:23,deaths:13,assists:5,head:19,body:27,leg:2,damage:3549,combat:5670,phase:'after'},
 {id:'demo-5',day:5,map:'Ascent',agent:'Sova',weapon:'Phantom',won:true,score:'13–11',rounds:24,kills:24,deaths:16,assists:8,head:21,body:33,leg:2,damage:3960,combat:6312,phase:'after'},
 {id:'demo-6',day:6,map:'Haven',agent:'Jett',weapon:'Vandal',won:false,score:'10–13',rounds:23,kills:20,deaths:18,assists:6,head:16,body:29,leg:2,damage:3312,combat:5290,phase:'after'}
].map(Object.freeze));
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
