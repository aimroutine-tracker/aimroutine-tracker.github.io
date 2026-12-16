import test from 'node:test';
import assert from 'node:assert/strict';
import {ownMatchSummary,aggregateOwnMatches,FORMAT} from '../server/riot/match-summary.mjs';
import {createRiotReader} from '../server/riot/reader.mjs';
const uid='11111111-1111-4111-8111-111111111111',matchId='22222222-2222-4222-8222-222222222222',
 otherId='33333333-3333-4333-8333-333333333333',puuid='fictional-player-id-for-local-tests',
 other='fictional-other-player-never-exported';
const now=Date.parse('2026-12-16T12:00:00Z');
const binding=()=>({userId:uid,puuid,region:'eu',verifiedRso:true,consent:true,revoked:false,revision:1});
const raw=()=>({matchInfo:{matchId,isCompleted:true,isRanked:true,queueId:'competitive',mapId:'map-ascent',gameStartMillis:now-600000,gameLengthMillis:600000},
 players:[{puuid,teamId:'Blue',characterId:'agent-jett',isObserver:false,stats:{roundsPlayed:2,kills:4,deaths:2,assists:1,score:600}},
 {puuid:other,gameName:'OtherName'}],teams:[{teamId:'Blue',won:true,roundsWon:2},{teamId:'Red',won:false,roundsWon:0}],
 roundResults:[0,1].map(roundNum=>({roundNum,playerStats:[{puuid,damage:[{receiver:other,headshots:1,bodyshots:2,legshots:1,damage:160}]},{puuid:other,damage:[]}]}))});
const options={puuid,matchId,region:'eu',now};
const history=()=>({puuid,history:[{matchId,queueId:'competitive',gameStartTimeMillis:now-600000}]});
const reply=body=>new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
function fixture(overrides={}){
 const calls=[];let link=binding();
 const reader=createRiotReader({enabled:true,productionApproved:true,rsoApproved:true,key:'RGAPI-'+'synthetic-only-testing-key',
 resolveLink:async()=>link,reserveRequest:async()=>true,now:()=>now,
 transport:async(url,init)=>{calls.push({url,init});return reply(url.includes('matchlists')?history():raw())},...overrides});
 return {reader,calls,setLink:v=>{link=v}};
}
test('owner-only summary computes weighted stats and drops other identities',()=>{
 const s=ownMatchSummary(raw(),options);
 assert.equal(s.format,FORMAT);assert.equal(s.kd,2);assert.equal(s.hsPercent,25);assert.equal(s.acs,300);assert.equal(s.adr,160);
 assert.equal(s.outcome,'win');assert.ok(!JSON.stringify(s).includes(other));assert.ok(!JSON.stringify(s).includes(puuid));
 assert.ok(!JSON.stringify(s).includes('OtherName'));
});
test('unfinished, noncompetitive and wrong-owner records fail; incomplete detail stays null',()=>{
 for(const patch of [{isCompleted:false},{queueId:'unrated'},{isRanked:false},{gameStartMillis:now}]){
  const m=raw();Object.assign(m.matchInfo,patch);assert.throws(()=>ownMatchSummary(m,options),/invalid_match_data/);
 }
 assert.throws(()=>ownMatchSummary(raw(),{...options,puuid:other}),/invalid_match_data/);
 const m=raw();m.roundResults.pop();m.players[0].stats.deaths=0;
 const s=ownMatchSummary(m,options);assert.equal(s.hsPercent,null);assert.equal(s.adr,null);assert.equal(s.kd,null);
});
test('aggregates deduplicate and report coverage without averaging ratios',()=>{
 const a=ownMatchSummary(raw(),options),b={...a,matchId:otherId,kills:2,deaths:4,headHits:null,bodyHits:null,legHits:null,damage:null,outcome:'loss'};
 const x=aggregateOwnMatches([a,a,b]);
 assert.equal(x.matches,2);assert.equal(x.kd,1);assert.equal(x.hsPercent,25);assert.equal(x.winRate,50);
 assert.deepEqual(x.coverage,{headshotMatches:1,damageMatches:1,outcomeMatches:2});
});
test('disabled default or missing approval and missing consent never call transport',async()=>{
 for(const patch of [{enabled:false},{productionApproved:false},{rsoApproved:false},{resolveLink:async()=>null}]){
  const f=fixture(patch);await assert.rejects(f.reader.readOwnMatch(uid,matchId));assert.equal(f.calls.length,0);
 }
});
test('only fixed official region and own history permit a detail request',async()=>{
 const f=fixture();await assert.rejects(f.reader.readOwnMatch(uid,otherId),/match_not_in_own_history/);assert.equal(f.calls.length,1);
 const result=await f.reader.readOwnMatch(uid,matchId);assert.equal(result.matchId,matchId);assert.equal(f.calls.length,3);
 assert.ok(f.calls.every(c=>c.url.startsWith('https://eu.api.riotgames.com/val/match/v1/')&&c.init.redirect==='error'&&c.init.method==='GET'));
 f.setLink({...binding(),region:'evil.example'});await assert.rejects(f.reader.listOwnMatchIds(uid),/consent_required/);assert.equal(f.calls.length,3);
});
test('revocation during a request discards data; quota failure blocks calls; 429 does not retry',async()=>{
 let link=binding(),calls=0;
 const f=fixture({resolveLink:async()=>link,transport:async()=>{calls++;link={...link,consent:false,revoked:true};return reply(history())}});
 await assert.rejects(f.reader.readOwnMatch(uid,matchId),/consent_required/);assert.equal(calls,1);
 const q=fixture({reserveRequest:async()=>false});await assert.rejects(q.reader.listOwnMatchIds(uid),/local_rate_limited/);assert.equal(q.calls.length,0);
 let retries=0;
 const t=fixture({transport:async()=>{retries++;return new Response('',{status:429,headers:{'Retry-After':'17'}})}});
 await assert.rejects(t.reader.listOwnMatchIds(uid),e=>e.code==='riot_rate_limited'&&e.retryAfter===17);assert.equal(retries,1);
});
