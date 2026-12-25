import {escapeHTML as h, t, roleLabel} from './social-ui.mjs';
import {summarize, previousRange, rangeFor, shiftDay, scenarioKey, trainingDays} from './social-analysis.mjs';

const tools = ['Aim Lab', "Kovaak's", 'Oblivity', 'Valorant'];
const today = () => new Date().toISOString().slice(0,10);
const formats = new Map();
function format() {
  const locale=t('fr-FR','en-GB');
  if (!formats.has(locale)) formats.set(locale, {
    number:new Intl.NumberFormat(locale,{maximumFractionDigits:2}),
    date:new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'}),
  });
  return formats.get(locale);
}
const number = value => Number.isFinite(value) ? format().number.format(value) : '—';
const date = value => format().date.format(new Date(value+'T12:00Z'));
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
function motionAllowed() {
  const root=document.documentElement;
  return !['none','subtle'].includes(root.dataset.motion) && root.dataset.theme!=='contrast' &&
    !root.hasAttribute('data-immersive-paused') && !matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active), print').matches;
}
function animate(target) {
  if (!motionAllowed()) return;
  const counters = [...target.querySelectorAll('[data-coach-value]')];
  const bars = [...target.querySelectorAll('progress[data-amount]')];
  for (const bar of bars) bar.value=0;
  if (!counters.length && !bars.length) return;
  const start = performance.now();
  function frame(now) {
    if (!target.isConnected || !(bars[0]||counters[0]).isConnected) return;
    const fraction = motionAllowed()?1-Math.pow(1-Math.min(1,Math.max(0,now-start)/400),3):1;
    for (const el of counters) {
      const value=Number(el.dataset.coachValue);
      el.textContent=number(fraction===1?value:Math.round(value*fraction));
    }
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

function scenarioName(row) {
  const parts=[row.software,row.exercise.trim(),row.durationSeconds+' s'];
  if (row.difficulty!=null) parts.push(t('Niv. ','Lvl ')+row.difficulty);
  if (row.protocol!=null) parts.push(String(row.protocol));
  return parts.join(' · ');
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
    if (form.elements.player.value && p.id!==form.elements.player.value) continue;
    for (const row of p.history||[]) {
      if (!row.exercise?.trim() || !row.software || row.software==='Non précisé' || (tool && row.software!==tool)) continue;
      const key=scenarioKey(row);
      scenarios.set(key,scenarioName(row));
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
  const drillName=drill?form.elements.exercise.selectedOptions[0].textContent:null;
  return {range,previous,chosen,summaries,drill,drillName,software};
}

const metricLabel = s => s.metric==='accuracy' ? t('Précision (%)','Accuracy (%)') : 'Score';
function measured(s, value, delta=false) {
  if (!Number.isFinite(value)) return '—';
  return (delta && value>=0.005?'+':'')+number(Math.abs(value)<0.005 ? 0 : value)+
    (s.metric==='accuracy' ? (delta?' pts':' %') : '');
}
const method = () => t('Les 3 derniers essais sont comparés aux 3 précédents sur au moins 3 jours UTC, sans diviser une journée. Un écart type faible indique des résultats plus réguliers. Les écarts de précision sont en points.',
  'Change compares the last 3 attempts with the previous 3 across at least 3 UTC days, keeping each day together. A smaller standard deviation means more consistent results. Accuracy differences are in percentage points.');
const sampleSize = item => t(
  `${item.count} ${item.count===1?'essai':'essais'} sur ${item.daily.length} ${item.daily.length===1?'jour':'jours'}`,
  `${item.count} ${item.count===1?'attempt':'attempts'} over ${item.daily.length} ${item.daily.length===1?'day':'days'}`);
function byMetric(s,kind) {
  if (s?.metric===kind) return s;
  return s?.alternate?.metric===kind ? s.alternate : null;
}

function advice(item) {
  if (!item.count) return t('Enregistre un score ou une précision pour obtenir un premier repère.',
    'Log a score or accuracy to establish a baseline.');
  if (item.count<6) return t(`${item.count} ${item.count===1?'essai':'essais'} sur 6. Répartis les essais sur au moins 3 jours, à durée et difficulté constantes.`,
    `${item.count} of 6 attempts logged. Spread the attempts across at least 3 days with the same duration and difficulty.`);
  if (item.recentDays<3) return t('Les 6 derniers essais couvrent moins de 3 jours. Reprends la mesure un autre jour.',
    'The last 6 attempts span fewer than 3 days. Record another attempt on a different day.');
  if (item.splitDay) return t('L’ordre des essais le même jour est inconnu. Suis les moyennes par jour ou fais 1 essai par jour.',
    'The order of attempts on the same day is unknown. Use daily averages or log 1 attempt per day.');
  const baseline=measured(item,item.previousMean), latest=measured(item,item.recentMean);
  const view=`${baseline} → ${latest}. `;
  if (Math.abs(item.change)<0.005) return view+t('Moyenne stable. Compare la dispersion sur les 3 prochains essais.',
    'Stable average. Compare the spread over your next 3 attempts.');
  if (Math.abs(item.change)<=item.variation) return view+t('L’écart reste dans un écart type de la période. Refais 3 essais identiques avant de changer la difficulté.',
    'The difference is within one standard deviation for this period. Repeat 3 attempts before changing difficulty.');
  if (item.change<0) return view+t('Baisse à vérifier. Après une pause, refais 3 essais dans les mêmes conditions et compare la moyenne.',
    'Check the drop after a break. Repeat 3 attempts under the same conditions and compare the average.');
  return view+t('Hausse à confirmer. Essaie de maintenir cette moyenne sur 3 essais un autre jour.',
    'Check whether you can sustain this average over 3 attempts on another day.');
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

let chartId=0;
const stepButton=(direction,label)=>`<button type="button" class="so-chart-step" aria-label="${label}" data-step="${direction}">
  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${direction<0?'M13 4l-6 6 6 6':'M7 4l6 6-6 6'}"/></svg></button>`;

function plot(area, s, focus) {
  const {daily}=s;
  const pointLabel = day => `${date(day.date)} · ${measured(s,day.value)} · ${day.count} ${day.count===1?t('essai','attempt'):t('essais','attempts')}`;
  if (daily.length===1) {
    area.innerHTML=`<strong>${pointLabel(daily[0])}</strong>${muted(t('La courbe apparaîtra dès le deuxième jour mesuré.',
      'The chart will appear on the second measured day.'))}`;
    return;
  }
  const values=daily.map(day=>day.value);
  const min=Math.min(...values),max=Math.max(...values);
  const pad=Math.max((max-min)*.12,.01,max===min?Math.abs(max)*.05:0);
  const low=min<0 ? min-pad : Math.max(0,min-pad);
  const high=s.metric==='accuracy'?Math.min(100,max+pad):max+pad;
  const x = i=>i/(daily.length-1);
  const y = i=>(high-values[i])/(high-low);
  const line=daily.map((_,i)=>`${(x(i)*1000).toFixed(2)},${(y(i)*160).toFixed(2)}`).join(' ');
  const label=t('Moyenne par jour mesuré','Average per measured day');
  const fill='so-trend-fill-'+(++chartId);
  const meanY=(high-s.average)/(high-low)*100;
  area.innerHTML=`<div class="so-trend-caption"><span class="so-trend-key">${label}</span>
      <span class="so-trend-mean">${t('Moyenne des essais','Attempt average')} · ${measured(s,s.average)}</span></div>
    <div class="so-trend-plot">
      <div class="so-trend-axis">${[high,(high+low)/2,low].map(n=>`<span>${number(n)}</span>`).join('')}</div>
      <div class="so-trend-line">
        <svg aria-hidden="true" width="100%" height="160">
          <defs><linearGradient id="${fill}" x1="0" y1="0" x2="0" y2="1">
            <stop stop-color="currentColor" stop-opacity=".36"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/>
          </linearGradient></defs>
          <line x2="100%" y1="${meanY}%" y2="${meanY}%" stroke="#d7bbad" stroke-opacity=".7" stroke-dasharray="5 5"/>
          <g class="so-chart-trace">
            <svg width="100%" height="160" viewBox="0 0 1000 160" preserveAspectRatio="none">
              <path d="M0 160 L${line} L1000 160Z" fill="url(#${fill})"/>
              <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
            </svg>
            ${daily.length<=30?daily.map((_,i)=>`<circle cx="${x(i)*100}%" cy="${y(i)*100}%" r="3" stroke="currentColor" stroke-width="1.8" fill="#21191e"/>`).join(''):''}
          </g>
          <g class="so-chart-marker">
            <line y2="100%" stroke="currentColor" stroke-opacity=".72"/>
            <circle r="12" fill="currentColor" opacity=".2"/>
            <circle data-marker r="5" stroke="currentColor" stroke-width="3" fill="#fff9f4"/>
          </g>
        </svg>
        <input type="range" min="0" max="${daily.length-1}" aria-label="${label} · ${metricLabel(s)}">
      </div>
    </div>
    <div class="so-trend-dates"><span>${date(daily[0].date)}</span><span>${date(daily.at(-1).date)}</span></div>
    <div class="so-chart-nav">
      ${stepButton(-1,t('Jour mesuré précédent','Previous measured day'))}
      <output data-point aria-live="off"></output>
      ${stepButton(1,t('Jour mesuré suivant','Next measured day'))}
    </div>`;
  const slider=area.querySelector('input'), markers=area.querySelectorAll('.so-chart-marker circle');
  const guide=area.querySelector('.so-chart-marker line'), point=area.querySelector('output');
  const steps=area.querySelectorAll('[data-step]');
  function inspect(i) {
    if (i===slider.valueAsNumber && slider.hasAttribute('aria-valuetext') && focus.day===daily[i].date) return;
    focus.day=daily[i].date;
    slider.value=i;
    const day=daily[i];
    slider.setAttribute('aria-valuetext',pointLabel(day));
    point.innerHTML=`<strong>${measured(s,day.value)}</strong><span>${date(day.date)} · ${day.count} ${day.count===1?t('essai','attempt'):t('essais','attempts')}</span>`;
    steps[0].setAttribute('aria-disabled',String(i===0));
    steps[1].setAttribute('aria-disabled',String(i===daily.length-1));
    const column=x(i)*100+'%';
    guide.setAttribute('x1',column);
    guide.setAttribute('x2',column);
    markers.forEach(marker=>{
      marker.setAttribute('cx',column);
      marker.setAttribute('cy',y(i)*100+'%');
    });
  }
  const start=daily.findIndex(day=>day.date===focus.day);
  inspect(start===-1?daily.length-1:start);
  for (const step of steps) step.addEventListener('click',()=>{
    if (step.getAttribute('aria-disabled')==='true') return;
    point.setAttribute('aria-live','polite');
    inspect(slider.valueAsNumber+Number(step.dataset.step));
  });
  slider.addEventListener('focus',()=>point.setAttribute('aria-live','off'));
  slider.addEventListener('input',()=>inspect(slider.valueAsNumber));
  slider.addEventListener('pointermove',event=>{
    if (event.pointerType==='mouse' && !event.buttons) {
      area.classList.add('so-inspected');
      point.setAttribute('aria-live','off');
      inspect(Math.round(Math.min(1,Math.max(0,event.offsetX/slider.clientWidth))*(daily.length-1)));
    }
  });
}

function renderTrend(area,summaries,focus) {
  const entries=summaries.flatMap(player=>player.current.scenarios.filter(s=>s.count).map(s=>({player,s})));
  if (!entries.length) { area.hidden=true; return; }
  const saved=entries.findIndex(({player,s})=>player.id===focus.player && s.key===focus.key);
  const initial=saved>=0?saved:entries.reduce((best,e,i)=>e.s.count>entries[best].s.count?i:best,0);
  const title=({player,s})=>player.name+' · '+scenarioName(s);
  area.innerHTML=`<div class="so-trend-head"><h3>${t('Évolution par exercice','Exercise trends')}</h3>
    ${entries.length>1 ? select('trend',t('Joueur et exercice','Player and exercise'),
      entries.map((entry,i)=>option(i,title(entry),i===initial)).join('')) : ''}
    <div class="so-row" data-trend-metrics></div></div><div class="so-stack" data-trend-body></div>`;
  const selector=area.querySelector('select'), body=area.querySelector('[data-trend-body]');
  const toggles=area.querySelector('[data-trend-metrics]');
  function show(index,metric) {
    const entry=entries[index], {player,s}=entry;
    const current=byMetric(s,metric)||s;
    if (focus.player!==player.id || focus.key!==s.key) focus.day=null;
    Object.assign(focus,{player:player.id,key:s.key,metric:current.metric});
    if (s.alternate) {
      if (!toggles.childElementCount) toggles.innerHTML=['score','accuracy'].map(kind=>
        `<button type="button" class="so-btn" data-metric="${kind}">${metricLabel({metric:kind})}</button>`).join('');
      for (const button of toggles.children) button.setAttribute('aria-pressed',String(button.dataset.metric===current.metric));
    } else toggles.replaceChildren();
    const stats=[
      [t('Moyenne','Average'),measured(current,current.average)],
      [t('Record','Best'),measured(current,current.record)],
      [t('Écart type','Std. deviation'),measured(current,current.variation,true).replace(/^\+/,'')],
      [t('Évolution','Change'),measured(current,current.change,true)],
    ];
    body.innerHTML=`<div>${selector?'':'<strong>'+h(title(entry))+'</strong>'}${muted(metricLabel(current)+' · '+sampleSize(current))}</div>
      <div class="so-trend-stats">${stats.map(([label,value])=>`<div><small>${label}</small><strong>${value}</strong></div>`).join('')}</div>
      <div class="so-trend-chart"></div>
      <div class="so-trend-advice"><strong>${t('Prochaine séance','Next session')}</strong><p>${advice(current)}</p></div>
      ${muted(method())}`;
    plot(body.querySelector('.so-trend-chart'),current,focus);
  }
  selector?.addEventListener('change',()=>show(selector.selectedIndex,focus.metric));
  toggles.addEventListener('click',event=>{
    const metric=event.target.dataset.metric;
    if (metric && metric!==focus.metric) show(selector?.selectedIndex??0,metric);
  });
  show(initial,saved>=0?focus.metric:null);
}

function progression(summaries) {
  const values = trainingDays(summaries.flatMap(p=>p.current.rows));
  if (!values.length) return empty();
  const recent=values.slice(-30);
  const max=Math.max(...recent.map(day=>day.seconds));
  return `<section class="so-card so-stack so-volume">
    <div class="so-trend-caption"><h4>${t('Durée par jour actif','Time per active day')}</h4>
      <span>${t('Maximum','Peak')} · ${minutes(max)}</span></div>
    <div class="so-coach-bars" role="group" aria-label="${t('Jours actifs','Active days')}">${recent.map(day=>{
      const label=date(day.date)+' · '+minutes(day.seconds)+' · '+day.sessions+' '+(day.sessions===1?t('exercice','exercise'):t('exercices','exercises'));
      return `<button type="button" class="so-coach-bar" aria-label="${h(label)}" data-day="${day.date}">
        <progress aria-hidden="true" value="${day.seconds}" max="${max}"></progress></button>`;
    }).join('')}</div>
    <div class="so-volume-caption"><output data-coach-day aria-live="off"></output>
      <small>${interval(recent[0].date,recent.at(-1).date)}${values.length>30?' · '+t('30 derniers jours actifs','Last 30 active days'):''}</small></div></section>`;
}

function bindVolume(area,focus) {
  const rail=area.querySelector('.so-coach-bars');
  if (!rail) return;
  const bars=[...rail.querySelectorAll('[data-day]')], readout=area.querySelector('[data-coach-day]');
  let selected;
  function choose(bar) {
    if (!bar || selected===bar) return;
    selected?.setAttribute('aria-pressed','false');
    selected=bar;
    focus.activeDay=bar.dataset.day;
    bar.setAttribute('aria-pressed','true');
    readout.textContent=bar.getAttribute('aria-label');
  }
  for(const [index,bar] of bars.entries()) {
    bar.style.setProperty('--so-bar-delay',Math.min(index*38,index*360/bars.length)+'ms');
    bar.setAttribute('aria-pressed','false');
    bar.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')choose(bar)});
    bar.addEventListener('focus',()=>choose(bar));
    bar.addEventListener('click',()=>choose(bar));
    bar.addEventListener('keydown',event=>{
      const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:bars.length-1}[event.key];
      if (!Number.isInteger(next)) return;
      event.preventDefault();
      bars[next]?.focus();
    });
  }
  choose(bars.find(bar=>bar.dataset.day===focus.activeDay)||bars.at(-1));
  if (rail.scrollWidth>rail.clientWidth) rail.scrollLeft=selected.offsetLeft-(rail.clientWidth-selected.offsetWidth)/2;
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
      const field = p=>byMetric(p.current.scenarios[0],kind);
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

function playerDetails(player) {
  const {config,current,programs}=player;
  const configRow=config ? muted(['DPI '+number(config.dpi),t('Sensibilité','Sensitivity')+' '+number(config.sensitivity),
    'eDPI '+number(config.edpi),number(config.pollingRate)+' Hz'].join(' · ')) : '';
  return `${configRow}
    ${current.scenarios.length?`<h4>${t('Performances par exercice','Performance by exercise')}</h4>
      ${muted(method())}
      ${table([t('Scénario','Scenario'),t('Mesure','Metric'),'N',t('Record','Best'),t('Moyenne','Mean'),t('Écart type','Standard deviation'),t('Évolution','Change'),t('Conseil','Recommendation')],
        current.scenarios.flatMap(s=>[s,s.alternate].filter(Boolean).map(metric=>[h(scenarioName(s)),
          metricLabel(metric),metric.count,number(metric.record),number(metric.average),number(metric.variation),measured(metric,metric.change,true),advice(metric)])))}`:''}
    <details><summary>${t('Résultats récents','Recent results')}</summary>${resultsTable(current.rows.slice(-50).reverse())}</details>
    ${programs.length?assignments(programs):''}`;
}

function summaryView(data,rankings) {
  const {summaries,chosen,range,previous,drill}=data;
  const active=summaries.filter(entry=>entry.current.days>0);
  const total=summaries.reduce((n,entry)=>n+entry.current.seconds,0);
  const labels=[t('Profils autorisés','Shared profiles'),t('Actifs','Active'),t('Inactifs','Inactive'),t('Minutes cumulées','Total minutes')];
  const values=[summaries.length,active.length,summaries.length-active.length,Math.round(total/60*100)/100];
  const denied=chosen.filter(p=>!Array.isArray(p.history));
  const window=range.from==='0001-01-01'?t('Historique disponible','Available history'):interval(range.from,range.to);
  return `<div class="so-grid">${labels.map((label,i)=>`<div class="so-card so-coach-stat"><small>${label}</small>${counter(values[i])}</div>`).join('')}</div>
    ${muted(window+(previous?' · '+t('Comparaison avec le','Compared with')+' '+interval(previous.from,previous.to):''))}
    ${denied.length?muted(t('Entraînement privé','Private training')+' · '+denied.map(who).join(', ')):''}
    ${summaries.length?`<section class="so-card so-stack so-trend" data-coach-trend></section>
      ${progression(summaries)}
      ${table(metricNames(),summaries.map(p=>metrics(p).map(v=>h(String(v)))))}
      ${muted(t('Les programmes concernent la période entière, même si tu filtres les exercices. Les 1 000 derniers résultats de chaque compte sont disponibles.',
        'Program totals cover the period independently of the exercise filter. Up to 1,000 recent results per account are available.'))}
      ${rankings?ranking(summaries,drill):''}
      ${summaries.map(player=>`<details class="so-card" data-coach-player="${h(player.id)}"><summary>${who(player)}${player.rank?' · '+h(player.rank):''} · ${minutes(player.current.seconds)}</summary></details>`).join('')}
      <div class="so-row">${button('export:pdf',t('Exporter en PDF','Export PDF'),'primary')}${button('export:csv',t('Exporter en CSV','Export CSV'))}</div>`:''}
    ${muted(t('L’analyse d’impact sur VALORANT nécessite des parties autorisées par Riot. Une évolution en entraînement ne prouve pas un effet en compétition.',
      'Impact analysis requires match data authorized by Riot. Training changes alone do not prove an effect in competitive play.'))}`;
}

export function reportRows(data,feedback,focus={},format='csv') {
  const {range,previous,summaries,software}=data;
  const player=t('Joueur','Player'), trainer=t('Logiciel','Trainer'), exercise=t('Exercice','Exercise');
  const dates=[t('Du','From'),t('Au','To')];
  const rows=[[t('Période UTC','UTC period'),...dates],
    [t('Sélection','Selection'),previous?range.from:t('Historique disponible','Available history'),range.to]];
  if (previous) rows.push([t('Comparaison en minutes','Time comparison'),previous.from,previous.to]);
  rows.push([], [trainer,exercise],[software||t('Tous','All'),data.drillName||t('Tous','All')]);
  const selected=summaries.find(p=>p.id===focus.player);
  const scenario=selected?.current.scenarios.find(s=>s.key===focus.key);
  const metric=byMetric(scenario,focus.metric);
  if (metric?.count) {
    rows.push([], [t('Bilan de l’exercice affiché','Selected exercise summary')],
      [player,t('Scénario','Scenario'),t('Mesure','Metric'),t('Échantillon','Sample')],
      [selected.name,scenarioName(scenario),metricLabel(metric),sampleSize(metric)],
      [], [t('Moyenne','Mean'),t('Record','Best'),t('Écart type','Standard deviation'),t('Évolution','Change')],
      [number(metric.average),number(metric.record),number(metric.variation),measured(metric,metric.change,true)],
      [], [t('Dernier jour mesuré','Last measured day'),t('Prochaine séance','Next session')],
      [metric.daily.at(-1).date,advice(metric)]);
  }
  rows.push([], [t('Activité par joueur','Activity by player')],metricNames());
  const performance=[],plans=[],notes=[];
  const revised=new Set(feedback.map(n=>n.previous).filter(Boolean));
  const pdf=format==='pdf';
  const numeric=value=>pdf?number(value):value;
  for (const member of summaries) {
    rows.push(metrics(member));
    for (const s of member.current.scenarios) {
      const m=s===scenario && metric ? metric : s;
      const name=pdf?[scenarioName(s)]:[s.software,s.exercise,s.durationSeconds,s.difficulty??null,s.protocol??null];
      performance.push([member.name,...name,metricLabel(m),m.count,m.daily.length,numeric(m.record),numeric(m.average),
        numeric(m.variation),numeric(m.change),advice(m)]);
    }
    for (const a of member.programs) plans.push([member.name,a.name,a.starts,a.ends,status(a.progress.status),number(a.progress.percent)+' %']);
    for (const note of feedback) {
      if (note.player===member.id && note.kind==='report' && !revised.has(note.id) && note.period_start<=range.to && note.period_end>=range.from)
        notes.push([member.name,note.author_name,note.period_start,note.period_end,note.topic,note.comment]);
    }
  }
  if (performance.length) rows.push([], [t('Performances par exercice','Performance by exercise')], [method()],
    [player,...(pdf?[t('Scénario','Scenario')]:[trainer,exercise,'s',t('Difficulté','Difficulty'),t('Protocole','Protocol')]),
      t('Mesure','Metric'),'N',t('Jours','Days'),t('Record','Best'),t('Moyenne','Mean'),t('Écart type','Std. deviation'),t('Évolution','Change'),t('Conseil','Recommendation')],
    ...performance);
  if (plans.length) rows.push([], [t('Programmes de la période, tous exercices confondus','Programs during this period, across all exercises')],
    [player,t('Programme','Program'),...dates,t('État','Status'),t('Avancement','Progress')],...plans);
  if (notes.length) rows.push([], [t('Rapports du coach','Coaching reports')],
    [player,t('Auteur','Author'),...dates,t('Sujet','Topic'),t('Observations','Observations')],...notes);
  rows.push([], [t('Bilan limité aux profils partagés de cette page et aux 1 000 derniers résultats disponibles par joueur. Conseils indicatifs.',
    'Covers shared profiles on this page and up to 1,000 available results per player. Recommendations are indicative.')]);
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
    selection_changed:t('Les données partagées ont changé. Vérifie la sélection avant d’exporter.','Shared data changed. Check the selection before exporting.'),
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
  const focus={};
  // Reveal even the charts below a long coaching form when they first enter view.
  const observer=typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) if(isIntersecting) {
      observer.unobserve(target);
      if (target.isConnected && motionAllowed()) target.classList.add('so-chart-enter');
    }
  }) : null;
  signal.addEventListener('abort',()=>observer?.disconnect(),{once:true});
  let version=0, snapshot;
  const analysisForm=()=>root.querySelector('[data-coach-form="analysis"]');
  const openPlayers=()=>new Set([...root.querySelectorAll('[data-coach-player][open]')].map(node=>node.dataset.coachPlayer));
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
  function drawAnalysis(open=openPlayers()) {
    if (signal.aborted) return;
    const form=analysisForm();
    if (!form) return;
    const summary=root.querySelector('[data-coach-summary]');
    root.querySelector('.so-coach-error').hidden=true;
    let data;
    try { data=comparative(players,form); }
    catch(error) { summary.replaceChildren(); throw error; }
    observer?.disconnect();
    summary.innerHTML=summaryView(data,rankings);
    const trend=summary.querySelector('[data-coach-trend]');
    if (trend) renderTrend(trend,data.summaries,focus);
    bindVolume(summary,focus);
    if (motionAllowed()) for(const area of summary.querySelectorAll('.so-trend:not([hidden]),.so-volume'))
      observer?.observe(area);
    // Build the large per-player tables only when expanded.
    summary.querySelectorAll('[data-coach-player]').forEach((details,i)=>{
      function populate() {
        if (!details.open) return;
        details.removeEventListener('toggle',populate);
        details.insertAdjacentHTML('beforeend',playerDetails(data.summaries[i]));
      }
      if (open.has(details.dataset.coachPlayer)) { details.open=true; populate(); }
      else details.addEventListener('toggle',populate);
    });
    animate(summary);
    return data;
  }
  async function roster() {
    const request=++version;
    let result;
    try {
      result=comparison ? await call('coach.compare',{ids:params.ids}) : await api('roster',{offset:page*10});
    } catch (error) {
      if (request===version && !signal.aborted && ['not_allowed','forbidden'].includes(error.code||error.message)) {
        players=[];
        snapshot=null;
        root.querySelector('#so-scenarios')?.replaceChildren();
        root.querySelector('[data-coach-analysis]')?.replaceChildren();
      }
      throw error;
    }
    if (signal.aborted || request!==version) return;
    const next=JSON.stringify(result);
    const changed=next!==snapshot;
    snapshot=next;
    players=result.players;
    rankings=comparison || result.rankings;
    more=result.more;
    return changed;
  }
  function savedStats() {
    const form=analysisForm();
    if (!form) return;
    return {filters:new FormData(form),open:openPlayers()};
  }
  function drawStats(saved) {
    if (signal.aborted) return;
    const area=root.querySelector('[data-coach-analysis]');
    if (!area) return;
    const suggestions=root.querySelector('#so-scenarios');
    if (suggestions) {
      const names=new Set(players.flatMap(p=>(p.history||[]).map(r=>r.exercise).filter(Boolean)));
      suggestions.innerHTML=[...names].slice(0,200).map(name=>option(name,name)).join('');
    }
    const paging=page||more;
    area.innerHTML=`${paging ? `<div class="so-row">${page ? button('prev',t('Précédent','Previous')):''}
      ${muted(t('Analyse du groupe affiché','Current group only')+' · '+(page+1))}
      ${more?button('next',t('Suivant','Next')):''}</div>`:''}
      ${!comparison&&can('staff')?`<label class="so-coach-check"><input type="checkbox" data-coach-ranking ${rankings?'checked':''}>
        ${t('Activer les classements pour les membres avec accès aux statistiques','Enable rankings for members with statistics access')}</label>`:''}
      ${reportControls(players)}`;
    const form=area.querySelector('form');
    for (const key of ['period','player','software','from','to']) {
      if (!saved?.filters.has(key)) continue;
      const field=form.elements[key],value=saved.filters.get(key);
      if (!field.options || Array.from(field.options).some(o=>o.value===value)) field.value=value;
    }
    const custom=form.querySelector('[data-coach-period]');
    custom.hidden=custom.disabled=form.elements.period.value!=='custom';
    filterScenarios(form,players);
    const exercise=saved?.filters.get('exercise');
    if (exercise && Array.from(form.elements.exercise.options).some(o=>o.value===exercise)) form.elements.exercise.value=exercise;
    return drawAnalysis(saved?.open);
  }
  async function exportData() {
    const changed=await roster();
    if (signal.aborted) return;
    const saved=savedStats();
    const data=changed?drawStats(saved):comparative(players,analysisForm());
    const form=analysisForm();
    if (!data.summaries.length || (changed && ['player','software','exercise'].some(key=>
      saved.filters.get(key)!==form.elements[key].value))) throw Error('selection_changed');
    return data;
  }
  async function show() {
    const saved=savedStats();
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
      drawStats(saved);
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
    const limited=members.length<info.team.size || members.length>100;
    display(`<div class="so-row"><h3>${h(info.team.name)}</h3>${button('teams',t('Mes équipes','My teams'))}
      ${button('mine',t('Mes programmes','My programs'))}</div>
      ${limited && (can('routines')||can('reports'))?muted(t('La sélection se limite aux membres visibles. Vérifie les destinataires.','Selection is limited to visible members. Check recipients.')):''}
      <datalist id="so-scenarios"></datalist>
      ${can('routines')?programForm(members,false)+programForm(members,true):''}
      ${can('reports')?`<div data-coach-editor>${feedbackForm(members,can('staff'))}</div>`:''}
      ${can('stats')?`<div class="so-stack" data-coach-analysis></div>`:''}
      ${can('reports')?card(t('Évaluations et rapports','Reviews and reports'),feedbackList(feedback,true)):''}`);
    drawStats(saved);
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
        if (node.name==='software' || node.name==='player') filterScenarios(form,players);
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
          try { await roster(); drawStats(savedStats()); } catch(e) { page=original; throw e; }
          return;
        }
        case 'export': {
          // Recheck sharing before exporting, including for previously opened tabs.
          const [data,notes]=await Promise.all([exportData(),can('reports') && api('feedback')]);
          if (signal.aborted) return;
          return ctx.exportReport({title:heading,rows:reportRows(data,notes?.items||[],focus,id)},id);
        }
      }
    });
  },{signal});
  await show();
  // Refresh only the analysis while the coach edits a program or writes a note.
  if (!mine && (comparison || can('stats')) && root.querySelector('[data-coach-analysis]')) {
    return async () => {
      if (busy || signal.aborted) return;
      if (await roster()) drawStats(savedStats());
    };
  }
}
