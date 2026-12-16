/* SERVER ONLY — library, not an Edge Function or HTTP route. Do not deploy until the
 * RSO identity, persistent consent, distributed rate limiter and deletion adapters exist. */
import {REGIONS,validMatchId,validPuuid,ownMatchSummary} from './match-summary.mjs';
const MAX_BYTES=8*1024*1024;
const ownId=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export class RiotFailure extends Error {
 constructor(code,retryAfter=null){super(code);this.name='RiotFailure';this.code=code;this.retryAfter=retryAfter;}
}
const failure=code=>new RiotFailure(code);
const retrySeconds=value=>{
 if(typeof value!=='string'||!(/^\d{1,8}$/).test(value))return null;
 const n=Number(value);return n>0?n:null;
};
async function boundedJSON(res){
 if(!res.body?.getReader)throw failure('invalid_response');
 const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;
   if(bytes>MAX_BYTES)throw failure('response_too_large');
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
  try{return JSON.parse(text)}catch{throw failure('invalid_response')}
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
/**
 * enabled/productionApproved/rsoApproved are trusted server config, never request inputs.
 * resolveLink(uid) must read the live, server-owned RSO binding and consent revision.
 * reserveRequest must atomically enforce per-account AND app quotas in shared storage.
 * transport must be server-side fetch. Caller must verify AimRoutine auth first.
 */
export function createRiotReader({enabled=false,productionApproved=false,rsoApproved=false,key,
 resolveLink,reserveRequest,transport=globalThis.fetch,now=Date.now}={}){
 function gate(){
  if(enabled!==true||productionApproved!==true||rsoApproved!==true)throw failure('integration_disabled');
  if(typeof key!=='string'||!/^RGAPI-[A-Za-z0-9-]{10,100}$/.test(key)||
   ![resolveLink,reserveRequest,transport,now].every(f=>typeof f==='function'))throw failure('server_not_configured');
 }
 async function linkFor(uid){
  if(!ownId(uid))throw failure('unauthenticated');
  let r;try{r=await resolveLink(uid)}catch{throw failure('consent_unavailable')}
  if(!r||r.userId!==uid||r.verifiedRso!==true||r.consent!==true||r.revoked!==false||
   !validPuuid(r.puuid)||!REGIONS.includes(r.region)||!Number.isSafeInteger(r.revision)||r.revision<1)
   throw failure('consent_required');
  return {userId:uid,puuid:r.puuid,region:r.region,revision:r.revision};
 }
 async function stillLinked(a){
  const b=await linkFor(a.userId);
  if(a.revision!==b.revision||a.puuid!==b.puuid||a.region!==b.region)throw failure('consent_changed');
 }
 async function request(a,path){
  await stillLinked(a);
  let reserved;try{reserved=await reserveRequest({userId:a.userId,region:a.region})}catch{throw failure('quota_unavailable')}
  if(reserved!==true)throw failure('local_rate_limited');
  await stillLinked(a);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
   const url='https://'+a.region+'.api.riotgames.com'+path;
   const res=await transport(url,{method:'GET',redirect:'error',headers:{'X-Riot-Token':key,Accept:'application/json'},signal:controller.signal});
   if(!res.ok){
    if(res.status===429)throw new RiotFailure('riot_rate_limited',retrySeconds(res.headers.get('Retry-After')));
    if(res.status===401||res.status===403)throw failure('riot_access_denied');
    if(res.status===404)throw failure('riot_not_found');
    throw failure('riot_unavailable');
   }
   return await boundedJSON(res);
  }catch(e){if(e instanceof RiotFailure)throw e;throw failure('riot_unavailable')}
  finally{clearTimeout(timer)}
 }
 async function history(a){
  const raw=await request(a,'/val/match/v1/matchlists/by-puuid/'+encodeURIComponent(a.puuid));
  await stillLinked(a);
  if(raw?.puuid!==a.puuid||!Array.isArray(raw.history)||raw.history.length>1000)throw failure('invalid_history');
  const seen=new Set(),rows=[];
  for(const row of raw.history){
   if(row?.queueId!=='competitive')continue;
   if(!validMatchId(row.matchId)||!Number.isSafeInteger(row.gameStartTimeMillis)||row.gameStartTimeMillis<0||
    row.gameStartTimeMillis>now()||seen.has(row.matchId))continue;
   seen.add(row.matchId);
   rows.push({matchId:row.matchId,startedAt:new Date(row.gameStartTimeMillis).toISOString()});
  }
  return rows.sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
 }
 return Object.freeze({
  async listOwnMatchIds(uid){gate();const a=await linkFor(uid);const rows=await history(a);await stillLinked(a);return rows;},
  async readOwnMatch(uid,matchId){
   gate();if(!validMatchId(matchId))throw failure('invalid_match_id');
   const a=await linkFor(uid),rows=await history(a);
   if(!rows.some(r=>r.matchId===matchId))throw failure('match_not_in_own_history');
   const raw=await request(a,'/val/match/v1/matches/'+encodeURIComponent(matchId));
   let result;try{result=ownMatchSummary(raw,{puuid:a.puuid,matchId,region:a.region,now:now()})}catch{throw failure('invalid_match_data')}
   await stillLinked(a);return result;
  }
 });
}
