import {socialConnection,socialRoute} from './social-connection.mjs';
import {mountSocial} from './social-app.mjs';
import {t} from './social-ui.mjs';

const host=document.querySelector('#social-host');
const invitation=new URLSearchParams(location.hash.slice(1)).get('join');
if(invitation&&/^[A-Za-z0-9_-]{20,150}$/.test(invitation)) {
  try{sessionStorage.setItem('aim.social.invite',invitation)}catch{}
  history.replaceState(null,'',location.pathname);
}
const pending=()=>{try{return sessionStorage.getItem('aim.social.invite')}catch{return invitation}};
function guest(){
  host.innerHTML=`<section class="so-root so-guest"><div class="so-stack">
  <small>AIMROUTINE / SOCIAL</small><h2>${t('Retrouve ton équipe','Meet your team')}</h2>
  <p>${t('Ajoute tes amis, organise tes séances et retrouve les programmes de ton coach sur le site et sous Windows.','Add friends, plan sessions and follow coaching programs here and on Windows.')}</p>
  <p class="so-muted">${t('Ton historique reste privé. Tu choisis qui peut te trouver et voir tes résultats.','Your history stays private. You decide who can find you and see your results.')}</p>
  <a class="so-btn primary" href="account.html">${t('Se connecter ou créer un compte','Sign in or create an account')} ↗</a>
  ${pending()?'<p>'+t('Après connexion, reviens ici pour ouvrir ton invitation.','Return here after signing in to view your invitation.')+'</p>':''}</div>
  <div class="so-target" aria-hidden="true"><img src="aimroutine-brand-a-v2.svg?v=1" width="100" height="100" alt=""></div></section>`;
}
async function exportReport({title,rows},format){
  if(format==='pdf'){
    const page=document.createElement('article');
    page.className='so-print';page.append(Object.assign(document.createElement('h1'),{textContent:title}));
    let table,columns=0;
    page.prepend(Object.assign(document.createElement('small'),{textContent:'AIMROUTINE   /   '+t('BILAN','REPORT')}));
    for(const row of rows){
      if(row.length===1){
        page.append(Object.assign(document.createElement(String(row[0]).length>100?'p':'h2'),{textContent:row[0]}));
        columns=0;continue;
      }
      if(!row.length){columns=0;continue}
      if(row.length!==columns){
        columns=row.length;table=document.createElement('table');page.append(table);
        const head=table.createTHead().insertRow();
        for(const v of row)head.append(Object.assign(document.createElement('th'),{textContent:v??'',scope:'col'}));
        table.createTBody();
        continue;
      }
      const tr=table.tBodies[0].insertRow();
      for(const value of row)tr.insertCell().textContent=value??'';
    }
    document.body.append(page);
    try{window.print()}finally{page.remove()}
    return true;
  }
  const json=format==='json';
  const content=json?rows[1][0]:(await import('./social-analysis.mjs')).coachingCsv(rows);
  const a=document.createElement('a');
  a.download='AimRoutine-'+new Date().toISOString().slice(0,10)+(json?'.json':'.csv');
  a.href=URL.createObjectURL(new Blob([content],{type:json?'application/json':'text/csv;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);return true;
}
async function boot(){
  const client=await import('./cloud-client-v7.mjs');
  const {supabase}=client;
  let sessionId,unmount,lifetime;
  function show(session,force=false){
    const id=session?.user?.id||null;
    if(!force&&id===sessionId)return;
    sessionId=id;
    lifetime?.abort();unmount?.();host.replaceChildren();
    if(!id)return guest();
    lifetime=new AbortController();
    const {signal}=lifetime;
    const {call,subscribe}=socialConnection(client,id,signal);
    const route=socialRoute(location.hash);
    const initialSection=new URLSearchParams(location.search).get('section')==='teams'?'teams':'friends';
    if(route)history.replaceState(null,'',location.pathname+location.search);
    unmount=mountSocial(host,{call,subscribe,initialSection,join:route?null:pending(),...route,lang:document.documentElement.lang,exportReport,
      async launchRoutine(plan){
        const {guidedRoutine}=await import('./social-timer.mjs');
        if(!signal.aborted)guidedRoutine(plan,call,signal,()=>host.querySelector('[data-update]')?.click());
      }
    });
  }
  supabase.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>show(session),0)});
  const refresh=async()=>show((await supabase.auth.getSession()).data.session,true);
  window.addEventListener('hashchange',()=>{if(socialRoute(location.hash))void refresh()});
  new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  await refresh();
}
boot().catch(()=>{
  host.innerHTML='<section class="so-root so-card"><p role="alert">'+t('Le service de connexion est indisponible.','Sign-in is unavailable.')+'</p><a class="so-btn" href="social.html">'+t('Réessayer','Retry')+'</a></section>';
});
