import {t,escapeHTML as h} from './social-ui.mjs';

export function guidedRoutine(plan,call,signal,onChange) {
  const box=document.createElement('dialog');
  box.className='so-root so-timer';
  box.setAttribute('aria-label',plan.name);
  document.body.append(box);
  let index=0,repeat=0,tick,attempt,receipt,remaining,running=false;
  function close(){clearInterval(tick);box.remove();signal.removeEventListener('abort',close)}
  signal.addEventListener('abort',close,{once:true});
  box.addEventListener('close',close,{once:true});
  const current=()=>plan.steps[index];
  const clock=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  function screen(body){
    box.innerHTML=`<div class="so-stack"><div class="so-row"><small>${h(plan.name)}</small><button class="so-btn" data-end>${t('Fermer','Close')}</button></div>${body}<div role="alert"></div></div>`;
    box.querySelector('[data-end]').onclick=()=>box.close();
  }
  function show(){
    const step=current();
    if(!step){
      screen('<h2>'+t('Séance enregistrée','Workout logged')+'</h2><p>'+t('Tes résultats sont visibles dans Mes programmes.','Your results are in My programs.')+'</p>');
      onChange();return;
    }
    screen(`<h2>${h(step.exercise)}</h2><p>${h(step.software)} · ${index+1}/${plan.steps.length} · ${t('Répétition','Repetition')} ${repeat+1}/${step.repetitions}</p>
      <p>${h(plan.instructions)}</p>${step.targetScore==null?'':'<p>'+t('Cible','Target')+' '+h(step.targetScore)+'</p>'}
      <strong class="so-clock">${clock(step.seconds)}</strong>
      <button class="so-btn primary" data-run>${t('Démarrer','Start')}</button>`);
    const run=box.querySelector('[data-run]');
    run.onclick=async()=>{
      if(!attempt){
        run.disabled=true;
        const id=crypto.randomUUID();
        try {await call('coach.start',{id:plan.id,step:index},id);attempt=id}
        catch{box.querySelector('[role=alert]').textContent=t('Démarrage impossible. Vérifie la période et ta connexion.','Check your connection and assignment dates.');return}
        finally{run.disabled=false}
        remaining=step.seconds*1000;
      }
      if(running){running=false;clearInterval(tick);run.textContent=t('Reprendre','Resume');return}
      running=true;run.textContent=t('Pause','Pause');
      countdown(remaining,()=>{receipt=crypto.randomUUID();running=false;result()});
    };
  }
  function countdown(ms,end){
    const until=performance.now()+ms;
    tick=setInterval(()=>{
      remaining=Math.max(0,until-performance.now());
      box.querySelector('.so-clock').textContent=clock(Math.ceil(remaining/1000));
      if(!remaining){clearInterval(tick);end()}
    },160);
  }
  function result(){
    screen(`<h2>${h(current().exercise)}</h2><p>${t('Résultat déclaré. Laisse vide toute mesure inconnue.','Self-reported result. Leave unknown values blank.')}</p>
      <form class="so-stack"><label>Score<input type="number" step="any" min="0" max="1000000000000" name="score"></label>
      <label>${t('Précision','Accuracy')} %<input type="number" step="any" min="0" max="100" name="accuracy"></label>
      <button class="so-btn primary">${t('Enregistrer','Save')}</button></form>`);
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const f=e.currentTarget,button=f.querySelector('button');
      if(button.disabled)return;
      button.disabled=true;
      const val=k=>f.elements[k].value===''?null:f.elements[k].valueAsNumber;
      try{
        await call('coach.log',{id:plan.id,step:index,attempt,score:val('score'),accuracy:val('accuracy')},receipt);
        if(!box.isConnected)return;
        attempt=null;
        const rest=current().restSeconds;
        if(++repeat===current().repetitions){index++;repeat=0}
        if(!rest||!current())return show();
        screen(`<h2>${t('Repos','Rest')}</h2><strong class="so-clock">${clock(rest)}</strong>`);
        countdown(rest*1000,show);
      }catch(err){
        button.disabled=false;
        box.querySelector('[role=alert]').textContent=err.code==='invalid_attempt'?t('Séance expirée ou remplacée sur un autre appareil.','Attempt expired or replaced on another device.'):t('Enregistrement non confirmé. Réessaie.','Save not confirmed. Retry.');
      }
    };
  }
  show();box.showModal();
}
