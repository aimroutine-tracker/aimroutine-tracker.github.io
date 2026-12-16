(function(){
  function setLang(v){
    document.documentElement.lang=v;
    try { localStorage.setItem('aimroutine_site_lang',v); } catch(e) {}
    document.querySelectorAll('[data-switch-lang]').forEach(b=>{
       b.setAttribute('aria-label',v==='en'?'Switch to French':'Passer en anglais');
       b.textContent=v==='en'?'FR':'EN';
    });
  }
  // Honor the saved choice; otherwise use the visitor's browser language.
  let preferred = (navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
  try { preferred = localStorage.getItem('aimroutine_site_lang') || preferred; } catch(e) {}
  setLang(preferred==='fr'?'fr':'en');
  document.querySelectorAll('[data-switch-lang]').forEach(b=>b.addEventListener('click',()=>setLang(document.documentElement.lang==='en'?'fr':'en')));
})();

/* Public, illustrative rank-based routine preview.
   It does not use accounts, player data or Riot's APIs. */
(function(){
  const routines = {
    iron:{
      en:{title:"First-shot fundamentals",note:"Build crosshair discipline and stop before shooting. These are illustrative categories, not official recommendations.",exercises:["Crosshair placement","Stop-and-shoot control","VALORANT practice range"]},
      fr:{title:"Les bases du premier tir",note:"Travaille le placement du viseur et l'arrêt avant le tir. Ces exercices sont illustratifs, pas des recommandations officielles.",exercises:["Placement du viseur","Arrêt avant tir","Stand de tir VALORANT"]},
      times:["06m","06m","08m"],total:"20 MIN"
    },
    gold:{
      en:{title:"Precision and consistency",note:"Build controlled accuracy before adding speed. Exact scenarios depend on your available tools.",exercises:["Controlled flicks","Dynamic clicking","In-game transfer"]},
      fr:{title:"Précision et régularité",note:"Privilégie la précision contrôlée avant la vitesse. Les scénarios exacts dépendent des logiciels disponibles.",exercises:["Flicks contrôlés","Clicking dynamique","Transfert dans VALORANT"]},
      times:["08m","10m","12m"],total:"30 MIN"
    },
    immortal:{
      en:{title:"Advanced micro-corrections",note:"Focus on fine adjustments, timing and repeatability. Use your actual performance, not rank alone, to adapt difficulty.",exercises:["Fine aim corrections","Fast target reading","Controlled in-game duels"]},
      fr:{title:"Micro-corrections avancées",note:"Cible les ajustements fins, le timing et la régularité. Adapte la difficulté à tes résultats, pas uniquement au rang.",exercises:["Micro-corrections fines","Lecture rapide des cibles","Duels contrôlés en jeu"]},
      times:["10m","10m","15m"],total:"35 MIN"
    }
  };
  const buttons=[...document.querySelectorAll("[data-demo-rank]")];
  if(buttons.length){
    let selected=buttons.find(b=>b.getAttribute("aria-pressed")==="true")?.dataset.demoRank || "gold";
    function render(){
      const entry=routines[selected] || routines.gold;
      const lang=document.documentElement.lang==="fr"?"fr":"en";
      const title=document.querySelector("[data-routine-title]");
      const total=document.querySelector("[data-routine-total]");
      const note=document.querySelector("[data-routine-note]");
      if(title) title.textContent=entry[lang].title;
      if(total) total.textContent=entry.total;
      if(note) note.textContent=entry[lang].note;
      for(let i=0;i<3;i++){
        const t=document.querySelector('[data-exercise-title="'+i+'"]');
        const d=document.querySelector('[data-exercise-time="'+i+'"]');
        if(t)t.textContent=entry[lang].exercises[i];
        if(d)d.textContent=entry.times[i];
      }
      buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.demoRank===selected)));
    }
    buttons.forEach(b=>b.addEventListener("click",()=>{selected=b.dataset.demoRank;render()}));
    document.querySelectorAll("[data-switch-lang]").forEach(b=>b.addEventListener("click",render));
    render();
  }
  document.querySelectorAll(".site31-mobile-nav, .v5-mobile-nav, .ar5-nav-explore").forEach(menu=>{
    menu.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{menu.open=false}));
    document.addEventListener("keydown",e=>{
      if(e.key!=="Escape"||!menu.open)return;
      const restoreFocus=menu.contains(document.activeElement);
      menu.open=false;
      if(restoreFocus)menu.querySelector("summary")?.focus();
    });
    document.addEventListener("click",e=>{if(menu.open&&!menu.contains(e.target))menu.open=false});
  });
})();


/* Training Insights: accessible client-side demo tabs; entirely fictional
 * presentation data, no Riot auth, APIs, cookies or network requests. */
(function(){
  const list=document.querySelector('.ti-tabs[role="tablist"]');
  if(!list) return;
  const tabs=Array.from(list.querySelectorAll('[role="tab"]'));
  function activate(index, focus){
    const normalized=(index+tabs.length)%tabs.length;
    tabs.forEach((tab,i)=>{
      const active=i===normalized;
      tab.setAttribute('aria-selected',String(active));
      tab.tabIndex=active?0:-1;
      const panel=document.getElementById(tab.getAttribute('aria-controls'));
      if(panel) panel.hidden=!active;
    });
    if(focus) tabs[normalized].focus();
  }
  tabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>activate(index,false));
    tab.addEventListener('keydown',e=>{
      if(e.key==='ArrowRight'){e.preventDefault();activate(index+1,true);}
      else if(e.key==='ArrowLeft'){e.preventDefault();activate(index-1,true);}
      else if(e.key==='Home'){e.preventDefault();activate(0,true);}
      else if(e.key==='End'){e.preventDefault();activate(tabs.length-1,true);}
    });
  });
  const initial=tabs.findIndex(x=>x.getAttribute('aria-selected')==='true');
  activate(initial<0?0:initial,false);
})();

/* Shared progressive motion for audited statistic/progress fills. Values and layout remain page-owned. */
(()=>{
 if(window.__aimBarMotion)return;window.__aimBarMotion=true;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const horizontal=['.rd-track > span','.ar-progress-frequency-track > span','.progress-distribution-track > span','#v14-p-goalbar','#weekly-meter-bar','.ar5-meter > span','.r17-meter > span','[data-r17-meter]','[data-r17-week-meter]','[data-v15-week-meter]','.ti-progress-track > i','#ti-tour-progress-fill','[data-v16-tour-progress]'].join(',');
 const vertical='.ar10-flow__bars > i',selector=horizontal+','+vertical;
 const known=new WeakMap(),running=new Map();let observer;
 function stop(el){const a=running.get(el);if(a){a.cancel();running.delete(el)}}
 function play(el,frames,duration=850){
  if(reduce.matches||!el.isConnected||typeof el.animate!=='function')return;
  stop(el);const a=el.animate(frames,{duration,easing:'cubic-bezier(.22,1,.36,1)'});
  running.set(el,a);a.onfinish=a.oncancel=()=>{if(running.get(el)===a)running.delete(el)};
 }
 function visible(el){return !!(el.getClientRects().length&&el.getBoundingClientRect().width>0)}
 function reveal(el){
  const k=known.get(el);if(!k||k.shown||!visible(el))return;
  k.shown=true;observer?.unobserve(el);
  const vert=el.matches(vertical);
  play(el,[{transform:vert?'scaleY(0)':'scaleX(0)',transformOrigin:vert?'50% 100%':'0 50%'},{transform:vert?'scaleY(1)':'scaleX(1)',transformOrigin:vert?'50% 100%':'0 50%'}]);
 }
 if('IntersectionObserver'in window)observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)reveal(entry.target)},{threshold:0.01});
 function register(el){
  if(!el.matches?.(selector))return;
  let k=known.get(el);const width=el.style.width;
  if(!k){k={shown:false,width};known.set(el,k);if(observer)observer.observe(el);else reveal(el);return}
  if(width===k.width)return;
  const before=k.width;k.width=width;
  if(!k.shown){const r=el.getBoundingClientRect();if(!observer||r.bottom>=0&&r.top<=innerHeight&&r.right>=0&&r.left<=innerWidth)reveal(el);return}
  if(!visible(el)||reduce.matches||!(/^\d+(?:\.\d+)?%$/).test(before)||!(/^\d+(?:\.\d+)?%$/).test(width))return;
  play(el,[{width:before},{width}],650);
 }
 function scan(node){if(node.nodeType!==1)return;register(node);for(const el of node.querySelectorAll(selector))register(el)}
 function start(){
  scan(document.documentElement);
  new MutationObserver(records=>{
   for(const m of records){
    if(m.type==='childList'){
     for(const node of m.addedNodes)scan(node);
     for(const node of m.removedNodes){if(node.nodeType!==1)continue;for(const el of [node,...node.querySelectorAll(selector)])if(!el.isConnected){observer?.unobserve(el);stop(el);known.delete(el)}}
    }else if(m.target.matches(selector))register(m.target);
   }
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
  reduce.addEventListener?.('change',()=>{if(reduce.matches)for(const el of [...running.keys()])stop(el)});
  window.addEventListener('pagehide',()=>{for(const el of [...running.keys()])stop(el)});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
