// Chart interactions stay local to the rendered selection. No account data is persisted.
const en=()=>document.documentElement.lang==='en';
const tr=(fr,english)=>en()?english:fr;
const locale=()=>en()?'en-GB':'fr-FR';
const fmt=n=>n.toLocaleString(locale(),{maximumFractionDigits:1});
const node=(tag,cls,text)=>{
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
};
function svg(tag,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
 return el;
}
function button(cls,label){
 const el=node('button',cls,label);
 el.type='button';
 return el;
}
const drawObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries)if(isIntersecting){
  target.classList.remove('pc-wait');
  drawObserver.unobserve(target);
 }
},{rootMargin:'0px 0px 24px'}):null;
function insert(root,...children){
 drawObserver?.unobserve(root);
 root.classList.toggle('pc-wait',!!drawObserver);
 root.replaceChildren(...children);
 drawObserver?.observe(root);
}
export function emptyChart(root,text,type){
 const content=node('div','pc-empty');
 const icon=svg('svg',{viewBox:'0 0 32 32','aria-hidden':'true',fill:'none','stroke-width':1.9,stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round'});
 const paths={
  accuracy:'M16 3V9 M16 23V29 M3 16H9 M23 16H29 M16 5A11 11 0 1 1 15.99 5 M16 14A2 2 0 1 1 15.99 14',
  frequency:'M6 7H26Q28 7 28 9V26Q28 28 26 28H6Q4 28 4 26V9Q4 7 6 7 M10 3V10 M22 3V10 M4 14H28 M12 21L15 24L21 18',
  skills:'M16 3L29 10L16 17L3 10Z M3 16L16 23L29 16 M3 22L16 29L29 22'
 };
 icon.append(svg('path',{d:paths[type],pathLength:1}));
 content.append(icon,node('p','',text));
 insert(root,content);
}

export function accuracyChart(root,items,{windows=false}={}){
 const scored=items.filter(s=>Number.isFinite(s.accuracy)).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 const points=scored.slice(-25);
 if(!points.length){
  if(windows){drawObserver?.unobserve(root);root.replaceChildren();root.hidden=true;return}
  return emptyChart(root,tr('Note ta précision en fin de séance pour la retrouver ici.','Record accuracy after a session to see it here.'),'accuracy');
 }
 root.hidden=false;
 const n=points.length,avg=points.reduce((sum,p)=>sum+p.accuracy,0)/n;
 const dates=new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',...(windows?{timeZone:'UTC'}:{})});
 const full=new Intl.DateTimeFormat(locale(),windows?{dateStyle:'medium',timeZone:'UTC'}:{dateStyle:'medium',timeStyle:'short'});
 const label=p=>[full.format(new Date(p.date)),p.scenario||p.exercise,p.tool==='Non précisé'?'':p.tool||p.software].filter(Boolean).join(' · ');
 const toolbar=node('div','pc-top'),value=node('strong','pc-stat'),detail=node('span','pc-detail');
 const modes=node('div','pc-modes');
 modes.setAttribute('role','group');
 modes.setAttribute('aria-label',tr('Affichage de la précision','Accuracy view'));
 const line=button('pc-switch',tr('Courbe','Line')),columns=button('pc-switch',tr('Barres','Bars'));
 modes.append(line,columns);
 toolbar.append(value,modes);
 const scale=node('div','pc-scale'),plot=node('div','pc-plot');
 for(const tick of [0,25,50,75,100]){
  const guide=node('div','pc-guide');
  guide.style.bottom=tick+'%';
  guide.append(node('span','',tick+'%'));
  plot.append(guide);
 }
 const mean=node('div','pc-mean');
 mean.style.bottom=avg+'%';
 plot.append(mean);
 const x=i=>n===1?50:100*i/(n-1);
 const curve=svg('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none',class:'pc-curve','aria-hidden':'true'});
 const stops=svg('linearGradient',{id:root.id+'-fade',x1:'0%',x2:'0%',y1:'0%',y2:'100%'});
 for(const [offset,opacity] of [[0,.38],[.65,.09],[1,0]])stops.append(svg('stop',{offset,'stop-color':'#ff5166','stop-opacity':opacity}));
 const defs=svg('defs',{});defs.append(stops);curve.append(defs);
 const d=points.map((p,i)=>(i?'L':'M')+x(i)+' '+(100-p.accuracy)).join(' ');
 if(n>1)curve.append(svg('path',{d:d+' L100 100 L0 100Z',fill:'url(#'+stops.id+')',class:'pc-area'}),
  svg('path',{d,fill:'none',stroke:'#ff596b','stroke-width':2.8,'stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke',class:'pc-stroke'}));
 const series=node('div','pc-series');
 series.append(curve);
 const marks=points.map((p,i)=>{
  const mark=node('i','pc-mark');
  mark.style.setProperty('--x',x(i)+'%');
  mark.style.setProperty('--height',p.accuracy+'%');
  mark.style.setProperty('--delay',Math.round(i*380/n)+'ms');
  series.append(mark);return mark;
 });
 const pointer=node('div','pc-cursor');
 const marker=node('i');pointer.append(marker);
 const control=node('div','pc-hit');
 control.tabIndex=0;
 control.setAttribute('role','slider');
 control.setAttribute('aria-label',tr('Parcourir les résultats de précision','Browse accuracy scores'));
 control.setAttribute('aria-valuemin','1');
 control.setAttribute('aria-valuemax',String(n));
 const axis=node('div','pc-dates');
 const first=dates.format(new Date(points[0].date)),last=dates.format(new Date(points.at(-1).date));
 axis.append(node('span','',first));
 if(first!==last)axis.append(node('span','',last));
 plot.append(series,pointer,control);
 scale.append(plot,axis);
 let current=-1;
 function select(i){
  if(i===current||i<0||i>=n)return;
  marks[current]?.classList.remove('pc-active');
  current=i;
  marks[i].classList.add('pc-active');
  const p=points[i];
  value.textContent=fmt(p.accuracy)+' %';
  detail.textContent=label(p);
  detail.title=detail.textContent;
  pointer.style.left=x(i)+'%';
  marker.style.bottom=p.accuracy+'%';
  control.setAttribute('aria-valuenow',String(i+1));
  control.setAttribute('aria-valuetext',[(i+1)+' / '+n,detail.textContent,value.textContent].join(' · '));
 }
 function pointAt(e){
  const rect=plot.getBoundingClientRect();
  if(rect.width)select(Math.round(Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))*(n-1)));
 }
 control.addEventListener('pointermove',pointAt);
 control.addEventListener('pointerdown',pointAt);
 control.addEventListener('keydown',e=>{
  const keys={Home:0,End:n-1,ArrowRight:current+1,ArrowUp:current+1,ArrowLeft:current-1,ArrowDown:current-1};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();select(keys[e.key])}
 });
 function mode(bars){
  root.dataset.chartMode=bars?'bars':'line';
  line.setAttribute('aria-pressed',String(!bars));
  columns.setAttribute('aria-pressed',String(bars));
  series.style.setProperty('--bar-size','24px');
  series.style.setProperty('--bar-pct',Math.min(50,65/n)+'%');
 }
 line.addEventListener('click',()=>mode(false));columns.addEventListener('click',()=>mode(true));
 mode(root.dataset.chartMode==='bars');select(n-1);
 const meta=node('div','pc-meta');
 const count=scored.length>n?tr(n+' derniers sur '+fmt(scored.length),n+' latest of '+fmt(scored.length)):
  n+' '+(n===1?tr('résultat','score'):tr('résultats','scores'));
 meta.append(node('span','pc-key',tr('Moyenne','Average')+' '+fmt(avg)+' %'),node('span','',count));
 const hint=node('span','pc-hint',tr('Survole ou touche le graphique pour lire une séance.','Hover or tap the chart to inspect a session.'));
 const details=node('details','progress-chart-data');
 const summary=node('summary','',tr('Voir les valeurs','Show values'));
 const list=node('ol');
 points.forEach((p,i)=>{
  const row=node('li'),pick=button('pc-read','');
  pick.append(node('span','',label(p)),node('strong','',fmt(p.accuracy)+' %'));
  pick.addEventListener('click',()=>{select(i);control.focus()});
  row.append(pick);list.append(row);
 });
 details.append(summary,list);
 const footer=node('div','pc-footer');
 footer.append(details);
 if(n>1)footer.append(hint);
 insert(root,toolbar,detail,scale,meta,footer);
}

// Hover previews a value. Clicking or using the keyboard keeps it selected.
function choices(container,buttons,initial,draw){
 let selected=initial;
 const show=i=>{
  buttons.forEach((b,j)=>{
   b.classList.toggle('pc-active',j===i);
   b.setAttribute('aria-pressed',String(j===selected));
  });
  draw(i);
 };
 buttons.forEach((b,i)=>{
  b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show(i)});
  b.addEventListener('focus',()=>show(i));
  b.addEventListener('click',()=>{selected=i;show(i)});
  b.addEventListener('keydown',e=>{
   const keys={Home:0,End:buttons.length-1,ArrowRight:1+i,ArrowDown:1+i,ArrowLeft:i-1,ArrowUp:i-1};
   if(!Object.hasOwn(keys,e.key))return;
   e.preventDefault();buttons[keys[e.key]]?.focus();
  });
 });
 container.addEventListener('pointerleave',()=>show(selected));
 container.addEventListener('focusout',e=>{if(!container.contains(e.relatedTarget))show(selected)});
 show(initial);
 return show;
}

export function frequencyChart(root,buckets,now){
 if(!buckets.length)return emptyChart(root,tr('La fréquence apparaît dès la première séance enregistrée.','Save a session to see your training frequency.'),'frequency');
 const showYear=buckets[0].start.getUTCFullYear()!==now.getFullYear();
 const dates=new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',timeZone:'UTC',...(showYear?{year:'numeric'}:{})});
 const short=new Intl.DateTimeFormat(locale(),{day:'2-digit',month:'2-digit',timeZone:'UTC'});
 const max=Math.max(...buckets.map(b=>b.count));
 const value=node('strong','pc-stat'),detail=node('span','pc-detail');
 const top=node('div','pc-top'),plot=node('div','pc-frequency'),meta=node('div','pc-meta');
 const periods=buckets.map(b=>dates.formatRange(b.start,b.end));
 const count=n=>fmt(n)+' '+(n===1?tr('séance','session'):tr('séances','sessions'));
 const buttons=buckets.map(({start,count:n},i)=>{
  const bar=button('pc-column','');
  bar.setAttribute('aria-label',periods[i]+' · '+count(n));
  const track=node('span','pc-track'),fill=node('span','pc-fill');
  fill.style.setProperty('--delay',i*55+'ms');
  fill.style.height=100*n/max+'%';
  track.append(fill);
  const number=node('strong','',n);number.dataset.sessionCount='';
  bar.append(number,track,node('span','pc-date',short.format(start)));
  plot.append(bar);return bar;
 });
 const peak=buckets.map(b=>b.count).lastIndexOf(max);
 top.append(value);
 meta.append(node('span','pc-key',tr('Pic','Peak')+' · '+count(max)),node('span','',tr('Par intervalle','Per interval')));
 choices(plot,buttons,peak,i=>{
  value.textContent=count(buckets[i].count);
  detail.textContent=periods[i];
 });
 insert(root,top,detail,plot,meta);
}

export function skillChart(root,items,labels){
 if(!items.length)return emptyChart(root,tr('Tes séances seront regroupées par compétence.','Your sessions will be grouped by skill.'),'skills');
 const series=Object.entries(labels).map(([id,pair])=>({name:tr(...pair),count:items.filter(s=>s.focus===id).length}));
 const total=items.length;
 const block=node('div','pc-skills'),wheel=node('div','pc-wheel');
 const chart=svg('svg',{viewBox:'0 0 120 120','aria-hidden':'true'});
 const core=node('div','pc-center');
 const amount=node('strong'),label=node('span');
 core.append(amount,label);wheel.append(chart,core);
 const list=node('div','pc-legend'),arcs=[];
 let position=0;
 const buttons=series.map(({name,count},i)=>{
  const share=count*100/total;
  const color=['#ff5368','#ff977e','#f6d2ac','#c68fa9'][i];
  const arc=svg('circle',{cx:60,cy:60,r:48,pathLength:100,fill:'none',stroke:color,
   'stroke-dasharray':Math.max(0,share-(share===100?0:Math.min(1,share*.1)))+' 100','stroke-dashoffset':-position});
  if(count)chart.append(arc);
  arcs.push(arc);
  position+=share;
  const pick=button('pc-skill','');
  pick.style.setProperty('--tone',color);
  const info=node('span','pc-skill-name',name),track=node('span','pc-skill-track'),fill=node('i');
  fill.style.width=share+'%';
  fill.style.setProperty('--delay',i*75+'ms');
  track.append(fill);
  pick.append(info,node('strong','',fmt(count)),node('span','pc-percent',fmt(share)+' %'),track);
  list.append(pick);
  return pick;
 });
 const main=series.reduce((best,s,i)=>s.count>series[best].count?i:best,0);
 const preview=choices(block,buttons,main,i=>{
  const selected=series[i];
  amount.textContent=fmt(selected.count*100/total)+' %';
  label.textContent=selected.name;
  arcs.forEach((arc,index)=>arc.classList.toggle('pc-active',index===i));
 });
 arcs.forEach((arc,i)=>{
  arc.addEventListener('click',()=>buttons[i].click());
  arc.addEventListener('pointerenter',e=>{
   if(e.pointerType==='mouse')preview(i);
  });
 });
 block.append(wheel,list);insert(root,block);
}
