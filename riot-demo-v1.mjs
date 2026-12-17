/* Local demonstration only. No fetch, OAuth redirect, cookies or persistence. */
import {DEMO_ID,DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoScoreboard,demoRounds,advancedDemoMetrics,DEMO_ACT,demoRankSummary,demoWeaponStats,aimPerformanceScore,DEMO_PEERS,demoPeerMatches,searchDemoProfiles,demoRoleStats} from './riot-demo-core-v1.mjs?v=8';
import {CATALOG,catalogArtwork} from './valorant-catalog-v1.mjs?v=4';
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
 const profile=el('section',undefined,'rd-profile riot311-card'),title=el('h3'),meta=el('p',undefined,'rd-small'),header=el('div',undefined,'rd-profile-header'),identity=el('div'),periodLabel=el('label'),periodText=el('span'),period=el('select'),nav=el('div',undefined,'rd-profile-nav'),body=el('div',undefined,'rd-profile-body');
 period.id='rd-profile-period';periodLabel.htmlFor=period.id;periodLabel.append(periodText,period);for(const n of [0,5,10,20])period.append(new Option(String(n),String(n)));
 const actLabel=el('label'),actText=el('span'),act=el('select');act.id='rd-profile-act';actLabel.htmlFor=act.id;actLabel.append(actText,act);act.append(new Option('V26 Act VI',DEMO_ACT),new Option('V26 Act V','V26-5'));act.addEventListener('change',()=>{state.page=0;render()});
 const hero=el('div',undefined,'rd-profile-hero'),avatar=el('span','A','rd-profile-avatar'),controls=el('div',undefined,'rd-profile-controls'),filterBar=workspace.querySelector('.rd-filters');
 avatar.setAttribute('aria-hidden','true');identity.append(title,meta);hero.append(avatar,identity);header.append(hero);controls.append(actLabel,periodLabel,filterBar);profile.append(header,nav,controls,body);workspace.insertBefore(profile,workspace.children[1]);
 const views=['overview','matches','agent','map','weapon','progress','analysis','advanced','rank','weaponDetail','score','compare'];let active='overview',profileMetric='kd',sortMetric='count',goals={kd:1,hs:30},peerId=DEMO_PEERS[0];
 const label=k=>({overview:tr('Vue d’ensemble','Overview'),matches:tr('Parties','Matches'),agent:tr('Agents','Agents'),map:tr('Cartes','Maps'),weapon:tr('Armes principales','Main weapons'),progress:tr('Progression','Progress'),analysis:tr('Analyse AIM','Aim analysis'),advanced:tr('Statistiques avancées','Advanced statistics'),rank:tr('Classement','Rank'),weaponDetail:tr('Armes détaillées','Weapon stats'),score:tr('Score AimRoutine','AimRoutine score'),compare:tr('Comparaison','Compare')})[k];
 const tabs=views.map(k=>{const b=el('button',undefined,'rd-profile-tab');b.type='button';b.addEventListener('click',()=>{active=k;render()});nav.append(b);return b;});
 nav.setAttribute('role','group');period.addEventListener('change',()=>{state.page=0;render()});
 function stat(label,value){const b=el('div',undefined,'rd-profile-stat');b.append(el('small',label),el('strong',value));return b;}
 function panel(label){const p=el('section',undefined,'rd-profile-panel');p.append(el('h4',label));return p;}
 function bar(v){const t=el('div',undefined,'rd-profile-track'),f=el('span');t.setAttribute('aria-hidden','true');f.style.setProperty('--rd-fill',Math.max(0,Math.min(100,v??0))+'%');t.append(f);return t;}
 function groupPanel(rows,k,limit){
  const card=panel(label(k)),groups=matchGroups(rows,k).sort((a,b)=>(b[sortMetric]??-1)-(a[sortMetric]??-1)||b.count-a.count||a.label.localeCompare(b.label));
  if(limit===Infinity){const l=el('label',undefined,'rd-profile-sort'),s=el('select');l.append(el('span',tr('Trier par','Sort by')),s);for(const [v,t] of [['count',tr('Parties','Matches')],['kd','K/D'],['hs','HS %'],['acs','ACS'],['adr','ADR'],['winRate',tr('Taux de victoire','Win rate')]])s.append(new Option(t,v));s.value=sortMetric;s.addEventListener('change',()=>{sortMetric=s.value;render();body.querySelector('.rd-profile-sort select')?.focus();});card.append(l);}
  if(!groups.length)card.append(el('p',tr('Aucune donnée.','No data.')));
  for(const g of groups.slice(0,limit)){
   const row=el('div',undefined,'rd-profile-group'),name=el('div',undefined,'rd-profile-group-name'),values=el('div',undefined,'rd-profile-group-values');
   name.append(picture(k,g.label,k==='weapon'?'rd-weapon-art':k==='agent'?'rd-portrait':'rd-profile-map'),el('strong',g.label));
   values.append(stat(tr('Parties','Matches'),String(g.count)),stat('K/D',format(g.kd,2)),stat('HS %',format(g.hs,1,'%')),stat(tr('Taux de victoire','Win rate'),format(g.winRate,1,'%')),stat('ACS',format(g.acs,0)),stat('ADR',format(g.adr,0)));
   const b=el('button',tr('Filtrer','Filter'),'rd-profile-tab');b.type='button';b.setAttribute('aria-label',tr('Filtrer : ','Filter: ')+g.label);b.addEventListener('click',()=>{$('rd-'+k).value=g.label;state.page=0;active='matches';render()});
   row.append(name,values,bar(g.winRate),b);card.append(row);
  }
  if(k==='weapon')card.append(el('p',tr('Parties classées par arme principale ; pas des statistiques de tirs par arme.','Matches grouped by main weapon; not per-weapon shot statistics.'),'rd-small'));
  return card;
 }

 function progressPanel(rows){
  const p=panel(tr('Évolution des performances','Performance progression')),l=el('label',undefined,'rd-profile-sort'),s=el('select');
  l.append(el('span',tr('Indicateur','Metric')),s);for(const [v,t] of [['kd','K/D'],['hs','HS %'],['acs','ACS'],['adr','ADR']])s.append(new Option(t,v));
  s.value=profileMetric;s.addEventListener('change',()=>{profileMetric=s.value;render();body.querySelector('.rd-profile-sort select')?.focus();});p.append(l);
  if(!rows.length){p.append(el('p',tr('Aucune partie.','No matches.')));return p;}
  const values=rows.map(r=>matchMetrics([r])[profileMetric]),max=profileMetric==='hs'?100:Math.max(1,...values.map(v=>Math.ceil(v??0)));
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 640 200');svg.setAttribute('class','rd-profile-graph');svg.setAttribute('aria-hidden','true');
  const svgEl=(tag,attrs)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node;};
  for(let i=0;i<5;i++){const y=12+i*44;svg.append(svgEl('line',{x1:16,x2:624,y1:y,y2:y,class:'rd-profile-gridline'}));}
  const coords=values.map((v,i)=>[rows.length===1?320:16+i*608/(rows.length-1),188-(v??0)/max*176]);
  if(coords.length>1)svg.append(svgEl('polyline',{points:coords.map(x=>x.join(',')).join(' '),class:'rd-profile-graph-line'}));
  for(let i=0;i<coords.length;i++){if(values[i]===null)continue;const [cx,cy]=coords[i],dot=svgEl('circle',{cx,cy,r:3,class:'rd-profile-graph-dot'}),tip=svgEl('title',{});tip.textContent=tr('Jour ','Day ')+rows[i].day+' · '+format(values[i],profileMetric==='kd'?2:1,profileMetric==='hs'?'%':'');dot.append(tip);svg.append(dot);}
  p.append(el('p',tr('Échelle : 0 à ','Scale: 0 to ')+max+(profileMetric==='hs'?'%':'')+' · '+rows.length+' '+tr('parties','matches'),'rd-small'),svg);
  const table=el('details',undefined,'rd-profile-details'),summary=el('summary',tr('Voir les valeurs du graphique','View chart values')),list=el('ol',undefined,'rd-profile-value-list');
  for(let i=0;i<rows.length;i++)list.append(el('li',tr('Jour ','Day ')+rows[i].day+' · '+rows[i].map+' · '+format(values[i],profileMetric==='kd'?2:profileMetric==='hs'?1:0,profileMetric==='hs'?'%':'')));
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

 function rankPanel(){
  const p=panel(tr('Historique du classement · simulation','Rank history · simulation')),s=demoRankSummary(act.value);
  p.append(el('p',tr('Rangs et RR entièrement fictifs, sans accès Riot. Modèle illustratif, pas le système officiel de calcul des RR. Historique complet de l’acte, indépendant des filtres de parties.','Entirely fictional ranks and RR, without Riot access. Illustrative model, not the official RR calculation. Full act history, independent of match filters.'),'rd-small'));
  if(!s){p.append(el('p',tr('Aucune donnée de classement pour cet acte.','No rank data for this act.')));return p;}
  const grid=el('div',undefined,'rd-profile-stats rd-rank-summary'),sign=n=>(n>0?'+':'')+n;
  grid.append(stat(tr('Rang actuel','Current rank'),s.current.rank),stat(tr('RR actuels','Current RR'),String(s.current.rr)),stat(tr('Meilleur rang de la démo','Demo peak rank'),s.peak.rank+' · '+s.peak.rr+' RR'),stat(tr('Variation totale simulée','Simulated net change'),sign(s.net)+' RR'));p.append(grid);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 640 200');svg.setAttribute('class','rd-profile-graph');svg.setAttribute('aria-hidden','true');
  const make=(tag,attrs)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node;};
  const points=[s.history[0].previous,...s.history.map(r=>r.points)],low=Math.floor(Math.min(...points)/100)*100,high=Math.ceil((Math.max(...points)+1)/100)*100;
  const coords=points.map((v,i)=>[16+i*608/(points.length-1),188-(v-low)/(high-low)*176]);
  for(let i=0;i<5;i++){const y=12+i*44;svg.append(make('line',{x1:16,x2:624,y1:y,y2:y,class:'rd-profile-gridline'}));}
  svg.append(make('polyline',{points:coords.map(x=>x.join(',')).join(' '),class:'rd-profile-graph-line'}));
  for(let i=1;i<coords.length;i++){const [cx,cy]=coords[i],r=s.history[i-1],dot=make('circle',{cx,cy,r:3,class:'rd-profile-graph-dot'}),tip=make('title',{});tip.textContent=r.rank+' · '+r.rr+' RR · '+sign(r.delta);dot.append(tip);svg.append(dot);}
  p.append(svg);
  const list=el('ol',undefined,'rd-rank-history');
  for(const r of s.history.slice().reverse()){const row=el('li',undefined,'rd-rank-row');row.append(el('span',tr('Partie ','Match ')+r.day),el('strong',r.rank),el('span',r.rr+' RR'),el('strong',sign(r.delta)+' RR',r.delta>=0?'rd-rank-gain':'rd-rank-loss'));list.append(row);}
  p.append(list);return p;
 }

 function weaponDetailPanel(rows){
  const card=panel(tr('Performances par arme · simulation','Weapon performance · simulation')),groups=demoWeaponStats(rows);
  card.append(el('p',tr('Répartition fictive des éliminations, impacts et dégâts par arme. Les filtres de carte, agent, arme principale et période sélectionnent les parties, pas les événements de tir.','Fictional allocation of kills, hits and damage by weapon. Map, agent, main weapon and period filters select matches, not individual weapon events.'),'rd-small'));
  if(!groups.length){card.append(el('p',tr('Aucune donnée.','No data.')));return card;}
  for(const g of groups){
   const row=el('div',undefined,'rd-profile-group rd-weapon-detail-row'),name=el('div',undefined,'rd-profile-group-name'),values=el('div',undefined,'rd-profile-group-values');
   name.append(picture('weapon',g.weapon,'rd-weapon-art'),el('strong',g.weapon));
   values.append(stat(tr('Parties','Matches'),String(g.matches)),stat(tr('Éliminations','Kills'),String(g.kills)),stat('HS %',format(g.hs,1,'%')),stat(tr('Dégâts','Damage'),String(g.damage)),stat(tr('Impacts','Hits'),String(g.hits)),stat(tr('Tête / Corps / Jambes','Head / Body / Legs'),g.head+' / '+g.body+' / '+g.leg));
   row.append(name,values,bar(g.hs));card.append(row);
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
  const n=Number(period.value),all=act.value===DEMO_ACT?demoPeerMatches(peerId,state.linked,state.public):[],peer=filterMatches(n?all.slice(-n):all,Object.fromEntries(filters.map(k=>[k,$('rd-'+k).value])));
  const a=matchMetrics(rows),b=matchMetrics(peer),table=el('div',undefined,'rd-profile-comparison');
  card.append(el('p',DEMO_ID+' ('+a.count+') · '+peerId+' ('+b.count+')','rd-small'));
  for(const [k,title,d,suffix,unit] of [['kd','K/D',2,'',''],['hs','HS %',1,'%',' pts'],['acs','ACS',0,'',''],['adr','ADR',0,'',''],['winRate',tr('Taux de victoire','Win rate'),1,'%',' pts']]){
   const line=el('div',undefined,'rd-profile-comparison-row'),delta=a[k]===null||b[k]===null?null:a[k]-b[k];
   line.append(el('strong',title),stat(DEMO_ID,format(a[k],d,suffix)),stat(peerId,format(b[k],d,suffix)),stat(tr('Écart','Difference'),delta===null?'—':(delta>0?'+':'')+format(delta,d,unit)));table.append(line);
  }
  card.append(table);return card;
 }

 function viewLink(view,text){const b=el('button',text,'rd-profile-tab rd-view-link');b.type='button';b.addEventListener('click',()=>{active=view;render();tabs[views.indexOf(view)].focus();});return b;}
 function overviewScore(rows){
  const card=panel(tr('AimRoutine Performance Score · expérimental','AimRoutine Performance Score · experimental')),s=aimPerformanceScore(rows),strip=el('div',undefined,'rd-overview-score'),total=el('div',undefined,'rd-score-total');
  total.append(el('strong',s.score===null?'—':String(s.score)),el('span',' / 1000'));strip.append(total);
  for(const item of s.parts){const v=el('div',undefined,'rd-score-mini');v.append(stat(item.key==='kd'?'K/D':item.key.toUpperCase(),format(item.value,item.key==='kd'?2:item.key==='hs'?1:0,item.key==='hs'?'%':'')),bar(item.points===null?null:100*item.points/item.weight));strip.append(v);}
  card.append(strip,viewLink('score',tr('Détails du score','Score details')));return card;
 }
 function overviewAgents(rows){
  const card=panel(tr('Meilleurs agents','Top agents')),groups=matchGroups(rows,'agent').slice(0,3),table=el('table',undefined,'rd-overview-agents'),head=el('thead'),trh=el('tr');
  for(const label of [tr('Agent','Agent'),tr('Parties','Matches'),'WR','K/D','ADR','ACS','HS %']){const th=el('th',label);th.scope='col';trh.append(th);}head.append(trh);table.append(head);
  const tbody=el('tbody');for(const g of groups){const row=el('tr'),name=el('td'),identity=el('div',undefined,'rd-profile-group-name');identity.append(picture('agent',g.label,'rd-portrait'),el('strong',g.label));name.append(identity);row.append(name);for(const v of [String(g.count),format(g.winRate,1,'%'),format(g.kd,2),format(g.adr,0),format(g.acs,0),format(g.hs,1,'%')])row.append(el('td',v));tbody.append(row);}table.append(tbody);card.append(table,viewLink('agent',tr('Tous les agents','All agents')));return card;
 }
 function overviewMatches(rows){
  const card=panel(tr('Dernières parties','Last matches')),listBox=el('div',undefined,'rd-overview-matchlist'),last=rows.slice(-20),m20=matchMetrics(last),summary=el('div',undefined,'rd-last-match-summary'),streak=el('div',undefined,'rd-last-match-strip');
  summary.append(stat(tr('20 dernières parties','Last 20 matches'),String(last.length)),stat(tr('Victoires / défaites','Wins / losses'),last.filter(r=>r.won).length+' / '+last.filter(r=>!r.won).length),stat('K/D',format(m20.kd,2)),stat('ADR',format(m20.adr,0)));
  for(const r of last.slice().reverse()){const cell=el('span',undefined,'rd-last-match-cell '+(r.won?'rd-profile-win':'rd-profile-loss'));cell.title=r.agent+' · '+r.map+' · '+r.score;cell.append(picture('agent',r.agent,'rd-portrait'),el('small',r.score));streak.append(cell);}card.append(summary,streak);
  for(const r of rows.slice(-8).reverse()){
   const m=matchMetrics([r]),row=el('div',undefined,'rd-overview-match '+(r.won?'rd-overview-match-win':'rd-overview-match-loss')),name=el('div',undefined,'rd-profile-group-name'),id=el('div'),result=el('div',undefined,'rd-overview-match-result'),metrics=el('div',undefined,'rd-overview-match-metrics');
   id.append(el('strong',r.map),el('small',r.agent+' · '+tr('Jour ','Day ')+r.day));name.append(picture('agent',r.agent,'rd-portrait'),id);result.append(el('small',r.won?tr('Victoire','Win'):tr('Défaite','Loss')),el('strong',r.score));
   for(const [l,v] of [['K/D/A',r.kills+'/'+r.deaths+'/'+r.assists],['K/D',format(m.kd,2)],['HS %',format(m.hs,1,'%')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)]])metrics.append(stat(l,v));
   const b=el('button',tr('Détails','Details'),'rd-profile-tab');b.type='button';b.addEventListener('click',()=>{active='matches';render();const i=rows.slice().reverse().findIndex(x=>x.id===r.id),item=body.querySelectorAll('.rd-profile-history > li')[i],detail=item?.querySelector('.rd-match-details');if(detail){detail.open=true;detail.querySelector('summary')?.focus();}});
   row.append(name,result,metrics,b);listBox.append(row);
  }
  card.append(listBox,viewLink('matches',tr('Toutes les parties','All matches')));return card;
 }

 function rolesPanel(rows){
  const card=panel(tr('Rôles','Roles')),names={duelist:tr('Duelliste','Duelist'),controller:tr('Contrôleur','Controller'),initiator:tr('Initiateur','Initiator'),sentinel:tr('Sentinelle','Sentinel')},symbols={duelist:'◇',controller:'◉',initiator:'△',sentinel:'⬡'};
  for(const g of demoRoleStats(rows)){
   const row=el('div',undefined,'rd-role-row'),icon=el('span',symbols[g.role],'rd-role-icon'),label=el('div'),detail=el('div');
   icon.setAttribute('aria-hidden','true');label.append(el('strong',names[g.role]),el('small',g.wins+' V / '+g.losses+' D'));if(document.documentElement.lang==='en')label.lastChild.textContent=g.wins+' W / '+g.losses+' L';
   detail.append(stat('WR',format(g.winRate,1,'%')),stat('KDA',format(g.kda,2)));row.append(icon,label,detail);card.append(row);
  }
  return card;
 }
 function accuracyTrend(rows){
  const values=rows.slice(-20).map(r=>matchMetrics([r]).hs),wrap=el('div',undefined,'rd-accuracy-trend');
  wrap.append(el('small',tr('HS % · évolution des 20 dernières parties','HS % · last 20 match trend')));
  if(!values.length)return wrap;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 220 70');svg.setAttribute('role','img');svg.setAttribute('aria-label',tr('Tendance des tirs à la tête','Headshot trend'));
  const make=(tag,attrs)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node;};
  for(const y of [8,26,44,62])svg.append(make('line',{x1:4,y1:y,x2:216,y2:y,class:'rd-profile-gridline'}));
  const coords=values.map((v,i)=>[4+i*212/Math.max(1,values.length-1),62-(v??0)*.54]);
  svg.append(make('polyline',{points:coords.map(x=>x.join(',')).join(' '),class:'rd-profile-graph-line'}));
  wrap.append(svg);return wrap;
 }
 function drawProfile(rows){
  title.textContent=DEMO_ID+' · VALORANT';meta.textContent=tr('PC · Compétitif · Données fictives','PC · Competitive · Fictional data');actText.textContent=tr('Saison / Acte','Season / Act');act.options[0].textContent=tr('V26 · Acte VI','V26 · Act VI');act.options[1].textContent=tr('V26 · Acte V — aucune donnée','V26 · Act V — no data');periodText.textContent=tr('Période','Period');
  period.options[0].textContent=tr('Toutes les parties','All matches');for(let i=1;i<period.options.length;i++)period.options[i].textContent=tr('Dernières ','Last ')+period.options[i].value+tr(' parties',' matches');
  nav.setAttribute('aria-label',tr('Sections du profil','Profile sections'));tabs.forEach((b,i)=>{b.textContent=label(views[i]);b.setAttribute('aria-pressed',String(views[i]===active))});body.replaceChildren();
  if(active==='matches'){const p=panel(tr('Historique de la sélection','Selected match history'));if(!rows.length)p.append(el('p',tr('Aucune partie.','No matches.')));else{const h=el('ul',undefined,'rd-history rd-profile-history');list(h,rows.slice().reverse());p.append(h)}body.append(p);return;}
  if(active==='progress'){body.append(progressPanel(rows));return;}
  if(active==='analysis'){body.append(analysisPanel(rows));return;}
  if(active==='advanced'){body.append(advancedPanel(rows));return;}
  if(active==='rank'){body.append(rankPanel());return;}
  if(active==='weaponDetail'){body.append(weaponDetailPanel(rows));return;}
  if(active==='score'){body.append(scorePanel(rows));return;}
  if(active==='compare'){body.append(comparePanel(rows));return;}
  if(active!=='overview'){body.append(groupPanel(rows,active,Infinity));return;}
  const m=matchMetrics(rows),sum=k=>rows.reduce((s,r)=>s+r[k],0),wins=rows.filter(r=>r.won).length,p=panel(tr('Statistiques compétitives','Competitive statistics')),grid=el('div',undefined,'rd-profile-stats');
  for(const [l,v] of [[tr('Parties','Matches'),String(rows.length)],[tr('Victoires / défaites','Wins / losses'),wins+' / '+(rows.length-wins)],['K/D',format(m.kd,2)],['HS %',format(m.hs,1,'%')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)],[tr('Taux de victoire','Win rate'),format(m.winRate,1,'%')],['K / D / A',sum('kills')+' / '+sum('deaths')+' / '+sum('assists')]])grid.append(stat(l,v));
  const layout=el('div',undefined,'rd-overview-layout'),main=el('div',undefined,'rd-overview-main'),side=el('aside',undefined,'rd-overview-side'),rank=demoRankSummary(act.value),rating=panel(tr('Classement actuel · simulation','Current rating · simulation'));
  if(rank){
   const current=el('div',undefined,'rd-rating-block'),peak=el('div',undefined,'rd-rating-block');
   current.append(stat(tr('Rang actuel','Current rank'),rank.current.rank),el('b',rank.current.rr+' RR'));
   peak.append(stat(tr('Meilleur rang de l’acte','Act peak rank'),rank.peak.rank),el('b',rank.peak.rr+' RR'));rating.append(current,peak,viewLink('rank',tr('Historique du classement','Rank history')));
   const rankStrip=el('div',undefined,'rd-overview-rankstrip'),rankValue=el('div',undefined,'rd-rating-block'),record=el('div',undefined,'rd-overview-record'),ring=el('div',undefined,'rd-overview-ring'),graph=rankPanel().querySelector('svg');
   rankValue.append(stat(tr('Classement fictif','Fictional rating'),rank.current.rank),el('b',rank.current.rr+' RR'));
   ring.style.setProperty('--rd-win-angle',(m.winRate??0)*3.6+'deg');ring.append(el('strong',wins+'/'+(rows.length-wins)));record.append(ring,el('small',tr('Victoires / défaites','Wins / losses')));
   rankStrip.append(rankValue,record);if(graph)rankStrip.append(graph);p.append(rankStrip);
  }else rating.append(el('p',tr('Aucune donnée de classement.','No rank data.')));
  grid.classList.add('rd-overview-kpis');p.append(grid);
  const a=advancedDemoMetrics(rows),extra=el('div',undefined,'rd-overview-extra');
  for(const [l,v] of [['KAST',format(a.kast,1,'%')],[tr('Éliminations','Kills'),String(sum('kills'))],[tr('Morts','Deaths'),String(sum('deaths'))],[tr('Assistances','Assists'),String(sum('assists'))],['First Blood',String(a.firstBlood)],['First Death',String(a.firstDeath)],['4K',String(a.quadKills)],['Ace',String(a.aces)]])extra.append(stat(l,v));p.append(extra);
  const accuracy=panel(tr('Précision · 20 dernières parties','Accuracy · last 20 matches')),recentRows=rows.slice(-20),hitSum=k=>recentRows.reduce((s,r)=>s+r[k],0),total=hitSum('head')+hitSum('body')+hitSum('leg');
  for(const [k,l] of [['head',tr('Tête','Head')],['body',tr('Corps','Body')],['leg',tr('Jambes','Legs')]]){const v=total?hitSum(k)*100/total:null,line=el('div',undefined,'rd-profile-accuracy');line.append(el('span',l),bar(v),el('strong',format(v,1,'%')));accuracy.append(line);}accuracy.append(accuracyTrend(recentRows));
  const recent=panel(tr('Derniers résultats','Recent results')),sequence=el('div',undefined,'rd-profile-sequence');
  for(const r of rows.slice(-10).reverse()){const chip=el('span',r.won?tr('V','W'):tr('D','L'),r.won?'rd-profile-win':'rd-profile-loss');chip.title=r.map+' · '+r.score;chip.setAttribute('aria-label',(r.won?tr('Victoire','Win'):tr('Défaite','Loss'))+' · '+chip.title);sequence.append(chip);}
  recent.append(sequence,el('p',rows.length?tr('Du plus récent au plus ancien.','Newest to oldest.'):tr('Aucun résultat.','No results.'),'rd-small'));const weapons=panel(tr('Meilleures armes','Top weapons'));
  for(const w of demoWeaponStats(rows).slice(0,3)){const row=el('div',undefined,'rd-sidebar-weapon'),name=el('div',undefined,'rd-profile-group-name'),values=el('div',undefined,'rd-sidebar-weapon-values');name.append(picture('weapon',w.weapon,'rd-weapon-art'),el('strong',w.weapon));values.append(stat(tr('Éliminations','Kills'),String(w.kills)),stat('HS %',format(w.hs,1,'%')));row.append(name,values,bar(w.hs));weapons.append(row);}weapons.append(viewLink('weaponDetail',tr('Toutes les armes','All weapons')));
  const maps=panel(tr('Meilleures cartes','Top maps'));
  for(const g of matchGroups(rows,'map').slice(0,3)){const row=el('div',undefined,'rd-sidebar-map');row.append(picture('map',g.label,'rd-profile-map'),el('strong',g.label),stat('WR',format(g.winRate,1,'%')));maps.append(row);}maps.append(viewLink('map',tr('Toutes les cartes','All maps')));
  main.append(p,overviewScore(rows),overviewAgents(rows),overviewMatches(rows));side.append(rating,accuracy,rolesPanel(rows),weapons,maps,recent);layout.append(main,side);body.append(layout);
 }
 function metrics(container,m){
  const specs=[['K/D',format(m.kd,2)],['HS %',format(m.hs,1,' %')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)],[tr('Taux de victoire','Win rate'),format(m.winRate,1,' %')]];
  container.replaceChildren(...specs.map(([label,value])=>{const box=el('div',undefined,'rd-metric');box.append(el('dt',label),el('dd',value));return box;}));
 }
 function list(container,rows){
  container.replaceChildren(...rows.map((r,index)=>{
   const m=matchMetrics([r]),item=el('li',undefined,'rd-match'),head=el('div',undefined,'rd-match-head'),stats=el('div',undefined,'rd-match-stats');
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
  const n=Number(period.value),actMatches=act.value===DEMO_ACT?DEMO_MATCHES:[]; const rows=filterMatches(n?actMatches.slice(-n):actMatches,Object.fromEntries(filters.map(k=>[k,$('rd-'+k).value])));
  drawProfile(rows);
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
 link.addEventListener('click',()=>{if(!consent.checked||state.linked)return;state.linked=true;render();$('rd-workspace-title').focus();});
 for(const k of filters)$('rd-'+k).addEventListener('change',()=>{state.page=0;render()});
 $('rd-prev').addEventListener('click',()=>{state.page--;render()});$('rd-next').addEventListener('click',()=>{state.page++;render()});
 $('rd-trend-metric').addEventListener('change',render);
 publicBox.addEventListener('change',()=>{state.public=publicBox.checked;render()});
 aggregateBox.addEventListener('change',()=>{state.aggregate=aggregateBox.checked;render()});
 $('rd-search').addEventListener('click',()=>{state.query=query.value;render()});
 query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();state.query=query.value;render()}});
 $('rd-unlink').addEventListener('click',()=>{
  state.linked=state.public=state.aggregate=false;state.page=0;active='overview';profileMetric='kd';sortMetric='count';goals={kd:1,hs:30};peerId=DEMO_PEERS[0];period.value='0';act.value=DEMO_ACT;state.query='';query.value='';consent.checked=publicBox.checked=aggregateBox.checked=false;
  for(const k of filters)$('rd-'+k).value='';$('rd-trend-metric').value='hs';$('rd-trend-scale').textContent='';
  render();consent.focus();
 });
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 render();
}
