/* Local demonstration only. No fetch, OAuth redirect, cookies or persistence. */
import {DEMO_ID,DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoProfile} from './riot-demo-core-v1.mjs';
const $=id=>document.getElementById(id);
const root=$('riot-demo');
if(root){
 const tr=(fr,en)=>document.documentElement.lang==='en'?en:fr;
 const format=(n,d=1,suffix='')=>n===null?'—':new Intl.NumberFormat(tr('fr-FR','en-GB'),{maximumFractionDigits:d,minimumFractionDigits:d}).format(n)+suffix;
 const state={linked:false,public:false,aggregate:false,query:''};
 const status=$('rd-status'),consent=$('rd-consent'),link=$('rd-link'),workspace=$('rd-workspace');
 const publicBox=$('rd-public'),aggregateBox=$('rd-aggregate'),query=$('rd-query');
 const filters=['map','agent','weapon'];
 const names={map:()=>tr('Toutes les cartes','All maps'),agent:()=>tr('Tous les agents','All agents'),weapon:()=>tr('Toutes les armes','All weapons')};
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
// Static asset identities from Riot Public Content Catalog 08.09 (no API calls).
 const artwork=Object.freeze({
  Jett:['riot-agent-jett.webp',144,144],Sova:['riot-agent-sova.webp',144,144],
  Ascent:['riot-map-ascent.webp',440,96],Haven:['riot-map-haven.webp',440,96],
  Vandal:['riot-weapon-vandal.webp',240,71],Phantom:['riot-weapon-phantom.webp',240,54]
 });
 const picture=(name,cls)=>{
  const src=artwork[name];if(!src)return null;
  const img=el('img',undefined,cls);img.src=src[0];img.width=src[1];img.height=src[2];img.alt='';img.loading='lazy';img.decoding='async';
  return img;
 };
 for(const key of filters){
  const field=$('rd-'+key);
  for(const name of [...new Set(DEMO_MATCHES.map(m=>m[key]))].sort())field.append(new Option(name,name));
 }
 function metrics(container,m){
  const specs=[['K/D',format(m.kd,2)],['HS %',format(m.hs,1,' %')],['ACS',format(m.acs,0)],['ADR',format(m.adr,0)],['Win rate',format(m.winRate,1,' %')]];
  container.replaceChildren(...specs.map(([label,value])=>{const box=el('div',undefined,'rd-metric');box.append(el('dt',label),el('dd',value));return box;}));
 }
 function list(container,rows){
  container.replaceChildren(...rows.slice().reverse().map(r=>{
   const m=matchMetrics([r]),item=el('li',undefined,'rd-match'),head=el('div',undefined,'rd-match-head'),stats=el('div',undefined,'rd-match-stats');
   const left=el('div',undefined,'rd-match-identity'),labels=el('div');labels.append(el('strong',r.map+' · '+r.agent),el('small',r.weapon+' · '+tr('Jour ','Day ')+r.day));const portrait=picture(r.agent,'rd-portrait');if(portrait)left.append(portrait);left.append(labels);
   const score=el('div',undefined,'rd-score');score.append(el('strong',r.score),el('small',r.won?tr('Victoire','Win'):tr('Défaite','Loss')));
   head.append(left,score);
   stats.append(el('span',r.kills+'/'+r.deaths+'/'+r.assists+' K/D/A'),el('span','K/D '+format(m.kd,2)),el('span','HS '+format(m.hs,1,' %')),el('span','ACS '+format(m.acs,0)),el('span','ADR '+format(m.adr,0)));
   const map=picture(r.map,'rd-map-art'),weapon=picture(r.weapon,'rd-weapon-art');if(map)item.append(map);item.append(head);if(weapon)stats.prepend(weapon);item.append(stats);return item;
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
  metrics($('rd-kpis'),matchMetrics(rows));list($('rd-matches'),rows);trends(rows);
  $('rd-count').textContent=rows.length+' '+tr('partie(s) fictive(s)','fictional match(es)');
  $('rd-empty').hidden=rows.length!==0;
  const breakdown=$('rd-breakdown');breakdown.replaceChildren(...['agent','map','weapon'].flatMap(key=>matchGroups(rows,key).map(g=>{
   const row=el('li');row.append(el('strong',g.label),el('span',g.count+' · K/D '+format(g.kd,2)+' · HS '+format(g.hs,1,' %')));return row;
  })));
  metrics($('rd-before'),matchMetrics(rows.filter(r=>r.phase==='before')));
  metrics($('rd-after'),matchMetrics(rows.filter(r=>r.phase==='after')));
  const result=demoProfile(state.query,state.linked,state.public);
  $('rd-profile-result').textContent=state.query?(result?result.id+' · K/D '+format(result.kd,2)+' · HS '+format(result.hs,1,' %'):tr('Aucun profil public fictif correspondant.','No matching fictional public profile.')):tr('Essaie Demo#AIM.','Try Demo#AIM.');
  const agg=$('rd-aggregate-result');
  agg.textContent=state.aggregate?tr('Contribution fictive acceptée. Résultats agrégés masqués : échantillon de démonstration trop petit.','Fictional contribution accepted. Aggregate results suppressed: demo sample is too small.'):tr('Aucune contribution aux statistiques collectives.','No contribution to aggregate statistics.');
 }
 consent.addEventListener('change',render);
 link.addEventListener('click',()=>{if(!consent.checked||state.linked)return;state.linked=true;render();$('rd-workspace-title').focus();});
 for(const k of filters)$('rd-'+k).addEventListener('change',render);
 $('rd-trend-metric').addEventListener('change',render);
 publicBox.addEventListener('change',()=>{state.public=publicBox.checked;render()});
 aggregateBox.addEventListener('change',()=>{state.aggregate=aggregateBox.checked;render()});
 $('rd-search').addEventListener('click',()=>{state.query=query.value;render()});
 query.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();state.query=query.value;render()}});
 $('rd-unlink').addEventListener('click',()=>{
  state.linked=state.public=state.aggregate=false;state.query='';query.value='';consent.checked=publicBox.checked=aggregateBox.checked=false;
  for(const k of filters)$('rd-'+k).value='';$('rd-trend-metric').value='hs';$('rd-trend-scale').textContent='';
  render();consent.focus();
 });
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 render();
}
