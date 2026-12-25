import { escapeHTML as esc, t, roles } from './social-ui.mjs';


import {editor,bindEditor} from './social-team-editor.mjs';
import {dashboard,bindDashboard,lineup} from './social-team-dashboard.mjs';
import {recruitFields,applicantPanel,bindApplicants} from './social-team-recruitment.mjs';
import {positionName,positionIcon,lineupSlots,openPositions,invitationCode,teamColor} from './social-team-kit.mjs';

const permissions = {
  invite: ['Invitations et recrutement', 'Invites and recruitment'],
  members: ['Gestion des membres', 'Manage members'],
  stats: ['Statistiques partagées', 'Shared statistics'],
  routines: ['Routines et objectifs', 'Plans and goals'],
  calendar: ['Calendrier', 'Calendar'],
  reports: ['Rapports', 'Reports'],
  staff: ['Espace staff', 'Staff area'],
};

const roleName = role => t(...roles[role]);
const button = (action, label, value = '', variant = '') =>
  `<button type="button" class="so-btn ${variant}" data-team-do="${action}" data-value="${esc(value)}">${esc(label)}</button>`;
const submit = label => `<button type="submit" class="so-btn primary">${esc(label)}</button>`;
const status = text => `<p class="so-muted">${esc(text)}</p>`;
const tag = team => `<span class="so-pill">${esc(team.tag)}</span>`;
const consent = () => `<label class="st-choice"><input type="checkbox" name="consent" required>
  <span>${t('Les membres verront mon pseudo, mon identifiant public et mon rôle. Mes réglages de confidentialité déterminent quelles statistiques et données le staff peut consulter.',
    'Members will see my name, public ID and team role. My privacy settings control which statistics and other data staff can view.')}</span></label>`;
const pager = (action, page, more) => `<div class="so-row">
  ${page ? button(action, t('Précédent', 'Previous'), page - 1) : ''}
  ${more ? button(action, t('Suivant', 'Next'), page + 1) : ''}
</div>`;

function feedback(error) {
  const messages = {
    invalid_input: ['Vérifie les champs et les formats demandés.', 'Check the fields and formats.'],
    invalid_team: ['Vérifie le nom, le tag et le profil de l’équipe.', 'Check the team name, tag and profile.'],
    invalid_application: ['Vérifie ta candidature et les postes ouverts.', 'Check your application and open positions.'],
    team_changed: ['L’équipe a été modifiée sur un autre appareil. Actualise avant de réessayer.', 'The team was updated on another device. Refresh before retrying.'],
    invalid_invitation: ['Cette invitation est invalide, expirée ou déjà utilisée.', 'This invitation is invalid, expired or already used.'],
    already_invited: ['Une invitation est déjà en attente.', 'An invitation is already pending.'],
    player_unavailable: ['Ce joueur est indisponible ou déjà membre.', 'This player is unavailable or already a member.'],
    invalid_discord: ['Utilise une invitation Discord en HTTPS.', 'Use an HTTPS Discord invite.'],
    invalid_link: ['Indique un lien HTTPS valide par ligne.', 'Enter one valid HTTPS link per line.'],
    invalid_image: ['Choisis une image PNG, JPEG ou WebP de moins de 5 Mo.', 'Choose a PNG, JPEG or WebP under 5 MB.'],
    rate_limited: ['Limite atteinte. Réessaie plus tard.', 'Too many requests. Try again later.'],
    forbidden: ['Tes permissions ne permettent plus cette action.', 'Your permissions no longer allow this action.'],
    team_unavailable: ['Cette équipe est indisponible.', 'This team is unavailable.'],
  };
  const key=error?.code||error?.message;
  return t(...(Object.hasOwn(messages,key) ? messages[key] : ['Action impossible. Vérifie ta connexion et réessaie.', 'Unable to continue. Check your connection and retry.']));
}

// Re-encode user-selected raster files. Only a sized, metadata-free bitmap reaches the private team record.
async function imageData(file, banner) {
  if (!file?.size) return;
  if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) throw Error('invalid_image');
  const bitmap = await createImageBitmap(file).catch(() => { throw Error('invalid_image'); });
  try {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, (banner ? 1080 : 240) / bitmap.width, (banner ? 360 : 240) / bitmap.height);
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [.84,.65,.45,.28]) {
      const encoded = canvas.toDataURL('image/webp', q);
      if (encoded.startsWith('data:image/webp;') && encoded.length <= (banner ? 195000 : 55000)) return encoded;
    }
    throw Error('invalid_image');
  } finally { bitmap.close(); }
}

function overview(team) {
  const settings = team.settings || {};
  const image = key => team[key]?.startsWith('data:image/webp;base64,')
    ? `<img alt="" class="st-${key}" src="${esc(team[key])}">` : '';
  const badges = [settings.region, settings.language, settings.level].filter(Boolean).map(value => `<span class="so-pill">${esc(value)}</span>`).join('');
  const links = [settings.discord,...(settings.socials || '').split('\n')].filter(link => /^https:\/\//i.test(link));
  const openings=team.recruiting?openPositions(team):[];
  return `<div class="so-card so-stack st-team-profile" style="--team-accent:${teamColor(settings.color)}">
    ${image('banner')}
    <div class="so-row">${image('logo')}${tag(team)}<h3>${esc(team.name)}</h3>
      <span class="so-muted">${esc(team.size)} ${t('membre(s)', 'member(s)')}</span></div>
    <div class="so-row">${badges}<span class="so-pill">${team.public ? t('Publique','Public') : t('Privée','Private')}</span>
      ${team.recruiting ? `<span class="so-pill">${t('Recrutement ouvert', 'Recruiting')}</span>` : ''}</div>
    ${settings.availability?`<p class="so-muted">${t('Disponibilités','Availability')} · ${esc(settings.availability)}</p>`:''}
    ${openings.length?`<div class="so-row">${openings.map(slot=>`<span class="so-pill">${positionIcon(slot)}${positionName(slot)}</span>`).join('')}</div>`:''}
    ${settings.description ? `<p>${esc(settings.description)}</p>` : ''}
    ${settings.goals ? `<div><strong>${t('Objectifs','Goals')}</strong>${status(settings.goals)}</div>` : ''}
    ${settings.wanted && team.recruiting ? `<div><strong>${t('Profils recherchés', 'Open positions')}</strong>${status(settings.wanted)}</div>` : ''}
    ${links.length ? `<div class="so-stack st-links">${links.map(link=>`<a rel="noopener noreferrer nofollow" target="_blank" href="${esc(link)}">${esc(link)}</a>`).join('')}</div>` : ''}
  </div>`;
}

function invitationForm(invitation) {
  return `<form class="so-card so-stack" data-team-submit="accept" data-team="${esc(invitation.teamId)}" data-id="${esc(invitation.id)}">
    <div class="so-row">${tag(invitation)}<strong>${esc(invitation.name)}</strong></div>
    ${status(t('Invitation de ', 'Invited by ') + invitation.from)}
    ${positionNote(invitation.position)}
    ${consent()}
    <div class="so-row">${submit(t('Accepter','Accept'))}${button('decline',t('Refuser','Decline'),invitation.id)}</div>
  </form>`;
}

const positionNote=slot=>lineupSlots.includes(slot)?`<p class="so-muted">${t('Poste proposé','Suggested position')} · ${positionName(slot)}</p>`:'';
function home(list) {
  return `<div class="so-row"><h2>${t('Mes équipes','My teams')}</h2>
      ${button('create',t('Créer une équipe','Create team'),'','primary')}
      ${button('directory',t('Trouver une équipe','Find a team'))}</div>
    <details class="so-card st-code"><summary>${t('Rejoindre avec un code ou un lien','Join with a code or link')}</summary>
      <form class="so-row" data-team-submit="preview">
        <label>${t('Invitation à usage unique','Single-use invitation')}<input name="code" type="text" required maxlength="250" autocomplete="off" spellcheck="false" placeholder="${t('Colle le lien ou le code reçu','Paste the link or code you received')}"></label>
        ${submit(t('Voir l’équipe','Preview team'))}
      </form>
    </details>
    <div class="so-grid">${list.teams.map(team=>`<article class="so-card so-stack">
       <div class="so-row">${tag(team)}<h3>${esc(team.name)}</h3></div>
       ${status(roleName(team.role))}
       <div class="so-row">${button('open',t('Ouvrir','Open'),team.id)}</div>
    </article>`).join('') || status(t('Crée une équipe ou consulte les recrutements ouverts.', 'Create a team or browse open positions.'))}</div>
    ${list.invitations.length ? `<h3>${t('Invitations reçues','Received invitations')}</h3><div class="so-grid">${list.invitations.map(invitationForm).join('')}</div>` : ''}
    ${list.applications.length ? `<h3>${t('Mes candidatures','My applications')}</h3>${list.applications.map(item=>
      `<div class="so-card so-row"><strong>${esc(item.name)}</strong>${button('withdraw',t('Retirer ma candidature','Withdraw'),item.teamId)}</div>`).join('')}` : ''}`;
}

function directory(items, filters, page, applied) {
  return `<h2>${t('Annuaire des équipes','Team directory')}</h2>
    <form data-team-submit="directory" class="so-card so-stack">
      <div class="so-row st-directory"><label>${t('Nom ou tag','Name or tag')}
       <input name="query" type="search" value="${esc(filters.query)}" maxlength="64"></label>
       <label class="st-choice"><input type="checkbox" name="recruiting" ${filters.recruiting?'checked':''}>${t('Recrutement ouvert','Recruiting')}</label></div>
      ${recruitFields(filters)}
      <div class="so-row">${submit(t('Chercher','Search'))}${button('directory',t('Réinitialiser','Reset'))}</div>
    </form>
    <div class="so-grid">${items.map(item=>`<div class="so-stack">
      ${overview(item)}
      ${!item.recruiting ? '' : applied.has(item.id)
        ? button('withdraw',t('Retirer ma candidature','Withdraw application'),item.id)
        : `<details class="so-card"><summary>${t('Postuler','Apply')}</summary>
          <form data-team-submit="apply" data-team="${esc(item.id)}" class="so-stack">
            <p class="so-muted">${t('Ces renseignements facultatifs seront visibles par les responsables du recrutement.','These optional details will be visible to team recruiters.')}</p>
            ${recruitFields()}
            <label>${t('Présentation','Introduction')}<textarea name="message" rows="3" maxlength="500"></textarea></label>
            ${consent()}<div>${submit(t('Envoyer ma candidature','Send application'))}</div>
          </form></details>`}
    </div>`).join('') || status(t('Aucune équipe ne correspond à la recherche.','No matching teams.'))}</div>
    ${pager('directory-page', page, items.length===20)}`;
}

function roleOptions(active) {
  return Object.keys(roles).filter(role => role!=='owner').map(role =>
    `<option value="${role}" ${active===role?'selected':''}>${roleName(role)}</option>`).join('');
}

function roleSettings(teamRoles) {
  return `<details class="so-card"><summary>${t('Permissions par rôle','Role permissions')}</summary>
    <div class="so-stack">${Object.entries(teamRoles).filter(([role])=>role!=='owner').map(([role,rights])=>
      `<details class="st-row"><summary>${roleName(role)}</summary>
        <form data-team-submit="permissions" data-role="${role}" class="so-stack">
          <div class="st-rights">${Object.entries(permissions).map(([key,title])=>
            `<label class="st-choice"><input type="checkbox" name="permissions" value="${key}" ${rights.includes(key)?'checked':''}>${t(...title)}</label>`).join('')}</div>
          <div>${submit(t('Enregistrer ces permissions','Save permissions'))}</div>
        </form></details>`).join('')}</div>
  </details>`;
}

function roster(info, me, page) {
  const owner=info.role==='owner';
  const manages=info.roles[info.role].includes('members');
  return `<section class="so-card so-stack">
    <h3>${t('Effectif','Roster')}</h3>
    ${info.members.map(member=>{
      const self = member.id===me.id;
      const canChange = owner && !self;
      const canRemove = !self && member.role!=='owner' && (owner || (manages &&
        ['player','substitute','captain'].includes(member.role) && !info.roles[member.role].includes('members')));
      return `<div class="st-row so-stack">
        <div class="so-row"><strong>${esc(member.name)}</strong><span class="so-pill">${roleName(member.role)}</span>
        ${self ? status(t('Moi','Me')) : ''}</div>
        <small class="so-muted">${esc(member.publicId)}</small>
        ${canChange ? `<form class="so-row" data-team-submit="role" data-target="${esc(member.id)}">
          <label>${t('Rôle','Role')}<select name="role">${roleOptions(member.role)}</select></label>
          ${submit(t('Appliquer','Apply'))}
          ${button('transfer',t('Transférer la propriété','Transfer ownership'),member.id)}
        </form>` : ''}
        ${canRemove ? `<div>${button('kick',t('Exclure','Remove'),member.id,'danger')}</div>` : ''}
      </div>`;
    }).join('')}
    ${pager('roster-page',page,info.members.length===40)}
  </section>`;
}

function recruitment(info) {
  return `<details class="so-card"><summary>${t('Inviter et recruter','Invite and recruit')} (${info.applications.length})</summary>
    <div class="so-stack">
      <label>${t('Poste proposé dans l’invitation','Suggested position in invitation')}
        <select data-slot-choice><option value="">${t('À définir','To be decided')}</option>
          ${lineupSlots.map(k=>`<option value="${k}">${positionName(k)}</option>`).join('')}
        </select>
      </label>
      <p class="so-muted">${t('Le poste sera à confirmer dans la composition après acceptation.','Confirm the position in the lineup once the invite is accepted.')}</p>
      <form class="so-row" data-team-submit="search">
        <label>${t('Pseudo ou identifiant public','Username or public ID')}<input type="search" minlength="3" maxlength="80" name="query" required></label>
        ${submit(t('Chercher','Search'))}${button('friends',t('Mes amis','Friends'))}
      </form>
      <div class="so-stack" data-team-results></div>
      <div class="st-invite-cart so-row" hidden>
        <span data-selection aria-live="polite"></span>${button('invite-selected',t('Inviter la sélection','Invite selected'),'','primary')}
        ${button('deselect',t('Désélectionner','Clear selection'))}
      </div>
      <p role="status" data-invite-status hidden></p>
      <div class="so-row">${button('link',t('Créer un lien à usage unique','Create a single-use link'))}
        ${status(t('Valable 48 heures. Partage-le uniquement avec le destinataire.', 'Valid for 48 hours. Only share it with the intended recipient.'))}</div>
      <div data-team-link></div>
      <h4>${t('Invitations en attente','Pending invites')}</h4>
      <div data-team-pending>${info.invitations.map(item=>inviteRow(item)).join('') || status(t('Aucune invitation.','No invites.'))}</div>
      <h4>${t('Candidatures','Applications')}</h4>
      ${applicantPanel(info)}
    </div>
  </details>`;
}

function inviteRow(item) {
  return `<div class="st-row so-row">${esc(item.to || t('Lien à usage unique','Single-use link'))}
    ${positionNote(item.position)}<small>${esc(new Date(item.expiresAt).toLocaleString(document.documentElement.lang || 'fr'))}</small>
    ${button('revoke',t('Révoquer','Revoke'),item.id)}</div>`;
}

function ownerActions(team) {
  return `<section class="so-card so-stack st-owner-actions">
    <h3>${t('Gérer l’équipe','Manage team')}</h3>
    <div class="so-row">
      ${button('archive',t('Archiver cette équipe','Archive this team'))}
      ${button('delete',t('Supprimer cette équipe','Delete this team'),'','danger')}
    </div>
    <dialog class="st-delete-dialog" aria-labelledby="st-delete-title" aria-describedby="st-delete-description">
      <div class="so-stack">
        <h3 id="st-delete-title">${t('Supprimer cette équipe ?','Delete this team?')}</h3>
        <div class="so-row st-delete-name">${tag(team)}<strong dir="auto">${esc(team.name)}</strong></div>
        <div id="st-delete-description" class="so-stack">
          <p>${t('Tous les membres perdront l’accès à l’équipe. Ses invitations, messages, événements et programmes seront supprimés définitivement.',
            'All members will lose access. Team invitations, messages, events and programs will be permanently deleted.')}</p>
          <p class="so-muted">${t('Chaque membre conserve son compte et son historique d’entraînement personnel.',
            'Everyone keeps their account and personal training history.')}</p>
        </div>
        <p class="st-error" role="alert" hidden></p>
        <div class="so-row">
          <button type="button" class="so-btn" data-team-do="cancel-delete" autofocus>${t('Annuler','Cancel')}</button>
          ${button('confirm-delete',t('Supprimer définitivement','Delete permanently'),'','primary')}
        </div>
      </div>
    </dialog>
  </section>`;
}

function workspace(info, me, page) {
  const rights=info.roles[info.role];
  const owner=info.role==='owner';
  return `${overview(info.team)}
    ${dashboard(info,me)}
    ${rights.includes('invite') ? recruitment(info) : ''}
    ${roster(info,me,page)}
    ${owner || (info.role==='manager' && rights.includes('members')) ?
      `<details class="so-card"><summary>${t('Modifier l’équipe','Edit team')}</summary>${editor(info.team)}</details>` : ''}
    ${owner ? roleSettings(info.roles) : ''}
    ${owner ? ownerActions(info.team)
      : `<div>${button('leave',t('Quitter cette équipe','Leave this team'),'','danger')}</div>`}`;
}

export async function renderTeams(ctx) {
  const {root,me,call,signal,go,params={}}=ctx;
  let info, directoryFilters={}, directoryPage=0, rosterPage=0, busy=false, search='';
  let view,disposeEditor,filterApplicants,joinCode,slot='';
  const selected=new Map();
  const dispose=()=>{view?.abort();disposeEditor?.();disposeEditor=null};
  signal.addEventListener('abort',dispose,{once:true});
  const teamId=params.teamId;
  const back=()=>button('home',t('Mes équipes','My teams'));
  const api=(action,payload={})=>call('teams.'+action,{teamId,...payload});
  function display(html,subpage=true) {
    if (signal.aborted) return;
    dispose();
    view=new AbortController();
    root.innerHTML=`<section class="so-stack st-space">${subpage?`<div>${back()}</div>`:''}
      <p class="st-error" role="alert" hidden></p>${html}</section>`;
    if(root.querySelector('[data-team-submit="editor"]'))disposeEditor=bindEditor(root,view.signal);
  }
  async function run(task) {
    if (busy || signal.aborted) return;
    busy=true;
    const container=root.querySelector('.st-space');
    const error=root.querySelector('.st-error');
    if (error) error.hidden=true;
    container?.setAttribute('aria-busy','true');
    try { await task(); }
    catch (e) {
      if (signal.aborted) return;
      if (!error) throw e;
      error.hidden=false;
      error.textContent=feedback(e);
      error.scrollIntoView({block:'nearest'});
    } finally { busy=false; container?.removeAttribute('aria-busy'); }
  }
  async function showTeam(keepRecruitment=false, lineupChange) {
    const current=await api('get',{page:rosterPage});
    if (signal.aborted) return;
    // Keep chart filters and the calendar intact for a confirmed move. If
    // permissions or the roster changed meanwhile, rebuild the whole view.
    const section=root.querySelector('.std-lineup');
    if (section && lineupChange && current.team.version===lineupChange.version &&
        info.role===current.role && JSON.stringify(info.roles)===JSON.stringify(current.roles) &&
        info.team.size===current.team.size && info.members.length===current.members.length &&
        info.members.every((m,i)=>m.id===current.members[i].id && m.role===current.members[i].role)) {
      Object.assign(info,current);
      section.outerHTML=lineup(info,me);
      root.querySelector('[data-std-slot="'+lineupChange.position+'"] [data-std-pick]')?.focus({preventScroll:true});
      return;
    }
    info=current;
    display(workspace(info,me,rosterPage));
    const dialog=root.querySelector('.st-delete-dialog');
    if (dialog) {
      root.querySelector('[data-team-do="delete"]').setAttribute('aria-haspopup','dialog');
      dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()},{signal:view.signal});
      view.signal.addEventListener('abort',()=>{if(dialog.open)dialog.close()},{once:true});
    }
    bindDashboard(root,info,ctx,view.signal);
    filterApplicants=bindApplicants(root,info,view.signal);
    const choice=root.querySelector('[data-slot-choice]');
    if(choice)choice.value=slot;
    updateSelection();
    if (keepRecruitment) {
      const details=root.querySelector('[data-team-results]')?.closest('details');
      if (details) details.open=true;
    }
  }
  async function showDirectory() {
    const [list,result]=await Promise.all([api('list'),api('directory',{...directoryFilters,page:directoryPage})]);
    display(directory(result.teams,directoryFilters,directoryPage,new Set(list.applications.map(a=>a.teamId))));
  }
  async function findPlayers(page=0) {
    const result=search ? await call('friends.search',{query:search,page}) : await call('friends.list',{page});
    if (signal.aborted) return;
    const members=new Set(info.members.map(m=>m.id));
    const matches=(result.players||result.friends).filter(person=>!members.has(person.id));
    const more=search ? result.more : result.counts.friends>30*(page+1);
    root.querySelector('[data-team-results]').innerHTML=(matches.map(p=>
      `<div class="st-row so-row st-invite-person"><label class="st-choice">
        <input type="checkbox" data-select-friend="${esc(p.id)}" data-name="${esc(p.name)}" ${selected.has(p.id)?'checked':''}>
        <span><strong>${esc(p.name)}</strong><small>${esc(p.publicId)}</small></span></label>
        ${button('invite',t('Inviter','Invite'),p.id)}</div>`).join('') ||
      status(t('Aucun joueur disponible.','No available players.'))) + pager('search-page',page,more);
    updateSelection();
  }
  function updateSelection(){
    const cart=root.querySelector('.st-invite-cart');
    if(!cart)return;
    cart.hidden=!selected.size;
    cart.querySelector('[data-selection]').textContent=selected.size+' / 20 · '+[...selected.values()].join(', ');
    for(const input of root.querySelectorAll('[data-select-friend]')){
      input.checked=selected.has(input.dataset.selectFriend);
      input.disabled=busy&&sending||(!input.checked&&selected.size>=20);
    }
  }
  let sending=false;
  root.addEventListener('change',event=>{
    const input=event.target;
    if(input.matches('[data-slot-choice]')){
      slot=input.value;
      filterApplicants?.(slot);
    }
    if(!input.matches('[data-select-friend]'))return;
    if(input.checked&&selected.size<20)selected.set(input.dataset.selectFriend,input.dataset.name);
    else selected.delete(input.dataset.selectFriend);
    updateSelection();
  },{signal});
  async function inviteSelected(){
    if(!selected.size)return;
    const queue=[...selected],failures=[];
    const report=root.querySelector('[data-invite-status]');
    report.hidden=false;
    const proposed=slot;
    let sent=0;
    sending=true;
    updateSelection();
    try{
      for(const [target,name] of queue){
        if(signal.aborted)return;
        report.textContent=t('Envoi en cours','Sending')+' · '+(sent+failures.length+1)+' / '+queue.length;
        try{
          await api('invite',{target,position:proposed});
          selected.delete(target);sent++;
        }catch(e){
          failures.push(name+' · '+feedback(e));
          if(['already_invited','player_unavailable'].includes(e.code))selected.delete(target);
          else break;
        }
      }
      if(signal.aborted)return;
      await showTeam(true);
      const summary=root.querySelector('[data-invite-status]');
      if(summary){
        summary.hidden=false;
        summary.textContent=[t('Invitations envoyées','Invitations sent')+' · '+sent+' / '+queue.length,...failures].join(' · ');
      }
    }finally{sending=false;updateSelection()}
  }
  async function save(action,payload={},destination='team') {
    const result=await api(action,payload);
    if (signal.aborted) return;
    ctx.toast(action==='delete' ? t('Équipe supprimée.','Team deleted.') : t('Modification enregistrée.','Saved.'));
    if (action==='lineup') return showTeam(false,{position:payload.position,version:result.version});
    if (destination==='open') return go('teams',{teamId:result.id});
    if (destination==='home') return go('teams',{});
    if (destination==='directory') return showDirectory();
    return showTeam(destination==='recruitment');
  }
  async function createLink() {
    const item=await api('link',{position:slot});
    await showTeam(true);
    if (signal.aborted) return;
    const output=root.querySelector('[data-team-link]');
    if (!output) return;
    const code=invitationCode(item.code);
    if(!code)throw Error('invalid_invitation');
    output.innerHTML=`<div class="st-link-box so-stack">
      <label>${t('Lien à partager','Invitation link')}
      <input type="text" readonly value="https://aimroutine-tracker.github.io/social.html#join=${code}"></label>
      <div class="so-row">${button('copy-link',t('Copier le lien','Copy link'),'','primary')}
      ${button('copy-code',t('Copier le code','Copy code'))}</div></div>`;
    output.querySelector('input').select();
  }
  async function copyInvitation(codeOnly){
    const input=root.querySelector('[data-team-link] input');
    input.focus();input.setSelectionRange(codeOnly?input.value.indexOf('#join=')+6:0,input.value.length);
    try{
      await navigator.clipboard.writeText(codeOnly?invitationCode(input.value):input.value);
    }catch{
      if(!document.execCommand?.('copy'))return ctx.toast(t('Sélection prête à copier.','Selection ready to copy.'));
    }
    ctx.toast(codeOnly?t('Code copié.','Code copied.'):t('Lien copié.','Link copied.'));
  }
  async function preview(value){
    const code=invitationCode(value);
    if(!code)throw Error('invalid_invitation');
    const {team,position}=await api('preview',{code});
    joinCode=code;
    display(`${overview(team)}<form class="so-card so-stack" data-team-submit="join">${positionNote(position)}${consent()}
      <div>${submit(t('Rejoindre cette équipe','Join this team'))}</div></form>`);
  }
  const questions={
    archive:t('Archiver cette équipe et fermer ses invitations ? Les membres perdront leur accès.','Archive this team and close its invites? Members will lose access.'),
    leave:t('Quitter cette équipe ? Tes programmes et évaluations associés seront supprimés.','Leave the team? Your related programs and reviews will be deleted.'),
    kick:t('Exclure ce membre ? Ses programmes et évaluations associés seront supprimés.','Remove this member? Their related programs and reviews will be deleted.'),
    transfer:t('Transférer la propriété ? Tu deviendras titulaire et perdras les droits de gestion.','Transfer ownership? You will become a player and lose management access.'),
  };
  root.addEventListener('click',event=>{
    const node=event.target.closest('[data-team-do]');
    if (!node) return;
    run(async()=>{
      const {teamDo:action,value}=node.dataset;
      if (['delete','cancel-delete','confirm-delete'].includes(action)) {
        const dialog=root.querySelector('.st-delete-dialog');
        if (!dialog || info?.role!=='owner' || info.team.id!==teamId) return;
        const error=dialog.querySelector('[role=alert]');
        error.hidden=true;
        if (action==='delete') return dialog.showModal();
        if (action==='cancel-delete') return dialog.close();
        if (!dialog.open || !dialog.contains(node)) return;
        const controls=dialog.querySelectorAll('button');
        controls.forEach(b=>b.disabled=true);
        try {
          await save('delete',{version:info.team.version},'home');
        } catch(e) {
          if (signal.aborted) return;
          error.textContent=feedback(e);
          error.hidden=false;
          controls.forEach(b=>b.disabled=false);
          dialog.querySelector('[autofocus]').focus();
        }
        return;
      }
      if (Object.hasOwn(questions,action)) {
        const name=info.members.find(m=>m.id===value)?.name || info.team.name;
        display(`<div class="so-card so-stack"><h3>${esc(name)}</h3>${status(questions[action])}
          <div class="so-row">${button('confirm-'+action,t('Confirmer','Confirm'),value,'danger')}
          ${button('open',t('Annuler','Cancel'),teamId)}</div></div>`);
        return;
      }
      switch (action) {
        case 'home': return go('teams',{});
        case 'create': return display(`<div class="so-card so-stack"><h2>${t('Créer une équipe','Create team')}</h2>${editor()}</div>`);
        case 'open': return go('teams',{teamId:value});
        case 'directory': directoryFilters={};directoryPage=0; return showDirectory();
        case 'directory-page': directoryPage=Number(value); return showDirectory();
        case 'roster-page': rosterPage=Number(value); return showTeam();
        case 'search-page': return findPlayers(Number(value));
        case 'friends': search='';return findPlayers();
        case 'slot-invite': {
          const choice=root.querySelector('[data-slot-choice]');
          if(!choice||!lineupSlots.includes(value))return;
          slot=choice.value=value;
          choice.closest('details').open=true;
          filterApplicants?.(slot);
          choice.scrollIntoView({block:'center'});
          search='';return findPlayers();
        }
        case 'invite-selected': return inviteSelected();
        case 'deselect': selected.clear();return updateSelection();
        case 'invite': await api('invite',{target:value,position:slot});selected.delete(value);
          ctx.toast(t('Invitation envoyée.','Invitation sent.'));return showTeam(true);
        case 'copy-code': case 'copy-link': return copyInvitation(action==='copy-code');
        case 'link': return createLink();
        case 'revoke': return save('revoke',{id:value},'recruitment');
        case 'approve':
        case 'reject': return save('review',{id:value,decision:action==='approve'?'accept':'decline'},'recruitment');
        case 'withdraw': return save('withdraw',{teamId:value},root.querySelector('[data-team-submit="directory"]')?'directory':'home');
        case 'decline': return save('decline',{id:value,teamId:node.form.dataset.team},'home');
        case 'confirm-leave':
        case 'confirm-archive': return save(action.slice(8),{},'home');
        case 'confirm-transfer':
        case 'confirm-kick': return save(action.slice(8),{target:value});
        case 'messages': return go('messages',{teamId,scope:'team'});
        case 'calendar': return go('calendar',{teamId});
        case 'coach': return go('coach',{teamId});
      }
    });
  },{signal});
  root.addEventListener('submit',event=>{
    const form=event.target;
    if (!form.matches('[data-team-submit]')) return;
    event.preventDefault();
    run(async()=>{
      const fd=new FormData(form);
      const values=Object.fromEntries(fd);
      const consent=fd.has('consent');
      switch(form.dataset.teamSubmit) {
        case 'directory':
          directoryFilters=Object.fromEntries([...fd].filter(([,v])=>v.trim()).map(([k,v])=>[k,k==='recruiting'?true:v.trim()]));
          directoryPage=0;return showDirectory();
        case 'search': search=values.query.trim();return findPlayers();
        case 'accept': return save('accept',{teamId:form.dataset.team,id:form.dataset.id,consent},'open');
        case 'preview': return preview(values.code);
        case 'join': return save('join',{code:joinCode,consent},'open');
        case 'lineup': return save('lineup',{position:form.dataset.position,target:values.target||null,version:info.team.version});
        case 'apply': return save('apply',{...values,teamId:form.dataset.team,consent},'directory');
        case 'role': return save('role',{target:form.dataset.target,role:values.role});
        case 'permissions': return save('permissions',{role:form.dataset.role,permissions:fd.getAll('permissions'),version:info.team.version});
        case 'editor': {
          for (const key of ['logo','banner']) {
            const image=await imageData(values[key],key==='banner');
            if (image) values[key]=image;
            else if (values['remove-'+key]) values[key]=null;
            else delete values[key];
            delete values['remove-'+key];
          }
          if (signal.aborted) return;
          values.public=fd.has('public');
          values.recruiting=values.public&&fd.has('recruiting');
          if (info) values.version=info.team.version;
          return save(info?'update':'create',values,'open');
        }
      }
    });
  },{signal});
  if (params.join) {
    display('');
    return run(()=>preview(params.join));
  }
  if (teamId) return showTeam();
  display(home(await api('list')),false);
}
