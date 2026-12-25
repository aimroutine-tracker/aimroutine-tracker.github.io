/* V14 progress: only validated user-recorded sessions, no fabricated analytics. */
import {accuracyChart,frequencyChart,skillChart} from './progress-charts.mjs';
import {normalizeStore,computeStats,STORAGE_KEY} from './training-core-v5.mjs';
import {validUid,scopedKey} from './cloud-core-v7.mjs';
import {synchronize} from './cloud-sync-v7.mjs';
import {progressPeriod,progressScenarioOptions,filterProgressSessions,progressComparison} from './progress-core.mjs?v=3';
const $=s=>document.querySelector(s);
const en=()=>document.documentElement.lang==='en';
const tr=(fr,english)=>en()?english:fr;
const fmt=n=>Number(n).toLocaleString(en()?'en-GB':'fr-FR',{maximumFractionDigits:1});
const source=document.getElementById('v14-source-message');
const sourceStatus=document.getElementById('v14-source-status');
const signIn=document.getElementById('v14-source-signin');
const filterPanel=$('#v14-progress-filters');
const toolFilter=$('#v14-progress-tool');
const scenarioFilter=$('#v14-progress-scenario');
const rangeFilter=$('#v14-progress-range');
const authStorageKey='sb-lmzswtzboobpokumxzhy-auth-token';
let sessions=[],goal=3,readable=false,syncPending=false,loadVersion=0,loaded=false;
const locale=()=>en()?'en-GB':'fr-FR';
const toolLabel=tool=>tool==='Non précisé'?tr('Non renseigné','Not specified'):tool;
const focusLabels={
 flick:['Premier tir','First shot'],tracking:['Tracking','Tracking'],
 micro:['Micro-corrections','Micro-adjustments'],control:['Contrôle','Control']
};
function updateFilter(select,allLabel,options){
 const previous=select.value;
 select.replaceChildren(new Option(allLabel,''),
  ...options.map(({label,value})=>new Option(label,value)));
 select.value=options.some(option=>option.value===previous)?previous:'';
 select.disabled=options.length===0;
}

function refreshFilters(){
 const {sessions:history}=progressPeriod(sessions,0);
 filterPanel.hidden=history.length===0;
 const compare=new Intl.Collator(locale()).compare;
 const tools=[...new Set(history.map(session=>session.tool))]
  .map(value=>({label:toolLabel(value),value}))
  .sort((a,b)=>compare(a.label,b.label));
 updateFilter(toolFilter,tr('Tous les logiciels','All tools'),tools);

 const tool=toolFilter.value;
 const scenarios=progressScenarioOptions(history,tool)
  .map(({name,value,tool:scenarioTool})=>({value,label:tool?name:name+' · '+toolLabel(scenarioTool)}))
  .sort((a,b)=>compare(a.label,b.label));
 updateFilter(scenarioFilter,tr('Tous les scénarios','All scenarios'),scenarios);
}

function blank(el,fr,english){
 el.replaceChildren();
 const p=document.createElement('p');p.className='v14-chart-empty';
 p.textContent=tr(fr,english);el.append(p);
}
function recentSessions(items){
 const root=$('#v14-p-recent');
 if(!items.length)return blank(root,'Aucune séance à afficher.','No sessions to show.');
 const dates=new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',year:'numeric'});
 const list=document.createElement('ul');
 list.className='ar-progress-sessions';
 const latest=items.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);
 for(const session of latest){
  const row=document.createElement('li');
  const details=document.createElement('div');
  const name=document.createElement('strong');
  name.textContent=session.scenario||tr(...focusLabels[session.focus]);
  const meta=document.createElement('small');
  const date=document.createElement('time');
  date.dateTime=session.date;
  date.textContent=dates.format(new Date(session.date));
  const tool=session.tool==='Non précisé'?'':' · '+session.tool;
  meta.append(date,tool+' · '+fmt(session.minutes)+' min');
  details.append(name,meta);
  row.append(details);
  if(session.accuracy!==null){
   const score=document.createElement('span');
   score.className='ar-progress-score';
   score.textContent=fmt(session.accuracy)+' %';
   score.title=tr('Précision saisie','Reported accuracy');
   row.append(score);
  }
  list.append(row);
 }
 root.replaceChildren(list);
}
function renderComparison(items){
 const panel=$('#v14-p-comparison');
 const summary=$('#v14-compare-message');
 const data=$('#v14-compare-data');
 const result=progressComparison(items,scenarioFilter.value);
 panel.dataset.comparison=result.status;
 data.hidden=result.status!=='ready';
 if(result.status!=='ready'){
  for(const id of ['previous','recent','delta'])$('#v14-compare-'+id).textContent='—';
  if(result.status==='select')summary.textContent=tr('Sélectionne un scénario nommé pour comparer des résultats équivalents.','Select a named scenario to compare like-for-like scores.');
  else if(result.status==='mixed')summary.textContent=tr('Les six dernières séances mélangent plusieurs compétences. Compare des séances réalisées avec le même objectif.','The last six sessions mix training skills. Compare sessions performed with the same focus.');
  else summary.textContent=tr('Résultats exploitables : '+result.count+' / 6. Enregistre six précisions sur ce scénario dans la période sélectionnée.','Usable results: '+result.count+' / 6. Record six accuracy scores for this scenario within the selected period.');
  return;
 }
 const signed=result.delta>0?'+':'';
 $('#v14-compare-previous').textContent=fmt(result.previous)+' %';
 $('#v14-compare-recent').textContent=fmt(result.recent)+' %';
 $('#v14-compare-delta').textContent=signed+fmt(result.delta)+' '+tr('pts','pts');
 summary.textContent=tr('Comparaison des six dernières séances notées dans cette sélection. Garde les mêmes réglages et la même difficulté.','Comparing the latest six scored sessions in this selection. Keep the settings and difficulty consistent.');
}
function render(){
 const period=Number(rangeFilter.value)||0;
 const now=new Date();
 const selected=filterProgressSessions(sessions,toolFilter.value,scenarioFilter.value);
 const {sessions:subset,buckets}=progressPeriod(selected,period,now);
 const stats=computeStats(subset,goal,now),all=computeStats(sessions,goal,now);
 const percent=x=>x===null?'—':fmt(x)+' %';
 $('#v14-p-average').textContent=percent(stats.avg);
 $('#v14-p-minutes').textContent=fmt(stats.minutes);
 $('#v14-p-sessions').textContent=fmt(stats.count);
 $('#v14-p-streak').textContent=String(all.streak);
 $('#v14-p-best').textContent=percent(stats.best);
 $('#v14-p-week').textContent=String(all.week);
 $('#v14-p-goal').textContent=all.week+' / '+all.goal;
 $('#v14-p-goalbar').style.width=Math.min(100,Math.round(all.week/all.goal*100))+'%';
 accuracyChart($('#v14-p-line'),subset);
 if(!sessions.length){
  const demo=document.createElement('a');
  demo.className='progress-text-action';demo.href='index.html#insights';
  demo.textContent=tr('Explorer la démo interactive →','Explore the interactive demo →');
  $('#v14-p-line .pc-empty')?.append(demo);
 }
 frequencyChart($('#v14-p-bars'),buckets,now);
 skillChart($('#v14-p-distribution'),subset,focusLabels);
 recentSessions(subset);renderComparison(subset);
}
async function load(){
 const version=++loadVersion;
 let key=null,pending=false;
 try{
  if(localStorage.getItem(authStorageKey)){
   const {supabase}=await import('./cloud-client-v7.mjs');
   const {data,error}=await supabase.auth.getSession();
   const uid=data?.session?.user?.id;
   if(!error&&validUid(uid)){
    const verified=await supabase.auth.getUser();
    if(!verified.error&&verified.data?.user?.id===uid){
     key=scopedKey(STORAGE_KEY,uid);
     try{await synchronize(supabase,uid)}catch{pending=true}
    }
   }
  }
 }catch{key=null;}
 if(version!==loadVersion)return;
 loaded=true;readable=key!==null;syncPending=pending;sessions=[];goal=3;
 if(readable){
  try{const raw=JSON.parse(localStorage.getItem(key)||'null');const clean=normalizeStore(raw,null);sessions=clean.sessions;goal=clean.weeklyGoal;}catch{}
 }
 refreshFilters();
 renderSource();
 render();
}
function renderSource(){
 sourceStatus.dataset.source=readable?(syncPending?'pending':'current'):'guest';
 source.textContent=readable?
  (syncPending?tr('Synchronisation en attente · Dernières données disponibles de ton compte','Cloud sync pending · Showing your latest available account data'):tr('Compte connecté · Séances web synchronisées','Signed in · Web sessions synced')):
  tr('Connecte-toi pour retrouver tes séances et tes statistiques.','Sign in to see your sessions and statistics.');
 signIn.hidden=readable;
}
function renderLanguage(){
 const captions=[tr('7 jours','7 days'),tr('30 jours','30 days'),tr('90 jours','90 days'),tr('Tout','All')];
 [...rangeFilter.options].forEach((option,index)=>{option.textContent=captions[index]});
 $('.r19-range-buttons')?.setAttribute('aria-label',tr('Période des statistiques','Statistics period'));
 if(loaded){renderSource();refreshFilters();render();}
}
rangeFilter.addEventListener('change',render);
toolFilter.addEventListener('change',()=>{refreshFilters();render()});
scenarioFilter.addEventListener('change',render);
new MutationObserver(renderLanguage).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('storage',event=>{
 if(event.key===authStorageKey||event.key===null){
  if(readable){readable=false;syncPending=false;sessions=[];goal=3;renderSource();refreshFilters();render();}
  void load();
 }else if(event.key?.includes(STORAGE_KEY))void load();
});
window.addEventListener('focus',()=>void load());
window.addEventListener('online',()=>void load());
renderLanguage();
void load();
