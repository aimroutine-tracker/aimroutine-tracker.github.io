import {escapeHTML as h, t, roleLabel} from './social-ui.mjs';
import {summarize, previousRange, rangeFor, shiftDay, scenarioKey, trainingDays} from './social-analysis.mjs';

const tools = ['Aim Lab', "Kovaak's", 'Oblivity', 'Valorant'];
const today = () => new Date().toISOString().slice(0,10);
const number = value => Number.isFinite(value) ? value.toLocaleString(t('fr-FR','en-GB'),{maximumFractionDigits:2}) : '—';
const date = value => new Date(value+'T12:00Z').toLocaleDateString(t('fr-FR','en-GB'), {dateStyle:'medium',timeZone:'UTC'});
const minutes = seconds => number(seconds/60)+' min';
const option = (value,label,selected=false) => `<option value="${h(value)}"${selected?' selected':''}>${h(label)}</option>`;
const button = (action,text,kind='') => `<button type="button" class="so-btn ${kind}" data-coach="${h(action)}">${h(text)}</button>`;
const muted = text => `<p class="so-muted">${text}</p>`;
const card = (title,content) => `<section class="so-card so-stack"><h3>${title}</h3>${content}</section>`;
const interval = (from,to) => [date(from),date(to)].join(' – ');
const empty = () => muted(t('Aucun résultat partagé sur cette période.','No shared results for this period.'));
const who = member => h(member.name) + (member.role ? ' · '+h(roleLabel(member.role)) : '');
const source = value => ({
  automatic:t('Automatique','Automatic'), declared:t('Déclaré','Self-reported'),
  verified:t('Vérifié','Verified'),
}[value] || t('Source inconnue','Unknown source'));
const goals = () => ({
  minutes:t('Minutes d’entraînement','Training minutes'), sessions:t('Exercices enregistrés','Recorded exercises'),
  days:t('Jours actifs','Active days'), streak:t('Jours consécutifs','Consecutive days'),
  score:t('Score cible','Target score'), accuracy:t('Précision cible (%)','Target accuracy (%)'),
});
const status = key => ({
  assigned:t('À commencer','Not started'), active:t('En cours','In progress'),
  achieved:t('Atteint','Achieved'), exceeded:t('Dépassé','Exceeded'),
  overdue:t('Dernier jour','Due today'), missed:t('Non atteint','Missed'),
}[key] ?? '—');
const audience = key => ({
  private:t('Auteur et joueur','Author and player'), staff:t('Staff autorisé','Authorized staff'),
  team:t('Membres autorisés et joueur','Authorized members and player'),
}[key] ?? '—');
const input = (name,label,params) => `<label>${label}<input name="${name}" ${params}></label>`;
const select = (name,label,options,extra='') => `<label>${label}<select name="${name}" ${extra}>${options}</select></label>`;
const textArea = (name,label,limit,value='',required=false) =>
  `<label>${label}<textarea name="${name}" rows="3" maxlength="${limit}" ${required?'required':''}>${h(value)}</textarea></label>`;
const table = (labels,rows) => `<div class="so-coach-scroll" tabindex="0"><table><thead><tr>${labels.map(name=>`<th scope="col">${name}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const counter = value => `<strong data-coach-value="${value}">${number(value)}</strong>`;
function animate(target) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const counters = [...target.querySelectorAll('[data-coach-value]')];
  const bars = [...target.querySelectorAll('progress[data-amount]')];
  for (const bar of bars) bar.value=0;
  if (!counters.length && !bars.length) return;
  const start = performance.now();
  function frame(now) {
    if (!target.isConnected) return;
    const fraction = Math.min(1,(now-start)/400);
    for (const el of counters) el.textContent = number(Math.round(Number(el.dataset.coachValue)*fraction*10)/10);
    for (const bar of bars) bar.value = Number(bar.dataset.amount)*fraction;
    if (fraction<1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function resultsTable(rows) {
  if (!rows.length) return empty();
  return table(['Date',t('Exercice','Exercise'),t('Durée','Time'),'Score',t('Précision','Accuracy'),t('Collecte','Source')],
    rows.map(row=>[date(row.date), h(row.software)+' · '+h(row.exercise),minutes(row.durationSeconds),
      number(row.score),Number.isFinite(row.accuracy)?number(row.accuracy)+' %':'—',source(row.provenance)]));
}

function assignments(items,{launch=false,now=today()}={}) {
  if (!items.length) return muted(t('Aucun programme attribué.','No assigned programs.'));
  return items.map(({id,name,team,starts,ends,plan,progress,kind})=>{
    const goal=kind==='goal';
    const title = goal ? goals()[plan.metric] : t('Répétitions validées','Completed repetitions');
    const label = goal ? status(progress.status) : progress.status==='achieved' ? t('Terminée','Completed') : status(progress.status);
    const description = goal
      ? (plan.exercise ? `<p>${h(plan.software)} · ${h(plan.exercise)} · ${plan.seconds} s</p>` : '')
      : `<p>${h(plan.description||'')}</p><p>${plan.frequency} × ${t('par semaine','per week')} · ${t('Difficulté','Difficulty')} ${plan.difficulty}/6</p>
        <ol>${plan.steps.map(s=>`<li>${h(s.software)} · ${h(s.exercise)} · ${s.repetitions} × ${s.seconds} s · ${t('Repos','Rest')} ${s.restSeconds} s${Number.isFinite(s.targetScore)?' · '+t('Cible','Target')+' '+number(s.targetScore):''}</li>`).join('')}</ol>`;
    return `<article class="so-card so-stack">
      <div class="so-row"><strong>${h(name)}</strong><span class="so-pill">${label}</span></div>
      ${muted(h(team)+' · '+interval(starts,ends))}
      <label>${title} · ${number(progress.value)} / ${number(progress.target)} · ${number(progress.percent)} %
        <progress max="100" value="${progress.percent}" data-amount="${progress.percent}"></progress>
      </label>
      ${description}
      ${plan.instructions?`<p class="so-coach-copy">${h(plan.instructions)}</p>`:''}
      ${launch && !goal && now>=starts && now<=ends ? button('launch:'+id,t('Lancer la routine','Launch routine'),'primary'):''}
      <details><summary>${t('Historique des mesures','Measurement history')} · ${minutes(progress.seconds)}</summary>
        ${resultsTable(progress.results)}
        ${muted(t('Les 30 derniers résultats correspondants sont affichés.','Showing the latest 30 matching results.'))}
      </details>
    </article>`;
  }).join('');
}

function feedbackList(items,editable=false) {
  if (!items.length) return muted(t('Aucune note ou évaluation disponible.','No notes or evaluations available.'));
  const revised = new Set(items.map(item=>item.previous));
  return items.map(item=>{
    const rating = Number.isFinite(item.rating) ? `<span class="so-pill">${item.rating}/${item.scale}</span>` : '';
    const subtitle = [h(item.team),h(item.author_name),date(item.created_at.slice(0,10)),audience(item.audience)];
    if (item.kind==='report') subtitle.push(interval(item.period_start,item.period_end));
    if (revised.has(item.id)) subtitle.push(t('Ancienne version','Previous version'));
    return `<details class="so-card"><summary>${h(item.player_name)} · ${h(item.topic)} ${rating}</summary>
      ${muted(subtitle.join(' · '))}<p class="so-coach-copy">${h(item.comment)}</p>
      ${/^https:\/\/[^\s<>]+$/.test(item.vod)?`<p><a href="${h(item.vod)}" target="_blank" rel="noopener noreferrer">${t('Ouvrir la VOD','Open VOD')}</a></p>`:''}
      ${editable && item.mine && !revised.has(item.id)?button('revise:'+item.id,t('Ajouter une révision','Add revision')):''}
    </details>`;
  }).join('');
}

function playerOptions(members,selected) {
  return members.map(member=>option(member.id,member.name+' · '+roleLabel(member.role),member.id===selected)).join('');
}

function exerciseFields(prefix,first=false) {
  return `<fieldset class="so-coach-step">
    <legend>${t('Exercice','Exercise')}</legend>
    <div class="so-grid">
      ${select(prefix+'software',t('Logiciel','Trainer'),tools.map(tool=>option(tool,tool)).join(''))}
      ${input(prefix+'exercise',t('Nom exact du scénario','Exact scenario name'),'required maxlength="90" list="so-scenarios"')}
      ${input(prefix+'seconds',t('Secondes par essai','Seconds per attempt'),'type="number" min="1" max="2700" value="60" required')}
      ${prefix ? '' : [
        input('repetitions',t('Répétitions','Repetitions'),'type="number" min="1" max="30" value="1" required'),
        input('restSeconds',t('Repos en secondes','Rest in seconds'),'type="number" min="0" max="120" value="15" required'),
        input('targetScore',t('Score cible facultatif','Optional target score'),'type="number" min="0" max="1000000000000" step="any"'),
      ].join('')}
    </div>
    ${prefix||first?'':button('remove-step',t('Retirer cet exercice','Remove this exercise'))}
  </fieldset>`;
}

function programForm(members,goal) {
  const name = goal?t('Définir un objectif','Set a goal'):t('Créer une routine','Create a routine');
  const roleOptions = [...new Set(members.map(m=>m.role))].map(role=>option(role,roleLabel(role))).join('');
  return `<details class="so-card"><summary>${name}</summary>
    <form class="so-stack" data-coach-form="${goal?'goal':'routine'}">
      <div class="so-grid">
        ${input('name',t('Nom','Name'),'required maxlength="90"')}
        ${input('starts',t('Début','Start'),`type="date" min="${today()}" value="${today()}" required`)}
        ${input('ends',t('Échéance','Deadline'),`type="date" min="${today()}" value="${shiftDay(today(),6)}" required`)}
      </div>
      ${select('scope',t('Destinataires','Recipients'),option('selected',t('Joueurs choisis','Selected players'))+option('all',t('Toute l’équipe','Whole team'))+roleOptions)}
      <div data-coach-targets class="so-row">${members.map(m=>`<label class="so-coach-check"><input type="checkbox" name="players" value="${h(m.id)}"> ${who(m)}</label>`).join('')}</div>
      ${goal ? `<div class="so-grid">
        ${select('metric',t('Mesure','Metric'),Object.entries(goals()).map(([k,v])=>option(k,v)).join(''))}
        ${input('target',t('Valeur cible','Target'),'type="number" step="any" min="0.001" max="1000000000000" required')}
      </div><fieldset data-coach-condition hidden disabled>${exerciseFields('goal')}</fieldset>` :
      `${textArea('description','Description',600)}
      <div class="so-grid">
        ${input('difficulty',t('Difficulté sur 6','Difficulty out of 6'),'type="number" min="1" max="6" required value="2"')}
        ${input('frequency',t('Séances par semaine','Sessions per week'),'type="number" min="1" max="7" required value="1"')}
      </div><div data-coach-steps class="so-stack">${exerciseFields('',true)}</div>
      ${button('add-step',t('Ajouter un exercice','Add an exercise'))}
      ${muted(t('10 exercices et 60 minutes maximum, repos inclus. Les résultats synchronisés qui correspondent au logiciel, au scénario, à la durée minimale et à la cible comptent par semaine.','Up to 10 exercises and 60 minutes including rest. Synced results matching the tool, scenario, minimum duration and target count each week.'))}`}
      ${textArea('instructions',t('Consignes','Instructions'),1400)}
      <button class="so-btn primary">${t('Attribuer','Assign')}</button>
    </form>
  </details>`;
}

function feedbackForm(members,staff,edit={}) {
  const isEdit = Boolean(edit.id);
  const title = isEdit?t('Réviser l’évaluation','Revise feedback'):t('Note, évaluation ou rapport','Note, rating or report');
  const disabled=isEdit?'disabled':'';
  return `<details class="so-card" ${isEdit?'open':''}><summary>${title}</summary>
    <form class="so-stack" data-coach-form="feedback" data-previous="${h(edit.id||'')}">
      <div class="so-grid">
        ${select('player',t('Joueur','Player'),playerOptions(members,edit.player),disabled)}
        ${select('kind','Type',option('note',t('Évaluation','Evaluation'))+option('report',t('Rapport','Report'),edit.kind==='report'),disabled)}
        ${select('audience',t('Visibilité','Visibility'),(staff?['private','staff','team']:['private','team']).map(a=>option(a,audience(a),edit.audience===a)).join(''),disabled)}
      </div>
      ${input('topic',t('Critère ou titre','Criterion or title'),`required maxlength="80" value="${h(edit.topic||'')}"`)}
      <div class="so-row">
        ${select('scale',t('Barème','Scale'),option('10','/ 10')+option('100','/ 100',edit.scale===100))}
        ${input('rating',t('Note facultative','Optional rating'),`type="number" min="0" max="${edit.scale||10}" value="${edit.rating??''}"`)}
      </div>
      <fieldset data-coach-period ${edit.kind==='report'?'':'hidden disabled'}><div class="so-grid">
        ${input('from',t('Du','From'),`type="date" required value="${edit.period_start||shiftDay(today(),-6)}"`)}
        ${input('to',t('Au','To'),`type="date" required max="${today()}" value="${edit.period_end||today()}"`)}
      </div></fieldset>
      ${textArea('comment',t('Observations et recommandations','Observations and recommendations'),3000,edit.comment,true)}
      ${input('vod',t('Lien VOD facultatif','Optional VOD link'),`type="url" pattern="https://.*" maxlength="700" value="${h(edit.vod||'')}"`)}
      ${muted(t('Chaque révision conserve l’historique et la visibilité de la première version.','Revisions retain the history and audience of the original.'))}
      <button class="so-btn primary">${t('Enregistrer','Save')}</button>
    </form>
  </details>`;
}

function reportControls(players) {
  const ranges = [[1,t("Aujourd’hui","Today")],[7,t('7 jours','7 days')],[14,t('14 jours','14 days')],[30,t('30 jours','30 days')],
    [90,t('90 jours','90 days')],['all',t('Depuis le début','All time')],['custom',t('Période personnalisée','Custom range')]];
  const trainers = new Set(players.flatMap(p=>(p.history||[]).map(row=>row.software)));
  return `<form class="so-stack" data-coach-form="analysis"><div class="so-grid">
    ${select('period',t('Période','Period'),ranges.map(([key,title])=>option(key,title,key===30)).join(''))}
    ${select('player',t('Joueur','Player'),option('',t('Tous les joueurs','All players'))+players.map(p=>option(p.id,p.name)).join(''))}
    ${select('software',t('Logiciel','Trainer'),option('',t('Tous les logiciels','All trainers'))+[...trainers].map(tool=>option(tool,tool)).join(''))}
    ${select('exercise',t('Exercice comparable','Comparable exercise'),option('',t('Tous les exercices','All exercises')))}
  </div>
  <fieldset class="so-grid" data-coach-period hidden disabled>
    ${input('from',t('Du','From'),`type="date" value="${shiftDay(today(),-29)}" max="${today()}" required`)}
    ${input('to',t('Au','To'),`type="date" value="${today()}" max="${today()}" required`)}
  </fieldset></form>
  <div data-coach-summary class="so-stack"></div>`;
}

function filterScenarios(form,players) {
  const tool=form.elements.software.value;
  const previous=form.elements.exercise.value;
  const scenarios=new Map();
  for (const p of players) {
    for (const row of p.history||[]) {
      if (!row.exercise?.trim() || (tool && row.software!==tool)) continue;
      const key=scenarioKey(row);
      scenarios.set(key, row.software+' · '+row.exercise+' · '+row.durationSeconds+' s');
    }
  }
  form.elements.exercise.innerHTML=option('',t('Tous les exercices','All exercises')) +
    [...scenarios].map(([key,title])=>option(key,title,key===previous)).join('');
}

function comparative(players,form) {
  const selected=new FormData(form);
  const range=rangeFor(selected.get('period'),today(),selected.get('from'),selected.get('to'));
  const previous=previousRange(range);
  const software=selected.get('software');
  const drill=selected.get('exercise');
  const chosen=players.filter(p=>!selected.get('player')||p.id===selected.get('player'));
  const summaries=chosen.filter(p=>Array.isArray(p.history)).map(p=>{
    const eligible=p.history.filter(r=>(!software||r.software===software)&&(!drill||scenarioKey(r)===drill));
    const programs=(p.assignments||[]).filter(a=>a.starts<=range.to && a.ends>=range.from);
    const routines=programs.filter(a=>a.kind==='routine');
    return {...p,current:summarize(eligible,range),prior:previous?summarize(eligible,previous):null,
      programs,completed:routines.filter(a=>a.progress.status==='achieved').length,
      goals:programs.filter(a=>a.kind==='goal'&&['achieved','exceeded'].includes(a.progress.status)).length,
      routines:routines.length,missed:routines.filter(a=>a.progress.status==='missed').length};
  });
  return {range,previous,chosen,summaries,drill};
}

function advice(item) {
  if (item.change===null) return t('Mesure au moins six essais sur trois jours dans les mêmes conditions.','Record at least six attempts across three days under matching conditions.');
  const amount=number(Math.abs(item.change))+(item.metric==='accuracy'?' pts':'');
  if (item.change<0) return t(`Recul de ${amount}. Reprends cet exercice à rythme réduit pour contrôler le geste.`,
    `Down ${amount}. Repeat this exercise at a slower pace to check control.`);
  if (item.change>0) return t(`Hausse de ${amount}. Confirme-la avec trois essais identiques.`,`Up ${amount}. Confirm it with three equivalent attempts.`);
  return t('Moyenne stable. Vérifie la dispersion des résultats avant de changer la difficulté.','Stable average. Review the spread before changing difficulty.');
}

function metrics(p) {
  const delta=p.prior ? p.current.seconds-p.prior.seconds : null;
  return [p.name,roleLabel(p.role),p.current.rows.length,Math.round(p.current.seconds/60*100)/100,
    delta===null?'—':Math.round(delta/60*100)/100,p.current.days,p.current.longest,p.completed+' / '+p.routines,p.missed,p.goals];
}
function metricNames() {
  return [t('Joueur','Player'),t('Rôle','Role'),t('Résultats','Results'),'Min',t('Écart en min','Change in min'),t('Jours actifs','Active days'),
    t('Série max.','Longest streak'),t('Routines validées','Routines completed'),t('Manquées','Missed'),t('Objectifs atteints','Goals reached')];
}

function progression(summaries) {
  const values = trainingDays(summaries.flatMap(p=>p.current.rows));
  if (!values.length) return empty();
  const recent=values.slice(-30);
  const max=Math.max(...recent.map(day=>day.seconds));
  return `<h4>${t('Durée par jour actif','Time per active day')}</h4>
    <div class="so-coach-bars">${recent.map(day=>{
      const label=date(day.date)+' · '+minutes(day.seconds);
      return `<button type="button" class="so-coach-bar" aria-label="${h(label)}" title="${h(label)}" data-day="${day.date}">
        <progress value="${day.seconds}" data-amount="${day.seconds}" max="${max}"></progress></button>`;
    }).join('')}</div>
    <output data-coach-day>${interval(recent[0].date,recent.at(-1).date)} · ${t('30 jours actifs maximum','Up to 30 active days')}</output>`;
}

function ranking(summaries,drill) {
  const rows=summaries.filter(p=>p.current.rows.length);
  const indicators=[
    [t('Temps','Time'),p=>p.current.seconds,minutes],
    [t('Jours actifs','Active days'),p=>p.current.days,number],
    [t('Série','Streak'),p=>p.current.longest,number],
  ];
  if (drill) {
    for (const kind of ['score','accuracy']) {
      const field = p=>p.current.scenarios.find(s=>s.metric===kind);
      if (!rows.some(p=>field(p)?.count)) continue;
      const unit=kind==='score'?'Score':t('Précision','Accuracy');
      indicators.push([unit+' · '+t('Record','Best'),p=>field(p)?.record,v=>number(v)+(kind==='accuracy'?' %':'')]);
      indicators.push([unit+' · '+t('Progression personnelle','Personal change'),p=>field(p)?.change,v=>number(v)+(kind==='accuracy'?' pts':'')]);
    }
  }
  return `<details class="so-card"><summary>${t('Classements privés','Private rankings')}</summary>
    ${!drill?muted(t('Choisis un exercice et une durée identiques pour comparer les scores.','Choose the same exercise and duration to compare scores.')):''}
    <div class="so-grid">${indicators.map(([label,read,format])=>{
      const sorted=rows.filter(p=>Number.isFinite(read(p))).sort((a,b)=>read(b)-read(a));
      if (!sorted.length) return '';
      return `<div><h4>${label}</h4><ol>${sorted.map(p=>`<li>${who(p)} · <b>${format(read(p))}</b></li>`).join('')}</ol></div>`;
    }).join('')}</div></details>`;
}

function playerSheet(player) {
  const {config,current,programs}=player;
  const configRow=config ? muted(['DPI '+number(config.dpi),t('Sensibilité','Sensitivity')+' '+number(config.sensitivity),
    'eDPI '+number(config.edpi),number(config.pollingRate)+' Hz'].join(' · ')) : '';
  return `<details class="so-card"><summary>${who(player)}${player.rank?' · '+h(player.rank):''} · ${minutes(current.seconds)}</summary>
    ${configRow}
    ${current.scenarios.length?`<h4>${t('Performances par exercice','Performance by exercise')}</h4>
      ${muted(t('Évolution des trois derniers essais par rapport aux trois précédents, sur trois jours distincts au minimum. Les durées et les logiciels restent séparés.',
        'Last three attempts versus the previous three across at least three days. Durations and trainers are kept separate.'))}
      ${table([t('Scénario','Scenario'),t('Mesure','Metric'),'N',t('Record','Best'),t('Moyenne','Mean'),t('Écart type','Standard deviation'),t('Conseil','Recommendation')],
        current.scenarios.map(s=>[h(s.software)+' · '+h(s.exercise)+' · '+s.durationSeconds+' s',
          s.metric==='accuracy'?t('Précision','Accuracy'):'Score',s.count,number(s.record),number(s.average),number(s.variation),advice(s)]))}`:''}
    <details><summary>${t('Résultats récents','Recent results')}</summary>${resultsTable(current.rows.slice(-50).reverse())}</details>
    ${programs.length?assignments(programs):''}</details>`;
}

function summaryView(data,rankings) {
  const {summaries,chosen,range,previous,drill}=data;
  const active=summaries.filter(entry=>entry.current.days>0);
  const total=summaries.reduce((n,entry)=>n+entry.current.seconds,0);
  const labels=[t('Profils autorisés','Shared profiles'),t('Actifs','Active'),t('Inactifs','Inactive'),t('Minutes cumulées','Total minutes')];
  const values=[summaries.length,active.length,summaries.length-active.length,Math.round(total/60*10)/10];
  const denied=chosen.filter(p=>!Array.isArray(p.history));
  const window=range.from==='0001-01-01'?t('Historique disponible','Available history'):interval(range.from,range.to);
  return `<div class="so-grid">${labels.map((label,i)=>`<div class="so-card so-coach-stat"><small>${label}</small>${counter(values[i])}</div>`).join('')}</div>
    ${muted(window+(previous?' · '+t('Comparaison avec le','Compared with')+' '+interval(previous.from,previous.to):''))}
    ${denied.length?muted(t('Entraînement privé','Private training')+' · '+denied.map(who).join(', ')):''}
    ${summaries.length?`${progression(summaries)}
      ${table(metricNames(),summaries.map(p=>metrics(p).map(v=>h(String(v)))))}
      ${muted(t('Les programmes concernent la période entière, même si tu filtres les exercices. Les 1 000 derniers résultats de chaque compte sont disponibles.',
        'Program totals cover the period independently of the exercise filter. Up to 1,000 recent results per account are available.'))}
      ${rankings?ranking(summaries,drill):''}
      ${summaries.map(playerSheet).join('')}
      <div class="so-row">${button('export:pdf',t('Exporter en PDF','Export PDF'))}${button('export:csv',t('Exporter en CSV','Export CSV'))}</div>`:''}
    ${muted(t('L’analyse d’impact sur VALORANT nécessite des parties autorisées par Riot. Une évolution en entraînement ne prouve pas un effet en compétition.',
      'Impact analysis requires match data authorized by Riot. Training changes alone do not prove an effect in competitive play.'))}`;
}

function reportRows(data,feedback) {
  const rows=[[t('Période','Period'),data.range.from,data.range.to],metricNames()];
  for (const member of data.summaries) rows.push(metrics(member));
  rows.push([], [t('Joueur','Player'),t('Logiciel','Trainer'),t('Exercice','Exercise'),'s',t('Mesure','Metric'),'N',
    t('Record','Best'),t('Moyenne','Mean'),t('Évolution','Change'),t('Conseil','Recommendation')]);
  for (const member of data.summaries) {
    for (const s of member.current.scenarios) rows.push([member.name,s.software,s.exercise,s.durationSeconds,s.metric,s.count,s.record,s.average,s.change,advice(s)]);
    for (const a of member.programs) rows.push([member.name,a.name,a.starts,a.ends,status(a.progress.status),a.progress.percent+' %']);
    for (const note of feedback) {
      if (note.player===member.id && note.kind==='report' && note.period_start<=data.range.to && note.period_end>=data.range.from)
        rows.push([member.name,note.author_name,note.topic,note.comment]);
    }
  }
  return rows;
}

function programPayload(form,members) {
  const values=new FormData(form);
  const scope=values.get('scope');
  const players=scope==='selected' ? values.getAll('players') :
    members.filter(m=>scope==='all'||scope===m.role).map(m=>m.id);
  if (!players.length || players.length>100) throw Error('invalid_selection');
  const kind=form.dataset.coachForm;
  const plan={instructions:values.get('instructions')};
  if (kind==='goal') {
    plan.metric=values.get('metric');
    plan.target=Number(values.get('target'));
    if (['score','accuracy'].includes(plan.metric)) {
      plan.software=values.get('goalsoftware');
      plan.exercise=values.get('goalexercise').trim();
      plan.seconds=Number(values.get('goalseconds'));
    }
  } else {
    plan.description=values.get('description');
    plan.difficulty=Number(values.get('difficulty'));
    plan.frequency=Number(values.get('frequency'));
    plan.steps=[...form.querySelectorAll('.so-coach-step')].map(step=>{
      const get=key=>step.querySelector(`[name="${key}"]`).value;
      return {software:get('software'),exercise:get('exercise').trim(),seconds:Number(get('seconds')),
        repetitions:Number(get('repetitions')),restSeconds:Number(get('restSeconds')),
        targetScore:get('targetScore') ? Number(get('targetScore')) : null};
    });
  }
  return {players,plan,kind,name:values.get('name').trim(),starts:values.get('starts'),ends:values.get('ends')};
}

function coachError(error) {
  const messages={
    invalid_selection:t('Choisis entre 1 et 100 joueurs.','Choose between 1 and 100 players.'),
    invalid_date:t('Vérifie les dates de début et de fin.','Check your start and end dates.'),
    duplicate_exercise:t('Chaque scénario doit être unique pour un même logiciel.','Each trainer scenario must be unique.'),
    invalid_duration:t('Limite de 60 minutes ou 100 étapes, repos compris.','Limit of 60 minutes and 100 steps, including rests.'),
    invalid_goal:t('Vérifie la valeur cible et le scénario.','Check the target and scenario.'),
    invalid_plan:t('Vérifie le nombre d’exercices et la difficulté.','Check the exercise count and difficulty.'),
    invalid_exercise:t('Vérifie les valeurs de chaque exercice.','Check each exercise.'),
    forbidden:t('Tu n’as plus accès à ces données.','You no longer have permission to access these records.'),
    conflict:t('Il existe une version plus récente. Actualise les évaluations.','A newer version exists. Refresh the evaluations.'),
    rate_limited:t('Trop de tentatives. Réessaie plus tard.','Too many requests. Try again later.'),
    session_active:t('Une séance est déjà en cours. Termine-la avant de lancer une autre routine.','Finish the active session before launching another routine.'),
    software_disabled:t('Active les logiciels de cette routine dans Mon profil → Tes logiciels disponibles.','Enable the trainers used by this routine in My profile.'),
  };
  const code=error.code||error.message;
  return Object.hasOwn(messages,code) ? messages[code] :
    t('Action impossible. Vérifie les champs et ta connexion.','Could not continue. Check the form and your connection.');
}

export async function renderCoaching(ctx) {
  const {root,section,signal,call,go,params={}}=ctx;
  const teamId=params.teamId;
  const comparison=section==='compare';
  const mine=section==='assignments';
  let members=[], players=[], feedback=[], programs=[], permissions=[], rankings=false;
  let page=0, more=false, busy=false;
  const can=key=>permissions.includes(key);
  const api=(action,payload={})=>call('coach.'+action,{teamId,...payload});
  const heading=mine?t('Mes programmes','My programs'):comparison?t('Comparaison entre amis','Compare friends'):t('Espace coach','Coaching center');
  function display(html) {
    if (signal.aborted) return;
    root.innerHTML=`<section class="so-stack so-coach"><h2>${heading}</h2>
      <p class="so-coach-error" role="alert" hidden></p>${html}</section>`;
  }
  function showError(error) {
    if (signal.aborted) return;
    const element=root.querySelector('.so-coach-error');
    if (!element) return;
    element.textContent=coachError(error);
    element.hidden=false;
    element.scrollIntoView({block:'nearest'});
  }
  async function run(task) {
    if (busy || signal.aborted) return;
    busy=true;
    const area=root.querySelector('.so-coach');
    const error=root.querySelector('.so-coach-error');
    if (error) error.hidden=true;
    area?.setAttribute('aria-busy','true');
    try { await task(); } catch(e) { showError(e); }
    finally { busy=false; area?.removeAttribute('aria-busy'); }
  }
  function drawAnalysis() {
    if (signal.aborted) return;
    const form=root.querySelector('[data-coach-form="analysis"]');
    if (!form) return;
    const summary=root.querySelector('[data-coach-summary]');
    summary.replaceChildren();
    root.querySelector('.so-coach-error').hidden=true;
    const data=comparative(players,form);
    summary.innerHTML=summaryView(data,rankings);
    animate(summary);
    return data;
  }
  async function roster() {
    const result=comparison ? await call('coach.compare',{ids:params.ids}) : await api('roster',{offset:page*10});
    if (signal.aborted) return;
    players=result.players;
    rankings=comparison || result.rankings;
    more=result.more;
  }
  function drawStats() {
    if (signal.aborted) return;
    const area=root.querySelector('[data-coach-analysis]');
    if (!area) return;
    const paging=page||more;
    area.innerHTML=`${paging ? `<div class="so-row">${page ? button('prev',t('Précédent','Previous')):''}
      ${muted(t('Analyse du groupe affiché','Current group only')+' · '+(page+1))}
      ${more?button('next',t('Suivant','Next')):''}</div>`:''}
      ${!comparison&&can('staff')?`<label class="so-coach-check"><input type="checkbox" data-coach-ranking ${rankings?'checked':''}>
        ${t('Activer les classements pour les membres avec accès aux statistiques','Enable rankings for members with statistics access')}</label>`:''}
      ${reportControls(players)}`;
    const form=area.querySelector('form');
    filterScenarios(form,players);
    drawAnalysis();
  }
  async function show() {
    if (mine) {
      const [list,notes]=await Promise.all([api('list'),api('feedback')]);
      if (signal.aborted) return;
      programs=list.assignments;
      display(`${assignments(programs,{launch:true})}${card(t('Mes évaluations','My reviews'),feedbackList(notes.items))}`);
      animate(root.querySelector('.so-coach'));
      return;
    }
    if (comparison) {
      if (!Array.isArray(params.ids)||!params.ids.length) {
        display(`${muted(t('Sélectionne les amis que tu souhaites comparer.','Select the friends to compare.'))}<div>${button('friends',t('Choisir mes amis','Choose friends'),'primary')}</div>`);
        return;
      }
      await roster();
      display(`<div>${button('friends',t('Mes amis','Friends'))}</div><div class="so-stack" data-coach-analysis></div>`);
      drawStats();
      return;
    }
    if (!teamId) {
      const {teams}=await call('teams.list');
      const available=teams.filter(team=>team.permissions.some(p=>['stats','routines','reports'].includes(p)));
      display(`<div class="so-grid">${available.map(team=>card(h(team.name),`<div>${button('team:'+team.id,t('Ouvrir','Open'),'primary')}</div>`)).join('')||
        muted(t('Seules les équipes pour lesquelles tu as des droits de coaching sont affichées.','Only teams with coaching permissions are listed.'))}</div>
        <div class="so-row">${button('teams',t('Mes équipes','My teams'))}${button('mine',t('Mes programmes','My programs'))}</div>`);
      return;
    }
    const info=await call('teams.get',{teamId});
    permissions=info.roles[info.role];
    if (!['stats','reports','routines'].some(can)) throw Error('forbidden');
    members=info.members;
    if (can('routines')||can('reports')) {
      // The assignment API accepts up to 100 recipients per operation.
      for (let i=1;members.length===i*40 && members.length<100;i++) {
        if (signal.aborted) return;
        const batch=await call('teams.get',{teamId,page:i});
        members=members.concat(batch.members);
      }
    }
    if (signal.aborted) return;
    await Promise.all([can('stats') && roster(),can('reports') && api('feedback').then(data=>{feedback=data.items;})]);
    if (signal.aborted) return;
    const scenarios=new Set(players.flatMap(p=>(p.history||[]).map(r=>r.exercise)));
    const limited=members.length<info.team.size || members.length>100;
    display(`<div class="so-row"><h3>${h(info.team.name)}</h3>${button('teams',t('Mes équipes','My teams'))}
      ${button('mine',t('Mes programmes','My programs'))}</div>
      ${limited && (can('routines')||can('reports'))?muted(t('La sélection se limite aux membres visibles. Vérifie les destinataires.','Selection is limited to visible members. Check recipients.')):''}
      <datalist id="so-scenarios">${[...scenarios].slice(0,200).map(name=>option(name,name)).join('')}</datalist>
      ${can('routines')?programForm(members,false)+programForm(members,true):''}
      ${can('reports')?`<div data-coach-editor>${feedbackForm(members,can('staff'))}</div>`:''}
      ${can('stats')?`<div class="so-stack" data-coach-analysis></div>`:''}
      ${can('reports')?card(t('Évaluations et rapports','Reviews and reports'),feedbackList(feedback,true)):''}`);
    drawStats();
  }

  root.addEventListener('change',event=>{
    const node=event.target;
    const form=node.form;
    if (node.matches('[data-coach-ranking]')) {
      if (busy) { node.checked=rankings; return; }
      return run(async()=>{
        const enabled=node.checked;
        try {
          await api('rankings',{enabled});
          rankings=enabled;
          drawAnalysis();
        } finally { node.checked=rankings; }
      });
    }
    if (!form?.matches('[data-coach-form]')) return;
    if (node.name==='period'||node.name==='kind') {
      const area=form.querySelector('[data-coach-period]');
      area.disabled=area.hidden=!['custom','report'].includes(node.value);
    }
    if (node.name==='scope') form.querySelector('[data-coach-targets]').hidden=node.value!=='selected';
    if (node.name==='scale') form.elements.rating.max=node.value;
    if (node.name==='metric') {
      const area=form.querySelector('[data-coach-condition]');
      area.disabled=area.hidden=!['accuracy','score'].includes(node.value);
      form.elements.target.max=node.value==='accuracy'?'100':'1000000000000';
      form.elements.target.step=['sessions','days','streak'].includes(node.value)?'1':'any';
      form.elements.target.min=form.elements.target.step==='1'?'1':'0.001';
    }
    if (form.dataset.coachForm==='analysis') {
      try {
        if (node.name==='software') filterScenarios(form,players);
        drawAnalysis();
      } catch(e) { showError(e); }
    }
  },{signal});

  root.addEventListener('submit',event=>{
    const form=event.target;
    if (!form.matches('[data-coach-form]')) return;
    event.preventDefault();
    run(async()=>{
      if (form.dataset.coachForm==='analysis') return drawAnalysis();
      if (form.dataset.coachForm==='feedback') {
        const payload=Object.fromEntries(new FormData(form));
        payload.scale=Number(payload.scale);
        payload.rating=payload.rating ? Number(payload.rating) : null;
        if (form.dataset.previous) {
          const prior=feedback.find(f=>f.id===form.dataset.previous);
          Object.assign(payload,{player:prior.player,kind:prior.kind,audience:prior.audience,previous:prior.id});
        }
        await api(payload.kind,payload);
        if (!signal.aborted) ctx.toast(t('Évaluation enregistrée.','Review saved.'));
      } else {
        const result=await api('create',programPayload(form,members));
        if (!signal.aborted) ctx.toast(t('Destinataires','Recipients')+' · '+result.assigned);
      }
      if (!signal.aborted) await show();
    });
  },{signal});

  root.addEventListener('click',event=>{
    const bar=event.target.closest('[data-day]');
    if (bar) { root.querySelector('[data-coach-day]').textContent=bar.title; return; }
    const node=event.target.closest('[data-coach]');
    if (!node) return;
    const [action,id]=node.dataset.coach.split(':');
    run(async()=>{
      switch (action) {
        case 'team': return go('coach',{teamId:id});
        case 'teams': return go('teams',teamId?{teamId}:{});
        case 'mine': return go('assignments',teamId?{teamId}:{});
        case 'friends': return go('friends',{});
        case 'add-step': {
          const area=node.form.querySelector('[data-coach-steps]');
          if (area.children.length>=10) throw Error('invalid_plan');
          area.insertAdjacentHTML('beforeend',exerciseFields(''));
          area.lastElementChild.querySelector('input').focus();return;
        }
        case 'remove-step': return node.closest('.so-coach-step').remove();
        case 'revise': {
          const area=root.querySelector('[data-coach-editor]');
          area.innerHTML=feedbackForm(members,can('staff'),feedback.find(f=>f.id===id))+button('discard',t('Annuler','Cancel'));
          area.querySelector('[name="topic"]').focus();return;
        }
        case 'discard': root.querySelector('[data-coach-editor]').innerHTML=feedbackForm(members,can('staff'));return;
        case 'launch': {
          const program=programs.find(p=>p.id===id && p.kind==='routine');
          if (program) return ctx.launchRoutine({...program.plan,id,name:program.name});
          return;
        }
        case 'next':
        case 'prev': {
          const original=page;
          page+=action==='next'?1:-1;
          try { await roster(); drawStats(); } catch(e) { page=original; throw e; }
          return;
        }
        case 'export': {
          // Recheck sharing before exporting, including for previously opened tabs.
          await Promise.all([roster(),can('reports') && api('feedback').then(data=>{feedback=data.items;})]);
          if (signal.aborted) return;
          const data=drawAnalysis();
          if (!data.summaries.length) return;
          return ctx.exportReport({title:heading,rows:reportRows(data,feedback)},id);
        }
      }
    });
  },{signal});
  await show();
  // Refresh only the analysis while the coach edits a program or writes a note.
  if (!mine && (comparison || can('stats')) && root.querySelector('[data-coach-analysis]')) {
    return async () => {
      if (busy || signal.aborted) return;
      const previous = JSON.stringify([players,rankings,more]);
      try {
        await roster();
      } catch (error) {
        if (['not_allowed','forbidden'].includes(error.code)) {
          players=[];
          root.querySelector('[data-coach-analysis]')?.replaceChildren();
        }
        throw error;
      }
      if (signal.aborted || previous===JSON.stringify([players,rankings,more])) return;
      const form=root.querySelector('[data-coach-form="analysis"]');
      if (!form) return;
      const saved = new FormData(form);
      drawStats();
      const next=root.querySelector('[data-coach-form="analysis"]');
      for (const key of ['period','player','software','exercise','from','to']) {
        const field=next.elements[key];
        if (!saved.has(key) || !field) continue;
        if (key==='exercise') filterScenarios(next,players);
        if (!field.options || Array.from(field.options).some(o=>o.value===saved.get(key))) field.value=saved.get(key);
      }
      const custom=next.querySelector('[data-coach-period]');
      custom.hidden=custom.disabled=next.elements.period.value!=='custom';
      drawAnalysis();
    };
  }
}
