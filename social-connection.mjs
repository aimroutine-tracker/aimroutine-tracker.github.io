// The full page and quick panel share a single Realtime channel per account.
// No profile or conversation is stored in this module.
const feeds=new Map();

export function socialConnection(client,id,signal){
  const {supabase,PROJECT_URL,PUBLISHABLE_KEY}=client;
  const revoked=()=>Object.assign(new Error('not_authenticated'),{code:'not_authenticated'});
  async function call(action,payload={},requestId=crypto.randomUUID()){
    const body=JSON.stringify({action,payload,requestId});
    for(let attempt=0;;attempt++){
      const {data:{session}}=await supabase.auth.getSession();
      if(signal.aborted||session?.user?.id!==id)throw revoked();
      try{
        const response=await fetch(PROJECT_URL+'/functions/v1/aim-social',{
          method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
          headers:{'Content-Type':'application/json',apikey:PUBLISHABLE_KEY,Authorization:'Bearer '+session.access_token},
          body,signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
        const data=await response.json();
        if(signal.aborted)throw revoked();
        if(!response.ok||data.error)throw Object.assign(new Error(data.error||'unavailable'),{code:data.error||'unavailable'});
        if(action==='teams.join')try{sessionStorage.removeItem('aim.social.invite')}catch{}
        return data;
      }catch(e){
        if(attempt||signal.aborted||!navigator.onLine||e.code&&e.code!=='unavailable')throw e;
        await new Promise(resolve=>setTimeout(resolve,600));
      }
    }
  }
  function subscribe(update){
    if(signal.aborted)return ()=>{};
    let feed=feeds.get(id);
    if(!feed){
      const listeners=new Set();
      const channel=supabase.channel('social-'+crypto.randomUUID()).on('postgres_changes',
        {event:'*',schema:'public',table:'aim_social_signal',filter:'user_id=eq.'+id},
        ()=>{for(const wake of listeners)wake()}).subscribe();
      feed={listeners,channel};
      feeds.set(id,feed);
    }
    feed.listeners.add(update);
    const stop=()=>{
      signal.removeEventListener('abort',stop);
      if(feed.listeners.delete(update)&&!feed.listeners.size){
        feeds.delete(id);
        void supabase.removeChannel(feed.channel);
      }
    };
    signal.addEventListener('abort',stop,{once:true});
    return stop;
  }
  return {call,subscribe};
}

export function socialRoute(hash){
  const fragment=new URLSearchParams(hash.replace(/^#/,''));
  const tab=fragment.get('friends');
  if(['incoming','search','friends'].includes(tab))return {initialSection:'friends',initialParams:{tab}};
  const peer=fragment.get('dm');
  if(peer&&/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(peer))
    return {initialSection:'messages',initialParams:{scope:'dm',peer}};
  return null;
}
