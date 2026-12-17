/* Local demonstration only. No fetch, OAuth redirect, cookies or persistence. */
import {DEMO_ID,DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoScoreboard,demoRounds,advancedDemoMetrics,DEMO_ACT,demoRankSummary,demoWeaponStats,aimPerformanceScore,DEMO_PEERS,demoPeerMatches,searchDemoProfiles,roleMetrics,hitDistribution,rankPresentation,groupMatchesByDate,performanceSeries,sortedWeaponStats,demoScopeAvailable} from './riot-demo-core-v1.mjs?v=12';
import {CATALOG,catalogArtwork,AGENT_ROLES,rankArtwork} from './valorant-catalog-v1.mjs?v=6';
const $=id=>document.getElementById(id);
const root=$('riot-demo');
if(root){
 const tr=(fr,en)=>document.documentElement.lang==='en'?en:fr;
 const format=(n,d=1,suffix='')=>n===null?'—':new Intl.NumberFormat(tr('fr-FR','en-GB'),{maximumFractionDigits:d,minimumFractionDigits:d}).format(n)+suffix;
 const state={linked:false,public:false,aggregate:false,query:'',page:0};
 const PAGE_SIZE=8;
 $('rd-trend-metric').append(new Option('ACS','acs'),new Option('ADR','adr'));
 const status=$('rd-status'),consent=$('rd-consent'),link=$('rd-link'),workspace=$('rd-workspace');
 const publicBox=$('rd-public'),aggregateBox=$('rd-aggregate'),query=$('rd-query');
 const filters=['map','agent','weapon'];
 const names={map:()=>tr('Toutes les cartes','All maps'),agent:()=>tr('Tous les agents','All agents'),weapon:()=>tr('Toutes les armes','All weapons')};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
// Optimized local artwork from Riot official website and VALORANT Wiki.
 const picture=(kind,name,cls,eager=false)=>{
  const src=catalogArtwork(kind,name);
  const wrap=el('span',undefined,cls+' rd-catalog-art');wrap.setAttribute('aria-hidden','true');
  if(!src){wrap.classList.add('rd-art-missing');wrap.textContent=name;return wrap;}
  if(kind==='map'||kind==='weapon'){
   const img=el('img',undefined,kind==='map'?'rd-map-banner':'rd-weapon-image');img.width=src.width;img.height=src.height;img.alt='';img.loading=eager?'eager':'lazy';img.decoding='async';img.src=src.file;wrap.append(img);return wrap;
  }
  const sprite=el('span',undefined,'rd-sprite');
  sprite.style.backgroundImage='url("'+src.file+'")';sprite.style.backgroundSize=src.size;sprite.style.backgroundPosition=src.position;
  wrap.append(sprite);return wrap;
 };
 for(const key of filters){
  const field=$('rd-'+key);
  for(const name of CATALOG[key])field.append(new Option(name,name));
 }

 // Profile overview, using only the existing fictional matches.
 const profile=el('section',undefined,'rd-profile riot311-card'),title=el('h3'),meta=el('p',undefined,'rd-small'),header=el('div',undefined,'rd-profile-header'),identity=el('div',undefined,'rd-profile-identity'),periodLabel=el('label'),periodText=el('span'),period=el('select'),nav=el('div',undefined,'rd-profile-nav'),body=el('div',undefined,'rd-profile-body');
 period.id='rd-profile-period';periodLabel.htmlFor=period.id;periodLabel.append(periodText,period);for(const n of [0,5,10,20])period.append(new Option(String(n),String(n)));
 const actLabel=el('label'),actText=el('span'),act=el('select');act.id='rd-profile-act';actLabel.htmlFor=act.id;actLabel.append(actText,act);act.append(new Option('V26 Act VI',DEMO_ACT),new Option('V26 Act V','V26-5'));act.addEventListener('change',()=>{state.page=0;render()});
 const platformLabel=el('label'),platformText=el('span'),platform=el('select'),modeLabel=el('label'),modeText=el('span'),mode=el('select'),scopeNote=el('p',undefined,'rd-scope-note rd-small');
 platform.id='rd-profile-platform';mode.id='rd-profile-playlist';platformLabel.htmlFor=platform.id;modeLabel.htmlFor=mode.id;
 platformLabel.append(platformText,platform);modeLabel.append(modeText,mode);
 for(const key of ['pc','console'])platform.append(new Option(key,key));
 for(const key of ['competitive','unrated','swiftplay','deathmatch','team-deathmatch','spike-rush','premier'])mode.append(new Option(key,key));
 scopeNote.setAttribute('role','status');
 const availableScope=()=>demoScopeAvailable(platform.value,mode.value,act.value);
 for(const field of [platform,mode])field.addEventListener('change',()=>{state.page=0;render()});
 const avatar=el('span','DA','rd-profile-avatar'),identityCopy=el('div',undefined,'rd-profile-identity-copy');avatar.setAttribute('aria-hidden','true');identityCopy.append(title,meta);identity.append(avatar,identityCopy);header.append(identity,nav,platformLabel,modeLabel,actLabel,periodLabel,scopeNote);profile.append(header,body);workspace.insertBefore(profile,workspace.children[2]);
 const views=['overview','matches','agent','map','weapon','progress','analysis','advanced','rank','weaponDetail','score','compare'];let active='overview',profileMetric='kd',weaponSort='kills',sortMetric='count',goals={kd:1,hs:30},peerId=DEMO_PEERS[0];
 const label=k=>({overview:tr('Vue d’ensemble','Overview'),matches:tr('Parties','Matches'),agent:tr('Agents','Agents'),map:tr('Cartes','Maps'),weapon:tr('Armes principales','Main weapons'),progress:tr('Progression','Progress'),analysis:tr('Analyse AIM','Aim analysis'),advanced:tr('Statistiques avancées','Advanced statistics'),rank:tr('Classement','Rank'),weaponDetail:tr('Armes détaillées','Weapon stats'),score:tr('Score AimRoutine','AimRoutine score'),compare:tr('Comparaison','Compare')})[k];
 const tabs=views.map(k=>{const b=el('button',undefined,'rd-profile-tab');b.type='button';b.addEventListener('click',()=>{active=k;render()});nav.append(b);return b;});
 nav.setAttribute('role','group');period.addEventListener('change',()=>{state.page=0;render()});
 // Only allowlisted, non-identifying demo filter preferences are written to the URL.
 // Consent, search text, account identity and comparison profile are never serialized.
 const urlFields=()=>[['platform',platform,'pc'],['playlist',mode,'competitive'],['season',act,DEMO_ACT],['period',period,'0'],...filters.map(k=>[k,$('rd-'+k),''])];
 function readDemoUrl(){
  const url=new URL(location.href);
  for(const [key,field,fallback] of urlFields()){
   const value=url.searchParams.get('rd-'+key);
   field.value=[...field.options].some(o=>o.value===value)?value:fallback;
  }
  const view=url.searchParams.get('rd-view');active=views.includes(view)?view:'overview';state.page=0;
 }
 function syncDemoUrl(clear=false){
  const url=new URL(location.href);
  for(const [key,field,fallback] of urlFields()){
   if(clear||field.value===fallback)url.searchParams.delete('rd-'+key);else url.searchParams.set('rd-'+key,field.value);
  }
  if(clear||active==='overview')url.searchParams.delete('rd-view');else url.searchParams.set('rd-view',active);
  if(url.href!==location.href)history.replaceState(history.state,'',url.href);
 }

 function stat(label,value){const b=el('div',undefined,'rd-profile-stat');b.append(el('small',label),el('strong',value));return b;}
 function panel(label){const p=el('section',undefined,'rd-profile-panel');p.append(el('h4',label));return p;}
 function bar(v){const t=el('div',undefined,'rd-profile-track'),f=el('span');t.setAttribute('aria-hidden','true');f.style.setProperty('--rd-fill',Math.max(0,Math.min(100,v??0))+'%');t.append(f);return t;}
 // Reference-aligned tables: local scrolling, real table semantics and filter-aware rows.
 function compactTable(headers,caption){
  const scroll=el('div',undefined,'rd-ref-table-scroll'),table=el('table',undefined,'rd-ref-table'),thead=el('thead'),header=el('tr'),tbody=el('tbody');
  scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',caption);
  table.setAttribute('aria-label',caption);
  for(const name of headers){const th=el('th',name);th.scope='col';header.append(th);}
  thead.append(header);table.append(thead,tbody);scroll.append(table);
  return {scroll,table,tbody};
 }
 function cell(row,value,key){
  const td=el('td');if(key)td.dataset.metric=key;td.append(el('strong',value));row.append(td);return td;
 }
 function rowName(row,k,name,subtitle){
  const th=el('th'),button=el('button',undefined,'rd-ref-row-name'),words=el('span',undefined,'rd-ref-name-label');th.scope='row';button.type='button';
  button.setAttribute('aria-label',tr('Filtrer : ','Filter: ')+name);
  words.append(el('strong',name));if(subtitle)words.append(el('small',subtitle));
  button.append(picture(k,name,k==='weapon'?'rd-weapon-art':k==='agent'?'rd-portrait':'rd-profile-map'),words);
  button.addEventListener('click',()=>{$('rd-'+k).value=name;state.page=0;active='matches';render()});th.append(button);row.append(th);
 }
 function groupPanel(rows,k){
  const card=panel(k==='weapon'?tr('Parties par arme principale','Matches by main weapon'):label(k)),groups=matchGroups(rows,k).sort((a,b)=>(b[sortMetric]??-1)-(a[sortMetric]??-1)||b.count-a.count||a.label.localeCompare(b.label));
  card.classList.add('rd-ref-panel');
  const l=el('label',undefined,'rd-profile-sort'),s=el('select');l.append(el('span',tr('Trier par','Sort by')),s);
  const choices=[['count',tr('Parties','Matches')],['kd','K/D'],['hs','HS %'],['acs','ACS'],['adr','ADR'],['winRate',tr('Taux de victoire','Win rate')]];
  for(const [v,t] of choices)s.append(new Option(t,v));s.value=sortMetric;s.addEventListener('change',()=>{sortMetric=s.value;render();body.querySelector('.rd-profile-sort select')?.focus();});card.append(l);
  if(!groups.length){card.append(el('p',tr('Aucune donnée.','No data.')));return card;}
  const isMap=k==='map',isAgent=k==='agent';
  const headers=isMap?[tr('Carte','Map'),tr('Meilleurs agents','Top agents'),tr('Victoire %','Win %'),tr('Victoires','Wins'),tr('Défaites','Losses'),'K/D','ADR','ACS','DDA','HS %']:[isAgent?'Agent':tr('Arme','Weapon'),...(isAgent?[tr('Temps joué','Time played')]:[]),tr('Parties','Matches'),tr('Victoire %','Win %'),'K/D','ADR','ACS','DDA','HS %'];
  const {scroll,table,tbody}=compactTable(headers,label(k));table.dataset.kind=k;
  for(const g of groups){
   const row=el('tr',undefined,'rd-profile-group rd-ref-group-row');row.dataset.group=g.label;
   rowName(row,k,g.label,isAgent?roleLabel(AGENT_ROLES[g.label]):null);
   if(isMap){
    const sample=rows.filter(m=>m.map===g.label),wins=sample.filter(m=>m.won).length,td=el('td'),agents=el('div',undefined,'rd-ref-top-agents');
    for(const a of matchGroups(sample,'agent').slice(0,3)){const item=el('span',undefined,'rd-ref-top-agent');item.title=a.label+' · '+format(a.winRate,1,'%');item.setAttribute('aria-label',item.title);item.append(picture('agent',a.label,'rd-portrait'),el('small',format(a.winRate,0,'%')));agents.append(item);}
    td.append(agents);row.append(td);cell(row,format(g.winRate,1,'%'),'winRate');cell(row,String(wins),'wins');cell(row,String(sample.length-wins),'losses');
   }else{if(isAgent)cell(row,'—','time');cell(row,String(g.count),'count');cell(row,format(g.winRate,1,'%'),'winRate');}
   cell(row,format(g.kd,2),'kd');cell(row,format(g.adr,1),'adr');cell(row,format(g.acs,1),'acs');cell(row,'—','dda');cell(row,format(g.hs,1,'%'),'hs');tbody.append(row);
  }
  card.append(scroll,el('p',tr('— : mesure non fournie par la simulation (durée ou dégâts subis). Clique sur un nom pour filtrer les parties.','—: measurement not supplied by the fixture (duration or damage received). Select a name to filter matches.'),'rd-small'));
  if(k==='weapon')card.append(el('p',tr('Parties classées par arme principale ; pas des statistiques de tirs par arme.','Matches grouped by main weapon; not per-weapon shot statistics.'),'rd-small'));
  return card;
 }
 const weaponCategories={sidearms:['Classic','Shorty','Frenzy','Ghost','Sheriff','Bandit'],shotguns:['Bucky','Judge'],smgs:['Stinger','Spectre'],rifles:['Bulldog','Guardian','Phantom','Vandal','Warden'],heavy:['Ares','Odin'],snipers:['Marshal','Outlaw','Operator'],melee:['Tactical Knife']};
 let weaponCategory='all',weaponTableSort='kills';
 function weaponReferencePanel(rows){
  const card=panel(tr('Armes','Weapons'));card.classList.add('rd-ref-panel');
  const groups=demoWeaponStats(rows),categories=[['all',tr('Toutes les armes','All weapons')],['sidearms',tr('Pistolets','Sidearms')],['shotguns',tr('Fusils à pompe','Shotguns')],['smgs','SMG'],['rifles',tr('Fusils','Rifles')],['heavy',tr('Armes lourdes','Heavy weapons')],['snipers',tr('Fusils de précision','Sniper rifles')],['melee',tr('Mêlée','Melee')]];
  if(!groups.length){card.append(el('p',tr('Aucune donnée.','No data.')));return card;}
  const top=el('div',undefined,'rd-ref-weapon-top');
  for(const [i,g] of groups.slice(0,3).entries()){const item=el('div',undefined,'rd-ref-weapon-card');item.append(el('small','#'+(i+1)),picture('weapon',g.weapon,'rd-weapon-art'),el('strong',g.weapon),el('span',g.kills+' '+tr('kills','kills')+' · '+format(g.hs,1,'%')+' HS'));top.append(item);}
  card.append(top);
  const cats=el('div',undefined,'rd-ref-categories');cats.setAttribute('role','group');cats.setAttribute('aria-label',tr('Catégorie d’arme','Weapon category'));
  for(const [key,name] of categories){const b=el('button',name,'rd-profile-tab');b.type='button';b.dataset.category=key;b.setAttribute('aria-pressed',String(weaponCategory===key));b.addEventListener('click',()=>{weaponCategory=key;render();body.querySelector('[data-category="'+key+'"]')?.focus()});cats.append(b);}
  const l=el('label',undefined,'rd-ref-weapon-sort'),s=el('select');s.id='rd-ref-weapon-sort';l.htmlFor=s.id;l.append(el('span',tr('Trier par','Sort by')),s);
  for(const [key,name] of [['kills',tr('Éliminations','Kills')],['hs','HS %'],['damage',tr('Dégâts','Damage')],['matches',tr('Parties','Matches')],['hits',tr('Impacts','Hits')]])s.append(new Option(name,key));s.value=weaponTableSort;s.addEventListener('change',()=>{weaponTableSort=s.value;render();$('rd-ref-weapon-sort')?.focus()});
  card.append(cats,l);
  const {scroll,table,tbody}=compactTable([tr('Arme','Weapon'),tr('Kills','Kills'),tr('Morts','Deaths'),'HS %',tr('Dégâts','Damage'),tr('Parties','Matches'),tr('Impacts','Hits'),tr('Distance max.','Longest distance')],tr('Statistiques par arme','Weapon statistics'));table.dataset.kind='weapon-events';
  const selected=sortedWeaponStats(rows,weaponTableSort).filter(g=>weaponCategory==='all'||weaponCategories[weaponCategory]?.includes(g.weapon));
  for(const g of selected){const row=el('tr',undefined,'rd-ref-weapon-row');row.dataset.weapon=g.weapon;const th=el('th'),name=el('span',undefined,'rd-ref-row-name'),words=el('span',undefined,'rd-ref-name-label');th.scope='row';const category=categories.find(([key])=>weaponCategories[key]?.includes(g.weapon))?.[1]??'';words.append(el('strong',g.weapon),el('small',category));name.append(picture('weapon',g.weapon,'rd-weapon-art'),words);th.append(name);row.append(th);
   cell(row,String(g.kills),'kills');cell(row,'—','deaths');cell(row,format(g.hs,1,'%'),'hs');cell(row,String(g.damage),'damage');cell(row,String(g.matches),'matches');cell(row,String(g.hits),'hits');cell(row,'—','distance');tbody.append(row);
  }
  if(!selected.length)card.append(el('p',tr('Aucune observation pour cette catégorie.','No observations for this category.')));
  card.append(scroll,el('p',tr('Événements fictifs. Morts par arme, distance et économie des équipements : données indisponibles.','Fictional events. Per-weapon deaths, distance and loadout economy: unavailable.'),'rd-small'));
  return card;
 }
 function performanceActPanel(rows){
  const card=panel(tr('Performance par acte','Performance by act'));card.classList.add('rd-ref-panel');
  if(!rows.length){card.append(el('p',tr('Aucune donnée pour cette sélection.','No data for this selection.')));return card;}
  const m=matchMetrics(rows),r=rankPresentation(demoRankSummary(act.value)),top=matchGroups(rows,'agent')[0],{scroll,tbody}=compactTable([tr('Saison','Season'),tr('Acte','Act'),tr('Rang final observé','Observed end rank'),tr('Temps joué','Time played'),tr('Parties','Matches'),tr('Victoires %','Win %'),'K/D','HS %',tr('Agent principal','Top agent')],tr('Performance par acte','Performance by act'));
  const row=el('tr'),th=el('th','V26');th.scope='row';row.append(th);cell(row,'V26 · A6','act');const rankCell=el('td'),rankName=el('span',undefined,'rd-rank-history-name'),icon=rankIcon(r?.current);if(icon)rankName.append(icon);rankName.append(el('strong',rankLabel(r?.current)));rankCell.append(rankName);row.append(rankCell);
  cell(row,'—','time');cell(row,String(m.count),'count');cell(row,format(m.winRate,1,'%'),'winRate');cell(row,format(m.kd,2),'kd');cell(row,format(m.hs,1,'%'),'hs');const td=el('td');if(top){const name=el('span',undefined,'rd-ref-row-name');name.append(picture('agent',top.label,'rd-portrait'),el('strong',top.label));td.append(name);}row.append(td);tbody.append(row);card.append(scroll,el('p',tr('Un seul acte fictif disponible. Aucun historique de carrière ou temps de jeu n’est inventé. Rang de l’acte complet ; statistiques de la sélection.','One fictional act available. No invented career history or play time. Full-act rank; selected match statistics.'),'rd-small'));return card;
 }

 function progressPanel(rows){
  const p=panel(tr('Évolution des performances','Performance progression')),l=el('label',undefined,'rd-profile-sort'),s=el('select');
  l.append(el('span',tr('Indicateur','Metric')),s);for(const [v,t] of [['kd','K/D'],['hs','HS %'],['acs','ACS'],['adr','ADR'],['winRate',tr('Taux de victoire','Win rate')]])s.append(new Option(t,v));
  s.value=profileMetric;s.addEventListener('change',()=>{profileMetric=s.value;render();body.querySelector('.rd-profile-sort select')?.focus();});p.append(l);
  if(!rows.length){p.append(el('p',tr('Aucune partie.','No matches.')));return p;}
  const points=performanceSeries(rows,profileMetric,5),percentage=['hs','winRate'].includes(profileMetric),digits=profileMetric==='kd'?2:percentage?1:0,suffix=percentage?'%':'';
  const max=percentage?100:Math.max(1,...points.flatMap(r=>[r.value,r.rolling]).filter(Number.isFinite).map(Math.ceil));
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 640 200');svg.setAttribute('class','rd-profile-graph rd-performance-chart');svg.setAttribute('aria-hidden','true');
  const svgEl=(tag,attrs)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node;};
  for(let i=0;i<5;i++){const y=12+i*44;svg.append(svgEl('line',{x1:44,x2:624,y1:y,y2:y,class:'rd-profile-gridline'}));const label=svgEl('text',{x:38,y:y+4,'text-anchor':'end',class:'rd-performance-axis'});label.textContent=format(max*(1-i/4),profileMetric==='kd'?2:0,suffix);svg.append(label);}
  const x=i=>rows.length===1?334:44+i*580/(rows.length-1),y=v=>188-v/max*176;
  const draw=(key,cls)=>{
   let segment=[];const flush=()=>{if(segment.length>1)svg.append(svgEl('polyline',{points:segment.map(pt=>pt.join(',')).join(' '),class:cls}));segment=[];};
   for(let i=0;i<points.length;i++){const v=points[i][key];if(Number.isFinite(v))segment.push([x(i),y(v)]);else flush();}flush();
  };
  draw('rolling','rd-performance-rolling');draw('value','rd-profile-graph-line');
  const cursor=svgEl('line',{x1:44,x2:44,y1:12,y2:188,class:'rd-performance-cursor'});svg.append(cursor);
  const marker=svgEl('circle',{cx:44,cy:188,r:5,class:'rd-performance-marker'});svg.append(marker);
  const inspect=el('div',undefined,'rd-performance-inspect'),info=el('p',undefined,'rd-performance-info'),rangeLabel=el('label',undefined,'rd-performance-range-label'),range=el('input');
  range.type='range';range.min='0';range.max=String(rows.length-1);range.step='1';range.value=String(rows.length-1);range.disabled=rows.length===1;range.id='rd-performance-point';
  rangeLabel.htmlFor=range.id;rangeLabel.append(el('span',tr('Sélectionner une partie','Select a match')),range);
  const select=i=>{
   const pt=points[i];if(!pt)return;range.value=String(i);
   const date=rows[i].playedOn?dayCaption({date:rows[i].playedOn}):tr('Jour ','Day ')+rows[i].day;
   const line=date+' · '+rows[i].map+' · '+format(pt.value,digits,suffix)+' · '+tr('Moyenne pondérée','Weighted aggregate')+' ('+pt.count+'): '+format(pt.rolling,digits,suffix);
   info.textContent=line;range.setAttribute('aria-valuetext',line);
   cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));marker.setAttribute('cx',x(i));
   marker.setAttribute('visibility',Number.isFinite(pt.value)?'visible':'hidden');if(Number.isFinite(pt.value))marker.setAttribute('cy',y(pt.value));
  };
  for(let i=0;i<points.length;i++){const pt=points[i];if(!Number.isFinite(pt.value))continue;
   const dot=svgEl('circle',{cx:x(i),cy:y(pt.value),r:3,class:'rd-profile-graph-dot'}),tip=svgEl('title',{});tip.textContent=rows[i].map+' · '+format(pt.value,digits,suffix);dot.append(tip);dot.addEventListener('pointerenter',()=>select(i));dot.addEventListener('click',()=>select(i));svg.append(dot);
  }
  range.addEventListener('input',()=>select(Number(range.value)));select(rows.length-1);
  inspect.append(rangeLabel,info);
  const legend=el('div',undefined,'rd-performance-legend');legend.append(el('span',tr('Par partie','Per match'),'rd-performance-key'),el('span',tr('Agrégat glissant · 5 parties max.','Rolling aggregate · up to 5 matches'),'rd-performance-key rd-performance-key-rolling'));
  p.append(el('p',tr('Échelle : 0 à ','Scale: 0 to ')+max+suffix+' · '+rows.length+' '+tr('parties','matches'),'rd-small'),legend,svg,inspect);
  const table=el('details',undefined,'rd-profile-details'),summary=el('summary',tr('Voir les valeurs du graphique','View chart values')),list=el('ol',undefined,'rd-profile-value-list');
  for(let i=0;i<rows.length;i++)list.append(el('li',tr('Jour ','Day ')+rows[i].day+' · '+rows[i].map+' · '+format(points[i].value,digits,suffix)+' · '+tr('Agrégat','Aggregate')+': '+format(points[i].rolling,digits,suffix)));
  table.append(summary,list);p.append(table);return p;
 }

 function analysisPanel(rows){
  const p=panel(tr('Régularité des performances','Performance consistency')),grid=el('div',undefined,'rd-profile-stats');
  const metricsByMatch=rows.map(r=>matchMetrics([r]));
  const valid=k=>metricsByMatch.map(m=>m[k]).filter(Number.isFinite);
  const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
  const sd=v=>v.length>1?Math.sqrt(v.reduce((a,b)=>a+(b-mean(v))**2,0)/v.length):null;
  const share=(v,target)=>v.length?v.filter(x=>x>=target).length*100/v.length:null;
  const kd=valid('kd'),hs=valid('hs');
  grid.append(stat('K/D ≥ '+format(goals.kd,2),format(share(kd,goals.kd),1,'%')),stat('HS ≥ '+format(goals.hs,1,'%'),format(share(hs,goals.hs),1,'%')),stat(tr('Écart-type K/D','K/D standard deviation'),format(sd(kd),2)),stat(tr('Écart-type HS (points)','HS standard deviation (points)'),format(sd(hs),1)));
  const form=el('form',undefined,'rd-profile-goals'),inputs={};
  for(const [key,caption,max,step] of [['kd','K/D',10,.05],['hs','HS %',100,1]]){
   const label=el('label'),input=el('input');input.type='number';input.min='0';input.max=String(max);input.step=String(step);input.required=true;input.value=String(goals[key]);input.id='rd-goal-'+key;label.htmlFor=input.id;label.append(el('span',tr('Objectif ','Target ')+caption),input);form.append(label);inputs[key]=input;
  }
  const apply=el('button',tr('Appliquer','Apply'),'rd-profile-tab');apply.type='submit';form.append(apply);
  form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;goals={kd:inputs.kd.valueAsNumber,hs:inputs.hs.valueAsNumber};render();body.querySelector('.rd-profile-goals button')?.focus();});
  p.append(form);
  p.append(grid,el('p',tr('Un écart-type plus faible indique des résultats plus réguliers. Les objectifs sont modifiables et non sauvegardés.','A lower standard deviation indicates more consistent results. Targets are editable and not saved.'),'rd-small'));
  const comparison=panel(tr('Comparaison avant / après AIM','Before / after AIM comparison'));
  const before=matchMetrics(rows.filter(r=>r.phase==='before')),after=matchMetrics(rows.filter(r=>r.phase==='after'));
  const table=el('div',undefined,'rd-profile-comparison');
  for(const [k,l,d,suffix,unit] of [['kd','K/D',2,'',''],['hs','HS %',1,'%',' pts'],['acs','ACS',0,'',''],['adr','ADR',0,'',''],['winRate',tr('Taux de victoire','Win rate'),1,'%',' pts']]){
   const delta=before[k]===null||after[k]===null?null:after[k]-before[k],line=el('div',undefined,'rd-profile-comparison-row');
   line.append(el('strong',l),stat(tr('Avant','Before'),format(before[k],d,suffix)),stat(tr('Après','After'),format(after[k],d,suffix)),stat(tr('Variation','Change'),delta===null?'—':(delta>0?'+':'')+format(delta,d,unit)));
   table.append(line);
  }
  comparison.append(el('p',tr('Avant : ','Before: ')+before.count+' · '+tr('Après : ','After: ')+after.count+' '+tr('parties','matches'),'rd-small'),table,el('p',tr('Comparaison descriptive de données fictives. Elle ne démontre pas un effet de l’entraînement.','Descriptive comparison of fictional data. It does not establish a training effect.'),'rd-small'));
  p.append(comparison);return p;
 }

 function scoreboard(r){
  const roster=demoScoreboard(r.id),section=el('section',undefined,'rd-scoreboard');if(!roster)return section;
  section.append(el('h5',tr('Tableau des scores · simulation 5 contre 5','Scoreboard · 5v5 simulation')),el('p',tr('Les neuf autres joueurs et leurs chiffres sont entièrement fictifs. Aucun profil réel.','The other nine players and their stats are entirely fictional. No real profiles.'),'rd-small'));
  for(const [players,caption,prefix] of [[roster.allies,tr('Ton équipe','Your team'),tr('Allié ','Ally ')],[roster.opponents,tr('Équipe adverse','Opposing team'),tr('Adversaire ','Opponent ')]]){
   const wrap=el('div',undefined,'rd-scoreboard-scroll'),table=el('table',undefined,'rd-scoreboard-table'),head=el('thead'),row=el('tr'),tbody=el('tbody');
   table.append(el('caption',caption));for(const l of [tr('Joueur / Agent','Player / Agent'),'ACS','K','D','A','K/D']){const th=el('th',l);th.scope='col';row.append(th);}head.append(row);table.append(head,tbody);
   for(const p of players){
    const line=el('tr',undefined,p.self?'rd-scoreboard-self':''),player=el('th'),id=el('span',undefined,'rd-scoreboard-name');player.scope='row';
    id.append(picture('agent',p.agent,'rd-portrait'),el('span',p.self?DEMO_ID+' · '+p.agent:prefix+p.id+' · '+p.agent));player.append(id);line.append(player);
    for(const v of [format(p.acs,0),p.kills,p.deaths,p.assists,format(p.deaths?p.kills/p.deaths:null,2)])line.append(el('td',String(v)));
    tbody.append(line);
   }wrap.append(table);section.append(wrap);
  }return section;
 }

 function advancedPanel(rows){
  const card=panel(tr('Statistiques avancées · simulation','Advanced statistics · simulation'));
  const m=advancedDemoMetrics(rows),grid=el('div',undefined,'rd-profile-stats rd-advanced-stats');
  const metrics=[['KAST',format(m.kast,1,'%')],[tr('First Blood','First Blood'),m.firstBlood],[tr('First Death','First Death'),m.firstDeath],[tr('Clutches gagnés','Clutches won'),m.clutchWins],['2K',m.doubleKills],['3K',m.tripleKills],['4K',m.quadKills],['Ace / 5K',m.aces]];
  for(const [label,value] of metrics)grid.append(stat(label,m.rounds?String(value):'—'));
  card.append(el('p',tr('Événements par round entièrement fictifs · ','Entirely fictional round events · ')+m.rounds+' rounds','rd-small'),grid,
   el('p',tr('KAST : pourcentage de rounds avec une élimination, une assistance, une survie ou une mort échangée. Les multikills comptent les rounds avec exactement 2, 3, 4 ou 5 éliminations.','KAST: percentage of rounds with a kill, an assist, survival or a traded death. Multikills count rounds with exactly 2, 3, 4 or 5 kills.'),'rd-small'));
  return card;
 }
 function roundTimeline(r){
  const card=advancedPanel([r]),details=el('details',undefined,'rd-round-timeline'),summary=el('summary',tr('Voir les rounds','View rounds')),grid=el('div',undefined,'rd-round-grid');
  for(const round of demoRounds(r.id)??[]){
   const cell=el('div',undefined,'rd-round-cell '+(round.won?'rd-round-win':'rd-round-loss'));
   const flags=[round.firstBlood?'FB':'',round.firstDeath?'FD':'',round.traded?tr('Échange','Trade'):'',round.clutch?'1v'+round.clutch:''].filter(Boolean).join(' · ');
   cell.append(el('strong','R'+round.round+' · '+(round.won?tr('V','W'):tr('D','L'))),el('span',round.kills+'K / '+Number(round.died)+'D / '+round.assists+'A'));
   if(flags)cell.append(el('small',flags));grid.append(cell);
  }
  details.append(summary,grid);card.append(details);return card;
 }
 function matchDetails(r,m){
  const details=el('details',undefined,'rd-match-details'),summary=el('summary',tr('Détails de la partie','Match details')),grid=el('div',undefined,'rd-match-detail-grid');
  const [won,lost]=r.score.split('–').map(Number),total=r.head+r.body+r.leg;
  for(const [l,v] of [[tr('Rounds joués','Rounds played'),String(r.rounds)],[tr('Rounds gagnés','Rounds won'),String(won)],[tr('Rounds perdus','Rounds lost'),String(lost)],[tr('Dégâts','Damage'),String(r.damage)],[tr('Score de combat','Combat score'),String(r.combat)],[tr('Impacts enregistrés','Recorded hits'),String(total)]])grid.append(stat(l,v));
  details.append(summary,grid);
  for(const [k,l] of [['head',tr('Tête','Head')],['body',tr('Corps','Body')],['leg',tr('Jambes','Legs')]]){const value=total?r[k]*100/total:null,line=el('div',undefined,'rd-profile-accuracy');line.append(el('span',l),bar(value),el('strong',format(value,1,'%')));details.append(line);}
  details.append(el('p',tr('RR non disponible.','RR unavailable.'),'rd-small'));
  details.addEventListener('toggle',()=>{if(details.open&&!details.querySelector('.rd-scoreboard'))details.append(scoreboard(r),roundTimeline(r));});return details;
 }

 function rankLabel(r){return r?r.rank+(r.rr===null?'':' · '+r.rr+' RR'):'—';}
 function rankIcon(record){
  const src=rankArtwork(record?.rank);if(!src)return null;
  const img=el('img',undefined,'rd-rank-icon');img.alt='';img.width=64;img.height=64;img.decoding='async';img.src=src;img.addEventListener('error',()=>img.remove(),{once:true});return img;
 }
 function rankStat(label,record,value=rankLabel(record)){
  const node=stat(label,value),icon=rankIcon(record);if(icon){node.classList.add('rd-rank-stat-with-icon');node.prepend(icon);}return node;
 }
 function rankPanel(){
  const p=panel(tr('Historique du classement · simulation','Rank history · simulation')),s=rankPresentation(availableScope()?demoRankSummary(act.value):null);
  p.append(el('p',tr('Rangs fictifs, sans accès Riot. Historique complet de l’acte, indépendant des filtres de parties.','Fictional ranks, without Riot access. Full act history, independent of match filters.'),'rd-small'));
  if(!s){p.append(el('p',tr('Aucune donnée de classement pour cet acte.','No rank data for this act.')));return p;}
  const grid=el('div',undefined,'rd-profile-stats rd-rank-summary');
  grid.append(rankStat(tr('Rang actuel','Current rank'),s.current,s.current.rank),rankStat(tr('Meilleur rang de la démo','Demo peak rank'),s.peak));
  if(s.current.rr!==null){const value=stat(tr('RR actuels','Current RR'),String(s.current.rr));value.classList.add('rd-rank-rating');grid.append(value);}
  if(s.current.position!==null){const value=stat(tr('Classement régional','Regional placement'),'#'+s.current.position);value.classList.add('rd-rank-leaderboard-position');grid.append(value);}
  p.append(grid);
  if(s.hasChart){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 640 200');svg.setAttribute('class','rd-profile-graph rd-rank-rr-chart');svg.setAttribute('aria-hidden','true');
   const make=(tag,attrs)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node;};
   const values=s.series.filter(n=>n!==null),low=Math.floor(Math.min(...values)/100)*100,high=Math.ceil((Math.max(...values)+1)/100)*100;
   const coords=s.series.map((v,i)=>v===null?null:[16+i*608/(s.series.length-1),188-(v-low)/(high-low)*176]);
   for(let i=0;i<5;i++){const y=12+i*44;svg.append(make('line',{x1:16,x2:624,y1:y,y2:y,class:'rd-profile-gridline'}));}
   // Draw only contiguous observations; do not connect unavailable samples.
   let segment=[];const flush=()=>{if(segment.length>1)svg.append(make('polyline',{points:segment.map(x=>x.join(',')).join(' '),class:'rd-profile-graph-line'}));segment=[];};
   for(const point of coords){if(point)segment.push(point);else flush();}flush();
   for(let i=0;i<coords.length;i++){if(!coords[i])continue;const [cx,cy]=coords[i],r=s.history[i],dot=make('circle',{cx,cy,r:3,class:'rd-profile-graph-dot'}),tip=make('title',{});tip.textContent=rankLabel(r);dot.append(tip);svg.append(dot);}
   p.append(svg);
  }else p.append(el('p',tr('Les RR et leur graphique nécessitent des données publiques du classement Immortal ou Radiant.','RR and the RR chart require public Immortal or Radiant leaderboard data.'),'rd-small rd-rank-unavailable'));
  const list=el('ol',undefined,'rd-rank-history');
  for(const r of s.history.slice().reverse()){if(!r)continue;const row=el('li',undefined,'rd-rank-row rd-rank-observation');const name=el('strong',r.rank,'rd-rank-history-name'),icon=rankIcon(r);if(icon)name.prepend(icon);row.append(el('span',tr('Partie ','Match ')+r.day),name);
   if(r.rr!==null)row.append(el('span',r.rr+' RR','rd-rank-rating'));
   if(r.position!==null)row.append(el('span','#'+r.position,'rd-rank-leaderboard-position'));list.append(row);}
  p.append(list);return p;
 }

 function weaponDetailPanel(rows){
  const card=panel(tr('Performances par arme · simulation','Weapon performance · simulation')),groups=sortedWeaponStats(rows,weaponSort);
  card.append(el('p',tr('Répartition fictive des éliminations, impacts et dégâts par arme. Les filtres de carte, agent, arme principale et période sélectionnent les parties, pas les événements de tir.','Fictional allocation of kills, hits and damage by weapon. Map, agent, main weapon and period filters select matches, not individual weapon events.'),'rd-small'));
  const sortLabel=el('label',undefined,'rd-profile-sort'),sort=el('select');sort.id='rd-weapon-sort';sortLabel.htmlFor=sort.id;
  for(const [key,label] of [['kills',tr('Éliminations','Kills')],['matches',tr('Parties','Matches')],['hs','HS %'],['damage',tr('Dégâts','Damage')],['hits',tr('Impacts','Hits')]])sort.append(new Option(label,key));
  sort.value=weaponSort;sortLabel.append(el('span',tr('Trier les armes','Sort weapons')),sort);sort.addEventListener('change',()=>{weaponSort=sort.value;render();$('rd-weapon-sort')?.focus();});card.append(sortLabel);
  if(!groups.length){card.append(el('p',tr('Aucune donnée.','No data.')));return card;}
  for(const g of groups){
   const row=el('div',undefined,'rd-profile-group rd-weapon-detail-row'),name=el('div',undefined,'rd-profile-group-name'),values=el('div',undefined,'rd-profile-group-values');
   row.dataset.weapon=g.weapon;name.append(picture('weapon',g.weapon,'rd-weapon-art'),el('strong',g.weapon));
   values.append(stat(tr('Parties','Matches'),String(g.matches)),stat(tr('Éliminations','Kills'),String(g.kills)),stat('HS %',format(g.hs,1,'%')),stat(tr('Dégâts','Damage'),String(g.damage)),stat(tr('Impacts','Hits'),String(g.hits)),stat(tr('Tête / Corps / Jambes','Head / Body / Legs'),g.head+' / '+g.body+' / '+g.leg));
   const distribution=hitDistribution(g.head,g.body,g.leg),zones=el('div',undefined,'rd-weapon-zones'),silhouette=hitSilhouette(distribution),labels=el('div',undefined,'rd-weapon-zone-labels');
   for(const [key,label] of [['head',tr('Tête','Head')],['body',tr('Corps','Body')],['leg',tr('Jambes','Legs')]]){
    const value=distribution?.[key]??null,line=el('div',undefined,'rd-weapon-zone');line.append(el('span',label),bar(value),el('strong',format(value,1,'%')));labels.append(line);
   }
   zones.append(silhouette,labels);row.append(name,values,zones);card.append(row);
  }
  return card;
 }

 function scorePanel(rows){
  const card=panel(tr('AimRoutine Performance Score · expérimental','AimRoutine Performance Score · experimental')),s=aimPerformanceScore(rows);
  const total=el('div',undefined,'rd-score-total');total.append(el('strong',s.score===null?'—':String(s.score)),el('span',' / 1000'));card.append(total);
  card.append(el('p',tr('Indice d’atteinte de quatre objectifs fixes, calculé sur la sélection. Ce n’est ni un classement mondial ni un score Riot ou Tracker Network.','Fixed four-target attainment index, calculated on the selection. Not a global ranking or a Riot or Tracker Network score.'),'rd-small'));
  for(const p of s.parts){
   const line=el('div',undefined,'rd-score-component'),name=el('div'),d=p.key==='kd'?2:p.key==='hs'?1:0,suffix=p.key==='hs'?'%':'';
   name.append(el('strong',p.key==='kd'?'K/D':p.key.toUpperCase()),el('small',tr('Objectif ','Target ')+format(p.target,d,suffix)));
   line.append(name,stat(tr('Valeur','Value'),format(p.value,d,suffix)),stat(tr('Points','Points'),format(p.points===null?null:p.points*10,0)+' / '+p.weight*10),bar(p.points===null?null:p.points/p.weight*100));card.append(line);
  }
  card.append(el('p',tr('Formule : somme des poids × min(1, valeur / objectif), puis × 10 et arrondi. K/D 30 %, HS 25 %, ACS 25 %, ADR 20 %. Objectifs indicatifs, non validés sur une population de joueurs.','Formula: sum of weight × min(1, value / target), then × 10 and round. K/D 30%, HS 25%, ACS 25%, ADR 20%. Illustrative targets, not validated on a player population.'),'rd-small'));
  return card;
 }

 function comparePanel(rows){
  const card=panel(tr('Comparaison de profils · simulation','Profile comparison · simulation'));
  card.append(el('p',tr('Profils entièrement fictifs, sans accès aux comptes Riot. La comparaison nécessite ton consentement de partage simulé et applique les mêmes filtres aux deux joueurs.','Entirely fictional profiles, without Riot account access. Comparison requires simulated sharing consent and applies the same filters to both players.'),'rd-small'));
  if(!state.public){const b=el('button',tr('Accéder aux réglages de partage','Go to sharing settings'),'rd-profile-tab');b.type='button';b.addEventListener('click',()=>publicBox.focus());card.append(b);return card;}
  const l=el('label',undefined,'rd-profile-sort'),s=el('select');s.id='rd-compare-peer';l.htmlFor=s.id;l.append(el('span',tr('Comparer avec','Compare with')),s);for(const id of DEMO_PEERS)s.append(new Option(id,id));s.value=peerId;s.addEventListener('change',()=>{peerId=s.value;render();body.querySelector('#rd-compare-peer')?.focus();});card.append(l);
  const n=Number(period.value),all=availableScope()?demoPeerMatches(peerId,state.linked,state.public):[],peer=filterMatches(n?all.slice(-n):all,Object.fromEntries(filters.map(k=>[k,$('rd-'+k).value])));
  const a=matchMetrics(rows),b=matchMetrics(peer),table=el('div',undefined,'rd-profile-comparison');
  card.append(el('p',DEMO_ID+' ('+a.count+') · '+peerId+' ('+b.count+')','rd-small'));
  for(const [k,title,d,suffix,unit] of [['kd','K/D',2,'',''],['hs','HS %',1,'%',' pts'],['acs','ACS',0,'',''],['adr','ADR',0,'',''],['winRate',tr('Taux de victoire','Win rate'),1,'%',' pts']]){
   const line=el('div',undefined,'rd-profile-comparison-row'),delta=a[k]===null||b[k]===null?null:a[k]-b[k];
   line.append(el('strong',title),stat(DEMO_ID,format(a[k],d,suffix)),stat(peerId,format(b[k],d,suffix)),stat(tr('Écart','Difference'),delta===null?'—':(delta>0?'+':'')+format(delta,d,unit)));table.append(line);
  }
  card.append(table);return card;
 }
 function roleLabel(role){return ({Duelist:tr('Duelliste','Duelist'),Initiator:tr('Initiateur','Initiator'),Controller:tr('Contrôleur','Controller'),Sentinel:tr('Sentinelle','Sentinel')})[role]??'—';}
 function rolePanel(rows){
  const p=panel(tr('Performances par rôle','Role performance'));
  for(const g of roleMetrics(rows)){
   const line=el('div',undefined,'rd-overview-role'),head=el('div',undefined,'rd-role-heading'),badge=el('span',({Duelist:'D',Initiator:'I',Controller:'C',Sentinel:'S'})[g.role],'rd-role-badge');
   badge.setAttribute('aria-hidden','true');head.append(badge,el('strong',roleLabel(g.role)),el('small',g.count+' '+tr('parties','matches')));
   const values=el('div',undefined,'rd-role-values');values.append(stat('WR',format(g.winRate,1,'%')),stat('KDA',format(g.kda,2)),stat('K/D',format(g.kd,2)));
   line.append(head,values,bar(g.winRate));p.append(line);
  }return p;
 }
 function hitSilhouette(distribution){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 64 112');svg.setAttribute('class','rd-hit-silhouette');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  const shapes=[['head','M32 3a10 10 0 1 1 0 20 10 10 0 1 1 0-20Z'],['body','M21 27h22l14 25-7 5-10-17v25H24V40L14 57l-7-5 14-25Z'],['leg','M24 69h16l4 38h-9l-3-24-3 24h-9l4-38Z']];
  for(const [key,d] of shapes){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);path.setAttribute('class','rd-hit-zone');path.dataset.zone=key;path.style.fillOpacity=String(distribution?.[key]==null?0.12:0.25+0.75*distribution[key]/100);svg.append(path);}
  return svg;
 }
 function dayCaption(g){
  return g.date?new Intl.DateTimeFormat(tr('fr-FR','en-GB'),{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(g.date+'T00:00:00Z')):tr('Date inconnue','Unknown date');
 }
 function dayHeader(g){
  const header=el('div',undefined,'rd-day-header'),date=el('strong',dayCaption(g)),record=el('span',g.wins+' '+tr('V','W')+' / '+g.losses+' '+tr('D','L'),'rd-day-record'),metrics=el('span','K/D '+format(g.kd,2)+' · HS '+format(g.hs,1,'%'),'rd-day-metrics');
  header.append(date,record,metrics);return header;
 }
 function drawProfile(rows){
  const platformNames={pc:'PC',console:'Console'},modeNames={competitive:tr('Compétitif','Competitive'),unrated:tr('Non classé','Unrated'),swiftplay:tr('Vélocité','Swiftplay'),deathmatch:'Deathmatch','team-deathmatch':tr('Combat à mort par équipe','Team Deathmatch'),'spike-rush':'Spike Rush',premier:'Premier'};
  platformText.textContent=tr('Plateforme','Platform');modeText.textContent=tr('Mode de jeu','Game mode');
  for(const option of platform.options)option.textContent=platformNames[option.value];
  for(const option of mode.options)option.textContent=modeNames[option.value];
  title.textContent=DEMO_ID+' · VALORANT';meta.textContent=platformNames[platform.value]+' · '+modeNames[mode.value]+' · '+tr('Données fictives','Fictional data');
  scopeNote.hidden=availableScope();scopeNote.textContent=availableScope()?'':tr('Aucune donnée fictive pour cette combinaison. Seul le mode compétitif PC de l’acte VI est alimenté dans la démo.','No fictional data for this combination. Only PC competitive Act VI is populated in the demo.');actText.textContent=tr('Saison / Acte','Season / Act');act.options[0].textContent=tr('V26 · Acte VI','V26 · Act VI');act.options[1].textContent=tr('V26 · Acte V — aucune donnée','V26 · Act V — no data');periodText.textContent=tr('Période','Period');
  period.options[0].textContent=tr('Toutes les parties','All matches');for(let i=1;i<period.options.length;i++)period.options[i].textContent=tr('Dernières ','Last ')+period.options[i].value+tr(' parties',' matches');
  nav.setAttribute('aria-label',tr('Sections du profil','Profile sections'));tabs.forEach((b,i)=>{b.textContent=label(views[i]);b.setAttribute('aria-pressed',String(views[i]===active))});body.replaceChildren();
  if(active==='matches'){const p=panel(tr('Historique de la sélection','Selected match history'));
   if(!rows.length)p.append(el('p',tr('Aucune partie.','No matches.')));else{
    p.append(el('p',tr('Dates fictives · statistiques des parties sélectionnées.','Fictional dates · selected match statistics.'),'rd-small'));
    for(const g of groupMatchesByDate(rows.slice().reverse())){const group=el('section',undefined,'rd-history-day'),h=el('ul',undefined,'rd-history rd-profile-history');group.dataset.date=g.date??'';list(h,g.matches);group.append(dayHeader(g),h);p.append(group);}
   }body.append(p);return;}
  if(active==='progress'){body.append(performanceActPanel(rows),progressPanel(rows));return;}
  if(active==='analysis'){body.append(analysisPanel(rows));return;}
  if(active==='advanced'){body.append(advancedPanel(rows));return;}
  if(active==='rank'){body.append(rankPanel());return;}
  if(active==='weaponDetail'){body.append(weaponDetailPanel(rows));return;}
  if(active==='score'){body.append(scorePanel(rows));return;}
  if(active==='compare'){body.append(comparePanel(rows));return;}
  if(active==='weapon'){body.append(weaponReferencePanel(rows),groupPanel(rows,'weapon'));return;}
  if(active!=='overview'){body.append(groupPanel(rows,active));return;}
  const m=matchMetrics(rows),sum=k=>rows.reduce((s,r)=>s+r[k],0),wins=rows.filter(r=>r.won).length,rounds=sum('rounds'),adv=advancedDemoMetrics(rows);
  const layout=el('div',undefined,'rd-overview-layout'),main=el('div',undefined,'rd-overview-main'),side=el('aside',undefined,'rd-overview-side');
  const go=(key)=>{active=key;render();tabs[views.indexOf(key)].focus();};
  const action=(key,caption)=>{const b=el('button',caption,'rd-profile-tab rd-overview-link');b.type='button';b.addEventListener('click',()=>go(key));return b;};
  const p=panel(tr('Vue d’ensemble compétitive','Competitive overview')),rank=rankPresentation(availableScope()?demoRankSummary(act.value):null),rankline=el('div',undefined,'rd-overview-rankline');
  rankline.append(rankStat(tr('Rang actuel · fictif','Current rank · fictional'),rank?.current));
  const donut=el('div',undefined,'rd-overview-record'),circle=el('div',undefined,'rd-overview-donut');
  circle.style.setProperty('--rd-win-angle',(m.winRate??0)*3.6+'deg');
  circle.append(el('strong',wins+' '+tr('V','W')+' / '+(rows.length-wins)+' '+tr('D','L')));
  donut.append(circle,el('small',tr('Bilan de la sélection','Selected record')));rankline.append(donut);
  if(rank?.hasChart){const graph=rankPanel().querySelector('.rd-rank-rr-chart'),holder=el('div',undefined,'rd-overview-rankgraph');if(graph){holder.append(graph,el('small',tr('RR · acte complet','RR · full act')));rankline.append(holder);}}else rankline.classList.add('rd-overview-rankline-no-chart');
  p.append(rankline);
  const primary=el('div',undefined,'rd-overview-primary');
  for(const [l,v] of [['ADR',format(m.adr,0)],['K/D',format(m.kd,2)],['HS %',format(m.hs,1,'%')],[tr('Taux de victoire','Win rate'),format(m.winRate,1,'%')]])primary.append(stat(l,v));
  const grid=el('div',undefined,'rd-profile-stats rd-overview-secondary');
  for(const [l,v] of [[tr('Parties','Matches'),String(rows.length)],[tr('Victoires','Wins'),String(wins)],['KAST',format(adv.kast,1,'%')],[tr('Éliminations','Kills'),String(sum('kills'))],[tr('Morts','Deaths'),String(sum('deaths'))],[tr('Assistances','Assists'),String(sum('assists'))],['ACS',format(m.acs,0)],['KDA',format(sum('deaths')?(sum('kills')+sum('assists'))/sum('deaths'):null,2)],[tr('Kills / round','Kills / round'),format(rounds?sum('kills')/rounds:null,2)],['First Blood',rounds?String(adv.firstBlood):'—'],[tr('Aces','Aces'),rounds?String(adv.aces):'—'],[tr('Clutches','Clutches'),rounds?String(adv.clutchWins):'—']])grid.append(stat(l,v));
  p.append(primary,grid);main.append(p);
  const score=aimPerformanceScore(rows),scoreBand=panel(tr('AimRoutine Score · expérimental','AimRoutine Score · experimental')),band=el('div',undefined,'rd-overview-scoreband'),totalScore=el('div',undefined,'rd-overview-scorevalue');
  totalScore.append(el('strong',score.score===null?'—':String(score.score)),el('small',' / 1000'));band.append(totalScore);
  for(const component of score.parts){const part=el('div',undefined,'rd-overview-scorepart'),d=component.key==='kd'?2:component.key==='hs'?1:0,suffix=component.key==='hs'?'%':'';
   part.append(stat(component.key==='kd'?'K/D':component.key.toUpperCase(),format(component.value,d,suffix)),bar(component.points===null?null:component.points/component.weight*100));band.append(part);}
  scoreBand.append(band,action('score',tr('Formule et objectifs','Formula and targets')));main.append(scoreBand);
  const agents=panel(tr('Meilleurs agents','Top agents')),agentRows=matchGroups(rows,'agent').slice(0,3),scroll=el('div',undefined,'rd-overview-table-scroll'),table=el('table',undefined,'rd-overview-agent-table'),thead=el('thead'),headers=el('tr'),tbody=el('tbody');
  for(const text of [tr('Agent','Agent'),tr('Parties','Matches'),'WR','K/D','ADR','ACS']){const th=el('th',text);th.scope='col';headers.append(th);}thead.append(headers);table.append(thead,tbody);
  for(const g of agentRows){const row=el('tr'),name=el('th'),identity=el('span',undefined,'rd-overview-agent-name');name.scope='row';const label=el('span',undefined,'rd-overview-agent-label');label.append(el('strong',g.label),el('small',roleLabel(AGENT_ROLES[g.label])));identity.append(picture('agent',g.label,'rd-portrait'),label);name.append(identity);row.append(name);
   for(const v of [g.count,format(g.winRate,1,'%'),format(g.kd,2),format(g.adr,0),format(g.acs,0)])row.append(el('td',String(v)));tbody.append(row);}
  if(agentRows.length){scroll.append(table);agents.append(scroll);}else agents.append(el('p',tr('Aucune donnée.','No data.')));
  agents.append(action('agent',tr('Voir tous les agents','View all agents')));main.append(agents);
  const recent=panel(tr('20 dernières parties','Last 20 matches')),sequence=el('div',undefined,'rd-profile-sequence'),recentList=el('div',undefined,'rd-overview-matchlist');
  for(const r of rows.slice(-10).reverse()){const chip=el('span',r.won?tr('V','W'):tr('D','L'),r.won?'rd-profile-win':'rd-profile-loss');chip.title=r.map+' · '+r.score;chip.setAttribute('aria-label',(r.won?tr('Victoire','Win'):tr('Défaite','Loss'))+' · '+chip.title);sequence.append(chip);}
  recent.append(sequence,el('p',rows.length?tr('Du plus récent au plus ancien.','Newest to oldest.'):tr('Aucun résultat.','No results.'),'rd-small'));
  for(const g of groupMatchesByDate(rows.slice(-20).reverse())){
   const group=el('section',undefined,'rd-overview-day');group.dataset.date=g.date??'';group.append(dayHeader(g));
   for(const r of g.matches){
    const stats=matchMetrics([r]),b=el('button',undefined,'rd-overview-match '+(r.won?'rd-overview-won':'rd-overview-lost')),id=el('span',undefined,'rd-overview-match-id'),name=el('span');
    b.type='button';b.dataset.matchId=r.id;name.append(el('small',r.agent),el('strong',r.map));id.append(picture('agent',r.agent,'rd-portrait'),name);b.append(id,stat(r.won?tr('Victoire','Win'):tr('Défaite','Loss'),r.score),stat('K/D/A',r.kills+'/'+r.deaths+'/'+r.assists),stat('K/D',format(stats.kd,2)),stat('HS %',format(stats.hs,1,'%')),stat('ADR',format(stats.adr,0)),stat('ACS',format(stats.acs,0)));
    b.addEventListener('click',()=>{active='matches';render();const item=[...body.querySelectorAll('.rd-profile-history > li')].find(x=>x.dataset.matchId===r.id),detail=item?.querySelector('.rd-match-details');if(detail){detail.open=true;detail.querySelector('summary')?.focus();}});group.append(b);
   }recentList.append(group);
  }
  recent.append(el('p',tr('Dates fictives · bilan des parties affichées.','Fictional dates · displayed match record.'),'rd-small'),recentList,action('matches',tr('Voir toutes les parties','View all matches')));main.append(recent);
  const rating=panel(tr('Classement','Rating'));
  rating.append(rankStat(tr('Rang actuel · démo','Current rank · demo'),rank?.current),rankStat(tr('Meilleur rang · démo','Peak rank · demo'),rank?.peak),action('rank',tr('Historique du rang','Rank history')));if(rank?.current.position!==null&&rank?.current.position!==undefined){const position=stat(tr('Classement régional','Regional placement'),'#'+rank.current.position);position.classList.add('rd-rank-leaderboard-position');rating.insertBefore(position,rating.lastElementChild);}side.append(rating);
  const accuracy=panel(tr('Précision','Accuracy')),distribution=hitDistribution(sum('head'),sum('body'),sum('leg')),hitLayout=el('div',undefined,'rd-hit-layout'),hitRows=el('div',undefined,'rd-hit-rows');
  for(const [k,l] of [['head',tr('Tête','Head')],['body',tr('Corps','Body')],['leg',tr('Jambes','Legs')]]){const v=distribution?.[k]??null,line=el('div',undefined,'rd-profile-accuracy');line.append(el('span',l),bar(v),el('strong',format(v,1,'%')));hitRows.append(line);}
  hitLayout.append(hitSilhouette(distribution),hitRows);accuracy.append(hitLayout,el('small',tr('Impacts enregistrés : ','Recorded hits: ')+String(distribution?.total??0),'rd-small'));side.append(accuracy,rolePanel(rows));
  const weapons=panel(tr('Meilleures armes','Top weapons')),weaponRows=demoWeaponStats(rows).slice(0,3);
  for(const g of weaponRows){const line=el('div',undefined,'rd-overview-weapon'),id=el('div',undefined,'rd-overview-weapon-id'),hits=el('div',undefined,'rd-overview-weapon-hits');id.append(picture('weapon',g.weapon,'rd-weapon-art'),el('strong',g.weapon));hits.append(stat(tr('Kills','Kills'),String(g.kills)),stat('HS %',format(g.hs,1,'%')));line.append(id,hits);weapons.append(line);}
  if(!weaponRows.length)weapons.append(el('p',tr('Aucune donnée.','No data.')));weapons.append(action('weaponDetail',tr('Voir toutes les armes','View all weapons')));side.append(weapons);
  const maps=panel(tr('Meilleures cartes','Top maps')),mapRows=matchGroups(rows,'map').sort((a,b)=>b.winRate-a.winRate||b.count-a.count);
  for(const g of mapRows){
   const line=el('button',undefined,'rd-overview-map'),id=el('span',undefined,'rd-overview-map-id'),art=picture('map',g.label,'rd-profile-map');
   line.type='button';line.dataset.map=g.label;id.append(el('strong',g.label),el('small',g.count+' '+tr('partie(s)','match(es)')));
   line.append(art,id,stat('WR',format(g.winRate,1,'%')));line.addEventListener('click',()=>{$('rd-map').value=g.label;state.page=0;go('matches');});maps.append(line);
  }
  if(!mapRows.length)maps.append(el('p',tr('Aucune donnée.','No data.')));maps.append(action('map',tr('Voir toutes les cartes','View all maps')));side.append(maps);
  layout.append(main,side);body.append(layout);
 }
 function metrics(container,m){
  const specs=[['K/D',format(m.kd,2)],['HS %',format(m.hs,1,' %')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)],[tr('Taux de victoire','Win rate'),format(m.winRate,1,' %')]];
  container.replaceChildren(...specs.map(([label,value])=>{const box=el('div',undefined,'rd-metric');box.append(el('dt',label),el('dd',value));return box;}));
 }
 function list(container,rows){
  container.replaceChildren(...rows.map((r,index)=>{
   const m=matchMetrics([r]),item=el('li',undefined,'rd-match'),head=el('div',undefined,'rd-match-head'),stats=el('div',undefined,'rd-match-stats');
   item.dataset.matchId=r.id;
   const left=el('div',undefined,'rd-match-identity'),labels=el('div');labels.append(el('strong',r.map+' · '+r.agent),el('small',tr('Jour ','Day ')+r.day));const portrait=picture('agent',r.agent,'rd-portrait');if(portrait)left.append(portrait);left.append(labels);
   const score=el('div',undefined,'rd-score');score.append(el('strong',r.score),el('small',r.won?tr('Victoire','Win'):tr('Défaite','Loss')));
   head.append(left,score);
   for(const [label,value] of [['K/D/A',r.kills+'/'+r.deaths+'/'+r.assists],['K/D',format(m.kd,2)],['HS %',format(m.hs,1,' %')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)]]){
    const stat=el('span',undefined,'rd-match-stat');stat.append(el('small',label),el('strong',value));stats.append(stat);
   }
   const map=picture('map',r.map,'rd-map-art',index===0),weapon=picture('weapon',r.weapon,'rd-weapon-art',index===0);if(map)item.append(map);item.append(head);
   const equipment=el('div',undefined,'rd-equipment'),description=el('div',undefined,'rd-equipment-label');
   description.append(el('small',tr('Arme principale','Main weapon')),el('strong',r.weapon));
   equipment.append(description);if(weapon)equipment.append(weapon);item.append(equipment,stats,matchDetails(r,m));return item;
  }));
 }
 function trends(rows){
  const chart=$('rd-trend'),key=['kd','acs','adr'].includes($('rd-trend-metric').value)?$('rd-trend-metric').value:'hs';
  const values=rows.map(r=>({r,value:matchMetrics([r])[key]}));
  const max=key==='hs'?100:Math.max(1,...values.map(x=>Math.ceil(x.value??0)));
  $('rd-trend-scale').textContent=tr('Échelle : 0 à ','Scale: 0 to ')+max+(key==='hs'?' %':' '+key.toUpperCase());
  chart.replaceChildren(...values.map(({r,value})=>{
   const item=el('li',undefined,'rd-chart-row'),name=el('span',tr('J','D')+r.day+' · '+r.map),track=el('div',undefined,'rd-track'),fill=el('span');
   fill.style.width=Math.max(0,Math.min(100,(value??0)/max*100))+'%';track.append(fill);track.setAttribute('aria-hidden','true');
   item.append(name,track,el('strong',format(value,key==='hs'?1:key==='kd'?2:0,key==='hs'?' %':'')));return item;
  }));
 }
 function render(){
  link.disabled=!consent.checked||state.linked;
  workspace.hidden=!state.linked;
  $('rd-consent-area').hidden=state.linked;
  status.textContent=state.linked?tr('Compte fictif associé : ','Fictional account linked: ')+DEMO_ID:tr('Aucun compte Riot connecté.','No Riot account connected.');
  for(const k of filters)$('rd-'+k).options[0].textContent=names[k]();
  if(!state.linked){
   body.replaceChildren();
   for(const id of ['rd-kpis','rd-matches','rd-trend','rd-breakdown','rd-before','rd-after','rd-profile-result','rd-aggregate-result'])$(id).replaceChildren();
   return;
  }
  const n=Number(period.value),actMatches=availableScope()?DEMO_MATCHES:[]; const rows=filterMatches(n?actMatches.slice(-n):actMatches,Object.fromEntries(filters.map(k=>[k,$('rd-'+k).value])));
  drawProfile(rows);syncDemoUrl();
  const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  state.page=Math.max(0,Math.min(state.page,pages-1));
  const visible=rows.slice().reverse().slice(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE);
  metrics($('rd-kpis'),matchMetrics(rows));list($('rd-matches'),visible);trends(visible.slice().reverse());
  $('rd-page').textContent=tr('Page ','Page ')+(state.page+1)+' / '+pages;
  $('rd-prev').disabled=state.page===0;$('rd-next').disabled=state.page>=pages-1;
  $('rd-pagination').hidden=pages===1;
  $('rd-count').textContent=rows.length+' '+tr('partie(s) fictive(s)','fictional match(es)');
  $('rd-empty').hidden=rows.length!==0;
  const breakdown=$('rd-breakdown');breakdown.replaceChildren(...['weapon','agent','map'].flatMap(key=>{
   const groups=matchGroups(rows,key);if(!groups.length)return [];
   const heading=el('li',undefined,'rd-breakdown-heading');
   heading.append(el('strong',key==='weapon'?tr('Armes principales','Main weapons'):key==='agent'?tr('Agents','Agents'):tr('Cartes','Maps')));
   return [heading,...groups.map(g=>{
    const row=el('li',undefined,key==='weapon'?'rd-weapon-breakdown':'');
    const identity=el('div',undefined,'rd-breakdown-identity');
    if(key==='weapon')identity.append(picture('weapon',g.label,'rd-weapon-art'));
    identity.append(el('strong',g.label));
    if(key==='weapon'){
     const details=el('div',undefined,'rd-weapon-metrics');
     for(const [label,value] of [[tr('Parties','Matches'),g.count],['K/D',format(g.kd,2)],['HS %',format(g.hs,1,' %')]]){
      const metric=el('span');metric.append(el('small',label),el('strong',value));details.append(metric);
     }
     row.append(identity,details);
    }else row.append(identity,el('span',g.count+' · K/D '+format(g.kd,2)+' · HS '+format(g.hs,1,' %')));
    return row;
   })];
  }));
  metrics($('rd-before'),matchMetrics(rows.filter(r=>r.phase==='before')));
  metrics($('rd-after'),matchMetrics(rows.filter(r=>r.phase==='after')));
  const results=searchDemoProfiles(state.query,state.linked,state.public),resultBox=$('rd-profile-result');
  resultBox.replaceChildren();
  if(!state.query)resultBox.textContent=tr('Essaie Demo#AIM ou DemoAlpha#AIM.','Try Demo#AIM or DemoAlpha#AIM.');
  else if(!results.length)resultBox.textContent=tr('Aucun profil public fictif correspondant.','No matching fictional public profile.');
  else for(const result of results){const row=el('div',undefined,'rd-search-result');row.append(el('span',result.id+' · K/D '+format(result.kd,2)+' · HS '+format(result.hs,1,' %')));if(DEMO_PEERS.includes(result.id)){const b=el('button',tr('Comparer','Compare'),'rd-profile-tab');b.type='button';b.addEventListener('click',()=>{peerId=result.id;active='compare';render();tabs.at(-1).focus();});row.append(b);}resultBox.append(row);}
  const agg=$('rd-aggregate-result');
  agg.textContent=state.aggregate?tr('Contribution fictive acceptée. Résultats agrégés masqués : échantillon de démonstration trop petit.','Fictional contribution accepted. Aggregate results suppressed: demo sample is too small.'):tr('Aucune contribution aux statistiques collectives.','No contribution to aggregate statistics.');
 }
 consent.addEventListener('change',render);
 link.addEventListener('click',()=>{if(!consent.checked||state.linked)return;state.linked=true;readDemoUrl();render();$('rd-workspace-title').focus();});
 for(const k of filters)$('rd-'+k).addEventListener('change',()=>{state.page=0;render()});
 $('rd-prev').addEventListener('click',()=>{state.page--;render()});$('rd-next').addEventListener('click',()=>{state.page++;render()});
 $('rd-trend-metric').addEventListener('change',render);
 publicBox.addEventListener('change',()=>{state.public=publicBox.checked;render()});
 aggregateBox.addEventListener('change',()=>{state.aggregate=aggregateBox.checked;render()});
 $('rd-search').addEventListener('click',()=>{state.query=query.value;render()});
 query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();state.query=query.value;render()}});
 $('rd-unlink').addEventListener('click',()=>{
  state.linked=state.public=state.aggregate=false;state.page=0;active='overview';profileMetric='kd';weaponSort='kills';weaponCategory='all';weaponTableSort='kills';sortMetric='count';goals={kd:1,hs:30};peerId=DEMO_PEERS[0];period.value='0';act.value=DEMO_ACT;platform.value='pc';mode.value='competitive';state.query='';query.value='';consent.checked=publicBox.checked=aggregateBox.checked=false;
  for(const k of filters)$('rd-'+k).value='';$('rd-trend-metric').value='hs';$('rd-trend-scale').textContent='';
  syncDemoUrl(true);render();consent.focus();
 });
 window.addEventListener('popstate',()=>{if(state.linked){readDemoUrl();render();}});
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 render();
}
