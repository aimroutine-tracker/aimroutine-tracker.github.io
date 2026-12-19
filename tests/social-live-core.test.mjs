import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleLive} from '../supabase/functions/aim-social-live/live.mjs';
const request=(headers={},signal)=>new Request('https://isolated.invalid/stream',{method:'POST',headers,signal});
const device={'x-aim-device':'A'.repeat(43)};
test('Desktop stream denies unknown devices, browsers and missing credentials',async()=>{
  for(const headers of [{},{...device,origin:'https://example.test'},{'x-aim-device':'bad'}])
    assert.equal((await handleLive(request(headers),{})).status,401);
  assert.equal((await handleLive(request(device),{rpc:async()=>({data:null})})).status,401);
  assert.equal((await handleLive(request(device),{rpc:async()=>({error:{message:'rate_limited'}})})).status,429);
});
test('Device relay sends only revisions, rechecks revocation, handles bursts and releases the channel',async()=>{
  let revision=2,callback,closed=0;
  const owner=crypto.randomUUID();
  const client={
    rpc:async(name,params)=>{
      assert.equal(name,'aim_social_watch');
      assert.match(params.device_digest,/^[a-f0-9]{64}$/);
      return {data:revision?{owner,revision}:null};
    },
    channel(){return {
      on(type,options,fn){
        assert.equal(type,'postgres_changes');
        assert.equal(options.filter,'user_id=eq.'+owner);
        assert.equal(options.table,'aim_social_signal');
        callback=fn;
        return this;
      },
      subscribe(notify){notify('SUBSCRIBED')}
    }},
    async removeChannel(){closed++}
  };
  const response=await handleLive(request(device),client);
  assert.equal(response.status,200);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  assert.equal((await reader.read()).value,': live\n\n');
  assert.equal((await reader.read()).value,'data: 2\n\n');
  revision=3;await Promise.all([callback(),callback()]);
  assert.equal((await reader.read()).value,'data: 3\n\n');
  assert.equal((await reader.read()).value,': ok\n\n');
  revision=0;await callback();
  assert.equal((await reader.read()).value,'event: revoked\ndata: 0\n\n');
  assert.ok((await reader.read()).done);
  assert.equal(closed,1);
});
test('A closed app frees the Realtime subscription, even before the handshake',async()=>{
  const abort=new AbortController();let closed=0;
  const client={
    rpc:async()=>({data:{owner:crypto.randomUUID(),revision:0}}),
    channel:()=>({on:()=>({subscribe(){}})}),
    async removeChannel(){closed++}
  };
  const response=await handleLive(request(device,abort.signal),client);
  abort.abort();
  assert.equal(await response.text(),': live\n\n');assert.equal(closed,1);
});
