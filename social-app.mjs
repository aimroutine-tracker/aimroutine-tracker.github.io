import {escapeHTML as h,t} from './social-ui.mjs';

const sections={
  friends:['Amis','Friends','M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 4a3.5 3.5 0 0 1 0 7 M18 14a5 5 0 0 1 4 5'],
  teams:['Équipes','Teams','M12 2 3 6v5q1 7 9 11 8-4 9-11V6Z M8 10l4 4 4-4'],
  assignments:['Mes programmes','My programs','M5 4h14v17H5z M9 2v4h6V2 M9 12l2 2 4-4 M9 17h6'],
  compare:['Comparer','Compare','M4 20V10m8 10V4m8 16v-7'],
  coach:['Espace coach','Coaching Center','M3 19V5h18v14Z M6 15l4-5 4 3 4-5 M12 19v3'],
  messages:['Messages','Messages','M21 5H3v13h4v4l6-4h8Z M7 10h10 M7 14h6'],
  calendar:['Calendrier','Calendar','M3 5h18v16H3Z M7 2v6 M17 2v6 M3 10h18 M8 15h2 M14 15h2'],
  notifications:['Notifications','Notifications','M4 17h16l-2-4V9a6 6 0 1 0-12 0v4z M10 20q2 3 4 0']
};
const icon=path=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
const canCoach=teams=>teams.some(team=>team.permissions.some(p=>['stats','routines','reports'].includes(p)));
const errorText=e=>['not_authenticated','sign_in_required'].includes(e?.code)
  ?t('Reconnecte ton compte AimRoutine.','Sign in to AimRoutine again.')
  :e?.code==='forbidden'?t('Tu n’as plus accès à cet espace.','You no longer have access to this space.')
  :e?.code==='rate_limited'?t('Trop de demandes. Réessaie dans une minute.','Too many requests. Try again in a minute.')
  :t('Connexion indisponible. Vérifie ton réseau puis réessaie.','Connection unavailable. Check your network and try again.');

export function mountSocial(container,options) {
  const life=new AbortController(), {signal}=life;
  let overview,active,section,params={},refreshSection,timer,toastTimer,queue,requestNumber=0,dirty=false,updating=false;
  const lang=options.lang||'fr';
  let directory,navKey='',quickKey='',pendingSignal=false,quickTicket=0,lastContacts=0;
  const request=async(action,payload={},requestId=crypto.randomUUID())=>{
    if(signal.aborted)throw new DOMException('Closed','AbortError');
    let result;
    try {result=await options.call(action,payload,requestId)}
    catch(e){
      // Reuse the same action ID if Windows lost an acknowledgement in transit.
      if(!options.pollMs||e.code!=='unavailable'||signal.aborted)throw e;
      await new Promise(resolve=>setTimeout(resolve,750));
      if(signal.aborted)throw new DOMException('Closed','AbortError');
      result=await options.call(action,payload,requestId);
    }
    if(signal.aborted)throw new DOMException('Closed','AbortError');
    return result;
  };
  // The quick contacts and the directory often open together. Share only the
  // ongoing read, never a cached directory from a previous user or permission.
  const call=(action,payload={},requestId)=>{
    if(action!=='friends.list'||Object.keys(payload).length)return request(action,payload,requestId);
    if(!directory)directory=request(action,payload,requestId).finally(()=>{directory=null});
    return directory;
  };
  container.innerHTML=`<div class="so-root" lang="${lang}">
    <div class="so-top"><div class="so-person"><span class="so-initials"></span><div><small>AIMROUTINE / SOCIAL</small><strong></strong></div></div>
      <div class="so-row">
        <button type="button" class="so-btn" data-update>${icon('M20 5v6h-6 M4 19v-6h6 M20 11a8 8 0 0 0-15-3 M4 13a8 8 0 0 0 15 3')}<span>${t('Actualiser','Refresh')}</span></button>
        <button type="button" class="so-btn" data-toggle aria-expanded="true" aria-controls="social-nav">${icon('M3 4h18v16H3z M9 4v16')}${t('Panneau','Panel')}</button>
      </div>
    </div>
    <div class="so-layout">
      <aside id="social-nav"><div class="so-rail"><nav aria-label="Social"></nav><div class="so-quick"></div>
        <button class="so-btn so-collapse" type="button" title="${t('Réduire ou agrandir','Collapse or expand')}" data-collapse>${icon('M14 6l-6 6 6 6')}<span>${t('Réduire','Collapse')}</span></button>
      </div></aside>
      <div class="so-content" aria-live="polite"></div>
    </div>
    <div role="status" class="so-toast" hidden></div></div>`;
  const base=container.firstElementChild, find=s=>base.querySelector(s),content=find('.so-content');
  const loading=()=>'<div class="so-loading" role="status">'+t('Chargement…','Loading…')+'</div>';
  function toast(message){
    if(signal.aborted)return;
    const node=find('.so-toast');
    node.textContent=message;node.hidden=false;clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>node.hidden=true,4200);
  }
  function navigation(){
    const permitted=canCoach(overview.teams);
    const key=[section,permitted,overview.unread,overview.me.id,overview.me.name].join('|');
    if(navKey===key)return;
    navKey=key;
    find('nav').innerHTML=Object.entries(sections).filter(([key])=>key!=='coach'||permitted).map(([key,[fr,en,path]])=>
      `<button data-section="${key}" aria-label="${t(fr,en)}" title="${t(fr,en)}" ${section===key?'aria-current="page"':''}>${icon(path)}<span>${t(fr,en)}</span>${key==='notifications'&&overview.unread?'<b>'+h(overview.unread)+'</b>':''}</button>`).join('');
    find('.so-initials').textContent=Array.from(overview.me.name).slice(0,2).join('').toUpperCase();
    find('.so-person strong').textContent=overview.me.name;
  }
  async function quick(){
    const ticket=++quickTicket;
    const list=await call('friends.list');
    if(signal.aborted||ticket!==quickTicket)return;
    lastContacts=Date.now();
    const contacts=list.friends.slice().sort((a,b)=>Number(b.status==='online')-Number(a.status==='online')).slice(0,5);
    const key=JSON.stringify(contacts.map(({id,name,status})=>[id,name,status]));
    if(key===quickKey&&find('.so-quick').childElementCount)return;
    quickKey=key;
    find('.so-quick').innerHTML=`<small>${t('Accès rapide','Quick access')}</small>`+(contacts.map(f=>
      `<button data-dm="${h(f.id)}" title="${h(f.name)}"><i class="so-dot ${h(f.status)}"></i><span>${h(f.name)}</span>${icon('M5 12h14 M14 7l5 5-5 5')}</button>`).join('')||
      `<button data-search>＋ ${t('Ajouter un ami','Find friends')}</button>`)+
      `<button data-private>${t('Confidentialité','Privacy')}</button><button data-export>${t('Exporter mes données','Export my data')}</button>`;
  }
  async function go(next='friends',values={}){
    if(signal.aborted||!overview)return;
    if(!Object.hasOwn(sections,next)||next==='coach'&&!canCoach(overview.teams))next='friends';
    active?.abort();
    active=new AbortController();
    const own=active.signal;
    section=next;params=values;refreshSection=null;dirty=false;
    navigation();
    const root=document.createElement('div');
    root.className='so-view';root.innerHTML=loading();content.replaceChildren(root);
    root.addEventListener('input',()=>{dirty=true},{signal:own});
    const ctx={root,lang,section,params,me:overview.me,teams:overview.teams,toast,go,signal:own,
      call:async(...args)=>{
        if(own.aborted)throw new DOMException('Closed','AbortError');
        const result=await call(...args);
        if(own.aborted)throw new DOMException('Closed','AbortError');
        if(!/\.(list|get|search|profile|directory|roster|compare|preview|challenge|challenges|feedback)$/.test(args[0])){
          dirty=false; schedule(true);
        }
        return result;
      },
      updateCounts:()=>sync('counts'),refresh:()=>sync('force'),exportReport:options.exportReport,launchRoutine:options.launchRoutine};
    try {
      const render=next==='friends'?(await import('./social-friends.mjs')).renderFriends
        :next==='teams'?(await import('./social-teams.mjs')).renderTeams
        :['messages','notifications','calendar'].includes(next)?(await import('./social-activity.mjs')).renderActivity
        :(await import('./social-coaching.mjs')).renderCoaching;
      if(own.aborted)return;
      const refresh=await render(ctx);
      if(!own.aborted&&typeof refresh==='function')refreshSection=refresh;
    } catch(e) {
      if(own.aborted)return;
      if(params.teamId && (e?.code||e?.message)==='team_unavailable')return backToTeams();
      failure(e);
    }
  }
  function backToTeams(){
    toast(t('Cette équipe n’est plus disponible.','This team is no longer available.'));
    return go('teams',{});
  }
  function failure(e) {
    content.innerHTML='<div class="so-card so-stack" role="alert">'+h(errorText(e))+'<button class="so-btn" data-retry>'+t('Réessayer','Retry')+'</button></div>';
  }
  async function sync(mode){
    if(signal.aborted||document.hidden&&['poll','signal'].includes(mode))return;
    if(updating){if(mode==='force'||queue!=='force'&&mode==='signal'||!queue&&mode==='own')queue=mode;return}
    updating=true;
    const ticket=++requestNumber;
    try{
      const data=await call('social.overview');
      if(signal.aborted||ticket!==requestNumber)return;
      if(overview&&overview.me.id!==data.me.id) {active?.abort();overview=null;section=null;params={};find('.so-quick').replaceChildren()}
      const first=!overview, changed=data.revision!==overview?.revision;
      const permissionsChanged=!first&&JSON.stringify(data.teams)!==JSON.stringify(overview.teams);
      const lostTeam=permissionsChanged&&params.teamId&&overview.teams.some(team=>team.id===params.teamId)
        &&!data.teams.some(team=>team.id===params.teamId);
      overview=data;
      if(!first)navigation();
      if(first||changed||mode==='force'||Date.now()-lastContacts>=55000)quick().catch(()=>{});
      if(first)await go(options.join?'teams':options.initialSection||'friends',options.join?{join:options.join}:options.initialParams||{});
      else if(lostTeam)await backToTeams();
      else if(permissionsChanged||mode==='force')await go(section,params);
      else if(mode!=='counts'&&mode!=='own'&&(changed||mode==='poll')){
        if(refreshSection)await refreshSection({changed,dirty});
        else if(!dirty&&!content.contains(document.activeElement)&&['coach','assignments','compare'].includes(section))await go(section,params);
        else if(changed||mode==='signal'){
          if(!dirty&&!content.contains(document.activeElement))await go(section,params);
          else find('[data-update]').classList.add('so-new');
        }
      }
      if(mode==='force')find('[data-update]').classList.remove('so-new');
    }catch(e){
      if(signal.aborted)return;
      if(!overview||mode==='force'||['not_authenticated','sign_in_required','forbidden'].includes(e.code)){
        active?.abort();failure(e);find('.so-quick').replaceChildren();
      }else toast(errorText(e));
    }finally{
      updating=false;
      if(queue){const mode=queue;queue=null;void sync(mode)}
    }
  }
  function schedule(own=false){
    if(signal.aborted)return;
    if(!own)pendingSignal=true;
    if(timer)return;
    timer=setTimeout(()=>{
      timer=null;
      const mode=pendingSignal?'signal':'own';
      pendingSignal=false;
      void sync(mode);
    },90);
  }
  base.addEventListener('click',async e=>{
    const button=e.target.closest('button');
    if(!button||button.closest('.so-view')&&!button.hasAttribute('data-retry'))return;
    const d=button.dataset;
    if(d.section)void go(d.section);
    if(d.dm)void go('messages',{scope:'dm',peer:d.dm});
    if('private' in d||'search' in d)void go('friends',{tab:'private' in d?'privacy':'search'});
    if('retry' in d||'update' in d)void sync('force');
    if('toggle' in d)button.setAttribute('aria-expanded',String(!base.classList.toggle('so-closed')));
    if('collapse' in d)base.classList.toggle('so-slim');
    if('export' in d)try{
      button.disabled=true;
      const data=await call('social.export');
      const saved=await options.exportReport({title:'AimRoutine Social',rows:[['JSON'],[JSON.stringify(data)]]},'json');
      if(saved!==false)toast(t('Export préparé.','Export ready.'));
    }catch(e){toast(errorText(e))}finally{button.disabled=false}
  },{signal});
  content.innerHTML=loading();void sync('force');
  const unsubscribe=options.subscribe?.(()=>schedule());
  const polling=setInterval(()=>sync('poll'),options.pollMs||(options.subscribe?60000:20000));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync('poll')},{signal});
  window.addEventListener('online',()=>sync('poll'),{signal});
  return ()=>{life.abort();active?.abort();clearInterval(polling);clearTimeout(timer);clearTimeout(toastTimer);unsubscribe?.();base.remove()};
}
