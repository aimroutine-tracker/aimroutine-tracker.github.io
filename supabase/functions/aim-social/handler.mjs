const maxBytes=330000;
const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
const safeCodes=new Set(('already_invited cannot_remove_owner challenge_exists conflict consent_required duplicate_exercise forbidden invalid_action invalid_attempt invalid_application invalid_date invalid_discord invalid_duration invalid_exercise invalid_goal invalid_image invalid_input invalid_invitation invalid_link invalid_plan invalid_query invalid_role invalid_selection invalid_team not_allowed not_authenticated not_found player_unavailable privacy_changed rate_limited relation_exists request_cooldown team_changed team_unavailable unknown_action').split(' '));

async function parse(request) {
  if (Number(request.headers.get('content-length'))>maxBytes) return null;
  const reader=request.body?.getReader();
  if (!reader) return null;
  let total=0, json='';
  const decoder=new TextDecoder('utf-8',{fatal:true});
  for(;;) {
    const {value,done}=await reader.read();
    if (done) return JSON.parse(json+decoder.decode());
    total+=value.byteLength;
    if(total>maxBytes){await reader.cancel();return null}
    json+=decoder.decode(value,{stream:true});
  }
}

export async function handleSocial(request,client) {
  const origin=request.headers.get('origin');
  const headers={'Cache-Control':'private, no-store',Vary:'Origin',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-aim-device',
    'Access-Control-Allow-Methods':'POST, OPTIONS'};
  const json=(data,status=200)=>Response.json(data,{headers,status});
  const fail=(error,status=400)=>json({error},status);
  if(origin) {
    if(origin!=='https://aimroutine-tracker.github.io' && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin))
      return fail('forbidden',403);
    headers['Access-Control-Allow-Origin']=origin;
  }
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return fail('invalid_request',405);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return fail('invalid_request',415);
  const body=await parse(request).catch(()=>null);
  if(!object(body)||!object(body.payload)||typeof body.action!=='string'||!/^[a-z]{3,12}\.[a-z_]{2,30}$/.test(body.action)
     ||typeof body.requestId!=='string'||!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(body.requestId))return fail('invalid_request');
  let verified_owner=null,device_digest=null;
  try {
    const device=request.headers.get('x-aim-device');
    if(device!==null) {
      if(origin||!/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(device))return fail('not_authenticated',401);
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(device));
      device_digest=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    } else {
      const match=/^Bearer (\S{12,8192})$/i.exec(request.headers.get('authorization')||'');
      if(!match)return fail('not_authenticated',401);
      const {data,error}=await client.auth.getUser(match[1]);
      if(error||!data?.user?.id||data.user.is_anonymous)return fail('not_authenticated',401);
      verified_owner=data.user.id;
    }
    const {data,error}=await client.rpc('aim_social_api',{verified_owner,device_digest,action:body.action,payload:body.payload,request_id:body.requestId});
    if(!error)return json(data);
    if(error.code==='40P01'||error.code==='40001')return fail('conflict',409);
    if(/^2[23]/.test(error.code))return fail('invalid_input');
    if(!safeCodes.has(error.message))return fail('unavailable',503);
    return fail(error.message,({not_authenticated:401,forbidden:403,rate_limited:429,conflict:409})[error.message]||400);
  } catch {return fail('unavailable',503)}
}
