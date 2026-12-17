/* Riot catalog snapshot: V26 Act 6, patch 13.11, checked 2026-12-16. Not a live API. */
export const RANKED_ROTATION=Object.freeze({patch:'13.11',verifiedAt:'2026-12-16',maps:Object.freeze(['Abyss','Bind','Corrode','Haven','Lotus','Summit','Sunset'])});
export const AGENTS=Object.freeze(['Astra','Breach','Brimstone','Chamber','Clove','Cypher','Deadlock','Fade','Gekko','Harbor','Hush','Iso','Jett','KAY/O','Killjoy','Miks','Neon','Omen','Phoenix','Raze','Reyna','Sage','Skye','Sova','Tejo','Veto','Viper','Vyse','Waylay','Yoru']);
export const WEAPONS=Object.freeze(['Bandit','Classic','Shorty','Frenzy','Ghost','Sheriff','Stinger','Spectre','Bucky','Judge','Bulldog','Guardian','Phantom','Vandal','Warden','Marshal','Operator','Outlaw','Ares','Odin','Tactical Knife']);
export const CATALOG=Object.freeze({map:RANKED_ROTATION.maps,agent:AGENTS,weapon:WEAPONS});
// Verified from the playable agent roster on the VALORANT Wiki.
export const AGENT_ROLES=Object.freeze({
 Astra:'Controller',Breach:'Initiator',Brimstone:'Controller',Chamber:'Sentinel',Clove:'Controller',Cypher:'Sentinel',
 Deadlock:'Sentinel',Fade:'Initiator',Gekko:'Initiator',Harbor:'Controller',Hush:'Duelist',Iso:'Duelist',
 Jett:'Duelist','KAY/O':'Initiator',Killjoy:'Sentinel',Miks:'Controller',Neon:'Duelist',Omen:'Controller',
 Phoenix:'Duelist',Raze:'Duelist',Reyna:'Duelist',Sage:'Sentinel',Skye:'Initiator',Sova:'Initiator',
 Tejo:'Initiator',Veto:'Sentinel',Viper:'Controller',Vyse:'Sentinel',Waylay:'Duelist',Yoru:'Duelist'
});
export const agentRole=name=>AGENTS.includes(name)?AGENT_ROLES[name]:null;
export function catalogArtwork(kind,name){
 if(kind==='map')return CATALOG.map.includes(name)?{file:'riot-map-'+name.toLowerCase()+'-banner-v2.webp',width:800,height:240}:null;
 if(kind==='weapon')return WEAPONS.includes(name)?{file:'riot-weapon-'+name.toLowerCase().replaceAll(' ','-')+'-v2.webp',width:384,height:144}:null;
 if(kind==='agent')return AGENTS.includes(name)?{file:'riot-agent-'+name.toLowerCase().replaceAll('/','')+'-portrait-v2.webp',width:256,height:256}:null;
 return null;
}
