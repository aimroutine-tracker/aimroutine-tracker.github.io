import test from 'node:test';
import assert from 'node:assert/strict';
import {handleSocial} from '../supabase/functions/aim-social/handler.mjs';

const user=crypto.randomUUID();
const endpoint='https://example.invalid/functions/v1/aim-social';
const device='A'.repeat(43);
const payload={action:'social.overview',requestId:crypto.randomUUID(),payload:{actor:crypto.randomUUID()}};
const bearer={authorization:'Bearer '+ 'x'.repeat(24)};
function invoke(headers,body=payload,client={},method='POST'){
  return handleSocial(new Request(endpoint,{method,headers:{'content-type':'application/json',...headers},
    body:method==='POST'?JSON.stringify(body):undefined}),client);
}
test('Social web account comes only from the verified session',async()=>{
  let called;
  const response=await invoke({...bearer,origin:'https://aimroutine-tracker.github.io'},payload,{
    auth:{getUser:async()=>({data:{user:{id:user}}})},
    rpc:async(name,params)=>{called={name,params};return {data:{ok:true}}}
  });
  assert.equal(response.status,200);assert.equal(called.name,'aim_social_api');
  assert.equal(called.params.verified_owner,user);assert.equal(called.params.device_digest,null);
  assert.equal(called.params.request_id,payload.requestId);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
});
test('Social Windows uses only a server-derived digest for a bound device',async()=>{
  let called;
  const response=await invoke({'x-aim-device':device},payload,{rpc:async(_,params)=>{called=params;return {data:{ok:true}}}});
  assert.equal(response.status,200);
  assert.equal(called.verified_owner,null);assert.match(called.device_digest,/^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(called).includes(device));
  const revoked=await invoke({'x-aim-device':device},payload,{rpc:async()=>({error:{message:'not_authenticated'}})});
  assert.equal(revoked.status,401);
});
test('Social rejects missing credentials, anonymous users, foreign origins, oversized and invalid bodies',async()=>{
  assert.equal((await invoke({})).status,401);
  assert.equal((await invoke(bearer,payload,{auth:{getUser:async()=>({data:{user:{id:user,is_anonymous:true}}})}})).status,401);
  assert.equal((await invoke({...bearer,origin:'https://unrelated.invalid'})).status,403);
  assert.equal((await invoke({'x-aim-device':device,origin:'https://aimroutine-tracker.github.io'})).status,401);
  assert.equal((await invoke(bearer,{...payload,payload:{text:'a'.repeat(340000)}})).status,400);
  assert.equal((await invoke(bearer,{...payload,requestId:'bad'})).status,400);
  assert.equal((await invoke(bearer,payload,{},'GET')).status,405);
});
test('Social never returns raw database exceptions',async()=>{
  const result=await invoke({'x-aim-device':device},payload,{rpc:async()=>({error:{message:'unexpected sensitive text'}})});
  assert.equal(result.status,503);assert.deepEqual(await result.json(),{error:'unavailable'});
});
