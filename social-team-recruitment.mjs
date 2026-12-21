import {escapeHTML as h,t} from './social-ui.mjs';
import {positionName,positions,openPositions,roleKey} from './social-team-kit.mjs';

const labels=()=>({
  level:t('Rang ou niveau','Rank or level'),
  region:t('Région','Region'),
  language:t('Langue','Language'),
  availability:t('Disponibilités','Availability'),
  position:t('Poste','Position')
});
const hints=()=>({
  level:t('Diamant','Diamond'),region:'EU',language:t('Français','English'),
  availability:t('Samedi, 20 h CET','Saturday, 8 pm CET')
});
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');

export function matchesCandidate(player,filters){
  return Object.entries(filters).every(([key,value])=>{
    if(!value)return true;
    if(key==='position')return player.position===value;
    if(key==='query')return norm(player.name).includes(norm(value));
    return norm(player[key]).includes(norm(value));
  });
}

// Compare only what the applicant explicitly submitted. A shared label
// is a point in common, not a prediction of performance or attendance.
export function candidateMatches(team,app){
  const wanted=openPositions(team);
  const fields=['level','region','language','availability'];
  const matches=fields.filter(k=>norm(app[k])&&norm(team.settings?.[k])===norm(app[k]));
  if(wanted.includes(app.position))matches.unshift('position');
  return matches;
}

export function recruitFields(values={},apply=false){
  const l=labels(),examples=hints();
  return `<div class="st-criteria">
    <label>${l.position}<select name="position">
      <option value="">${apply?t('À discuter','Open to offers'):t('Tous les postes','All positions')}</option>
      ${positions.map(key=>`<option value="${key}" ${values.position===key?'selected':''}>${positionName(key)}</option>`).join('')}
    </select></label>
    ${Object.entries(examples).map(([key,hint])=>`<label>${l[key]}<input name="${key}" placeholder="${hint}" maxlength="${key==='availability'?160:50}" value="${h(values[key])}"></label>`).join('')}
  </div>`;
}

export function applicantPanel(info){
  if(!info.applications.length)return `<p class="so-muted">${t('Aucune candidature en attente.','No pending applications.')}</p>`;
  return `<div class="so-stack st-applicants">
    <form class="so-stack" data-app-filters>
      <label>${t('Rechercher une candidature','Search applicants')}<input type="search" name="query" maxlength="80" placeholder="${t('Pseudo','Name')}"></label>
      ${recruitFields()}
      <div class="so-row"><button type="reset" class="so-btn">${t('Effacer les filtres','Clear filters')}</button>
      <span class="so-muted" aria-live="polite" data-app-count></span></div>
    </form>
    <p class="so-muted">${t('Les suggestions privilégient les points communs entre la fiche de l’équipe et les réponses des candidats.','Suggestions rank the details applicants share in common with the team profile.')}</p>
    <div data-app-results class="so-stack"></div>
  </div>`;
}

export function bindApplicants(root,info,signal){
  const form=root.querySelector('[data-app-filters]');
  if(!form)return;
  const l=labels();
  const candidates=info.applications.map(person=>({person,shared:candidateMatches(info.team,person)}))
    .sort((a,b)=>b.shared.length-a.shared.length);
  const render=()=>{
    const fields=Object.fromEntries(new FormData(form));
    const show=candidates.filter(c=>matchesCandidate(c.person,fields));
    root.querySelector('[data-app-count]').textContent=show.length+' / '+candidates.length;
    root.querySelector('[data-app-results]').innerHTML=show.map(({person:p,shared})=>`
      <article class="so-card so-stack">
        <div class="so-row"><strong>${h(p.name)}</strong>${shared.length?`<span class="so-pill">${t('Suggestion','Suggested')} · ${shared.length}/5</span>`:''}</div>
        <div class="so-row">${Object.keys(l).filter(k=>p[k]).map(k=>`<span class="so-pill ${shared.includes(k)?'st-fit':''}">${shared.includes(k)?'✓ ':''}${l[k]} · ${k==='position'?positionName(p[k]):h(p[k])}</span>`).join('')}</div>
        <small>${h(p.publicId)}</small>${p.message?`<p dir="auto">${h(p.message)}</p>`:''}
        <div class="so-row">
          <button type="button" class="so-btn primary" data-team-do="approve" data-value="${h(p.id)}">${t('Accepter','Accept')}</button>
          <button type="button" class="so-btn" data-team-do="reject" data-value="${h(p.id)}">${t('Refuser','Decline')}</button>
        </div>
      </article>`).join('')||`<p>${t('Aucune candidature pour ces critères.','No applicants match these filters.')}</p>`;
  };
  form.addEventListener('submit',e=>{e.preventDefault();render()},{signal});
  form.addEventListener('input',render,{signal});
  form.addEventListener('reset',()=>queueMicrotask(()=>{if(!signal.aborted)render()}),{signal});
  render();
  return key=>{form.elements.position.value=roleKey(key);render()};
}
