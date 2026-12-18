import { escapeHTML as esc, t, roles } from './social-ui.mjs';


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

function editor(team) {
  const profile = team?.settings || {};
  const field = (key, label, max, multiline = false) => {
    const value = esc(profile[key] || '');
    return `<label>${label}${multiline
      ? `<textarea name="${key}" rows="3" maxlength="${max}">${value}</textarea>`
      : `<input name="${key}" maxlength="${max}" value="${value}">`}</label>`;
  };
  const upload = (key, label) => `<div><label>${label}<input type="file" name="${key}" accept="image/png,image/jpeg,image/webp"></label>
    ${team?.[key] ? `<label class="st-choice"><input type="checkbox" name="remove-${key}">${t('Retirer l’image', 'Remove image')}</label>` : ''}</div>`;
  return `<form data-team-submit="editor" class="so-stack st-editor">
    <div class="so-grid"><label>${t('Nom de l’équipe', 'Team name')}<input name="name" required minlength="2" maxlength="64" value="${esc(team?.name || '')}"></label>
      <label>Tag<input name="tag" pattern="[A-Za-z0-9_\\-]{2,10}" required minlength="2" maxlength="10" value="${esc(team?.tag || '')}"></label></div>
    ${field('description', 'Description', 1000, true)}
    <div class="so-grid">
      ${field('region', t('Région', 'Region'), 50)}
      ${field('language', t('Langue principale', 'Main language'), 50)}
      ${field('level', t('Niveau de l’équipe', 'Team level'), 50)}
    </div>
    ${field('goals', t('Objectifs compétitifs', 'Competitive goals'), 600, true)}
    <div class="so-grid">${upload('logo', 'Logo')}${upload('banner', t('Bannière', 'Banner'))}</div>
    <div class="so-grid">
      ${field('discord', t('Invitation Discord', 'Discord invitation'), 150)}
      ${field('socials', t('Réseaux sociaux · un lien HTTPS par ligne', 'Social links · one HTTPS URL per line'), 800, true)}
    </div>
    <label class="st-choice"><input type="checkbox" name="public" ${team?.public ? 'checked' : ''}>
      <span>${t('Afficher la présentation et les liens de cette équipe dans l’annuaire public des joueurs connectés.',
        'Show the team description and links in the public directory for signed-in players.')}</span></label>
    <label class="st-choice"><input type="checkbox" name="recruiting" ${team?.recruiting ? 'checked' : ''}>
      ${t('Accepter les candidatures depuis l’annuaire', 'Accept applications through the directory')}</label>
    ${field('wanted', t('Profils recherchés', 'Open positions'), 500, true)}
    <div class="so-row">${submit(team ? t('Enregistrer', 'Save changes') : t('Créer mon équipe', 'Create my team'))}</div>
  </form>`;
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
  return `<div class="so-card so-stack">
    ${image('banner')}
    <div class="so-row">${image('logo')}${tag(team)}<h3>${esc(team.name)}</h3>
      <span class="so-muted">${esc(team.size)} ${t('membre(s)', 'member(s)')}</span></div>
    <div class="so-row">${badges}<span class="so-pill">${team.public ? t('Publique','Public') : t('Privée','Private')}</span>
      ${team.recruiting ? `<span class="so-pill">${t('Recrutement ouvert', 'Recruiting')}</span>` : ''}</div>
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
    ${consent()}
    <div class="so-row">${submit(t('Accepter','Accept'))}${button('decline',t('Refuser','Decline'),invitation.id)}</div>
  </form>`;
}

function home(list) {
  return `<div class="so-row"><h2>${t('Mes équipes','My teams')}</h2>
      ${button('create',t('Créer une équipe','Create team'),'','primary')}
      ${button('directory',t('Trouver une équipe','Find a team'))}</div>
    <div class="so-grid">${list.teams.map(team=>`<article class="so-card so-stack">
       <div class="so-row">${tag(team)}<h3>${esc(team.name)}</h3></div>
       ${status(roleName(team.role))}
       <div class="so-row">${button('open',t('Ouvrir','Open'),team.id)}</div>
    </article>`).join('') || status(t('Crée une équipe ou consulte les recrutements ouverts.', 'Create a team or browse open positions.'))}</div>
    ${list.invitations.length ? `<h3>${t('Invitations reçues','Received invitations')}</h3><div class="so-grid">${list.invitations.map(invitationForm).join('')}</div>` : ''}
    ${list.applications.length ? `<h3>${t('Mes candidatures','My applications')}</h3>${list.applications.map(item=>
      `<div class="so-card so-row"><strong>${esc(item.name)}</strong>${button('withdraw',t('Retirer ma candidature','Withdraw'),item.teamId)}</div>`).join('')}` : ''}`;
}

function directory(items, query, page, applied) {
  return `<h2>${t('Annuaire des équipes','Team directory')}</h2>
    <form data-team-submit="directory" class="so-row"><label>${t('Nom ou tag','Name or tag')}
       <input name="query" type="search" value="${esc(query)}" maxlength="64"></label>${submit(t('Chercher','Search'))}</form>
    <div class="so-grid">${items.map(item=>`<div class="so-stack">
      ${overview(item)}
      ${!item.recruiting ? '' : applied.has(item.id)
        ? button('withdraw',t('Retirer ma candidature','Withdraw application'),item.id)
        : `<details class="so-card"><summary>${t('Postuler','Apply')}</summary>
          <form data-team-submit="apply" data-team="${esc(item.id)}" class="so-stack">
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
      <form class="so-row" data-team-submit="search">
        <label>${t('Pseudo ou identifiant public','Username or public ID')}<input type="search" minlength="3" maxlength="80" name="query" required></label>
        ${submit(t('Chercher','Search'))}${button('friends',t('Mes amis','Friends'))}
      </form>
      <div class="so-stack" data-team-results></div>
      <div class="so-row">${button('link',t('Créer un lien à usage unique','Create a single-use link'))}
        ${status(t('Valable 48 heures. Partage-le uniquement avec le destinataire.', 'Valid for 48 hours. Only share it with the intended recipient.'))}</div>
      <div data-team-link></div>
      <h4>${t('Invitations en attente','Pending invites')}</h4>
      <div data-team-pending>${info.invitations.map(item=>inviteRow(item)).join('') || status(t('Aucune invitation.','No invites.'))}</div>
      <h4>${t('Candidatures','Applications')}</h4>
      ${info.applications.map(item=>`<div class="st-row so-stack"><strong>${esc(item.name)}</strong>
        <small>${esc(item.publicId)}</small>${status(item.message)}
        <div class="so-row">${button('approve',t('Accepter','Accept'),item.id,'primary')}${button('reject',t('Refuser','Decline'),item.id)}</div></div>`).join('') ||
          status(t('Aucune candidature.','No applications.'))}
    </div>
  </details>`;
}

function inviteRow(item) {
  return `<div class="st-row so-row">${esc(item.to || t('Lien à usage unique','Single-use link'))}
    <small>${esc(new Date(item.expiresAt).toLocaleString(document.documentElement.lang || 'fr'))}</small>
    ${button('revoke',t('Révoquer','Revoke'),item.id)}</div>`;
}

function workspace(info, me, page) {
  const rights=info.roles[info.role];
  const owner=info.role==='owner';
  return `${overview(info.team)}
    <div class="so-row">
      ${button('messages',t('Discussion d’équipe','Team chat'))}
      ${button('calendar',t('Calendrier','Calendar'))}
      ${rights.some(key=>['stats','routines','reports'].includes(key)) ? button('coach',t('Espace coach','Coaching center')) : ''}
    </div>
    ${rights.includes('invite') ? recruitment(info) : ''}
    ${roster(info,me,page)}
    ${owner || (info.role==='manager' && rights.includes('members')) ?
      `<details class="so-card"><summary>${t('Modifier l’équipe','Edit team')}</summary>${editor(info.team)}</details>` : ''}
    ${owner ? roleSettings(info.roles) : ''}
    <div>${owner ? button('archive',t('Archiver cette équipe','Archive this team'),'','danger')
      : button('leave',t('Quitter cette équipe','Leave this team'),'','danger')}</div>`;
}

export async function renderTeams(ctx) {
  const {root,me,call,signal,go,params={}}=ctx;
  let info, directoryQuery='', directoryPage=0, rosterPage=0, busy=false, search='';
  const teamId=params.teamId;
  const back=()=>button('home',t('Mes équipes','My teams'));
  const api=(action,payload={})=>call('teams.'+action,{teamId,...payload});
  function display(html,subpage=true) {
    if (signal.aborted) return;
    root.innerHTML=`<section class="so-stack st-space">${subpage?`<div>${back()}</div>`:''}
      <p class="st-error" role="alert" hidden></p>${html}</section>`;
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
  async function showTeam(keepRecruitment=false) {
    info=await api('get',{page:rosterPage});
    if (signal.aborted) return;
    display(workspace(info,me,rosterPage));
    if (keepRecruitment) {
      const details=root.querySelector('[data-team-results]')?.closest('details');
      if (details) details.open=true;
    }
  }
  async function showDirectory() {
    const [list,result]=await Promise.all([api('list'),api('directory',{query:directoryQuery,page:directoryPage})]);
    display(directory(result.teams,directoryQuery,directoryPage,new Set(list.applications.map(a=>a.teamId))));
  }
  async function findPlayers(page=0) {
    const result=search ? await call('friends.search',{query:search,page}) : await call('friends.list',{page});
    if (signal.aborted) return;
    const members=new Set(info.members.map(m=>m.id));
    const matches=(result.players||result.friends).filter(person=>!members.has(person.id));
    const more=search ? result.more : result.counts.friends>30*(page+1);
    root.querySelector('[data-team-results]').innerHTML=(matches.map(p=>
      `<div class="st-row so-row"><strong>${esc(p.name)}</strong><small>${esc(p.publicId)}</small>
        ${button('invite',t('Inviter','Invite'),p.id,'primary')}</div>`).join('') ||
      status(t('Aucun joueur disponible.','No available players.'))) + pager('search-page',page,more);
  }
  async function save(action,payload={},destination='team') {
    const result=await api(action,payload);
    if (signal.aborted) return;
    ctx.toast(t('Modification enregistrée.','Saved.'));
    if (destination==='open') return go('teams',{teamId:result.id});
    if (destination==='home') return go('teams',{});
    if (destination==='directory') return showDirectory();
    return showTeam(destination==='recruitment');
  }
  async function createLink() {
    const item=await api('link');
    await showTeam(true);
    if (signal.aborted) return;
    const output=root.querySelector('[data-team-link]');
    if (!output) return;
    output.innerHTML=`<label>${t('Lien à copier','Link to copy')}
      <input type="text" readonly value="https://aimroutine-tracker.github.io/social.html#join=${esc(item.code)}"></label>`;
    output.querySelector('input').select();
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
        case 'directory': directoryPage=0; return showDirectory();
        case 'directory-page': directoryPage=Number(value); return showDirectory();
        case 'roster-page': rosterPage=Number(value); return showTeam();
        case 'search-page': return findPlayers(Number(value));
        case 'friends': search='';return findPlayers();
        case 'invite': return save('invite',{target:value},'recruitment');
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
        case 'directory': directoryQuery=values.query.trim();directoryPage=0;return showDirectory();
        case 'search': search=values.query.trim();return findPlayers();
        case 'accept': return save('accept',{teamId:form.dataset.team,id:form.dataset.id,consent},'open');
        case 'join': return save('join',{code:params.join,consent},'open');
        case 'apply': return save('apply',{teamId:form.dataset.team,message:values.message,consent},'directory');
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
          values.recruiting=fd.has('recruiting');
          if (info) values.version=info.team.version;
          return save(info?'update':'create',values,'open');
        }
      }
    });
  },{signal});
  if (params.join) {
    display('');
    return run(async()=>{
      const {team}=await api('preview',{code:params.join});
      display(`${overview(team)}<form class="so-card so-stack" data-team-submit="join">${consent()}
        <div>${submit(t('Rejoindre cette équipe','Join this team'))}</div></form>`);
    });
  }
  if (teamId) return showTeam();
  display(home(await api('list')),false);
}
