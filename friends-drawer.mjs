import {escapeHTML as h,t} from './social-ui.mjs';
import {socialConnection} from './social-connection.mjs';

const trigger=document.getElementById('friends-trigger');
const account=trigger.nextElementSibling;
const panel=document.createElement('aside');
panel.id='friends-drawer';
panel.hidden=true;
panel.setAttribute('role','dialog');
document.body.append(panel);
const paths={
  team:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M12 8v7 M8.5 11.5h7',
  add:'M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M19 6v8 M15 10h8',
  close:'M6 6l12 12M6 18 18 6',back:'M19 12H5m7-7-7 7 7 7',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
  message:'M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4-.93L3 21l1.32-5.22A9 9 0 1 1 21 11.5Z',
  inbox:'M3 13l4-9h10l4 9v7H3z M3 13h5l2 3h4l2-3h5',
  full:'M6 18 18 6M7 6h11v11',prev:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',
  send:'M22 2 2 10l8 3 3 8 9-19ZM10 13l12-11',
};
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const people=trigger.querySelector('svg').outerHTML;
const btn=(action,label,path)=>`<button type="button" data-fd="${action}" title="${label}" aria-label="${label}">${icon(path)}</button>`;
const full=(route,label)=>`<a href="social.html#${route}">${label}${icon('full',15)}</a>`;
const find=s=>panel.querySelector(s);
const statuses=()=>({online:t('En ligne','Online'),training:t('En entraînement','Training'),dnd:t('Ne pas déranger','Do not disturb'),offline:t('Hors ligne','Offline')});
const loading=()=>`<div class="fd-note" role="status"><i class="fd-spin"></i>${t('Chargement…','Loading…')}</div>`;
const searchLink=()=>full('friends=search',t('Ajouter un ami','Add a friend'));

function identity(friend){
  const name=String(friend.name||'?');
  const publicId=String(friend.publicId||'');
  const suffix=publicId?' · #'+h(publicId.split('-')[0]):'';
  const status=Object.hasOwn(statuses(),friend.status)?friend.status:'offline';
  const picture=typeof friend.avatar==='string'&&friend.avatar.length<=100000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(friend.avatar);
  return `<span class="fd-face" data-status="${status}">${picture?`<img width="38" height="38" alt="" src="${h(friend.avatar)}">`:h(Array.from(name).slice(0,2).join('').toUpperCase())}</span>
    <span class="fd-identity"><strong dir="auto" title="${h(name)}">${h(name)}</strong><small title="${h(publicId)}">${statuses()[status]}${suffix}</small></span>`;
}

function problem(e){
  if(e.code==='forbidden'||e.code==='not_allowed')return t('Cette conversation n’est plus disponible.','This conversation is no longer available.');
  if(e.code==='rate_limited')return t('Patiente un instant puis réessaie.','Wait a moment and try again.');
  return t('Le service est indisponible. Vérifie ta connexion.','Service unavailable. Check your connection.');
}

let opening,client,owner=null,revision=0;
const authKey='sb-lmzswtzboobpokumxzhy-auth-token';

function setSession(session){
  revision++;
  const user=session?.user;
  const next=session?.access_token&&user?.id&&!user.is_anonymous?user.id:null;
  if(next!==owner){
    const focused=panel.contains(document.activeElement)||document.activeElement===trigger;
    close(false);
    owner=next;
    if(focused)account.focus({preventScroll:true});
  }
  trigger.hidden=!owner;
}

async function refreshSession(){
  const ticket=++revision;
  try{
    // On public pages a saved token only tells us when to load the auth client.
    if(!client&&!document.querySelector('#auth-panel, #social-host')&&!localStorage.getItem(authKey)){
      setSession(null);
      return;
    }
    if(!client){
      const api=await import('./cloud-client-v7.mjs');
      if(ticket!==revision)return;
      client=api;
      client.supabase.auth.onAuthStateChange((event,session)=>{
        setSession(event==='SIGNED_OUT'||event==='PASSWORD_RECOVERY'?null:session);
      });
    }
    const {data,error}=await client.supabase.auth.getSession();
    if(ticket===revision)setSession(error?null:data?.session);
  }catch{
    if(ticket===revision)setSession(null);
  }
}
function labels(){
  trigger.title=trigger.ariaLabel=t('Amis','Friends');
  account.ariaLabel=t('Mon compte','My account');
  panel.ariaLabel=t('Panneau d’amis','Friends panel');
}
function position(){
  if(panel.hidden)return;
  const header=trigger.closest('header').getBoundingClientRect();
  const viewport=window.visualViewport;
  const start=8+(viewport?.offsetTop||0);
  const bottom=viewport?viewport.offsetTop+viewport.height:innerHeight;
  const top=bottom-start<310?start:Math.max(start,header.bottom+10);
  const room=Math.max(0,Math.floor(bottom-top-10));
  const edge=Math.max(10,innerWidth-account.getBoundingClientRect().right);
  panel.toggleAttribute('data-compact',room<440);
  panel.toggleAttribute('data-short',room<290);
  panel.style.setProperty('--fd-top',Math.round(top)+'px');
  panel.style.setProperty('--fd-room',room+'px');
  panel.style.setProperty('--fd-right',Math.min(edge,Math.max(10,innerWidth-398))+'px');
}
function close(refocus=true){
  if(!opening)return;
  opening.abort();opening=null;
  panel.hidden=true;panel.replaceChildren();
  trigger.setAttribute('aria-expanded','false');
  if(refocus)trigger.focus({preventScroll:true});
}
function layout(title,content){
  panel.innerHTML=`<div class="fd-title">${title}${btn('close',t('Fermer le panneau','Close panel'),'close')}</div>${content}`;
}
function directoryTitle(){
  const add=t('Ajouter un ami','Add a friend');
  return `${people}<h2>${t('Mes amis','Friends')}</h2><a href="social.html#friends=search" aria-label="${add}" title="${add}">${icon('add',20)}</a>`;
}
const retry=e=>`<div class="fd-note" role="alert">${problem(e)}<button type="button" data-fd="retry">${t('Réessayer','Retry')}</button></div>`;

function open(){
  if(opening||!owner||trigger.hidden)return;
  opening=new AbortController();
  const {signal}=opening;
  for(const menu of document.querySelectorAll('.site31-header details[open]'))menu.open=false;
  trigger.setAttribute('aria-expanded','true');
  panel.hidden=false;
  layout(`${people}<h2>${t('Mes amis','Friends')}</h2>`,loading());
  position();find('button').focus({preventScroll:true});
  for(const target of [window,window.visualViewport])for(const event of ['resize','scroll'])
    target?.addEventListener(event,position,{signal,passive:true});
  const outside=e=>{
    if(!panel.contains(e.target)&&!trigger.contains(e.target))close(false);
  };
  document.addEventListener('pointerdown',outside,{capture:true,signal});
  document.addEventListener('focusin',outside,{capture:true,signal});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
  },{capture:true,signal});
  const {call,subscribe}=socialConnection(client,owner,signal);
  let page=0,query='',status='all',contacts=[],peer=null,epoch=0,timer,poll;
  let busy=false,queued=false,sending=false,loaded=false,lastRead,reading=false,attempt;
  const drafts=new Map();
  const target=()=>({scope:'dm',peer:peer.id});
  const log=()=>find('.fd-log');
  const atBottom=el=>el.scrollHeight-el.scrollTop-el.clientHeight<25;
  const active=n=>!signal.aborted&&epoch===n;
  const sendState=()=>{if(peer)find('button[type="submit"]').disabled=!loaded||sending||!find('textarea').value.trim()};
  const onError=(err,n)=>{
    if(!active(n))return;
    if(err.code==='not_authenticated'||err.code==='sign_in_required'){setSession(null);return}
    if(peer&&['forbidden','not_allowed'].includes(err.code)){
      drafts.delete(peer.id);directory();return;
    }
    loaded=false;sendState();
    find('.fd-scroll').innerHTML=retry(err);
  };
  function renderList(data){
    const labels=statuses();
    contacts=data.friends;
    const count=data.counts?.friends??contacts.length;
    const pages=Math.ceil(count/30);
    const incoming=data.counts?.incoming||0;
    const filtered=query||status!=='all';
    if(page>0&&page>=pages){page=Math.max(0,pages-1);schedule();return}
    find('.fd-count').textContent=count+' '+(filtered?t('résultat','result'):t('ami','friend'))+(count>1||count===0&&document.documentElement.lang==='en'?'s':'');
    const badge=find('.fd-incoming');
    badge.textContent=String(incoming);badge.hidden=!incoming;
    const list=find('.fd-scroll');
    const focus=document.activeElement?.dataset.contact;
    const rows=contacts.map(f=>`<button type="button" class="fd-contact" data-contact="${h(f.id)}" aria-label="${h(t('Écrire à ','Message ')+f.name+' · '+(labels[f.status]||labels.offline))}">
      ${identity(f)}${icon('message',17)}</button>`).join('');
    const none=filtered?`${t('Aucun ami trouvé.','No friends found.')}<button type="button" data-fd="reset">${t('Voir tous mes amis','Show all friends')}</button>`
      :`${people}${t('Ta liste est encore vide.','Your list is empty.')}${searchLink()}`;
    list.innerHTML=rows||`<div class="fd-note">${none}</div>`;
    if(focus)Array.from(list.querySelectorAll('[data-contact]')).find(el=>el.dataset.contact===focus)?.focus({preventScroll:true});
    find('.fd-pages').hidden=pages<2;
    find('.fd-pages span').textContent=(page+1)+' / '+pages;
    find('[data-fd="prev"]').disabled=!page;
    find('[data-fd="next"]').disabled=page+1>=pages;
  }
  let incoming;
  async function markRead(){
    if(!peer||!loaded||!find('.fd-team-picker').hidden||!incoming||reading||lastRead===incoming||document.hidden||!document.hasFocus()||!atBottom(log()))return;
    const n=epoch,id=incoming;
    reading=true;
    try{
      await call('chat.read',{...target(),id});
      if(active(n))lastRead=id;
    }catch{/* Retry on the next visible refresh. */}
    finally{if(active(n))reading=false}
  }
  function renderChat({messages}){
    const el=log(),follow=!loaded||atBottom(el);
    const time=new Intl.DateTimeFormat(t('fr-FR','en-GB'),{hour:'2-digit',minute:'2-digit'});
    const rows=messages.map(item=>{
      const mine=item.sender===owner;
      const date=new Date(item.date);
      return `<div class="fd-message" data-mine="${mine}"><p dir="auto">${h(item.body)}</p>
        <small>${Number.isFinite(date.getTime())?time.format(date):''}${mine?' · '+(item.read?t('Lu','Read'):t('Envoyé','Sent')):''}</small></div>`;
    }).join('');
    el.innerHTML=rows||`<div class="fd-note">${icon('message',26)}${t('Envoie le premier message.','Send the first message.')}</div>`;
    if(follow)el.scrollTop=el.scrollHeight;
    incoming=messages.findLast(item=>item.sender===peer.id)?.id;
    loaded=true;sendState();void markRead();
  }
  async function read(){
    if(signal.aborted||document.hidden)return;
    if(busy){queued=true;return}
    const n=epoch;
    busy=true;
    try{
      const data=await (peer?call('chat.list',target()):call('friends.list',{page,status,sort:'status',query}));
      if(active(n))peer?renderChat(data):renderList(data);
    }catch(e){onError(e,n)}
    finally{busy=false;if(queued&&!signal.aborted){queued=false;schedule()}}
  }
  function schedule(delay=80){
    clearTimeout(timer);
    timer=setTimeout(read,delay);
  }
  function reset(){
    epoch++;loaded=false;sending=false;reading=false;
    incoming=lastRead=attempt=null;
    clearTimeout(timer);
  }
  function directory(){
    reset();peer=null;
    layout(directoryTitle(),`<div class="fd-filters">
      <label>${icon('search',16)}<input type="search" maxlength="80" aria-label="${t('Rechercher un ami par pseudo ou identifiant complet','Search friends by name or full ID')}" title="${t('Pseudo ou identifiant complet','Name or full ID')}" placeholder="${t('Rechercher','Search')}" value="${h(query)}"></label>
      <div><span class="fd-count" role="status"></span><select aria-label="${t('Filtrer par statut','Filter by status')}">
        <option value="all">${t('Tous les statuts','All statuses')}</option>
        ${Object.entries(statuses()).map(([key,title])=>`<option value="${key}" ${key===status?'selected':''}>${title}</option>`).join('')}
      </select></div></div>
      <div class="fd-scroll">${loading()}</div>
      <div class="fd-pages" hidden>${btn('prev',t('Page précédente','Previous page'),'prev')}<span></span>${btn('next',t('Page suivante','Next page'),'next')}</div>
      <div class="fd-links"><a href="social.html#friends=incoming">${icon('inbox',17)}${t('Demandes','Requests')}<b class="fd-incoming" hidden></b></a>
      ${full('friends=friends',t('Espace social','Social hub'))}</div>`);
    find(matchMedia('(pointer: coarse)').matches?'[data-fd="close"]':'input').focus({preventScroll:true});
    void read();
  }
  function conversation(friend){
    reset();peer=friend;
    layout(btn('back',t('Retour aux amis','Back to friends'),'back')+identity(peer),
      `<div class="fd-full"><button type="button" data-fd="teams">${icon('team',16)}${t('Inviter en équipe','Invite to team')}</button>
      ${full('dm='+encodeURIComponent(peer.id),t('Chat complet','Full chat'))}</div>
      <section class="fd-team-picker" aria-live="polite" hidden></section>
      <div class="fd-scroll fd-log" role="log" tabindex="0" aria-label="${t('Messages privés','Direct messages')}">${loading()}</div>
      <p class="fd-warning" role="alert" hidden></p>
      <form><textarea maxlength="2400" rows="2" placeholder="${t('Écris un message…','Write a message…')}" aria-label="${t('Message privé','Direct message')}"></textarea>
      <button type="submit" disabled aria-label="${t('Envoyer','Send')}">${icon('send')}</button></form>`);
    find('textarea').value=drafts.get(friend.id)||'';
    log().addEventListener('scroll',markRead,{passive:true});
    find(matchMedia('(pointer: coarse)').matches?'[data-fd="back"]':'textarea').focus({preventScroll:true});
    void read();
  }
  async function teamPicker(){
    const n=epoch,box=find('.fd-team-picker');
    const back=btn('cancel-team',t('Retour au chat','Back to chat'),'back');
    box.hidden=false;
    box.innerHTML=`<div>${back}<strong>${t('Inviter','Invite')} ${h(peer.name)}</strong></div><div class="fd-options">${loading()}</div>`;
    box.querySelector('button').focus({preventScroll:true});
    try{
      const data=await call('teams.list');
      if(!active(n)||box.hidden)return;
      const teams=data.teams.filter(x=>x.permissions.includes('invite'));
      find('.fd-options').innerHTML=teams.map(x=>`<button type="button" data-invite-team="${h(x.id)}">${icon('team')}${h(x.name)}${icon('send',15)}</button>`).join('')||
        `<p>${t('Aucune équipe ne te permet d’inviter ce joueur.','No team is available for this invitation.')}</p>`;
    }catch(error){if(active(n))find('.fd-options').textContent=problem(error)}
  }
  async function teamInvite(button){
    const n=epoch,box=find('.fd-options');
    if(box.getAttribute('aria-busy')==='true')return;
    box.setAttribute('aria-busy','true');
    try{
      await call('teams.invite',{teamId:button.dataset.inviteTeam,target:peer.id});
      if(active(n))box.textContent=t('Invitation envoyée','Invitation sent')+' · '+button.textContent;
    }catch(e){
      if(active(n))box.textContent=e.code==='already_invited'?t('Invitation déjà envoyée.','Already invited.'):
        e.code==='player_unavailable'?t('Joueur indisponible ou déjà membre.','Player unavailable or already a member.'):problem(e);
    }finally{box.removeAttribute('aria-busy')}
  }
  async function send(){
    const input=find('textarea'),body=input.value.trim(),n=epoch;
    if(!loaded||!peer||sending||!body)return;
    const id=peer.id;
    sending=true;input.readOnly=true;sendState();
    find('.fd-warning').hidden=true;
    if(attempt?.body!==body)attempt={body,id:crypto.randomUUID()};
    try{
      await call('chat.send',{...target(),kind:'text',body},attempt.id);
      if(!active(n))return;
      input.value='';drafts.delete(id);attempt=null;loaded=false;
      await read();
    }catch(e){
      if(!active(n))return;
      if(['forbidden','not_allowed','not_authenticated'].includes(e.code)){onError(e,n);return}
      const note=find('.fd-warning');note.textContent=problem(e);note.hidden=false;
    }finally{
      if(active(n)){sending=false;input.readOnly=false;sendState();input.focus({preventScroll:true})}
    }
  }
  panel.addEventListener('input',e=>{
    if(e.target.matches('textarea')){drafts.set(peer.id,e.target.value);sendState()}
    if(e.target.matches('input')){
      query=e.target.value.trim();page=0;epoch++;schedule(220);
    }
  },{signal});
  panel.addEventListener('change',e=>{
    if(e.target.matches('select')){status=e.target.value;page=0;epoch++;schedule(0)}
  },{signal});
  panel.addEventListener('submit',e=>{e.preventDefault();void send()},{signal});
  panel.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.target.matches('textarea')&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();void send()}
  },{signal});
  panel.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const contact=contacts.find(f=>f.id===button.dataset.contact);
    if(contact)return conversation(contact);
    if(button.dataset.inviteTeam)return teamInvite(button);
    switch(button.dataset.fd){
      case 'teams':return teamPicker();
      case 'cancel-team':find('.fd-team-picker').hidden=true;find('[data-fd="teams"]').focus({preventScroll:true});return;
      case 'back':return directory();
      case 'reset':page=0;status='all';query='';return directory();
      case 'prev':page--;break;
      case 'next':page++;break;
      case 'retry':break;
      default:return;
    }
    epoch++;schedule(0);
  },{signal});
  const visible=()=>{if(!document.hidden){schedule();void markRead()}};
  document.addEventListener('visibilitychange',visible,{signal});
  window.addEventListener('online',visible,{signal});
  window.addEventListener('focus',visible,{signal});
  directory();
  try{subscribe(()=>schedule())}catch{/* The timer below also covers Realtime outages. */}
  poll=setInterval(()=>{if(!document.hidden)void read()},20000);
  signal.addEventListener('abort',()=>{clearInterval(poll);clearTimeout(timer);drafts.clear()},{once:true});
}

trigger.addEventListener('click',()=>opening?close():open());
panel.addEventListener('click',e=>{
  if(e.target.closest('[data-fd="close"]'))close();
  if(e.target.closest('a'))setTimeout(()=>close(false),0);
});
new MutationObserver(()=>{labels();if(opening)close()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('storage',event=>{
  if(event.key!==authKey&&event.key!==null)return;
  if(!event.newValue)setSession(null);
  else void refreshSession();
});
window.addEventListener('pageshow',event=>{if(event.persisted)void refreshSession()});
window.addEventListener('pagehide',()=>setSession(null));
labels();
void refreshSession();
