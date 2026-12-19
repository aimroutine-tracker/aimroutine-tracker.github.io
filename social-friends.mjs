import { escapeHTML as escape } from './social-ui.mjs';
import {shiftDay} from './social-analysis.mjs';

const statuses = {
  online: ['En ligne', 'Online'], training: ['En entraînement', 'Training'],
  dnd: ['Ne pas déranger', 'Do not disturb'], invisible: ['Invisible', 'Invisible'], offline: ['Hors ligne', 'Offline'],
};
const fields = {
  presence: ['Statut de connexion', 'Connection status'], lastSeen: ['Dernière activité', 'Last activity'],
  friends: ['Liste d’amis', 'Friend list'], team: ['Équipe publique', 'Public team'],
  avatar: ['Photo de profil', 'Profile picture'], rank: ['Rang VALORANT déclaré', 'Reported VALORANT rank'],
  training: ['Résultats et niveau d’entraînement', 'Training history and level'],
  goals: ['Objectifs', 'Goals'], config: ['Réglages et matériel', 'Settings and hardware'],
};
const audiences = {
  private: ['Moi uniquement', 'Only me'], friends: ['Mes amis', 'My friends'],
  team: ['Mes équipes', 'My teams'], staff: ['Staff autorisé', 'Authorized staff'],
  public: ['Tous les utilisateurs', 'All users'],
};
const challengeTypes = {
  minutes: ['Temps cumulé en minutes', 'Total minutes'],
  streak: ['Jours consécutifs', 'Consecutive days'],
  daily: ['Une séance par jour', 'Train every day'],
  weekly: ['Séances en une semaine', 'Sessions in one week'],
  score: ['Score sur un exercice', 'Exercise score'],
};
const messages = {
  invalid_input: ['Vérifie les champs renseignés.', 'Check the values you entered.'],
  not_allowed: ['Cette action n’est plus disponible.', 'This action is no longer available.'],
  request_cooldown: ['Attends 24 h avant de renouveler cette demande.', 'Wait 24 hours before sending this request again.'],
  rate_limited: ['Trop de demandes. Réessaie plus tard.', 'Too many requests. Please try again later.'],
  privacy_changed: ['Tes réglages ont changé ailleurs. Rouvre Confidentialité.', 'Settings changed on another device. Reopen Privacy.'],
  relation_exists: ['Vous êtes déjà amis ou une demande est en attente.', 'You are already friends or a request is pending.'],
  challenge_exists: ['Ce défi a déjà été proposé récemment.', 'This challenge was already sent recently.'],
};

function validAvatar(src) {
  return typeof src === 'string' && src.length <= 100000 &&
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(src);
}

export async function renderFriends(ctx) {
  const { root, call, go, me, signal } = ctx;
  const en = ctx.lang === 'en';
  const lang = (fr, english) => en ? english : fr;
  const locale = en ? 'en-GB' : 'fr-FR';
  const formatDay = day => new Date(day + 'T12:00:00Z').toLocaleDateString(locale, {dateStyle:'medium',timeZone:'UTC'});
  const selected = new Set();
  const tabs = {
    friends: ['Mes amis','Friends'], incoming: ['Reçues','Received'], outgoing: ['Envoyées','Sent'],
    search: ['Ajouter un ami','Find a player'], challenges: ['Défis','Challenges'],
    blocked: ['Blocages','Blocked'], privacy: ['Confidentialité','Privacy'],
  };
  let tab = Object.hasOwn(tabs, ctx.params?.tab) ? ctx.params.tab : 'friends';
  let page = 0;
  let filter = {query:'',sort:'name',status:'all'};
  let search = '';
  let busy = false;
  let data = await call('friends.list');
  if (signal?.aborted) return;

  const option = (value, label, active) =>
    `<option value="${escape(value)}"${active === value ? ' selected' : ''}>${escape(label)}</option>`;
  const options = (values, active) =>
    Object.entries(values).map(([v, labels]) => option(v,lang(...labels),active)).join('');
  const button = (cmd, label, id = '', style = '') =>
    `<button type="button" class="so-btn ${style}" data-friend-action="${cmd}" data-peer="${escape(id)}">${escape(label)}</button>`;
  const text = value => `<p class="so-muted">${escape(value)}</p>`;
  const empty = value => `<div class="so-card">${text(value)}</div>`;
  const heading = label => `<h3>${escape(label)}</h3>`;
  const number = value => Number(value).toLocaleString(locale, {maximumFractionDigits:3});

  function avatar(player) {
    const initials = Array.from(player.name || '?').slice(0,2).join('').toLocaleUpperCase(locale);
    return validAvatar(player.avatar)
      ? `<img class="sf-avatar" src="${escape(player.avatar)}" alt="" width="44" height="44" loading="lazy">`
      : `<span class="sf-avatar" aria-hidden="true">${escape(initials)}</span>`;
  }

  function identity(player) {
    const details = [];
    if (player.rank) details.push([player.rank,player.division].filter(Boolean).join(' '));
    if (player.level) details.push(lang('Niveau ', 'Level ') + player.level);
    if (player.team) details.push(player.team);
    if (player.lastSeen && Number.isFinite(Date.parse(player.lastSeen))) {
      details.push(lang('Dernière activité le ', 'Last active ') +
        new Date(player.lastSeen).toLocaleString(locale,{dateStyle:'medium',timeStyle:'short'}));
    }
    const status = Object.hasOwn(statuses, player.status) ? statuses[player.status] : null;
    return `<div class="sf-identity">${avatar(player)}
      <div class="sf-player-text"><div class="so-row">
        <strong>${escape(player.name)}</strong>
        ${status ? `<span class="sf-presence sf-${escape(player.status)}">${lang(...status)}</span>` : ''}
      </div>${details.length ? `<small class="so-muted">${escape(details.join(' · '))}</small>` : ''}
      <small class="so-muted sf-id">${escape(player.publicId)}</small></div>
    </div>`;
  }

  function actions(player, mode) {
    const id = player.id;
    const buttons = [];
    if (mode === 'blocked') return button('unblock',lang('Débloquer','Unblock'),id);
    if (mode === 'friend' || mode === 'none') buttons.push(button('profile',lang('Profil','Profile'),id));
    if (mode === 'incoming') {
      buttons.push(button('accept',lang('Accepter','Accept'),id,'primary'),button('decline',lang('Refuser','Decline'),id));
    } else if (mode === 'outgoing') {
      buttons.push(button('cancel',lang('Annuler la demande','Cancel request'),id));
    } else if (mode === 'friend') {
      buttons.push(button('message',lang('Écrire','Message'),id),button('challenge',lang('Défier','Challenge'),id));
      buttons.push(button('remove',lang('Retirer','Remove'),id));
    } else buttons.push(button('request',lang('Ajouter','Add friend'),id,'primary'));
    buttons.push(button('block',lang('Bloquer','Block'),id,'danger'));
    return buttons.join('');
  }

  function card(player, mode) {
    const showCompare = mode === 'friend' && tab === 'friends';
    return `<article class="so-card sf-player">
      ${mode === 'blocked' ? `<span class="sf-id">${escape(player.publicId)}</span>` : identity(player)}
      <div class="so-row">
      ${showCompare ? `<label class="sf-select"><input type="checkbox" data-compare-id="${escape(player.id)}"
        aria-label="${escape(lang('Comparer avec ', 'Compare with ') + player.name)}"${selected.has(player.id) ? ' checked' : ''}>${lang('Comparer','Compare')}</label>` : ''}
      ${actions(player,mode)}</div>
    </article>`;
  }

  function frame() {
    root.innerHTML = `<section class="so-stack sf-space" aria-label="${lang('Mes amis','Friends')}">
      <div class="so-card sf-player sf-self">
        <div class="sf-intro"><small>${lang('Ton identifiant public','Your public ID')}</small>
          <div class="so-row"><span class="sf-id" data-my-id>${escape(data.me.publicId)}</span>
          <button type="button" class="so-btn sf-copy" data-friend-action="copy" aria-label="${lang('Copier mon identifiant','Copy my ID')}" title="${lang('Copier mon identifiant','Copy my ID')}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V5a2 2 0 0 1 2-2h10v2"/></svg></button></div>
          ${!data.privacy.discoverable ? text(lang('Active la recherche dans Confidentialité pour recevoir des demandes.', 'Enable discovery in Privacy to receive requests.')) : ''}
        </div>
        <label>${lang('Mon statut','My status')}
          <select data-status>${options(statuses,data.presence)}</select>
        </label>
      </div>
      <div class="so-row sf-tabs">${Object.entries(tabs).map(([key, labels]) =>
        `<button type="button" class="so-btn" aria-pressed="${tab===key}" data-friend-tab="${key}">
          ${lang(...labels)}${data.counts[key] ? ` · ${number(data.counts[key])}` : ''}
        </button>`).join('')}</div>
      <div class="sf-error" role="alert" hidden></div>
      <div class="so-stack sf-content"></div>
    </section>`;
  }

  function pagination(more) {
    if (!page && !more) return '';
    return `<div class="so-row sf-pages">
      ${page ? button('previous',lang('Précédent','Previous')) : ''}
      <span class="so-muted">Page ${page+1}</span>
      ${more ? button('next',lang('Suivant','Next')) : ''}
    </div>`;
  }

  function privacyPanel() {
    const prefs = data.privacy;
    return `<form class="so-card so-stack" data-friend-form="privacy">
      ${heading(lang('Qui peut voir mes données ?', 'Who can see my information?'))}
      <label class="sf-select"><input type="checkbox" name="discoverable"${prefs.discoverable ? ' checked' : ''}>
        ${lang('Autoriser la recherche par pseudo et identifiant public','Allow searches by nickname and public ID')}</label>
      ${text(lang('La recherche affiche ton pseudo et ton identifiant public. Chaque autre information a son propre réglage.',
        'Discovery shows your nickname and public ID. Each other field has its own setting.'))}
      <div class="so-grid sf-settings">${Object.entries(fields).map(([field, labels]) =>
        `<label>${lang(...labels)}<select name="${field}">${options(audiences,prefs[field] || 'private')}</select></label>`
      ).join('')}</div>
      ${text(lang('Le statut Invisible te présente hors ligne et masque la dernière activité. La liste publique exclut les profils non répertoriés.',
        'Invisible appears offline and hides last activity. Public friend lists exclude unlisted profiles.'))}
      <div><button class="so-btn primary" type="submit">${lang('Enregistrer mes choix','Save preferences')}</button></div>
    </form>`;
  }

  const searchForm = () => `<form class="so-card so-row sf-search" data-friend-form="search">
    <label>${lang('Pseudo ou identifiant public','Nickname or public ID')}
      <input type="search" name="query" minlength="3" maxlength="80" required value="${escape(search)}"
        placeholder="${lang('3 caractères minimum','At least 3 characters')}"></label>
    <button class="so-btn primary" type="submit">${lang('Rechercher','Search')}</button>
  </form>`;

  const listControls = () => `<form class="so-card so-row sf-search" data-friend-form="filter">
    <label>${lang('Rechercher parmi mes amis','Search my friends')}
      <input type="search" name="query" maxlength="80" value="${escape(filter.query)}"></label>
    <label>${lang('Statut','Status')}<select name="status">
      ${option('all',lang('Tous','All'),filter.status)}
      ${options({online:statuses.online,training:statuses.training,dnd:statuses.dnd,offline:statuses.offline},filter.status)}
    </select></label>
    <label>${lang('Trier par','Sort by')}<select name="sort">
      ${options({name:['Pseudo','Nickname'],recent:['Ajouts récents','Recently added'],status:['Statut','Status']},filter.sort)}
    </select></label>
    <button class="so-btn" type="submit">${lang('Filtrer','Filter')}</button>
    <button type="button" class="so-btn primary" data-friend-action="compare"${selected.size ? '' : ' disabled'}>${lang('Comparer','Compare')} (${selected.size})</button>
  </form>`;

  function listContent() {
    const category = {friends:'friend',incoming:'incoming',outgoing:'outgoing',blocked:'blocked'}[tab];
    const records = data[tab];
    const placeholder = {
      friends: filter.query || filter.status !== 'all'
        ? lang('Aucun ami ne correspond à ces filtres.', 'No friends match these filters.')
        : lang('Tu peux retrouver un joueur dans « Ajouter un ami ».', 'Use Find a player to send your first request.'),
      incoming:lang('Aucune demande reçue.', 'No incoming requests.'),
      outgoing:lang('Aucune demande en attente.', 'No sent requests.'),
      blocked:lang('Aucun compte bloqué.', 'No blocked accounts.'),
    };
    if(tab==='friends' && !records.length && !filter.query && filter.status==='all' && !page)
      return `<div class="so-card sf-welcome">
        <svg viewBox="0 0 80 64" width="80" height="64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="30" cy="21" r="11"/><path d="M10 55v-4a14 14 0 0 1 14-14h12a14 14 0 0 1 14 14v4M62 19v20M52 29h20"/></svg>
        <div>${heading(lang('Retrouve tes coéquipiers','Find your teammates'))}
        ${text(lang('Cherche un pseudo ou un identifiant public pour envoyer ta première demande.', 'Search by nickname or public ID to send your first request.'))}</div>
        ${button('find',lang('Rechercher un joueur','Find a player'),'','primary')}
      </div>`;
    return (tab === 'friends' ? listControls() : '') +
      (records.length ? records.map(person => card(person,category)).join('') : empty(placeholder[tab])) +
      pagination(data.counts[tab] > 30*(page+1));
  }

  async function showTab(reload = true) {
    profileId=null;
    if (reload) data = await call('friends.list', {page, ...filter});
    if (signal?.aborted) return;
    let output;
    if (tab==='search') {
      output = searchForm();
      if (search) {
        const results = await call('friends.search',{query:search,page});
        output += results.players.length
          ? results.players.map(p => card(p,p.relationship)).join('')
          : empty(lang('Aucun profil visible ne correspond à cette recherche.', 'No visible profile matches this search.'));
        output += pagination(results.more);
      } else {
        output += text(lang('Seules les personnes qui ont activé la recherche sont visibles.', 'Only players who opted into discovery are visible.'));
      }
    } else if (tab==='privacy') output = privacyPanel();
    else if (tab==='challenges') output = await challengeList();
    else output = listContent();
    if (signal?.aborted) return;
    frame();
    root.querySelector('.sf-content').innerHTML = output;
  }

  const content = html => {
    if (signal?.aborted) return;
    root.querySelector('.sf-content').innerHTML = html;
  };
  const back = () => `<div>${button('back',lang('Retour','Back'))}</div>`;
  async function profile(id, index=0) {
    profileId=id;
    const person = await call('friends.profile',{id,page:index});
    const goals = Array.isArray(person.goals) ? person.goals.join(' · ') : person.goals;
    const friends = person.friends || [];
    const friend = data.friends.some(p=>p.id===id) || selected.has(id);
    content(`${back()}<div class="so-card so-stack">
      ${identity(person)}
      ${goals ? heading(lang('Objectifs','Goals')) + text(goals) : ''}
      ${friend && person.canReadTraining ? `<div>${button('stats',lang('Comparer nos entraînements','Compare training'),id,'primary')}</div>` : ''}
      ${person.friends ? `${heading(lang('Amis visibles','Visible friends'))}${friends.map(identity).join('') || text(lang('Aucun ami visible.', 'No visible friends.'))}
        <div class="so-row">${index ? button('profile-prev',lang('Précédent','Previous'),id) : ''}
        ${person.more ? button('profile-next',lang('Suivant','Next'),id) : ''}</div>` : ''}
    </div>`);
    profileIndex=index;
  }

  function challengeForm(id) {
    const target=data.friends.find(p=>p.id===id);
    content(`${back()}<form class="so-card so-stack" data-friend-form="challenge" data-peer="${escape(id)}">
      ${heading(lang('Nouveau défi','New challenge') + (target ? ' · '+target.name : ''))}
      ${text(lang('Le défi commence le lendemain de son acceptation (UTC). Les résultats synchronisés qui correspondent au défi sont comptabilisés automatiquement.',
        'Challenges start the day after acceptance (UTC). Matching synced results count automatically.'))}
      <div class="so-grid"><label>${lang('Objectif','Goal')}<select name="metric">${options(challengeTypes,'minutes')}</select></label>
        <label>${lang('Durée en jours','Duration in days')}<input type="number" name="days" value="7" required min="1" max="90"></label>
        <label data-target-wrap><span>${lang('Minutes à atteindre','Target minutes')}</span><input type="number" name="target" min="1" max="10080" value="60" required></label>
      </div>
      <fieldset class="so-grid" data-drill disabled hidden>
        <label>${lang('Logiciel','Trainer')}<select name="software">${['Aim Lab',"Kovaak's",'Oblivity','Valorant'].map(v=>option(v,v)).join('')}</select></label>
        <label>${lang('Nom exact de l’exercice','Exact exercise name')}<input name="exercise" required maxlength="300"></label>
        <label>${lang('Durée en secondes','Time in seconds')}<input type="number" name="durationSeconds" required min="1" max="86400" value="60"></label>
      </fieldset>
      <div><button class="so-btn primary" type="submit">${lang('Envoyer le défi','Send challenge')}</button></div>
    </form>`);
  }

  function updateMetric(form,reset) {
    const {metric,days,target} = form.elements;
    const mode=metric.value;
    const drill=form.querySelector('[data-drill]');
    const wrap=form.querySelector('[data-target-wrap]');
    days.readOnly=mode==='weekly';
    if (days.readOnly) days.value=7;
    const max={streak:Number(days.value),weekly:250,minutes:Number(days.value)*1440,score:1e12};
    wrap.hidden=target.disabled=mode==='daily';
    wrap.querySelector('span').textContent=lang(...challengeTypes[mode]);
    target.step=mode==='score'?'any':'1';
    target.min=mode==='score'?'0.001':'1';
    target.max=String(max[mode]||90);
    if (reset) target.value=String({streak:1,weekly:3,minutes:60,score:100}[mode]||1);
    drill.hidden=drill.disabled=mode!=='score';
  }

  async function challengeList() {
    const {items,more} = await call('friends.challenges',{page});
    return (items.map(c=>{
      const sent=c.sender===data.me.id;
      const name=lang(...challengeTypes[c.metric]);
      const caption = c.exercise ? [c.software,c.exercise,c.duration_seconds+' s'].join(' · ') : '';
      const interval = c.starts_on ? [formatDay(c.starts_on),formatDay(shiftDay(c.starts_on,c.days-1))].join(' – ') :
        lang('Début le lendemain de l’acceptation (UTC)','Starts the day after acceptance (UTC)');
      return `<article class="so-card so-stack"><div class="so-row"><h3>${escape(c.peer?.name)}</h3>
        <span class="so-pill">${sent ? lang('Envoyé','Sent') : lang('Reçu','Received')}</span></div>
        <strong>${name} · ${number(c.target)} / ${number(c.days)} ${lang('j','d')}</strong>
        ${caption ? text(caption) : ''}${text(interval)}
        <div class="so-row">${c.state==='accepted' ? button('challenge-progress',lang('Voir la progression','View progress'),c.id)
          : sent ? button('challenge_cancel',lang('Annuler','Cancel'),c.id)
          : button('challenge_accept',lang('Accepter','Accept'),c.id,'primary') + button('challenge_decline',lang('Refuser','Decline'),c.id)}</div>
        <output data-progress></output></article>`;
    }).join('') || empty(lang('Défie un ami depuis son profil dans la liste.', 'Start a challenge from your friend list.'))) + pagination(more);
  }

  async function progress(node,id) {
    const c=await call('friends.challenge',{challengeId:id});
    if (signal?.aborted || !node.isConnected) return;
    const output=node.closest('article').querySelector('[data-progress]');
    if (c.value==null) {
      output.textContent=lang('Entraînement privé','Private training');
      return;
    }
    const label=c.today<c.starts_on ? lang('À venir','Upcoming') :
      c.value>=c.target ? lang('Réussi','Completed') :
      c.today>=shiftDay(c.starts_on,c.days) ? lang('Terminé','Ended') : lang('En cours','In progress');
    output.innerHTML=`<label>${label} · ${number(c.value)} / ${number(c.target)}
      <progress value="${Math.min(Number(c.value),Number(c.target))}" max="${Number(c.target)}"></progress></label>`;
  }

  let profileIndex=0,profileId=null;
  function showError(code) {
    const error=root.querySelector('.sf-error');
    if (!error) return;
    error.hidden=false;
    error.textContent=lang(...(Object.hasOwn(messages,code) ? messages[code] :
      ['Action impossible. Vérifie ta connexion et réessaie.', 'Unable to continue. Check your connection and retry.']));
    error.scrollIntoView({block:'nearest'});
  }
  async function run(task) {
    if (busy || signal?.aborted) return;
    busy=true;
    const section=root.querySelector('.sf-space');
    section?.setAttribute('aria-busy','true');
    const error=root.querySelector('.sf-error');
    if (error) error.hidden=true;
    try { await task(); }
    catch (e) { if (!signal?.aborted) showError(e?.code||e?.message); }
    finally { busy=false; section?.removeAttribute('aria-busy'); }
  }
  async function update(cmd,payload,next=tab) {
    await call('friends.'+cmd,payload);
    if (signal?.aborted) return;
    if (cmd==='remove'||cmd==='block') selected.delete(payload.id);
    tab=next;
    if (cmd!=='privacy') page=0;
    await showTab();
    if (!signal?.aborted) ctx.toast(lang('Modification enregistrée.','Saved.'));
  }
  root.addEventListener('change',event=>{
    const node=event.target;
    if (node.matches('[data-status]')) {
      if (busy) { node.value=data.presence; return; }
      run(async()=>{
        try {
          const status=node.value;
          await call('friends.status',{status});
          data.presence=status;
        } finally { node.value=data.presence; }
      });
    } else if (node.matches('[data-compare-id]')) {
      const id=node.dataset.compareId;
      if (node.checked && selected.size>=9) {
        node.checked=false;
        ctx.toast(lang('Sélectionne 9 amis au maximum.', 'Choose up to 9 friends.'));
        return;
      }
      if (node.checked) selected.add(id); else selected.delete(id);
      const compare=root.querySelector('[data-friend-action="compare"]');
      compare.disabled=!selected.size;
      compare.textContent=lang('Comparer','Compare')+' ('+selected.size+')';
    } else if (node.matches('[name="metric"],[name="days"]')) updateMetric(node.form,node.name==='metric');
  },{signal});

  root.addEventListener('submit',event=>{
    const form=event.target;
    if (!form.matches('[data-friend-form]')) return;
    event.preventDefault();
    run(async()=>{
      const values=Object.fromEntries(new FormData(form));
      switch(form.dataset.friendForm) {
        case 'search':
          search=values.query.trim(); page=0;
          return showTab(false);
        case 'filter':
          filter=values; page=0; return showTab();
        case 'privacy':
          return update('privacy',{privacy:{...data.privacy,...values,discoverable:!!values.discoverable},previous:data.privacy});
        case 'challenge':
          return update('challenge_create',{...values,id:form.dataset.peer},'challenges');
      }
    });
  },{signal});

  root.addEventListener('click',event=>{
    const node=event.target.closest('[data-friend-tab],[data-friend-action]');
    if (!node) return;
    run(async()=>{
      const {friendAction:cmd,friendTab,peer:id}=node.dataset;
      if(cmd==='copy'){
        try {
          await navigator.clipboard.writeText(data.me.publicId);
          ctx.toast(lang('Identifiant copié.','ID copied.'));
        }catch{
          const label=root.querySelector('[data-my-id]');
          if(!label)return;
          window.getSelection()?.selectAllChildren(label);
          ctx.toast(lang('Identifiant sélectionné. Utilise Ctrl+C pour le copier.','ID selected. Press Ctrl+C to copy.'));
        }
        return;
      }
      if(cmd==='find'){tab='search';page=0;await showTab(false);root.querySelector('[name="query"]')?.focus();return}
      if (friendTab) {
        tab=friendTab; page=0;
        return showTab();
      }
      if (cmd==='next'||cmd==='previous') { page+=cmd==='next'?1:-1; return showTab(); }
      if (cmd==='back') return showTab();
      if (cmd==='message') return go('messages',{peer:id,scope:'dm'});
      if (cmd==='profile') return profile(id);
      if (cmd==='profile-next'||cmd==='profile-prev') return profile(id,profileIndex+(cmd==='profile-next'?1:-1));
      if (cmd==='stats'||cmd==='compare') return go('compare',{ids:cmd==='stats'?[id]:[...selected]});
      if (cmd==='challenge') return challengeForm(id);
      if (cmd==='challenge-progress') return progress(node,id);
      if (cmd.startsWith('challenge_')) return update(cmd,{challengeId:id});
      if (cmd==='remove'||cmd==='block') {
        return content(`<div class="so-card so-stack">
          ${heading(cmd==='block'? lang('Bloquer ce joueur ?','Block this player?') : lang('Retirer cet ami ?','Remove this friend?'))}
          ${text(lang('Les défis partagés seront supprimés.', 'Shared challenges will be removed.'))}
          <div class="so-row">${button('confirm-'+cmd,lang('Confirmer','Confirm'),id,'danger')}${button('back',lang('Annuler','Cancel'))}</div></div>`);
      }
      if (['confirm-remove','confirm-block','unblock','request','cancel','decline','accept'].includes(cmd))
        return update(cmd.replace('confirm-',''),{id});
    });
  },{signal});

  frame();
  await run(()=>ctx.params?.id ? profile(ctx.params.id) : showTab(false));
  // Keep the chosen tab, comparisons and draft privacy changes across remote updates.
  return async ({changed,dirty}={})=>{
    if (busy||signal.aborted||!changed) return;
    if (dirty || root.querySelector('[data-friend-form="challenge"],[data-friend-action^="confirm-"]')) {
      root.closest('.so-root')?.querySelector('[data-update]')?.classList.add('so-new');
      return;
    }
    if(profileId)await run(async()=>{
      try{await profile(profileId,profileIndex)}
      catch(e){if(e.code==='not_allowed'||e.code==='forbidden')await showTab();else throw e}
    });
    else if(tab!=='search') await run(()=>showTab());
  };
}
