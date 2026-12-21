import { t, escapeHTML as h } from './social-ui.mjs';

const channels = {
  dm: ['Message privé', 'Direct message'], team: ['Équipe', 'Team'], staff: ['Staff', 'Staff'],
  coach: ['Coach et joueur', 'Coach and player'],
};
const formats = {
  text: ['Message', 'Message'], routine: ['Routine', 'Routine'], result: ['Résultat', 'Result'],
  report: ['Rapport', 'Report'], vod: ['Lien VOD', 'VOD link'], announcement: ['Annonce', 'Announcement'],
};
const events = {
  training: ['Entraînement', 'Training'], scrim: ['Scrim', 'Scrim'], match: ['Match officiel', 'Official match'],
  tournament: ['Tournoi', 'Tournament'], individual: ['Séance individuelle', 'Individual session'],
  meeting: ['Réunion d’équipe', 'Team meeting'], vod: ['Analyse de VOD', 'VOD review'],
  review: ['Bilan hebdomadaire', 'Weekly review'], routine: ['Routine obligatoire', 'Required routine'],
  rest: ['Repos', 'Rest day'],
};
const answers = {yes: ['Présent', 'Going'], maybe: ['Peut-être', 'Maybe'], no: ['Absent', 'Not going']};
const errors = {
  forbidden: ['Tu n’as plus accès à cette action.', 'You no longer have permission for this action.'],
  team_unavailable: ['Cette équipe est inaccessible.', 'This team is unavailable.'],
  not_found: ['Cet élément n’est plus disponible.', 'This item is no longer available.'],
  rate_limited: ['Envois trop fréquents ou en double. Patiente un instant.', 'Too many requests or a duplicate. Wait before trying again.'],
  invalid_date: ['Choisis une date à venir dans les trois prochaines années.', 'Choose a future date within the next three years.'],
  invalid_input: ['Vérifie les champs renseignés.', 'Check the values you entered.'],
  invalid_vod: ['Colle un seul lien HTTPS valide.', 'Paste a single, valid HTTPS link.'],
  copy: ['Copie le lien directement dans le message.', 'Copy the link directly from the message.'],
};
const label = (map, key) => Object.hasOwn(map, key) ? t(...map[key]) : '';
const muted = text => `<p class="so-muted">${text}</p>`;
const option = (key, text, selected) => `<option value="${h(key)}"${selected === key ? ' selected' : ''}>${h(text)}</option>`;
const choices = values => Object.entries(values).map(([key, text]) => option(key, t(...text))).join('');
const teamOptions = (teams, id) => teams.map(team => option(team.id, `[${team.tag}] ${team.name}`, id)).join('');
const button = (cmd, text, id='', style='') =>
  `<button type="button" class="so-btn ${style}" data-act="${cmd}" data-id="${h(id)}">${h(text)}</button>`;
const submit = text => `<button class="so-btn primary" type="submit">${text}</button>`;
const loading = () => `<div class="sa-loading" role="status">${t('Chargement…', 'Loading…')}</div>`;
const pager = (page, more, cmd='page') => `<div class="so-row sa-pager">
  ${page > 0 ? button(cmd, t('Précédent', 'Previous'), String(page - 1)) : ''}
  ${page || more ? `<small>Page ${page + 1}</small>` : ''}
  ${more ? button(cmd, t('Suivant', 'Next'), String(page + 1)) : ''}</div>`;
const locale = () => t('fr-FR', 'en-GB');
const when = (date, options={dateStyle:'medium',timeStyle:'short'}) =>
  new Date(date).toLocaleString(locale(), options);
const time = date => `<time datetime="${h(date)}">${h(when(date))}</time>`;
const dayInput = date => new Date(+date - date.getTimezoneOffset()*60000).toISOString().slice(0,16);
const can = (team, right) => !!team?.permissions?.includes(right);
const locked = error => ['team_unavailable','forbidden','not_allowed'].includes(error?.code || error?.message);

// Only replace changing data. A live update must leave draft forms, focus and scroll intact.
const rendered = new WeakMap();
function patch(node, html) {
  if (rendered.get(node) === html && !node.querySelector('.sa-loading')) return;
  rendered.set(node,html);
  const focused = node.contains(document.activeElement) ? document.activeElement : null;
  const open = new Set(Array.from(node.querySelectorAll('details[open]'), item => item.dataset.item));
  node.innerHTML = html;
  for (const item of node.querySelectorAll('details[data-item]')) item.open = open.has(item.dataset.item);
  if (focused?.dataset.act) {
    Array.from(node.querySelectorAll('[data-act]')).find(el => el.dataset.act === focused.dataset.act &&
      el.dataset.id === focused.dataset.id)?.focus({preventScroll:true});
  }
}

export async function renderActivity(ctx) {
  const {root, signal, section} = ctx;
  root.innerHTML = `<div class="so-stack sa">
    <div class="sa-error" role="alert" hidden></div>
    <div class="so-stack sa-content">${loading()}</div>
    <dialog class="sa-dialog" aria-labelledby="sa-confirm"></dialog>
  </div>`;
  const view = root.querySelector('.sa-content');
  const alert = root.querySelector('.sa-error');
  const dialog = root.querySelector('.sa-dialog');
  const live = () => !signal.aborted && root.contains(view);
  const showError = error => {
    if (!live()) return;
    alert.textContent = label(errors, error?.code || error?.message) ||
      t('Chargement impossible. Vérifie ta connexion et réessaie.', 'Unable to load. Check your connection and try again.');
    alert.hidden = false;
  };
  async function run(task, control) {
    if (!live() || control?.disabled) return;
    if (control) control.disabled = true;
    alert.hidden = true;
    try { await task(); }
    catch (error) { showError(error); }
    finally { if (control) control.disabled = false; }
  }
  const confirm = (question, text, action, field='') => new Promise(resolve => {
    dialog.innerHTML = `<form method="dialog" class="so-stack">
      <h3 id="sa-confirm">${h(question)}</h3>${muted(h(text))}${field}
      <div class="so-row">
        <button class="so-btn" type="submit" value="cancel" formnovalidate>${t('Annuler','Cancel')}</button>
        <button class="so-btn danger" type="submit" value="ok">${h(action)}</button>
      </div></form>`;
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok' ?
      Object.fromEntries(new FormData(dialog.querySelector('form'))) : null), {once:true});
    dialog.showModal();
  });
  signal.addEventListener('abort', () => { if (dialog.open) dialog.close(); }, {once:true});
  const setup = {messages:messaging, calendar:calendar, notifications:inbox}[section];
  const ui = setup({...ctx, view, live, showError, run, confirm});
  view.addEventListener('click', event => {
    const target = event.target.closest('button[data-act]');
    if (target) run(() => ui.click(target.dataset.act, target.dataset.id, target), target);
  }, {signal});
  view.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    run(() => ui.submit(form, Object.fromEntries(new FormData(form))), form.querySelector('[type=submit]'));
  }, {signal});
  await run(ui.start);
  return () => run(ui.refresh);
}

function safeVod(body) {
  if (!/^https:\/\/[^\s<>\\]+$/.test(body)) return false;
  try {
    const url = new URL(body);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

function messageMarkup(item, me) {
  const mine = me.id === item.sender;
  return `<article class="sa-msg${mine ? ' sa-mine' : ''}${item.kind === 'announcement' ? ' sa-announcement' : ''}" data-msg="${h(item.id)}">
    <div class="so-row">
      <strong>${mine ? t('Moi','Me') : h(item.name)}</strong>
      ${item.kind === 'text' ? '' : `<span class="so-pill">${label(formats, item.kind)}</span>`}
      <small>${time(item.date)}</small>
    </div>
    <div class="sa-text" dir="auto">${h(item.body)}</div>
    <div class="so-row sa-tools">
      ${item.kind === 'vod' && safeVod(item.body) ? button('copy',t('Copier le lien VOD','Copy VOD link'),item.id) : ''}
      ${mine ? (item.read === null ? '' : `<small>${item.read ? t('Lu','Read') : t('Envoyé','Sent')}</small>`)
        : button('flag',t('Signaler','Report'),item.id) + button('block',t('Bloquer','Block'),item.id)}
    </div></article>`;
}

function messaging(ctx) {
  const {view, call, teams, me, params={}, signal, run, live, go, toast, confirm} = ctx;
  const teamById = id => teams.find(team => team.id === id);
  const drafts = new Map();
  let active, contacts=[], page=0, search='', group='', listTicket=0;
  let threadTicket=0, pages=1, messages=[], lastRead, reading=false, pending=false;
  const key = () => JSON.stringify(active);
  const $ = sel => view.querySelector(sel);
  const isCoach = () => group && group !== 'dm';
  const staff = id => can(teamById(id),'staff');

  view.innerHTML = `<div class="sa-chat">
    <aside class="so-stack so-card">
      <h2>${t('Discussions','Conversations')}</h2>
      <label>${t('Espace','Space')}<select data-space>
        ${option('dm',t('Mes amis','Friends'))}${teamOptions(teams)}</select></label>
      <div class="sa-channels so-stack"></div>
      <form class="so-stack" data-search>
        <label>${t('Rechercher un ami','Find a friend')}<input type="search" name="query" maxlength="80"></label>
        ${submit(t('Rechercher','Search'))}
      </form>
      <div class="sa-contacts so-stack">${loading()}</div>
    </aside>
    <section class="so-card so-stack sa-thread">
      <div data-empty>${muted(t('Choisis une conversation pour lire et envoyer des messages.',
        'Choose a conversation to read and send messages.'))}</div>
      <div class="so-stack" data-thread hidden>
        <div class="so-row"><h3></h3><span class="so-pill" data-scope></span></div>
        <div class="sa-log" tabindex="0" role="log" aria-label="${t('Messages de la conversation','Conversation messages')}"></div>
        <div class="sa-new" hidden>${button('latest',t('Voir les derniers messages','See latest messages'))}</div>
        <form class="so-stack sa-compose">
          <div class="so-row">
            <label>${t('Contenu','Content')}<select name="kind"></select></label>
            <small class="so-muted" data-hint></small>
          </div>
          <textarea name="body" rows="3" maxlength="2400" required aria-label="${t('Ton message','Your message')}"></textarea>
          <div class="so-row"><small class="so-muted">Ctrl + ↵</small>${submit(t('Envoyer','Send'))}</div>
        </form>
      </div>
    </section>
  </div>`;
  const space = $('[data-space]'), thread = $('[data-thread]'), empty = $('[data-empty]');
  const log = $('.sa-log'), form = $('.sa-compose'), {kind, body} = form.elements;
  function hint() {
    $('[data-hint]').textContent = kind.value === 'vod' ? t('Un lien HTTPS uniquement.', 'One HTTPS link only.')
      : t('Partage uniquement ce que les destinataires peuvent consulter.', 'Only share information the recipients may access.');
    body.placeholder = kind.value === 'vod' ? 'https://…' : t('Écris ton message…','Write your message…');
  }
  function markActive() {
    for (const el of view.querySelectorAll('[data-act="contact"],[data-act="channel"]')) {
      const match = el.dataset.act === 'contact' ? active?.peer === el.dataset.id : active?.scope === el.dataset.id;
      el.setAttribute('aria-pressed', String(!!(match && (active.teamId || 'dm') === group)));
    }
  }
  async function loadContacts(reset=false) {
    const ticket = ++listTicket;
    if (reset) {
      $('.sa-contacts').innerHTML = loading();
      $('[data-search]').hidden = !!isCoach();
      $('.sa-channels').innerHTML = isCoach() ? button('channel',t('Salon d’équipe','Team chat'),'team') +
        (staff(group) ? button('channel',t('Salon du staff','Staff chat'),'staff') : '') : '';
    }
    const data = isCoach() ? await call('teams.get',{teamId:group,page}) : await call('friends.list',{page,query:search});
    if (!live() || ticket !== listTicket) return;
    contacts = isCoach() ? data.members.filter(person => person.id !== me.id &&
      (staff(group) || data.roles[person.role]?.includes('staff'))) : data.friends;
    const more = isCoach() ? data.members.length === 40 : (page + 1)*30 < data.counts.friends;
    patch($('.sa-contacts'), `${isCoach() ? `<strong>${t('En privé · coaching','Private coaching')}</strong>` : ''}
      ${contacts.map(person => button('contact',person.name,person.id)).join('') ||
      muted(t('Aucun contact sur cette page.', 'No contacts on this page.'))}
      ${pager(page,more)}
      ${!isCoach() && !data.counts.friends && !search ? button('friends',t('Ajouter un ami','Add a friend')) : ''}`);
    markActive();
  }

  // A read receipt requires that the incoming message is actually in view.
  const atBottom = () => log.scrollHeight - log.clientHeight - log.scrollTop < 24;
  async function receipt() {
    const incoming = messages.findLast(item => item.sender !== me.id);
    if (!incoming || incoming.id === lastRead || reading || document.hidden || !document.hasFocus() ||
      !atBottom() || !live() || thread.hidden) return;
    const bounds = log.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.bottom > innerHeight || !bounds.height) return;
    const current = active;
    reading = true;
    try {
      await call('chat.read',{...current,id:incoming.id});
      if (live() && current === active) lastRead = incoming.id;
      if (live()) await ctx.updateCounts?.();
    } finally { reading = false; }
  }
  const checkRead = () => receipt().catch(ctx.showError);
  log.addEventListener('scroll', () => {
    if (atBottom()) { $('.sa-new').hidden = true; checkRead(); }
  }, {signal,passive:true});
  window.addEventListener('focus', checkRead, {signal});
  document.addEventListener('visibilitychange', checkRead, {signal});
  document.addEventListener('scroll', checkRead, {signal,capture:true,passive:true});

  function clearThread() {
    ++threadTicket;
    active = null;
    thread.hidden = true;
    empty.hidden = false;
    messages = [];
    body.value = '';
    log.innerHTML = '';
    rendered.delete(log);
    thread.querySelector('h3').textContent = '';
    markActive();
  }
  async function loadHistory(bottom=false) {
    if (!active) return;
    const ticket = ++threadTicket;
    const next = [];
    let more = false;
    try {
      // Revalidate older pages too. Previously visible authors may now be blocked.
      for (let i=0; i<pages; i++) {
        const {messages:batch} = await call('chat.list',next.length ? {...active,before:next[0].id} : active);
        if (!live() || ticket !== threadTicket) return;
        next.unshift(...batch);
        more = batch.length === 40;
        if (!more) break;
      }
    } catch (error) {
      if (ticket !== threadTicket || !live()) return;
      if (locked(error)) clearThread();
      throw error;
    }
    const pin = bottom || atBottom();
    const previous = messages.at(-1)?.id;
    const anchor = Array.from(log.querySelectorAll('[data-msg]')).find(el => el.getBoundingClientRect().bottom >= log.getBoundingClientRect().top);
    const top = anchor?.getBoundingClientRect().top;
    messages = next;
    patch(log, (more ? button('older',t('Messages précédents','Earlier messages')) : '') +
      (messages.map(item => messageMarkup(item,me)).join('') || muted(t('Aucun message pour le moment.', 'No messages yet.'))));
    if (pin) log.scrollTop = log.scrollHeight;
    else if (anchor) {
      const preserved = Array.from(log.querySelectorAll('[data-msg]')).find(el => el.dataset.msg === anchor.dataset.msg);
      if (preserved) log.scrollTop += preserved.getBoundingClientRect().top - top;
    }
    if (pin || previous !== messages.at(-1)?.id) $('.sa-new').hidden = pin;
    checkRead();
  }

  async function open(channel, name) {
    if (pending) return;
    if (active) drafts.set(key(), {kind:kind.value,body:body.value});
    clearThread();
    active = channel;
    pages = 1;
    lastRead = null;
    empty.hidden = true;
    thread.hidden = false;
    thread.querySelector('h3').textContent = name || teamById(active.teamId)?.name || label(channels,active.scope);
    $('[data-scope]').textContent = label(channels,active.scope);
    const available = {...formats};
    if (active.scope !== 'team' || !staff(active.teamId)) delete available.announcement;
    kind.innerHTML = choices(available);
    const draft = drafts.get(key());
    if (draft) { kind.value = draft.kind; body.value = draft.body; }
    hint();
    log.innerHTML = loading();
    markActive();
    await loadHistory(true);
  }
  space.addEventListener('change', () => run(async () => {
    if (pending) { space.value = group; return; }
    if (active) drafts.set(key(), {kind:kind.value,body:body.value});
    clearThread();
    group = space.value; page = 0;
    await loadContacts(true);
  }), {signal});
  kind.addEventListener('change', hint, {signal});
  body.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  }, {signal});
  return {
    async start() {
      group = teamById(params.teamId)?.id || 'dm';
      space.value = group;
      await loadContacts(true);
      if (!live() || (!params.peer && !params.teamId)) return;
      if (params.teamId && group !== params.teamId) throw new Error('team_unavailable');
      if (params.peer) {
        const name = contacts.find(item => item.id === params.peer)?.name ||
          (group === 'dm' ? (await call('friends.profile',{id:params.peer})).name : null);
        if (live()) await open(group === 'dm' ? {scope:'dm',peer:params.peer} :
          {scope:'coach',teamId:group,peer:params.peer},name);
      } else await open({scope:params.scope === 'staff' ? 'staff' : 'team',teamId:group});
    },
    async refresh() { await Promise.all([loadContacts(), loadHistory()]); },
    async submit(target, data) {
      if (target !== form) { search = data.query.trim(); page = 0; return loadContacts(true); }
      if (!active || pending) return;
      const content = data.body.trim();
      if (!content) throw new Error('invalid_input');
      if (data.kind === 'vod' && !safeVod(content)) throw new Error('invalid_vod');
      pending = true;
      const current = active;
      try {
        try { await call('chat.send',{...current,kind:data.kind,body:content}); }
        catch (error) { if (locked(error) && live()) clearThread(); throw error; }
        if (!live() || active !== current) return;
        if (body.value === data.body) body.value = '';
        drafts.delete(key());
        body.focus({preventScroll:true});
        await loadHistory(true);
      } finally { pending = false; }
    },
    async click(action,id) {
      if (action === 'friends') return go('friends',{tab:'search'});
      if (action === 'page') { page = Number(id); return loadContacts(true); }
      if (action === 'contact') {
        return open(isCoach() ? {scope:'coach',peer:id,teamId:group} : {scope:'dm',peer:id},
          contacts.find(item => item.id === id)?.name);
      }
      if (action === 'channel') return open({scope:id,teamId:group});
      if (action === 'older') { pages++; return loadHistory(); }
      if (action === 'latest') { log.scrollTop = log.scrollHeight; return checkRead(); }
      const item = messages.find(message => message.id === id);
      if (!item) return;
      if (action === 'copy') {
        try { await navigator.clipboard.writeText(item.body); }
        catch { throw new Error('copy'); }
        if (live()) toast(t('Lien copié.', 'Link copied.'));
      } else if (action === 'flag') {
        const answer = await confirm(t('Signaler ce message ?', 'Report this message?'),item.name,t('Signaler','Report'),
          `<label>${t('Motif','Reason')}<textarea name="reason" maxlength="600" required rows="3"></textarea></label>`);
        if (!live() || !answer) return;
        if (!answer.reason.trim()) throw new Error('invalid_input');
        await call('chat.flag',{...active,id,reason:answer.reason.trim()});
        if (live()) toast(t('Signalement envoyé.', 'Message reported.'));
      } else if (action === 'block') {
        const ok = await confirm(t('Bloquer ce joueur ?', 'Block this player?'), item.name + ' · ' +
          t('Les messages seront masqués. Le lien d’amitié et les défis communs seront supprimés.',
            'Messages will be hidden. Your friendship and shared challenges will be removed.'),t('Bloquer','Block'));
        if (!live() || !ok) return;
        await call('friends.block',{id:item.sender});
        if (!live()) return;
        if (active?.peer === item.sender) clearThread();
        toast(t('Joueur bloqué.', 'Player blocked.'));
        await Promise.all([loadContacts(),loadHistory(),ctx.updateCounts?.()]);
      }
    },
  };
}

function eventMarkup(event, me, admin, selected) {
  const starts = new Date(event.starts);
  const end = new Date(starts.getTime() + event.minutes * 60000);
  const past = Date.now() >= end;
  const response = event.attendance.find(item => item.person === me.id)?.response;
  const groups = Object.keys(answers).map(key => {
    const people = event.attendance.filter(person => person.response === key);
    return people.length ? `<div><strong>${label(answers,key)} · ${people.length}</strong>
      <span class="so-muted">${people.map(person => h(person.name)).join(', ')}</span></div>` : '';
  }).join('');
  return `<article class="sa-event so-card${event.id === selected ? ' sa-picked' : ''}" data-event="${h(event.id)}">
    <div class="sa-date"><span>${when(starts,{weekday:'short'})}</span>
      <strong>${starts.getDate()}</strong><span>${when(starts,{month:'short'})}</span></div>
    <div class="so-stack">
      <div class="so-row">
        <span class="so-pill">${label(events,event.kind)}</span>
        <span>${time(event.starts)} – ${dayInput(starts).slice(0,10) === dayInput(end).slice(0,10) ? when(end,{timeStyle:'short'}) : when(end)}</span>
        <small>${event.minutes} min</small>
      </div>
      <h3 dir="auto">${h(event.title)}</h3>
      ${event.details ? `<div class="sa-text" dir="auto">${h(event.details)}</div>` : ''}
      ${past ? muted(t('Terminé','Ended')) : `<div class="so-row" role="group" aria-label="${t('Ta présence','Your attendance')}">
        ${Object.keys(answers).map(key => `<button type="button" class="so-btn" aria-pressed="${response === key}"
          data-act="${key}" data-id="${h(event.id)}">${label(answers,key)}</button>`).join('')}
        ${admin ? button('cancel',t('Annuler l’événement','Cancel event'),event.id,'danger') : ''}</div>`}
      <details data-item="${h(event.id)}"><summary>${t('Réponses','Responses')} · ${event.attendance.length}</summary>
        ${groups || muted(t('En attente des premières réponses.', 'Waiting for the first responses.'))}</details>
    </div>
  </article>`;
}

function calendar(ctx) {
  const {view,teams,params={},call,go,live,confirm,me,toast,signal,run} = ctx;
  const team = teams.find(item => item.id === params.teamId) || teams[0];
  const admin = can(team,'calendar');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = () => dayInput(new Date()).slice(0,10);
  let page = 0, ticket = 0, current=[], picked=params.eventId;
  const saving = new Set();
  view.innerHTML = `<div class="so-row sa-header"><h2>${t('Calendrier d’équipe','Team calendar')}</h2>
    ${team ? `<label>${t('Équipe','Team')}<select data-team>${teamOptions(teams,team.id)}</select></label>` : ''}
  </div>
  ${team ? `<div class="so-card so-stack">
    <div class="so-row">
      <label>${t('À partir du','Starting on')}<input type="date" data-from value="${today()}" required></label>
      ${button('today',t('Aujourd’hui','Today'))}
      <span class="so-pill">${h(zone)}</span>
    </div>
    ${muted(t('Heure locale. Si les rappels sont activés, ouvre cet espace dans les 30 minutes avant le début pour recevoir le tien, sauf si tu as décliné.',
      'Local time. If reminders are on, open this space within 30 minutes of the start to get yours, unless you declined.'))}
    ${admin ? `<details class="sa-plan"><summary>${t('Planifier un événement','Schedule an event')}</summary>
      <form class="so-stack">
        <div class="so-grid"><label>${t('Type','Type')}<select name="kind">${choices(events)}</select></label>
          <label>${t('Titre','Title')}<input name="title" maxlength="120" required></label></div>
        <div class="so-grid">
          <label>${t('Début','Start')} · ${h(zone)}<input type="datetime-local" name="starts" required
            value="${dayInput(new Date(Date.now()+3600000))}"></label>
          <label>${t('Durée en minutes','Duration in minutes')}<input type="number" name="minutes" min="1" max="1440" step="1" value="60" required></label>
        </div>
        <label>${t('Détails visibles par ton équipe','Details visible to your team')}<textarea name="details" maxlength="1400" rows="3"></textarea></label>
        <div>${submit(t('Créer l’événement','Create event'))}</div>
      </form></details>` : ''}
  </div><div class="so-stack sa-events">${loading()}</div>` :
    `<div class="so-stack so-card">${muted(t('Rejoins ou crée une équipe pour accéder au calendrier.',
      'Join or create a team to access the calendar.'))}<div>${button('teams',t('Mes équipes','My teams'))}</div></div>`}`;
  const from = view.querySelector('[data-from]');
  const container = view.querySelector('.sa-events');
  async function load() {
    if (!team || !from.value || !from.validity.valid) return;
    const generation = ++ticket;
    const start = new Date(from.value + 'T00:00:00');
    let data;
    try {
      data = await call('calendar.list',{teamId:team.id,from:start.toISOString(),offset:page*50});
    } catch (error) {
      if (!live() || generation !== ticket) return;
      if (locked(error)) { container.replaceChildren(); rendered.delete(container); }
      throw error;
    }
    if (!live() || generation !== ticket) return;
    current = data.events;
    patch(container, (current.map(item => eventMarkup(item,me,admin,picked)).join('') ||
      muted(t('Aucun événement à cette date ou après.', 'No events on or after this date.'))) +
      pager(page,current.length === 50 && page < 40));
  }
  async function filter() {
    page = 0;
    picked = null;
    if (!from.reportValidity()) return;
    container.innerHTML = loading();
    return load();
  }
  view.querySelector('[data-team]')?.addEventListener('change', event => {
    const input = event.target;
    run(async () => {
      const draft = view.querySelector('form');
      if (draft && (draft.elements.title.value || draft.elements.details.value)) {
        const ok = await confirm(t('Changer d’équipe ?', 'Switch teams?'),t('Ton événement en cours sera effacé.',
          'You will lose this draft event.'),t('Changer','Switch'));
        if (!ok) { input.value = team.id; return; }
      }
      if (live()) go('calendar',{teamId:input.value});
    }, input);
  }, {signal});
  from?.addEventListener('change', () => run(filter), {signal});
  return {
    start:load, refresh:load,
    async submit(form, data) {
      const local = new Date(data.starts);
      // Reject local times skipped by a DST transition instead of silently shifting them.
      if (!Number.isFinite(+local) || dayInput(local) !== data.starts || +local < Date.now()-60000) throw new Error('invalid_date');
      if (!data.title.trim()) throw new Error('invalid_input');
      const result = await call('calendar.create',{...data,teamId:team.id,starts:local.toISOString(),minutes:Number(data.minutes)});
      if (!live()) return;
      form.reset();
      form.closest('details').open = false;
      from.value = data.starts.slice(0,10);
      page = 0;
      picked = result.id;
      toast(t('Événement créé.', 'Event created.'));
      await load();
    },
    async click(action,id) {
      if (action === 'teams') return go('teams');
      if (action === 'today') { from.value = today(); return filter(); }
      if (action === 'page') { page = Number(id); return load(); }
      const event = current.find(item => item.id === id);
      if (!event || saving.has(id)) return;
      saving.add(id);
      try {
        if (action === 'cancel') {
          const yes = await confirm(t('Annuler cet événement ?', 'Cancel this event?'),
            event.title + ' · ' + when(event.starts),t('Confirmer','Confirm'));
          if (!yes || !live()) return;
          await call('calendar.cancel',{teamId:team.id,id});
          if (live()) toast(t('Événement annulé.', 'Event cancelled.'));
        } else if (Object.hasOwn(answers,action)) {
          await call('calendar.respond',{teamId:team.id,id,response:action});
          if (live()) toast(t('Réponse enregistrée.', 'Attendance updated.'));
        }
        if (live()) await load();
      } finally { saving.delete(id); }
    },
  };
}

const notices = {
  friend_request: ['Demande d’ami','Friend request'], friend_accepted: ['Demande acceptée','Friend request accepted'],
  friend_challenge: ['Nouveau défi','New challenge'], friend_challenge_accepted: ['Défi accepté','Challenge accepted'],
  challenge_completed: ['Défi terminé','Challenge completed'],
  team_invite: ['Invitation dans une équipe','Team invitation'], team_application: ['Nouvelle candidature','New application'],
  team_member: ['Nouveau membre','New team member'], team_removed: ['Retrait de l’équipe','Removed from team'],
  team_role: ['Changement de rôle','Role changed'], team_archived: ['Équipe archivée','Team archived'],
  team_lineup: ['Composition d’équipe modifiée','Team lineup updated'],
  team_decision: ['Réponse à une candidature','Application decision'], team_transfer: ['Transfert de propriété','Team ownership transferred'],
  routine_assigned: ['Routine attribuée','Routine assigned'], routine_completed: ['Routine terminée','Routine completed'],
  goal_assigned: ['Nouvel objectif','New goal'], goal_achieved: ['Objectif atteint','Goal achieved'],
  goal_overdue: ['Objectif en retard','Goal overdue'], coach_note: ['Commentaire du coach','Coach feedback'],
  report_shared: ['Rapport partagé','Report shared'], personal_record: ['Record personnel','Personal best'],
  event: ['Nouvel événement','New event'], reminder: ['Événement dans moins de 30 min','Event in the next 30 min'],
  event_cancelled: ['Événement annulé','Event cancelled'], announcement: ['Annonce d’équipe','Team announcement'],
  message: ['Nouveau message','New message'],
};

function destination(notice, me, team) {
  const {kind, team_id:teamId, data} = notice;
  if (kind === 'message' || kind === 'announcement') {
    return ['messages',{scope:data.scope,peer:data.peer,teamId}];
  }
  if (['event','reminder','event_cancelled'].includes(kind)) return ['calendar',{teamId,eventId:data.id}];
  if (kind.startsWith('team_')) return ['teams',team ? {teamId} : {}];
  if (kind.includes('challenge')) return ['friends',{tab:'challenges'}];
  if (kind === 'friend_request') return ['friends',{tab:'incoming'}];
  if (kind === 'friend_accepted') return ['friends',{tab:'friends'}];
  if (data.player && data.player !== me.id && can(team,'stats')) {
    return ['coach',{teamId,id:data.player,ids:[data.player]}];
  }
  return ['assignments',{teamId}];
}

function noticeMarkup(notice,team) {
  const {id,kind,created_at,read_at,name,data} = notice;
  const details = [name,team?.name || data.name,label(channels,data.scope)].filter(Boolean);
  if (kind === 'team_decision') details.push(data.decision === 'accept' ?
    t('Candidature acceptée','Application accepted') : t('Candidature refusée','Application declined'));
  return `<article class="sa-notice${read_at ? '' : ' sa-unread'}">
    <div><h3>${label(notices,kind) || t('Activité','Activity')}</h3>
      <div class="so-row so-muted">${details.length ? `<span>${h(details.join(' · '))}</span>` : ''}${time(created_at)}</div>
    </div>
    <div class="so-row">
      ${read_at ? '' : button('read',t('Marquer comme lu','Mark as read'),id)}
      ${button('open',t('Ouvrir','Open'),id)}
    </div>
  </article>`;
}

function inbox(ctx) {
  const {view, call, live, go, me, teams, toast, signal} = ctx;
  const teamFor = notice => teams.find(team => team.id === notice.team_id);
  let page=0, ticket=0, items=[];
  const dirty = new Set();
  view.innerHTML = `<div class="so-row sa-header">
    <h2>Notifications</h2>${button('all',t('Tout marquer comme lu','Mark all as read'))}
  </div>
  <details class="so-card sa-settings"><summary>${t('Gérer mes notifications','Notification settings')}</summary>
    <form class="so-stack" hidden>
      ${muted(t('Choisis les alertes à recevoir sur le site et dans le logiciel. Ton historique reste disponible.',
        'Choose alerts for the website and the app. Your existing history stays available.'))}
      <div class="sa-preferences">${Object.entries(notices).map(([key,text]) =>
        `<label><input type="checkbox" name="${key}">${t(...text)}</label>`).join('')}</div>
      <div>${submit(t('Enregistrer mes choix','Save preferences'))}</div>
    </form>
  </details>
  <div class="so-card sa-notices">${loading()}</div>`;
  const panel = view.querySelector('.sa-notices');
  const settings = view.querySelector('form');
  settings.addEventListener('change', event => dirty.add(event.target.name), {signal});

  async function load(action='inbox.list',payload={}) {
    const request = ++ticket;
    const result = await call(action,{...payload,offset:page*50});
    if (!live() || request !== ticket) return;
    if (result.replayed) return load();
    items = result.items;
    settings.hidden = false;
    for (const key of Object.keys(notices)) {
      if (!dirty.has(key)) settings.elements[key].checked = result.preferences[key] !== false;
    }
    patch(panel, (items.map(item => noticeMarkup(item,teamFor(item))).join('') ||
      muted(t('Aucune notification pour le moment.', 'No notifications yet.'))) + pager(page,items.length === 50 && page < 100));
  }
  return {
    start: () => load(), refresh: () => load(),
    async submit() {
      const preferences = Object.fromEntries([...dirty].map(key => [key, settings.elements[key].checked]));
      await load('inbox.settings',{preferences});
      if (!live()) return;
      for (const [key,value] of Object.entries(preferences)) {
        if (settings.elements[key].checked === value) dirty.delete(key);
      }
      toast(t('Préférences enregistrées.', 'Preferences saved.'));
    },
    async click(action,id) {
      if (action === 'page') { page = Number(id); return load(); }
      const item = items.find(row => row.id === id);
      if (!item && action !== 'all') return;
      if (action === 'all' || !item.read_at) {
        await load('inbox.read', action === 'all' ? {all:true} : {id});
        if (!live()) return;
        await ctx.updateCounts?.();
      }
      if (!live()) return;
      if (action === 'open') go(...destination(item,me,teamFor(item)));
      if (action === 'all') toast(t('Toutes les notifications sont lues.', 'All notifications marked as read.'));
    },
  };
}
