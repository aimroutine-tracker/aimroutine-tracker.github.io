/* Read-only Windows results on Progression. Web sessions remain a separate dataset.
 * No private results are cached, copied into web sessions or fetched for guests. */
import {accuracyChart} from './progress-charts.mjs';
import {validUid} from './cloud-core-v7.mjs';
import {requestWindowsSync,formatWindowsNumber} from './windows-sync-v1.mjs';

export function normalizeWindowsProgressPage(reply,offset=0){
  if(!Array.isArray(reply?.results)||reply.results.length>50||
    !(reply.nextOffset===null||Number.isSafeInteger(reply.nextOffset)&&reply.nextOffset===offset+50&&reply.nextOffset<=100000))
    throw Error('invalid_windows_page');
  const ids=new Set();
  const results=reply.results.map(row=>{
    if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id)||
      typeof row.exercise!=='string'||!row.exercise.trim()||
      typeof row.software!=='string'||!row.software.trim()||
      typeof row.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||
      !Number.isFinite(Date.parse(row.date))||!Number.isInteger(row.durationSeconds)||
      row.durationSeconds<1||row.durationSeconds>86400||
      !(row.accuracy===null||Number.isFinite(row.accuracy)&&row.accuracy>=0&&row.accuracy<=100)||
      !(row.score===null||Number.isFinite(row.score)&&row.score>=0&&row.score<=1e12))
      throw Error('invalid_windows_result');
    ids.add(row.id);
    // Keep only fields needed here; notes, mood, headshot and identifiers never appear in the UI.
    return {date:row.date,software:row.software,exercise:row.exercise,
      durationSeconds:row.durationSeconds,accuracy:row.accuracy,score:row.score};
  });
  return {results,nextOffset:reply.nextOffset};
}

export function normalizeWindowsProgressDevices(reply){
  if(!Array.isArray(reply?.devices)||reply.devices.length>20)throw Error('invalid_windows_devices');
  const ids=new Set();
  return reply.devices.map(row=>{
    if(!row||!validUid(row.id)||ids.has(row.id)||
      !Number.isInteger(row.resultCount)||row.resultCount<0||row.resultCount>100000)
      throw Error('invalid_windows_device');
    ids.add(row.id);
    return {id:row.id,resultCount:row.resultCount,createdAt:typeof row.createdAt==='string'?row.createdAt:''};
  });
}

function install(){
  const $=id=>document.getElementById(id);
  const panel=$('progress-windows');if(!panel)return;
  const status=$('progress-windows-status'), load=$('progress-windows-load'), signIn=$('progress-windows-signin');
  const controls=$('progress-windows-controls'), selector=$('progress-windows-device');
  const body=$('progress-windows-results'), data=$('progress-windows-data');
  const summary=$('progress-windows-summary'), previous=$('progress-windows-prev'), next=$('progress-windows-next');
  const lang=()=>document.documentElement.lang==='en';
  const tr=(fr,en)=>lang()?en:fr;
  const locale=()=>lang()?'en-GB':'fr-FR';
  const authKey='sb-lmzswtzboobpokumxzhy-auth-token';
  let generation=0,context=null,devices=[],selected='',results=[],offset=0,nextOffset=null,busy=false;
  const hasToken=()=>{try{return Boolean(localStorage.getItem(authKey))}catch{return false}};
  let state=hasToken()?'idle':'guest';

  function reset(){
    generation++;
    context=null;devices=[];selected='';results=[];offset=0;nextOffset=null;busy=false;
    state=hasToken()?'idle':'guest';render();
  }
  function textFor(){
    switch(state){
      case 'guest':return tr('Connecte-toi pour consulter les résultats Windows associés à ton compte.','Sign in to view the Windows results linked to your account.');
      case 'idle':return tr('Charge tes résultats Windows depuis ton compte.','Load your Windows results from your account.');
      case 'loading':return tr('Chargement des résultats Windows…','Loading Windows results…');
      case 'unlinked':return tr('Aucun appareil Windows associé. Tu peux le lier depuis Mon compte.','No linked Windows device. You can connect one in My account.');
      case 'empty':return tr('Aucun résultat sur cette page.','No results on this page.');
      case 'ready':return tr('Résultats de l’appareil sélectionné.','Results from the selected device.');
      default:return tr('Impossible de charger les résultats Windows. Vérifie ta connexion puis réessaie.','Unable to load Windows results. Check your connection and try again.');
    }
  }
  function render(){
    status.textContent=textFor();
    panel.setAttribute('aria-busy',String(busy));
    signIn.hidden=state!=='guest';
    load.hidden=state==='guest';
    load.disabled=busy;
    controls.hidden=!devices.length;
    selector.disabled=busy;
    selector.replaceChildren(...devices.map((d,i)=>{
      const date=Date.parse(d.createdAt);
      const label=tr('Appareil ','Device ')+(i+1)+(Number.isFinite(date)?' · '+new Intl.DateTimeFormat(locale(),{dateStyle:'short',timeStyle:'short'}).format(date):'');
      return new Option(label,d.id,false,d.id===selected);
    }));
    data.hidden=state!=='ready'&&state!=='empty';
    const current=devices.find(d=>d.id===selected);
    summary.textContent=current?
      tr('Résultats synchronisés sur cet appareil : ','Synced results on this device: ')+formatWindowsNumber(current.resultCount,locale())+
      ' · '+tr('Page ','Page ')+(Math.floor(offset/50)+1)+' · '+
      tr('Résultats affichés : ','Results shown: ')+results.length:'';
    previous.disabled=busy||offset===0;
    next.disabled=busy||nextOffset===null;
    const chart=$('pc-windows');
    if(chart){
      accuracyChart(chart,results.slice().reverse(),{windows:true});
      $('pc-windows-panel').hidden=chart.hidden;
    }
    body.replaceChildren(...results.map(row=>{
      const li=document.createElement('li'),left=document.createElement('div'),right=document.createElement('div');
      const name=document.createElement('strong'),meta=document.createElement('small');
      name.textContent=row.exercise;
      meta.textContent=row.software+' · '+new Intl.DateTimeFormat(locale(),{dateStyle:'short',timeZone:'UTC'}).format(new Date(row.date+'T12:00:00Z'));
      left.append(name,meta);
      const duration=document.createElement('small'),score=document.createElement('small'),accuracy=document.createElement('strong');
      duration.textContent=Math.floor(row.durationSeconds/60)+' min '+row.durationSeconds%60+' s';
      score.textContent=tr('Score : ','Score: ')+formatWindowsNumber(row.score,locale());
      accuracy.textContent=tr('Précision : ','Accuracy: ')+formatWindowsNumber(row.accuracy,locale(),' %');
      right.append(accuracy,score,duration);li.append(left,right);return li;
    }));
  }
  async function verifiedRequest(c,body){
    const active=()=>generation===c.generation&&context===c;
    if(!active())throw Error('account_changed');
    const reply=await requestWindowsSync(c.client,c.uid,body,{token:c.token,active});
    const {data,error}=await c.client.auth.getSession();
    if(error||data?.session?.user?.id!==c.uid||data.session.access_token!==c.token||!active())
      throw Error('account_changed');
    return reply;
  }
  async function page(c,id,start){
    const reply=await verifiedRequest(c,{action:'results',id,offset:start});
    const normalized=normalizeWindowsProgressPage(reply,start);
    if(context!==c||generation!==c.generation)return;
    selected=id;offset=start;nextOffset=normalized.nextOffset;results=normalized.results;
    state=results.length?'ready':'empty';
  }
  async function refresh(){
    if(busy)return;
    reset();
    if(!hasToken())return;
    const run=++generation;
    busy=true;state='loading';render();
    try{
      const {supabase}=await import('./cloud-client-v7.mjs');
      const {data,error}=await supabase.auth.getSession();
      if(run!==generation)return;
      const session=data?.session;
      if(error||!validUid(session?.user?.id)||typeof session.access_token!=='string'||!session.access_token){
        state='guest';return;
      }
      context={client:supabase,uid:session.user.id,token:session.access_token,generation:run};
      const c=context;
      const loadedDevices=normalizeWindowsProgressDevices(await verifiedRequest(c,{action:'devices'}));
      if(generation!==run||context!==c)return;
      devices=loadedDevices;
      selected=devices[0]?.id??'';
      if(selected)await page(c,selected,0);
      else state='unlinked';
    }catch(error){
      if(run===generation){devices=[];selected='';results=[];state=error?.message==='account_changed'?'guest':'error';}
    }finally{if(run===generation){busy=false;render();}}
  }
  async function move(id,start){
    if(busy||!context||!devices.some(d=>d.id===id)||!Number.isInteger(start)||start<0)return;
    const c=context,run=generation;
    selected=id;results=[];nextOffset=null;busy=true;state='loading';render();
    try{await page(c,id,start);}
    catch(error){if(run===generation){devices=[];selected='';results=[];state=error?.message==='account_changed'?'guest':'error';}}
    finally{if(run===generation){busy=false;render();}}
  }
  load.addEventListener('click',()=>void refresh());
  selector.addEventListener('change',()=>void move(selector.value,0));
  previous.addEventListener('click',()=>void move(selected,Math.max(0,offset-50)));
  next.addEventListener('click',()=>{if(nextOffset!==null)void move(selected,nextOffset)});
  // Sign-out/account changes on another tab immediately discard the displayed results.
  window.addEventListener('storage',e=>{if(e.key===authKey||e.key===null)reset()});
  // Revalidate after tab suspension; never leave results from a different account on screen.
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&context)reset()});
  window.addEventListener('pagehide',reset);
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  render();
}
if(typeof document!=='undefined')install();
