import {escapeHTML as h, t, roleLabel} from './social-ui.mjs';
import {lineupSlots, positionName, positionIcon, teamColor} from './social-team-kit.mjs';
import {previousRange, rangeFor, shiftDay, summarize} from './social-analysis.mjs';

const locale = () => t('fr-FR','en-GB');
const number = n => Number.isFinite(n) ? n.toLocaleString(locale(),{maximumFractionDigits:2}) : '—';
const shortDay = day => new Date(day+'T12:00Z').toLocaleDateString(locale(),{timeZone:'UTC',day:'numeric',month:'short'});
const iso = date => date.toISOString().slice(0,10);
const localDay = date => iso(new Date(+date - date.getTimezoneOffset()*60000));
const muted = message => `<p class="so-muted">${h(message)}</p>`;
const option = (value,label,selected=false) => `<option value="${h(value)}"${selected?' selected':''}>${h(label)}</option>`;
const icon = path => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const icons = {
  calendar:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M8 15h2 M14 15h2',
  chat:'M3 4h18v14h-9l-5 4v-4H3z M7 9h10 M7 13h6',
  chart:'M3 3v18h18 M6 16l5-6 4 3 6-8 M16 5h5v5',
  goal:'M19 11a8 8 0 1 1-6-6 M15 12a4 4 0 1 1-4-4 M11 13l7-7 M16 8V5l4-3v3h3l-3 3Z',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  arrow:'M4 12h16 M14 6l6 6-6 6',
  pencil:'M4 16 16 4a3 3 0 0 1 4 4L8 20l-5 1Z M14 6l4 4',
  plus:'M12 5v14 M5 12h14',
};
const states = {
  online:['En ligne','Online'], training:['En entraînement','Training'], dnd:['Ne pas déranger','Do not disturb'],
  offline:['Hors ligne','Offline'], invisible:['Invisible','Invisible'],
};
const position = key => key==='coach' ? 'Coach 1' : key==='sub' ? roleLabel('substitute') : positionName(key);
const status = member => Object.hasOwn(states,member.presence) ? t(...states[member.presence]) : '';
const online = member => ['online','training','dnd'].includes(member.presence);
const dot = member => status(member) ? `<span class="std-dot std-${member.presence}" aria-label="${status(member)}" title="${status(member)}" role="img"></span>` : '';

function portrait(member) {
  if (!member) return `<span class="std-portrait std-vacant">${icon(icons.plus)}</span>`;
  const src=member.avatar;
  const valid=typeof src==='string' && src.length<=100000 && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(src);
  const initials=Array.from(member.name||'?').slice(0,2).join('').toLocaleUpperCase(locale());
  return `<span class="std-portrait">${valid ? `<img alt="" src="${h(src)}">` : `<b aria-hidden="true">${h(initials)}</b>`}${dot(member)}</span>`;
}

function picker(info, key, member) {
  const members=new Map(info.members.map(m=>[m.id,m]));
  if (member) members.set(member.id,member);
  const slots=new Map(lineupSlots.filter(slot=>info.lineup?.[slot]).map(slot=>[info.lineup[slot].id,slot]));
  return `<dialog class="std-picker" aria-label="${h(position(key))}">
    <form data-team-submit="lineup" data-position="${key}" class="so-stack">
      <h3>${positionIcon(key)}${h(position(key))}</h3>
      <label>${t('Membre de l’équipe','Team member')}
        <select name="target" autofocus ${member?'':'required'}>
          ${option('',member?t('Libérer ce poste','Clear this slot'):t('Choisir un membre','Choose a member'))}
          ${[...members.values()].map(m=>option(m.id, [m.name,slots.has(m.id)?position(slots.get(m.id)):roleLabel(m.role),m.publicId].filter(Boolean).join(' · '),member?.id===m.id)).join('')}
        </select>
      </label>
      ${info.members.length < info.team.size ? muted(t('La liste suit la page affichée dans l’effectif.','The list follows the current roster page.')):''}
      ${muted(t('Le membre quitte son ancien poste. La personne remplacée reste dans l’équipe. Les permissions ne changent pas.',
        'The member leaves their previous slot. Anyone replaced stays on the team. Permissions stay the same.'))}
      ${key.startsWith('coach') ? muted(t('Pour donner accès au coaching, le propriétaire peut attribuer le rôle de coach principal ou assistant dans l’effectif.',
        'For coaching access, the owner can assign the head or assistant coach role in the roster.')):''}
      <div class="so-row"><button type="submit" class="so-btn primary" disabled>${t('Enregistrer','Save')}</button>
        <button type="button" class="so-btn" data-std-close>${t('Annuler','Cancel')}</button></div>
    </form>
  </dialog>`;
}

function slot(info,me,key,index,rights) {
  const member=info.lineup?.[key], label=h(position(key));
  const manage=rights.includes('members'), invite=!member && rights.includes('invite');
  const edit=member?t('Modifier','Edit'):t('Attribuer','Assign');
  const rank=member?.rank ? [member.rank,member.division].filter(Boolean).join(' ') : '';
  const detail=member && (rank || (['player','substitute'].includes(member.role)
    ? status(member) || t('Membre','Member') : roleLabel(member.role)));
  return `<article data-std-slot="${key}" class="std-slot${member?'':' std-open'}">
    <div class="std-position">${positionIcon(key)}<span>${label}</span>
      ${index<5?`<small aria-hidden="true">0${index+1}</small>`:''}</div>
    ${portrait(member)}
    <div class="std-identity">
      <strong dir="auto">${member?h(member.name):t('Poste libre','Open slot')}</strong>
      ${member?`<small>${h(detail)}${member.id===me.id?' · '+t('Moi','Me'):''}</small>`:''}
    </div>
    ${manage||invite?`<div class="std-controls">
      ${manage?`<button type="button" class="so-btn" data-std-pick aria-haspopup="dialog" aria-label="${edit} · ${label}">${member?icon(icons.pencil):''}${edit}</button>`:''}
      ${invite?`<button type="button" class="so-btn" data-team-do="slot-invite" data-value="${key}"
        aria-label="${t('Inviter','Invite')} · ${label}">${t('Inviter','Invite')}</button>`:''}
    </div>`:''}
    ${manage?picker(info,key,member):''}
  </article>`;
}

function presence(info) {
  const people=info.members.filter(status).sort((a,b)=>Number(online(b))-Number(online(a)));
  if (!people.length) return muted(t('Aucun statut partagé sur cette page.','No shared status on this page.'));
  return `<details class="std-presence">
    <summary>${t('Présences','Availability')} · ${people.filter(online).length} ${t('en ligne','online')}${info.members.length<info.team.size?t(' sur cette page',' on this page'):''}</summary>
    <div>${people.map(m=>`<span>${dot(m)}<b dir="auto">${h(m.name)}</b><small>${status(m)}</small></span>`).join('')}</div>
  </details>`;
}

function staffArea(rights) {
  const actions=[
    ['stats',t('Statistiques','Statistics')],['routines',t('Routines et objectifs','Routines and goals')],
    ['reports',t('Évaluations et rapports','Reviews and reports')],
  ].filter(([key])=>rights.includes(key)).map(([,label])=>label);
  const staff=rights.includes('staff');
  if (!actions.length && !staff) return '';
  return `<section class="so-row std-coaching">
    <div><h3>${icon(icons.lock)}${actions.length ? t('Espace coach','Coaching center') : t('Espace staff','Staff area')}</h3>
      ${actions.length?`<small>${actions.join(' · ')}</small>`:''}</div>
    ${staff?`<button type="button" class="so-btn" data-std-staff>${t('Salon du staff','Staff chat')}</button>`:''}
    ${actions.length?`<button type="button" class="so-btn primary" data-team-do="coach">${t('Ouvrir le coaching','Open coaching')}${icon(icons.arrow)}</button>`:''}
  </section>`;
}

function loading() {
  return `<div role="status" class="std-loading">${t('Chargement…','Loading…')}</div>`;
}

export function lineup(info, me) {
  const rights=info.roles[info.role];
  const cards=lineupSlots.map((key,i)=>slot(info,me,key,i,rights));
  const starters=lineupSlots.slice(0,5).filter(key=>info.lineup?.[key]).length;
  return `<section class="std-lineup">
      <div class="so-row std-head">
        <h3>${t('Composition','Lineup')}<small>${starters}/5 ${t('titulaires','starters')}</small></h3>
        <button type="button" class="so-btn" data-team-do="messages">${icon(icons.chat)}${t('Discussion d’équipe','Team chat')}</button>
        <button type="button" class="so-btn" data-team-do="calendar">${icon(icons.calendar)}${t('Calendrier','Calendar')}</button>
      </div>
      <div class="std-starters">${cards.slice(0,5).join('')}</div>
      <div class="std-bench">${cards.slice(5).join('')}</div>
      ${presence(info)}
    </section>`;
}

export function dashboard(info, me) {
  const rights=info.roles[info.role];
  return `<div class="std-board so-stack" style="--std-color:${teamColor(info.team.settings?.color)}">
    ${lineup(info,me)}
    ${staffArea(rights)}
    <div class="std-week">
      <section class="so-card"><h3>${icon(icons.calendar)}${t('Prochains événements','Upcoming events')}</h3>
        <div data-std-agenda>${loading()}</div></section>
      <section class="so-card"><div class="so-row std-head"><h3>${icon(icons.goal)}${t('Objectifs de la semaine','Weekly goals')}</h3>
        <button type="button" class="so-btn" data-std-programs>${t('Mes programmes','My programs')}${icon(icons.arrow)}</button></div>
        <div data-std-goals>${loading()}</div></section>
    </div>
    ${rights.includes('stats') ? `<section class="so-card std-analysis" data-std-analysis>${loading()}</section>` : ''}
  </div>`;
}

function agenda(events, now) {
  const start=localDay(now);
  const dates=new Set(events.map(e=>localDay(new Date(e.starts))));
  const days=Array.from({length:7},(_,i)=>{
    const day=shiftDay(start,i);
    const date=new Date(day+'T12:00Z');
    const name=date.toLocaleDateString(locale(),{weekday:'short',timeZone:'UTC'});
    return `<span ${i===0?'aria-current="date"':''} class="${dates.has(day)?'std-meet':''}">${h(name)}<b>${date.getUTCDate()}</b></span>`;
  });
  const upcoming=events.slice(0,2).map(event=>{
    const yes=event.attendance.filter(p=>p.response==='yes').length;
    const when=new Date(event.starts).toLocaleString(locale(),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    return `<button class="so-btn std-event" type="button" data-std-event="${h(event.id)}">
      <span><b dir="auto">${h(event.title)}</b><small>${h(when)} · ${yes} ${t(yes===1?'présent':'présents','going')}</small></span>${icon(icons.arrow)}</button>`;
  }).join('');
  return `<div class="std-days" aria-hidden="true">${days.join('')}</div>${upcoming || muted(t('Aucun événement prévu. Ouvre le calendrier pour consulter les dates passées.',
    'No events scheduled. Open the calendar to review past dates.'))}`;
}

export function weeklyGoals(players, today) {
  const from=shiftDay(today,-((new Date(today).getUTCDay()+6)%7)), to=shiftDay(from,6);
  const byGoal=new Map();
  for (const player of players) {
    if (player.history===null) continue;
    for (const goal of player.assignments||[]) {
      if (goal.kind!=='goal' || goal.starts>to || goal.ends<from) continue;
      const item=byGoal.get(goal.id) || {name:goal.name,ends:goal.ends,people:[],completed:0,total:0};
      item.people.push(player.name);
      if (['achieved','exceeded'].includes(goal.progress.status)) item.completed++;
      item.total+=goal.progress.percent;
      byGoal.set(goal.id,item);
    }
  }
  return {from,to,goals:[...byGoal.values()].sort((a,b)=>a.ends.localeCompare(b.ends))};
}

function goalsMarkup(players, today, shared) {
  const {from,to,goals}=weeklyGoals(players,today);
  const scope=shared?t('Objectifs partagés','Shared goals'):t('Mes objectifs','My goals');
  const rows=goals.map(goal=>{
    const n=goal.people.length;
    const who=n===1 ? h(goal.people[0]) : `${goal.completed}/${n} ${t('ont atteint la cible','reached the target')}`;
    const percent=goal.total/n;
    return `<label class="std-goal">
      <span><b dir="auto">${h(goal.name)}</b> <strong>${n>1?t('Moy. ','Avg '):''}${number(percent)} %</strong></span>
      <progress max="100" value="${percent}"></progress>
      <small>${who} · ${t('Échéance','Due')} ${shortDay(goal.ends)}</small>
    </label>`;
  });
  return `<small>${scope} · ${shortDay(from)} – ${shortDay(to)} UTC</small>
    ${rows.length?rows.slice(0,2).join(''):muted(shared ? t('Aucun objectif partagé pour cette semaine.','No goals shared this week.') :
      t('Aucun objectif pour toi cette semaine. Retrouve tes routines dans Mes programmes.','No goals for you this week. Find routines under My programs.'))}
    ${rows.length>2 ? `<details><summary>${t('Autres objectifs','Other goals')} · ${rows.length-2}</summary>${rows.slice(2).join('')}</details>`:''}`;
}

// Keep trainer, duration, protocol and difficulty in the key. Each measured
// attempt contributes once, including a score of zero. Missing days stay blank.
export function progression(players, playerId, period, today) {
  const range=rangeFor(period,today);
  const shared=players.filter(p=>Array.isArray(p.history) && (!playerId || p.id===playerId));
  const history=shared.flatMap(p=>p.history.map(r=>({...r,player:p.name})));
  const current=summarize(history,range);
  const previous=summarize(history,previousRange(range));
  const previousByKey=new Map(previous.scenarios.map(s=>[s.key,s]));
  const series=[{
    label:t('Temps cumulé · Tous les exercices','Total time · All exercises'),unit:' min',
    value:current.seconds/60, prior:previous.days?previous.seconds/60:null, count:current.rows.length,
    daily:current.byDay.map(day=>({date:day.date,value:day.seconds/60,count:day.sessions})),
  }];
  for (const s of current.scenarios) {
    const prior=previousByKey.get(s.key);
    const title=[s.software,s.exercise.trim(),s.durationSeconds+' s',
      s.difficulty!=null?t('Niv. ','Lvl ')+s.difficulty:null,s.protocol].filter(v=>v!=null).join(' · ');
    for (const item of [s,s.alternate]) {
      if (!item?.count) continue;
      const accuracy=item.metric==='accuracy';
      const last=[prior,prior?.alternate].find(a=>a?.metric===item.metric);
      series.push({
        label:(accuracy?t('Précision','Accuracy'):'Score')+' · '+title,unit:accuracy?' %':'',
        key:s.key,value:item.average,prior:last?.average,count:item.count,record:item.record,daily:item.daily,
      });
    }
  }
  return {range, series, rows:current.rows};
}

function chart(series, range, period) {
  const {daily,unit,key,value,count,prior,record}=series;
  const change=Number.isFinite(prior)?value-prior:null;
  const delta=change===null ? '—' :
    (change>=0.005?'+':'')+number(Math.abs(change)<0.005?0:change)+(unit===' %'?' pts':unit);
  const stats=[
    [key?t('Moyenne','Average'):t('Entraînement','Training time'),number(value)+unit],
    [t('Résultats','Results'),number(count)],
    key ? [t('Record','Best'),number(record)+unit] : [t('Jours actifs','Active days'),daily.length+' / '+period],
    [t('Écart sur ','Change over ')+period+t(' j',' days'),delta],
  ];
  const byDay=new Map(daily.map(d=>[d.date,d]));
  const low=Math.min(...daily.map(day=>day.value),0);
  const max=Math.max(...daily.map(day=>day.value),0) || (low<0?0:1);
  const scale=v=>100*(max-v)/(max-low);
  const bars=Array.from({length:period},(_,i)=>{
    const date=shiftDay(range.from,i);
    const day=byDay.get(date);
    const title=shortDay(date)+' · '+(day ? number(day.value)+unit+' · N = '+day.count : t('Aucune mesure','No measurement'));
    const y=day ? scale(day.value) : 0;
    return `<span data-std-value="${h(title)}">${day?`<i style="top:${Math.min(y,scale(0))}%;height:${Math.abs(y-scale(0))}%"></i>`:''}</span>`;
  }).join('');
  const method=key ? t('Moyenne des essais par jour UTC. Écart de moyenne avec la période précédente.',
    'Daily average across attempts in UTC. Change in average from the previous period.') :
    t('Durée cumulée par jour UTC. Écart de durée avec la période précédente.',
      'Total duration per UTC day. Change in total time from the previous period.');
  return `<div class="std-kpis">${stats.map(([name,v])=>`<div><small>${name}</small><strong>${v}</strong></div>`).join('')}</div>
    <div class="std-caption"><small>${key?t('Moyenne par jour','Daily average'):t('Minutes par jour','Minutes per day')}</small><output aria-live="off"></output></div>
    <div class="std-plot">
      <small><span>${number(max)}</span><span>${number(low)}</span></small>
      <div class="std-bars">${bars}
        <input type="range" min="0" max="${period-1}" value="${(Date.parse(daily.at(-1).date)-Date.parse(range.from))/86400000}"
          aria-label="${t('Résultats par jour','Daily results')}">
      </div>
    </div>
    <div class="std-caption"><small>${shortDay(range.from)}</small><small>${shortDay(range.to)}</small></div>
    <small>${method}</small>`;
}

function inspect(slider, index) {
  if (index===slider.valueAsNumber && slider.dataset.index===String(index)) return;
  const area=slider.parentElement;
  const item=area.children[index];
  area.querySelector('.std-current')?.classList.remove('std-current');
  item.classList.add('std-current');
  slider.value=index;
  slider.dataset.index=index;
  slider.setAttribute('aria-valuetext',item.dataset.stdValue);
  slider.closest('[data-std-chart]').querySelector('output').textContent=item.dataset.stdValue;
}

function historyList(rows) {
  return `<details class="std-results"><summary>${t('Derniers résultats · Tous les exercices','Recent results · All exercises')}</summary>
    ${rows.slice(-8).reverse().map(row=>`<div>
      <span><b dir="auto">${h(row.player)}</b><small>${shortDay(row.date)}</small></span>
      <span>${h([row.software,row.exercise].filter(Boolean).join(' · '))}<small>${number(row.durationSeconds)} s</small></span>
      <span>Score ${number(row.score)}
        <small>${t('Précision','Accuracy')} ${Number.isFinite(row.accuracy)&&row.accuracy>=0&&row.accuracy<=100?number(row.accuracy)+' %':'—'}</small>
      </span>
    </div>`).join('')}
  </details>`;
}

function showStats(area, players, today) {
  const sharing=players.length===1 ? t('1 profil avec historique partagé','1 profile sharing history') :
    players.length+' '+t('profils avec historique partagé','profiles sharing history');
  area.innerHTML=`<div class="so-row std-head">
    <h3>${icon(icons.chart)}${t('Progression','Progress')}</h3>
    <select aria-label="${t('Joueur','Player')}" data-std-player>
      ${option('',t('Équipe','Team'))}${players.map(p=>option(p.id,p.name)).join('')}
    </select>
    <div class="std-period" role="group" aria-label="${t('Période','Period')}">
      ${[7,30,90].map(n=>`<button type="button" class="so-btn" data-std-period="${n}">${n}${t(' j',' d')}</button>`).join('')}
    </div>
  </div>
  <small>${sharing} · ${t('1 000 derniers résultats disponibles par personne au maximum.',
    'Up to the last 1,000 available results per person.')}</small>
  <div class="so-stack" data-std-series></div>`;
  const content=area.querySelector('[data-std-series]');
  const player=area.querySelector('[data-std-player]');
  let period=30, measure, selection;
  function drawChart() {
    selection=measure.series[content.querySelector('[data-std-drill]').selectedIndex];
    const plot=content.querySelector('[data-std-chart]');
    plot.innerHTML=chart(selection,measure.range,period);
    const slider=plot.querySelector('input');
    inspect(slider,slider.valueAsNumber);
  }
  function draw() {
    for (const b of area.querySelectorAll('[data-std-period]'))
      b.setAttribute('aria-pressed',String(Number(b.dataset.stdPeriod)===period));
    measure=progression(players,player.value,period,today);
    if (!measure.rows.length) {
      content.innerHTML=muted(t('Aucun résultat partagé sur cette période. Essaie une autre période ou vérifie la synchronisation des séances.',
        'No shared results during this period. Try a different period or check session sync.'));
      return;
    }
    content.innerHTML=`<select aria-label="${t('Mesure et exercice','Metric and exercise')}" data-std-drill>
        ${measure.series.map((s,i)=>option(i,s.label,s.key===selection?.key&&s.unit===selection?.unit)).join('')}
      </select>
      <div data-std-chart></div>${historyList(measure.rows)}`;
    drawChart();
  }
  draw();
  return event=>{
    const target=event.target;
    if (event.type==='change' && target===player) draw();
    if (event.type==='change' && target.matches('[data-std-drill]')) drawChart();
    if (event.type==='click' && target.matches('[data-std-period]')) {
      period=Number(target.dataset.stdPeriod);
      draw();
    }
    if (!target.matches('input[type="range"]')) return;
    if (event.type==='input') inspect(target,target.valueAsNumber);
    if (event.type==='pointermove' && event.pointerType==='mouse' && !event.buttons)
      inspect(target,Math.min(period-1,Math.max(0,Math.floor(event.offsetX/target.clientWidth*period))));
  };
}

// A null history means the viewer cannot read that profile's training data.
// Do not turn it into zero activity or include it in any shared denominator.
async function sharedProfiles(call, team, live) {
  const byId=new Map();
  for (let offset=0;live();offset+=10) {
    const {players,more}=await call('coach.roster',{teamId:team.id,offset});
    for (const p of players) if (Array.isArray(p.history)) byId.set(p.id,p);
    if (!more || !players.length || offset+10>=team.size) break;
  }
  return [...byId.values()];
}

export function bindDashboard(root, info, ctx, signal) {
  const board=root.querySelector('.std-board');
  const live=()=>!signal.aborted && root.contains(board);
  if (!board || !live()) return;
  const teamId=info.team.id;
  const shared=info.roles[info.role].includes('stats');
  const calendar=board.querySelector('[data-std-agenda]');
  const goals=board.querySelector('[data-std-goals]');
  const analysis=board.querySelector('[data-std-analysis]');
  let statsEvent;
  const failure=area=>`<div class="so-row">${muted(t('Données indisponibles.','Data unavailable.'))}
    <button type="button" class="so-btn" data-std-retry="${area}">${t('Réessayer','Retry')}</button></div>`;
  async function loadCalendar() {
    calendar.innerHTML=loading();
    try {
      const now=new Date();
      const {events}=await ctx.call('calendar.list',{teamId,from:now.toISOString(),offset:0});
      if (live()) calendar.innerHTML=agenda(events,now);
    } catch {
      if (live()) calendar.innerHTML=failure('agenda');
    }
  }
  async function loadStats() {
    statsEvent=null;
    goals.innerHTML=loading();
    if (analysis) analysis.innerHTML=loading();
    try {
      const players=shared ? await sharedProfiles(ctx.call,info.team,live)
        : [{name:ctx.me.name,assignments:(await ctx.call('coach.list',{teamId})).assignments}];
      if (!live()) return;
      const today=iso(new Date());
      goals.innerHTML=goalsMarkup(players,today,shared);
      if (analysis) statsEvent=showStats(analysis,players,today);
    } catch {
      if (!live()) return;
      goals.innerHTML=failure('stats');
      if (analysis) analysis.innerHTML=muted(t('Progression indisponible. Réessaie depuis les objectifs.',
        'Progress is unavailable. Retry from weekly goals.'));
    }
  }
  function handle(event) {
    const node=event.target;
    if (analysis?.contains(node)) {
      // Changing chart filters doesn't edit the team or create a draft.
      if (event.type==='input') event.stopPropagation();
      return statsEvent?.(event);
    }
    if (event.type==='change' && node.matches('.std-picker select')) {
      node.form.querySelector('[type=submit]').disabled=node.value===(info.lineup?.[node.form.dataset.position]?.id||'');
    }
    if (event.type==='submit' && node.matches('[data-team-submit="lineup"]')) node.closest('dialog').close();
    if (event.type!=='click') return;
    const button=node.closest('button');
    if (!button) return;
    const data=button.dataset;
    if ('stdPick' in data) {
      const picker=button.closest('.std-slot').querySelector('dialog');
      picker.querySelector('form').reset();
      picker.querySelector('[type=submit]').disabled=true;
      picker.showModal();
    }
    if ('stdClose' in data) button.closest('dialog').close();
    if ('stdPrograms' in data) return ctx.go('assignments',{teamId});
    if ('stdStaff' in data) return ctx.go('messages',{teamId,scope:'staff'});
    if (data.stdEvent) return ctx.go('calendar',{teamId,eventId:data.stdEvent});
    if (data.stdRetry==='agenda') return loadCalendar();
    if (data.stdRetry==='stats') return loadStats();
  }
  for (const type of ['click','submit','change','input','pointermove']) board.addEventListener(type,handle,{signal});
  signal.addEventListener('abort',()=>board.querySelector('dialog[open]')?.close(),{once:true});
  return Promise.all([loadCalendar(),loadStats()]);
}
