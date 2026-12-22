import {positions, positionIcon, positionName} from './social-team-kit.mjs';
import {t} from './social-ui.mjs';

const examples={
  duelist:['Jett','Ouvre le passage et prends le premier duel. Avec Jett, travaille la précision du premier tir après un déplacement.','Enter first and take the opening duel. With Jett, practice landing the first shot after moving.'],
  controller:['Omen','Coupe les lignes de vue pour isoler les duels. Avec Omen, place ton viseur là où un adversaire peut sortir de la fumée.','Block sightlines to isolate duels. With Omen, hold your crosshair where an opponent could exit the smoke.'],
  initiator:['Sova','Repère les adversaires avant l’entrée de tes alliés. Avec Sova, annonce les positions révélées et prépare ton tir de soutien.','Scout ahead before your teammates move in. With Sova, call out revealed positions and get ready to trade.'],
  sentinel:['Sage','Tiens une zone et ralentis les attaques. Avec Sage, entraîne-toi à changer de cible quand plusieurs adversaires avancent.','Hold a site and slow down a push. With Sage, practice switching targets when several opponents advance.'],
  flex:[null,'Complète le cinq selon la carte et la stratégie. Tu peux jouer initiateur sur une carte et contrôleur sur la suivante.','Round out the starting five. You might play initiator on one map and controller on the next, depending on your strategy.'],
  sub:[null,'Un titulaire est absent ? Choisis son poste dans Composition, puis sélectionne le remplaçant. Les deux joueurs restent dans l’équipe.','Missing a starter? Pick their position in Lineup and select the substitute. Both players stay on the team.'],
  coach:[null,'Choisis jusqu’à trois coachs. Dans Effectif, attribue leurs rôles pour partager les séances, les objectifs et le suivi des progrès.','Choose up to three coaches. Assign their roles in Roster to share training sessions, goals and progress.']
};

const root=document.querySelector('#equipes');
if(root){
  const choices=root.querySelector('.tt-choices');
  const detail=root.querySelector('[data-role-detail]');
  let selected='duelist';
  const label=key=>key==='coach'?t('Coachs','Coaches'):positionName(key);
  function card(key){
    const [agent]=examples[key];
    return `<button type="button" class="${agent?'tt-poster':'tt-extra'}" data-role-choice="${key}" aria-controls="team-role-info" aria-pressed="${selected===key}">
      ${agent?`<img alt="" width="416" height="555" loading="lazy" decoding="async" src="riot-role-${agent.toLowerCase()}.webp">`:''}
      <span class="tt-symbol">${positionIcon(key)}</span>
      <span class="tt-caption">${agent?`<small>${agent}</small>`:''}${label(key)}</span>
    </button>`;
  }
  function select(key){
    selected=key;
    for(const button of choices.querySelectorAll('button')){
      button.setAttribute('aria-pressed',String(button.dataset.roleChoice===key));
    }
    const [agent,fr,en]=examples[key];
    const title=agent?label(key)+' · '+agent:
      key==='sub'?t('SUB · Remplaçant','SUB · Substitute'):
      key==='coach'?t('Coachs · 3 places','Coaches · 3 slots'):t('Flex · 5ᵉ titulaire','Flex · 5th starter');
    detail.innerHTML=`<h3>${positionIcon(key)}${title}</h3><p>${t(fr,en)}</p>`;
  }
  function render(){
    choices.innerHTML=positions.map(card).join('');
    select(selected);
  }
  choices.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(button)select(button.dataset.roleChoice);
  });
  choices.addEventListener('keydown',event=>{
    const buttons=Array.from(choices.querySelectorAll('button'));
    const i=buttons.indexOf(event.target);
    if(i===-1)return;
    const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buttons.length-1}[event.key];
    if(next===undefined)return;
    event.preventDefault();
    const button=buttons[(next+buttons.length)%buttons.length];
    button.focus();
    select(button.dataset.roleChoice);
  });
  render();
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}
