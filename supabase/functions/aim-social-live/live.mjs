// The desktop receives only an opaque revision. No scores, profile or chat contents.
export async function handleLive(request,client){
  const headers={'Cache-Control':'private, no-store, no-transform'};
  const deny=(status)=>new Response(null,{status,headers});
  if(request.method!=='POST')return deny(405);
  const device=request.headers.get('x-aim-device');
  if(request.headers.has('origin')||!device||!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(device))return deny(401);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(device));
  const device_digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  const read=async opening=>{
    const {data,error}=await client.rpc('aim_social_watch',{device_digest,opening});
    if(error)throw new Error(error.message==='rate_limited'?'limit':'offline');
    return data;
  };
  let initial;
  try{initial=await read(true)}catch(e){return deny(e.message==='limit'?429:503)}
  if(!initial?.owner||request.signal.aborted)return deny(401);
  let stream,channel,heartbeat,deadline,stopped=false,reading=false,pending=false,last;
  const encode=new TextEncoder();
  function finish(close=true){
    if(stopped)return;
    stopped=true;clearInterval(heartbeat);clearTimeout(deadline);
    request.signal.removeEventListener('abort',abort);
    if(channel)void client.removeChannel(channel).catch(()=>{});
    if(close)try{stream?.close()}catch{}
  }
  function abort(){finish()}
  function send(text){
    if(stopped)return;
    try{stream.enqueue(encode.encode(text))}catch{finish(false)}
  }
  async function check(){
    if(stopped)return;
    if(reading){pending=true;return}
    reading=true;
    try{
      do{
        pending=false;
        const now=await read(false);
        if(stopped)return;
        if(!now||now.owner!==initial.owner){send('event: revoked\ndata: 0\n\n');finish();return}
        if(last!==now.revision){last=now.revision;send('data: '+last+'\n\n')}
        else send(': ok\n\n');
      }while(pending&&!stopped);
    }catch{finish()}finally{reading=false}
  }
  const body=new ReadableStream({
    start(controller){
      stream=controller;
      request.signal.addEventListener('abort',abort,{once:true});
      if(request.signal.aborted){finish();return}
      send(': live\n\n');
      deadline=setTimeout(finish,105000);
      heartbeat=setInterval(check,25000);
      try{
        channel=client.channel('desktop-'+crypto.randomUUID());
        channel.on('postgres_changes',{event:'*',schema:'public',table:'aim_social_signal',filter:'user_id=eq.'+initial.owner},check)
          .subscribe(state=>{
            if(state==='SUBSCRIBED')void check();
            else if(['CLOSED','CHANNEL_ERROR','TIMED_OUT'].includes(state))finish();
          });
      }catch{finish()}
    },
    cancel(){finish(false)}
  });
  return new Response(body,{headers:{...headers,'Content-Type':'text/event-stream; charset=utf-8','X-Accel-Buffering':'no'}});
}
