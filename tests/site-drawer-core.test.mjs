import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {socialConnection,socialRoute} from '../social-connection.mjs';

const root=new URL('../',import.meta.url);
const owner='10000000-0000-4000-8000-000000000001';
const peer='10000000-0000-4000-8000-000000000002';

test('Each page starts with one hidden friends button immediately before the account control',()=>{
  for(const file of readdirSync(root).filter(name=>name.endsWith('.html'))){
    const html=readFileSync(new URL(file,root),'utf8');
    assert.equal(html.split('id="friends-trigger"').length,2,file);
    assert.match(html,/<button id="friends-trigger"[^>]*\shidden(?:\s|>)/,file);
    assert.match(html,/<button id="friends-trigger"[^>]+aria-controls="friends-drawer"[^>]*><svg[^]*?<\/svg><\/button>\s*<a href="account\.html"[^>]* class="valorant-account">/,file);
    assert.match(html,/href="friends-drawer\.css\?v=/,file);
    assert.match(html,/type="module" src="friends-drawer\.mjs\?v=/,file);
  }
});

test('Social shortcuts accept a known tab or a valid direct message recipient',()=>{
  for(const tab of ['search','incoming','friends']){
    assert.deepEqual(socialRoute('#friends='+tab),{initialSection:'friends',initialParams:{tab}});
  }
  assert.deepEqual(socialRoute('#dm='+peer),{initialSection:'messages',initialParams:{scope:'dm',peer}});
  for(const hash of ['','#join=invite','#friends=other','#dm=not-an-id','#dm='+peer+'%22','#other=search']){
    assert.equal(socialRoute(hash),null);
  }
});

test('Drawer and social page share live updates until the last view closes',()=>{
  const feeds=new Map(),events=[];
  const supabase={
    channel(name){return {
      on(type,options,cb){
        assert.equal(type,'postgres_changes');
        assert.equal(options.table,'aim_social_signal');
        this.key=options.filter;this.cb=cb;return this;
      },
      subscribe(){feeds.set(name,this);return this}
    }},
    removeChannel(channel){
      for(const [name,item] of feeds)if(channel===item)feeds.delete(name);
    }
  };
  function listen(id,label){
    const ctrl=new AbortController();
    socialConnection({supabase},id,ctrl.signal).subscribe(()=>events.push(label));
    return ctrl;
  }
  const page=listen(owner,'page'),drawer=listen(owner,'drawer'),other=listen(peer,'other');
  assert.equal(feeds.size,2);
  const channel=[...feeds.values()].find(c=>c.key==='user_id=eq.'+owner);
  channel.cb();
  drawer.abort();channel.cb();
  assert.deepEqual(events,['page','drawer','page']);
  page.abort();assert.equal(feeds.size,1);
  other.abort();assert.equal(feeds.size,0);
});

test('A request never uses the credentials of a different account and rejects late responses',async ctx=>{
  let id=peer;
  const ctrl=new AbortController();
  const client={PROJECT_URL:'https://fixture.invalid',PUBLISHABLE_KEY:'fixture',
    supabase:{auth:{getSession:async()=>({data:{session:{user:{id},access_token:'fixture-token'}}})}}};
  const fetch=ctx.mock.method(globalThis,'fetch',async(url,settings)=>{
    assert.equal(settings.cache,'no-store');
    assert.equal(settings.headers.Authorization,'Bearer fixture-token');
    assert.equal(JSON.parse(settings.body).payload.peer,peer);
    ctrl.abort();
    return Response.json({messages:[]});
  });
  const {call}=socialConnection(client,owner,ctrl.signal);
  const read=()=>call('chat.list',{scope:'dm',peer});
  await assert.rejects(read,{code:'not_authenticated'});
  assert.equal(fetch.mock.callCount(),0);
  id=owner;
  await assert.rejects(read,{code:'not_authenticated'});
  await assert.rejects(read,{code:'not_authenticated'});
  assert.equal(fetch.mock.callCount(),1);
});
