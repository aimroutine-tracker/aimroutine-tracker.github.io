import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATALOG,catalogArtwork,AGENT_ROLES,ROLE_NAMES,RANK_NAMES,rankArtwork} from '../valorant-catalog-v1.mjs';
import {DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoProfile,demoScoreboard,demoRounds,advancedDemoMetrics,DEMO_ACT,demoRankHistory,demoRankSummary,demoWeaponBreakdown,demoWeaponStats,aimPerformanceScore,DEMO_PEERS,demoPeerMatches,searchDemoProfiles,roleMetrics,hitDistribution,publicRankRecord,rankPresentation,groupMatchesByDate,performanceSeries,sortedWeaponStats,demoScopeAvailable} from '../riot-demo-core-v1.mjs';
test('match metrics are weighted by totals, not averages of ratios',()=>{
 const rows=[{kills:17,deaths:19,head:12,body:26,leg:2,damage:2860,combat:4400,rounds:22,won:false},{kills:21,deaths:17,head:16,body:29,leg:3,damage:3358,combat:5290,rounds:23,won:true}],m=matchMetrics(rows);
 assert.equal(m.count,2);assert.equal(m.kd,38/36);
 assert.equal(m.hs,28*100/88);assert.equal(m.acs,9690/45);assert.equal(m.adr,6218/45);
 assert.equal(m.winRate,50);assert.equal(matchMetrics([]).hs,null);assert.equal(matchMetrics([]).kd,null);
});
test('filters and separate sharing choices are deterministic',()=>{
 assert.equal(filterMatches(DEMO_MATCHES,{map:'Abyss'}).length,5);
 assert.equal(filterMatches(DEMO_MATCHES,{map:'Abyss',agent:'Jett'}).length,0);
 assert.equal(matchGroups(DEMO_MATCHES,'map',6).length,0);
 assert.equal(demoProfile('Demo#AIM',true,false),null);
 assert.equal(demoProfile('Demo#AIM',false,true),null);
 assert.equal(demoProfile(' demo#aim ',true,true).id,'Demo#AIM');
 assert.equal(demoProfile('someone#real',true,true),null);
});
test('Riot demo is packaged and does not request credentials or network data',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const js=read('riot-demo-v1.mjs');
 assert.doesNotMatch(js,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|WebSocket)\s*[.(]/);
 assert.match(read('riot-integration.html'),/id="rd-link" disabled/);
 assert.match(read('scripts/public-assets.txt'),/riot-demo-v1\.mjs/);
});

test('complete ranked catalog is covered by fictional matches',()=>{
 assert.equal(CATALOG.map.length,7);assert.equal(CATALOG.agent.length,30);assert.equal(CATALOG.weapon.length,21);
 assert.equal(DEMO_MATCHES.length,30);
 for(const key of ['map','agent','weapon'])for(const name of CATALOG[key])assert.ok(filterMatches(DEMO_MATCHES,{[key]:name}).length>0,name);
 assert.ok(CATALOG.weapon.includes('Warden'));assert.ok(CATALOG.agent.includes('Hush'));
 assert.equal(catalogArtwork('weapon','Warden').file,'riot-weapon-warden-v2.webp');
 for(const key of ['agent','map','weapon'])for(const name of CATALOG[key])assert.ok(catalogArtwork(key,name));
});

test('all public pages use the same revised shared motion module',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 for(const p of ['404','account','changelog','index','presentation','privacy','product','progress','releases','riot-integration','terms','training','updates'])
  assert.match(read(p+'.html'),/site\.js\?v=10/);
 assert.match(read('site.js'),/prefers-reduced-motion: reduce/);
});

test('ranked map images are distinct local panoramic files, not tactical atlas crops',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url));
 const files=CATALOG.map.map(name=>{
  const image=catalogArtwork('map',name);
  assert.equal(image.file,'riot-map-'+name.toLowerCase()+'-banner-v2.webp');
  assert.equal(image.width,800);assert.equal(image.height,240);
  const data=read(image.file);assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
  assert.ok(read('scripts/public-assets.txt').toString().split(/\r?\n/).includes(image.file));
  return image.file;
 });
 assert.equal(new Set(files).size,7);
});

test('all main weapons have separate packaged transparent WebP assets',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url));
 const files=CATALOG.weapon.map(name=>{
  const art=catalogArtwork('weapon',name);
  assert.equal(art.file,'riot-weapon-'+name.toLowerCase().replaceAll(' ','-')+'-v2.webp');
  assert.equal(art.width,384);assert.equal(art.height,144);
  const bytes=read(art.file);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.ok(bytes.includes(Buffer.from('ALPH'))||bytes.includes(Buffer.from('VP8L')));
  assert.ok(read('scripts/public-assets.txt').toString().split(/\r?\n/).includes(art.file));
  return art.file;
 });
 assert.equal(new Set(files).size,21);
});

test('synthetic 5v5 roster preserves own match and balanced team eliminations',()=>{
 assert.equal(demoScoreboard('real-match'),null);
 for(const r of DEMO_MATCHES){
  const {allies,opponents}=demoScoreboard(r.id);assert.equal(allies.length,5);assert.equal(opponents.length,5);
  const self=allies.find(p=>p.self);assert.equal(self.kills,r.kills);assert.equal(self.deaths,r.deaths);assert.equal(self.agent,r.agent);
  assert.equal(self.acs,r.combat/r.rounds);
  const sum=(xs,k)=>xs.reduce((s,p)=>s+p[k],0);
  assert.equal(sum(allies,'kills'),sum(opponents,'deaths'));assert.equal(sum(opponents,'kills'),sum(allies,'deaths'));
  for(const team of [allies,opponents]){assert.equal(new Set(team.map(p=>p.agent)).size,5);assert.ok(team.every(p=>p.deaths<=r.rounds));}
 }
});

test('synthetic rounds agree with match totals and KAST counts each round once',()=>{
 assert.equal(demoRounds('real-match'),null);
 for(const m of DEMO_MATCHES){
  const rr=demoRounds(m.id);assert.equal(rr.length,m.rounds);
  const sum=k=>rr.reduce((s,r)=>s+Number(r[k]),0);
  assert.equal(sum('kills'),m.kills);assert.equal(sum('assists'),m.assists);assert.equal(sum('died'),m.deaths);
  assert.equal(sum('won'),Number(m.score.split('–')[0]));assert.equal(rr.at(-1).won,m.won);
  for(const r of rr){
   assert.ok(r.kills>=0&&r.kills<=5);
   assert.ok(!r.firstBlood||r.kills>0);
   assert.ok(!r.firstDeath||r.died&&!r.firstBlood);
   assert.ok(!r.traded||r.died);
   assert.ok(!r.clutch||r.won&&!r.died&&r.clutch<=r.kills);
  }
  const metrics=advancedDemoMetrics([m]);
  const qualified=rr.filter(r=>r.kills||r.assists||!r.died||r.traded).length;
  assert.equal(metrics.kast,100*qualified/rr.length);
 }
 const all=advancedDemoMetrics(DEMO_MATCHES);
 assert.equal(all.rounds,DEMO_MATCHES.reduce((s,r)=>s+r.rounds,0));
 assert.equal(advancedDemoMetrics([]).kast,null);
});

test('fictional rank history is chronological and unavailable for unpopulated acts',()=>{
 assert.deepEqual(demoRankHistory('V26-5'),[]);assert.equal(demoRankSummary('V26-5'),null);
 const s=demoRankSummary(DEMO_ACT),h=s.history;
 assert.equal(h.length,DEMO_MATCHES.length);
 for(let i=0;i<h.length;i++){
  const r=h[i],m=DEMO_MATCHES[i];assert.equal(r.id,m.id);assert.equal(r.points-r.previous,r.delta);
  assert.equal(r.rr,r.points%100);assert.ok(r.rr>=0&&r.rr<100);
  if(i)assert.equal(r.previous,h[i-1].points);
  assert.equal(r.delta>0,m.won);
 }
 assert.equal(s.current,h.at(-1));assert.equal(s.peak.points,Math.max(...h.map(r=>r.points)));
 assert.equal(s.net,h.reduce((sum,r)=>sum+r.delta,0));
});

test('weapon allocations conserve the totals of each synthetic match',()=>{
 assert.deepEqual(demoWeaponBreakdown('real-match'),[]);
 for(const m of DEMO_MATCHES){
  const rr=demoWeaponBreakdown(m.id);assert.equal(new Set(rr.map(x=>x.weapon)).size,3);
  assert.ok(rr.some(x=>x.weapon===m.weapon));
  for(const k of ['kills','head','body','leg','damage'])assert.equal(rr.reduce((s,x)=>s+x[k],0),m[k]);
 }
 const all=demoWeaponStats(DEMO_MATCHES);assert.equal(all.length,21);
 assert.equal(all.reduce((s,r)=>s+r.kills,0),DEMO_MATCHES.reduce((s,r)=>s+r.kills,0));
 for(const r of all)assert.equal(r.hs,r.hits?100*r.head/r.hits:null);
});
test('experimental score is bounded, transparent and preserves missing values',()=>{
 const s=aimPerformanceScore(DEMO_MATCHES);assert.ok(s.score>=0&&s.score<=1000);
 assert.equal(s.parts.reduce((n,p)=>n+p.weight,0),100);
 assert.equal(s.score,Math.round(s.parts.reduce((n,p)=>n+p.points,0)*10));
 assert.equal(aimPerformanceScore([]).score,null);
 assert.equal(aimPerformanceScore([{kills:30,deaths:10,head:50,body:50,leg:0,rounds:20,combat:6000,damage:4000,won:true}]).score,1000);
});

test('fictional profile discovery and comparison require explicit simulated sharing',()=>{
 assert.deepEqual(searchDemoProfiles('Demo',true,false),[]);
 assert.deepEqual(searchDemoProfiles('Demo',false,true),[]);
 assert.deepEqual(searchDemoProfiles('someone#real',true,true),[]);
 assert.equal(searchDemoProfiles('Demo',true,true).length,3);
 assert.equal(searchDemoProfiles('Demo#AIM',true,true).length,1);
 for(const id of DEMO_PEERS){
  assert.deepEqual(demoPeerMatches(id,true,false),[]);
  const rows=demoPeerMatches(id,true,true);assert.equal(rows.length,30);
  assert.equal(rows[0].map,DEMO_MATCHES[0].map);assert.notEqual(rows[0].id,DEMO_MATCHES[0].id);
 }
});

test('role catalog covers all thirty agents exactly once and grouped metrics conserve totals',()=>{
 assert.deepEqual(Object.keys(AGENT_ROLES).sort(),[...CATALOG.agent].sort());
 assert.equal(AGENT_ROLES.Hush,'Duelist');assert.equal(AGENT_ROLES.Miks,'Controller');assert.equal(AGENT_ROLES.Veto,'Sentinel');
 assert.deepEqual(ROLE_NAMES.map(role=>Object.values(AGENT_ROLES).filter(r=>r===role).length),[9,7,7,7]);
 const groups=roleMetrics(DEMO_MATCHES);
 assert.equal(groups.reduce((n,g)=>n+g.count,0),DEMO_MATCHES.length);
 for(const g of groups){const rows=DEMO_MATCHES.filter(m=>AGENT_ROLES[m.agent]===g.role);assert.equal(g.winRate,matchMetrics(rows).winRate);assert.equal(g.kda,rows.reduce((n,r)=>n+r.kills+r.assists,0)/rows.reduce((n,r)=>n+r.deaths,0));assert.equal(g.wins+g.losses,g.count);}
 assert.ok(roleMetrics([]).every(g=>g.count===0&&g.kda===null&&g.winRate===null));
});
test('hit-zone proportions preserve totals, distinguish zero hits, reject invalid counts',()=>{
 assert.deepEqual(hitDistribution(30,60,10),{total:100,head:30,body:60,leg:10});
 assert.deepEqual(hitDistribution(0,0,0),{total:0,head:null,body:null,leg:null});
 assert.equal(hitDistribution(-1,4,0),null);
 assert.equal(hitDistribution(NaN,4,0),null);
});

test('RR and leaderboard position require an eligible rank and explicitly public leaderboard values',()=>{
 const leaderboard={public:true,rankRating:125,leaderboardRank:173};
 for(const rank of ['Iron 1','Bronze 3','Silver 2','Gold 3','Platinum 1','Diamond 3','Ascendant 3','Unranked']){
  const r=publicRankRecord({rank,rr:99,points:800,delta:20,leaderboard});
  assert.equal(r.rank,rank);assert.equal(r.rr,null);assert.equal(r.position,null);
 }
 for(const rank of ['Immortal','Immortal 1','Immortal 2','Immortal 3','Radiant']){
  assert.deepEqual(publicRankRecord({rank,leaderboard}),{rank,day:undefined,rr:125,position:173});
  assert.equal(publicRankRecord({rank,rr:100,delta:20}).rr,null);
  assert.equal(publicRankRecord({rank,leaderboard:{...leaderboard,public:false}}).rr,null);
  assert.equal(publicRankRecord({rank,leaderboard:{...leaderboard,public:false}}).position,null);
 }
 assert.equal(publicRankRecord({rank:'Immortal 1',leaderboard:{public:true,rankRating:0}}).rr,0);
 assert.equal(publicRankRecord({rank:'Radiant',leaderboard:{public:true,rankRating:-1,leaderboardRank:0}}).position,null);
 assert.equal(publicRankRecord({rank:'Radiant',leaderboard:{public:true,rankRating:-1}}).rr,null);
 assert.equal(publicRankRecord(null),null);
});
test('rank presentation keeps lower-rank histories without showing invented RR or drawing across missing values',()=>{
 const demo=rankPresentation(demoRankSummary(DEMO_ACT));
 assert.ok(demo.history.length>0);assert.equal(demo.current.rr,null);assert.equal(demo.hasChart,false);assert.deepEqual(demo.series,[]);
 assert.ok(demo.history.every(r=>r.rr===null&&r.position===null&&!('delta' in r)&&!('points' in r)));
 const top=n=>({rank:'Immortal 2',leaderboard:{public:true,rankRating:n,leaderboardRank:1000}});
 const anon={rank:'Immortal 2',leaderboard:{public:false,rankRating:123}};
 const summary={current:top(155),peak:top(180),history:[top(180),anon,{rank:'Ascendant 3',rr:90},top(140),top(155)]};
 assert.deepEqual(rankPresentation(summary).series,[180,null,null,140,155]);assert.equal(rankPresentation(summary).hasChart,true);
 assert.equal(rankPresentation({...summary,current:anon}).hasChart,false);
 assert.equal(rankPresentation({...summary,history:[top(155),anon]}).hasChart,false);
 assert.equal(rankPresentation(null),null);
});

test('fictional calendar grouping sorts descending, preserves selected matches and never invents missing dates',()=>{
 const groups=groupMatchesByDate(DEMO_MATCHES.slice().reverse());
 assert.equal(groups.length,10);assert.equal(groups[0].date,'2026-12-10');assert.equal(groups.at(-1).date,'2026-12-01');
 assert.deepEqual(groups.flatMap(g=>g.matches.map(r=>r.id)),DEMO_MATCHES.slice().reverse().map(r=>r.id));
 for(const g of groups){assert.equal(g.count,3);assert.equal(g.wins+g.losses,3);assert.equal(g.kd,matchMetrics(g.matches).kd);assert.equal(g.hs,matchMetrics(g.matches).hs);}
 const selected=DEMO_MATCHES.slice(-5).reverse(),partial=groupMatchesByDate(selected);
 assert.deepEqual(partial.map(g=>g.count),[3,2]);
 assert.deepEqual(groupMatchesByDate([]),[]);
 const missing={...DEMO_MATCHES[0],playedOn:undefined},invalid={...DEMO_MATCHES[1],playedOn:'2026-02-30'};
 const mixed=groupMatchesByDate([missing,DEMO_MATCHES[2],invalid]);
 assert.equal(mixed.length,2);assert.equal(mixed[0].date,DEMO_MATCHES[2].playedOn);assert.equal(mixed[1].date,null);assert.equal(mixed[1].count,2);
});

test('rolling performance aggregates use weighted selected samples and preserve missing denominators',()=>{
 const rows=DEMO_MATCHES.slice(0,8),points=performanceSeries(rows,'kd',5);
 assert.equal(points.length,8);assert.equal(points[0].count,1);assert.equal(points[7].count,5);
 for(let i=0;i<rows.length;i++){assert.equal(points[i].id,rows[i].id);assert.equal(points[i].value,matchMetrics([rows[i]]).kd);assert.equal(points[i].rolling,matchMetrics(rows.slice(Math.max(0,i-4),i+1)).kd);}
 const empty={...rows[0],kills:0,deaths:0};assert.equal(performanceSeries([empty],'kd')[0].value,null);
 assert.deepEqual(performanceSeries(rows,'unknown'),[]);assert.deepEqual(performanceSeries(rows,'kd',0),[]);
 assert.deepEqual(performanceSeries([],'hs'),[]);
});
test('weapon sorting preserves all per-weapon totals and supports each documented metric',()=>{
 const initial=demoWeaponStats(DEMO_MATCHES);
 for(const key of ['kills','matches','hs','damage','hits']){
  const rows=sortedWeaponStats(DEMO_MATCHES,key);
  assert.equal(rows.length,initial.length);assert.equal(rows.reduce((n,r)=>n+r.kills,0),initial.reduce((n,r)=>n+r.kills,0));
  for(let i=1;i<rows.length;i++)assert.ok((rows[i-1][key]??-Infinity)>=(rows[i][key]??-Infinity));
 }
 assert.deepEqual(sortedWeaponStats([],'hs'),[]);
});

test('the fictional scope cannot relabel PC competitive matches as another platform, mode or act',()=>{
 assert.equal(demoScopeAvailable('pc','competitive',DEMO_ACT),true);
 for(const args of [['console','competitive',DEMO_ACT],['pc','unrated',DEMO_ACT],['pc','competitive','V26-5'],['pc','unknown',DEMO_ACT],[null,'competitive',DEMO_ACT]])assert.equal(demoScopeAvailable(...args),false);
});

test('all 26 competitive rank illustrations are bundled PNGs keyed by name',()=>{
 assert.equal(RANK_NAMES.length,26);assert.equal(new Set(RANK_NAMES).size,26);
 assert.equal(rankArtwork('Immortal 3'),'riot-rank-immortal-3-v1.png');assert.equal(rankArtwork('Radiant'),'riot-rank-radiant-v1.png');assert.equal(rankArtwork('Unknown'),null);assert.equal(rankArtwork(undefined),null);
 for(const rank of RANK_NAMES){const data=readFileSync(new URL('../'+rankArtwork(rank),import.meta.url));assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(data.readUInt32BE(16)>0&&data.readUInt32BE(20)>0);}
});
