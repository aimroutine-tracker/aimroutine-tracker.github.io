/* Local demonstration only. No fetch, OAuth redirect, cookies or persistence. */
import {DEMO_ID,DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoProfile} from './riot-demo-core-v1.mjs?v=2';
import {CATALOG,catalogArtwork,agentRole} from './valorant-catalog-v1.mjs?v=5';
const $=id=>document.getElementById(id);
const root=$('riot-demo');
if(root){
 const tr=(fr,en)=>document.documentElement.lang==='en'?en:fr;
 const format=(n,d=1,suffix='')=>n===null?'—':new Intl.NumberFormat(tr('fr-FR','en-GB'),{maximumFractionDigits:d,minimumFractionDigits:d}).format(n)+suffix;
 const state={linked:false,public:false,aggregate:false,query:'',page:0};
 const PAGE_SIZE=8;
 const status=$('rd-status'),consent=$('rd-consent'),link=$('rd-link'),workspace=$('rd-workspace');
 const publicBox=$('rd-public'),aggregateBox=$('rd-aggregate'),query=$('rd-query');
 const filters=['map','agent','weapon'];
 const names={map:()=>tr('Toutes les cartes','All maps'),agent:()=>tr('Tous les agents','All agents'),weapon:()=>tr('Toutes les armes','All weapons')};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
// Optimized local artwork from Riot official website and VALORANT Wiki.
 const picture=(kind,name,cls)=>{
  const src=catalogArtwork(kind,name);
  const wrap=el('span',undefined,cls+' rd-catalog-art');wrap.setAttribute('aria-hidden','true');
  if(!src){wrap.classList.add('rd-art-missing');wrap.textContent=name;return wrap;}
  const img=el('img',undefined,kind==='map'?'rd-map-banner':kind==='weapon'?'rd-weapon-image':'rd-agent-image');
  img.src=src.file;img.width=src.width;img.height=src.height;img.alt='';img.loading='lazy';img.decoding='async';
  img.addEventListener('error',()=>{wrap.classList.add('rd-art-missing');wrap.replaceChildren(name);},{once:true});
  wrap.append(img);return wrap;
 };
 const roleText=name=>{const role=agentRole(name);return tr(({Controller:'Contrôleur',Initiator:'Initiateur',Sentinel:'Sentinelle',Duelist:'Duelliste'})[role]||'',role||'');};
 function agentIdentity(name,meta){
  const identity=el('div',undefined,'rd-agent-identity'),labels=el('div',undefined,'rd-agent-labels');
  const title=el('div',undefined,'rd-agent-title');title.append(el('strong',name),el('span',roleText(name),'rd-agent-role'));
  labels.append(title);if(meta)labels.append(el('small',meta,'rd-agent-meta'));
  identity.append(picture('agent',name,'rd-portrait'),labels);return identity;
 }
 for(const key of filters){
  const field=$('rd-'+key);
  for(const name of CATALOG[key])field.append(new Option(name,name));
 }
 function metrics(container,m){
  const specs=[['K/D',format(m.kd,2)],['HS %',format(m.hs,1,' %')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)],[tr('Taux de victoire','Win rate'),format(m.winRate,1,' %')]];
  container.replaceChildren(...specs.map(([label,value])=>{const box=el('div',undefined,'rd-metric');box.append(el('dt',label),el('dd',value));return box;}));
 }
 function list(container,rows){
  container.replaceChildren(...rows.map(r=>{
   const m=matchMetrics([r]),item=el('li',undefined,'rd-match'),head=el('div',undefined,'rd-match-head'),stats=el('div',undefined,'rd-match-stats');
   const left=agentIdentity(r.agent,r.map+' · '+tr('Jour ','Day ')+r.day);left.classList.add('rd-match-identity');
   const score=el('div',undefined,'rd-score');score.append(el('strong',r.score),el('small',r.won?tr('Victoire','Win'):tr('Défaite','Loss')));
   head.append(left,score);
   for(const [label,value] of [['K/D/A',r.kills+'/'+r.deaths+'/'+r.assists],['K/D',format(m.kd,2)],['HS %',format(m.hs,1,' %')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)]]){
    const stat=el('span',undefined,'rd-match-stat');stat.append(el('small',label),el('strong',value));stats.append(stat);
   }
   const map=picture('map',r.map,'rd-map-art'),weapon=picture('weapon',r.weapon,'rd-weapon-art');if(map)item.append(map);item.append(head);
   const equipment=el('div',undefined,'rd-equipment'),description=el('div',undefined,'rd-equipment-label');
   description.append(el('small',tr('Arme principale','Main weapon')),el('strong',r.weapon));
   equipment.append(description);if(weapon)equipment.append(weapon);item.append(equipment,stats);return item;
  }));
 }
 function trends(rows){
  const chart=$('rd-trend'),key=$('rd-trend-metric').value==='kd'?'kd':'hs';
  const values=rows.map(r=>({r,value:matchMetrics([r])[key]}));
  const max=key==='hs'?100:Math.max(1,...values.map(x=>Math.ceil(x.value??0)));
  $('rd-trend-scale').textContent=tr('Échelle : 0 à ','Scale: 0 to ')+max+(key==='hs'?' %':' K/D');
  chart.replaceChildren(...values.map(({r,value})=>{
   const item=el('li',undefined,'rd-chart-row'),name=el('span',tr('J','D')+r.day+' · '+r.map),track=el('div',undefined,'rd-track'),fill=el('span');
   fill.style.width=Math.max(0,Math.min(100,(value??0)/max*100))+'%';track.append(fill);track.setAttribute('aria-hidden','true');
   item.append(name,track,el('strong',format(value,key==='hs'?1:2,key==='hs'?' %':'')));return item;
  }));
 }
 function render(){
  link.disabled=!consent.checked||state.linked;
  workspace.hidden=!state.linked;
  $('rd-consent-area').hidden=state.linked;
  status.textContent=state.linked?tr('Compte fictif associé : ','Fictional account linked: ')+DEMO_ID:tr('Aucun compte Riot connecté.','No Riot account connected.');
  for(const k of filters)$('rd-'+k).options[0].textContent=names[k]();
  if(!state.linked){
   for(const id of ['rd-kpis','rd-matches','rd-trend','rd-breakdown','rd-before','rd-after','rd-profile-result','rd-aggregate-result'])$(id).replaceChildren();
   return;
  }
  const rows=filterMatches(DEMO_MATCHES,Object.fromEntries(filters.map(k=>[k,$('rd-'+k).value])));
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
    const row=el('li',undefined,key==='weapon'?'rd-weapon-breakdown':key==='agent'?'rd-agent-breakdown':'');
    const identity=key==='agent'?agentIdentity(g.label):el('div',undefined,'rd-breakdown-identity');
    if(key==='weapon')identity.append(picture('weapon',g.label,'rd-weapon-art'));
    if(key!=='agent')identity.append(el('strong',g.label));
    if(key==='weapon'||key==='agent'){
     const details=el('div',undefined,key==='weapon'?'rd-weapon-metrics':'rd-agent-metrics');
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
  const result=demoProfile(state.query,state.linked,state.public);
  $('rd-profile-result').textContent=state.query?(result?result.id+' · K/D '+format(result.kd,2)+' · HS '+format(result.hs,1,' %'):tr('Aucun profil public fictif correspondant.','No matching fictional public profile.')):tr('Essaie Demo#AIM.','Try Demo#AIM.');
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
  state.linked=state.public=state.aggregate=false;state.page=0;state.query='';query.value='';consent.checked=publicBox.checked=aggregateBox.checked=false;
  for(const k of filters)$('rd-'+k).value='';$('rd-trend-metric').value='hs';$('rd-trend-scale').textContent='';
  render();consent.focus();
 });
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 render();
}
