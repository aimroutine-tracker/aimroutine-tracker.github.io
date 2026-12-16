/* Server-only draft: shared post-match contract for AimRoutine Web and Windows.
 * No raw player arrays, opponent identities, credentials, locations or live telemetry. */
export const FORMAT='aimroutine-valorant-match-v1';
export const REGIONS=Object.freeze(['eu','na','ap','kr','br','latam']);
export const validMatchId=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export const validPuuid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{20,128}$/.test(v);
const count=(v,max=10000000)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const label=v=>typeof v==='string'&&v.length>0&&v.length<=256&&!/[\u0000-\u001f\u007f]/.test(v);
const division=(n,d)=>d>0?n/d:null;
const fail=()=>{throw new Error('invalid_match_data')};
export function ownMatchSummary(raw,{puuid,matchId,region,now=Date.now()}){
 const info=raw?.matchInfo;
 if(!validPuuid(puuid)||!validMatchId(matchId)||!REGIONS.includes(region)||info?.matchId!==matchId||
 info.isCompleted!==true||info.queueId!=='competitive'||info.isRanked!==true||
 !count(info.gameStartMillis,8640000000000000)||info.gameStartMillis<0||
 !count(info.gameLengthMillis,86400000)||info.gameLengthMillis===0||
 !Number.isFinite(now)||info.gameStartMillis+info.gameLengthMillis>now||
 !label(info.mapId)||!Array.isArray(raw.players)||raw.players.length>20)fail();
 const own=raw.players.filter(p=>p?.puuid===puuid);
 if(own.length!==1||own[0].isObserver!==false||!label(own[0].characterId)||!label(own[0].teamId))fail();
 const p=own[0],s=p.stats;
 if(!s||!count(s.roundsPlayed,100)||s.roundsPlayed===0||!['kills','deaths','assists','score'].every(k=>count(s[k])))fail();
 if(!Array.isArray(raw.teams)||raw.teams.length!==2)fail();
 const team=raw.teams.filter(t=>t?.teamId===p.teamId),other=raw.teams.filter(t=>t?.teamId!==p.teamId);
 if(team.length!==1||other.length!==1||!label(other[0]?.teamId)||
 ![...team,...other].every(t=>count(t.roundsWon,100)&&typeof t.won==='boolean')||
 (team[0].won&&other[0].won))fail();
 const outcome=team[0].won?'win':other[0].won?'loss':team[0].roundsWon===other[0].roundsWon?'draw':null;
 // Round detail can be absent or incomplete. Never assume that missing hits/damage are zero.
 let totals=null;
 if(Array.isArray(raw.roundResults)&&raw.roundResults.length===s.roundsPlayed){
  let ok=true;const seen=new Set(),sum={head:0,body:0,leg:0,damage:0};
  for(const round of raw.roundResults){
   if(!count(round?.roundNum,100)||seen.has(round.roundNum)||!Array.isArray(round.playerStats)||round.playerStats.length>20){ok=false;break}
   seen.add(round.roundNum);
   const player=round.playerStats.filter(x=>x?.puuid===puuid);
   if(player.length!==1||!Array.isArray(player[0].damage)||player[0].damage.length>100){ok=false;break}
   for(const hit of player[0].damage){
    if(!['headshots','bodyshots','legshots','damage'].every(k=>count(hit?.[k]))){ok=false;break}
    sum.head+=hit.headshots;sum.body+=hit.bodyshots;sum.leg+=hit.legshots;sum.damage+=hit.damage;
   }
   if(!ok)break;
  }
  if(ok&&Object.values(sum).every(n=>count(n,1000000000)))totals=sum;
 }
 return {format:FORMAT,source:'riot',region,matchId,startedAt:new Date(info.gameStartMillis).toISOString(),
  endedAt:new Date(info.gameStartMillis+info.gameLengthMillis).toISOString(),queue:'competitive',
  mapId:info.mapId,agentId:p.characterId,outcome,roundsWon:team[0].roundsWon,roundsLost:other[0].roundsWon,
  rounds:s.roundsPlayed,kills:s.kills,deaths:s.deaths,assists:s.assists,combatScore:s.score,
  headHits:totals?.head??null,bodyHits:totals?.body??null,legHits:totals?.leg??null,damage:totals?.damage??null,
  kd:division(s.kills,s.deaths),acs:division(s.score,s.roundsPlayed),
  hsPercent:totals?division(totals.head*100,totals.head+totals.body+totals.leg):null,
  adr:totals?division(totals.damage,s.roundsPlayed):null};
}
// Deduplicate by region and match id; this function is for summaries already authorized for ONE user.
export function aggregateOwnMatches(rows){
 const seen=new Set(),s={matches:0,wins:0,outcomes:0,kills:0,deaths:0,rounds:0,combat:0,head:0,hits:0,damage:0,damageRounds:0,hitMatches:0,damageMatches:0};
 for(const r of rows){
  if(r?.format!==FORMAT||r.source!=='riot'||!REGIONS.includes(r.region)||!validMatchId(r.matchId)||
   !['kills','deaths','rounds','combatScore'].every(k=>count(r[k]))||r.rounds===0)fail();
  const id=r.region+':'+r.matchId.toLowerCase();if(seen.has(id))continue;seen.add(id);
  s.matches++;s.kills+=r.kills;s.deaths+=r.deaths;s.rounds+=r.rounds;s.combat+=r.combatScore;
  if(['win','loss','draw'].includes(r.outcome)){s.outcomes++;if(r.outcome==='win')s.wins++;}
  if([r.headHits,r.bodyHits,r.legHits].every(v=>count(v,1000000000))){
   const hits=r.headHits+r.bodyHits+r.legHits;if(hits>0){s.hitMatches++;s.hits+=hits;s.head+=r.headHits;}
  }
  if(count(r.damage,1000000000)){s.damageMatches++;s.damage+=r.damage;s.damageRounds+=r.rounds;}
 }
 return {matches:s.matches,kd:division(s.kills,s.deaths),acs:division(s.combat,s.rounds),
  hsPercent:division(s.head*100,s.hits),adr:division(s.damage,s.damageRounds),winRate:division(s.wins*100,s.outcomes),
  coverage:{headshotMatches:s.hitMatches,damageMatches:s.damageMatches,outcomeMatches:s.outcomes}};
}
