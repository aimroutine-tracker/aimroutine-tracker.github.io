/* Riot catalog snapshot: V26 Act 6, patch 13.11, checked 2026-12-16. Not a live API. */
export const RANKED_ROTATION=Object.freeze({patch:'13.11',verifiedAt:'2026-12-16',maps:Object.freeze(['Abyss','Bind','Corrode','Haven','Lotus','Summit','Sunset'])});
export const AGENTS=Object.freeze(['Astra','Breach','Brimstone','Chamber','Clove','Cypher','Deadlock','Fade','Gekko','Harbor','Hush','Iso','Jett','KAY/O','Killjoy','Miks','Neon','Omen','Phoenix','Raze','Reyna','Sage','Skye','Sova','Tejo','Veto','Viper','Vyse','Waylay','Yoru']);
export const WEAPONS=Object.freeze(['Bandit','Classic','Shorty','Frenzy','Ghost','Sheriff','Stinger','Spectre','Bucky','Judge','Bulldog','Guardian','Phantom','Vandal','Warden','Marshal','Operator','Outlaw','Ares','Odin','Tactical Knife']);
export const CATALOG=Object.freeze({map:RANKED_ROTATION.maps,agent:AGENTS,weapon:WEAPONS});
const atlas={agent:{file:'riot-catalog-agents-v1.webp',cols:6,rows:5},weapon:{file:'riot-catalog-arsenal-v1.webp',cols:5,rows:5}};
export function catalogArtwork(kind,name){
 if(kind==='map')return CATALOG.map.includes(name)?{file:'riot-map-'+name.toLowerCase()+'-banner-v2.webp',width:800,height:240}:null;
 const a=atlas[kind],index=CATALOG[kind]?.indexOf(name)??-1;
 if(!a||index<0)return null;
 if(kind==='weapon'&&name==='Warden')return {file:'riot-catalog-warden-v1.webp',size:'100% 100%',position:'50% 50%'};
 return {file:a.file,size:(a.cols*100)+'% '+(a.rows*100)+'%',position:(index%a.cols/(a.cols-1)*100)+'% '+(Math.floor(index/a.cols)/(a.rows-1)*100)+'%'};
}
