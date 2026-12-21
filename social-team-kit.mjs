import {t} from './social-ui.mjs';

export const positions=Object.freeze(['duelist','controller','initiator','sentinel','flex','sub','coach']);
export const lineupSlots=Object.freeze([...positions,'coach2','coach3']);
const badges={
  duelist:['Duelliste','Duelist','M13 2 4 14h7l-1 8 10-13h-8l1-7Z'],
  controller:['Contrôleur','Controller','M3 16a5 5 0 0 1 3-9 7 7 0 0 1 13 3 4 4 0 0 1 1 7M7 14h10M5 18h10M9 22h7'],
  initiator:['Initiateur','Initiator','m3 7 9 6 9-6M3 12l9 6 9-6M12 3v5'],
  sentinel:['Sentinelle','Sentinel','M12 2 4 5v6q0 7 8 11 8-4 8-11V5L12 2ZM8 11l3 3 5-6'],
  flex:['Flex','Flex','M3 5h3c6 0 6 14 12 14h3m-4-4 4 4-4 4M3 19h3q2 0 4-4m4-6q2-4 4-4h3m-4-4 4 4-4 4'],
  sub:['SUB','SUB','M3 8h17l-5-5M21 16H4l5 5'],
  coach:['Coach','Coach','M3 14v-3a9 9 0 1 1 18 0v5q0 5-6 5H12M3 11h4v7H5a2 2 0 0 1-2-2ZM21 11h-4v7h2M10 20h3']
};
export const roleKey=key=>['coach2','coach3'].includes(key)?'coach':key;
export function positionName(key){
  if(!lineupSlots.includes(key))return '';
  const [fr,en]=badges[roleKey(key)];
  return t(fr,en)+(key===roleKey(key)?'':' '+key.slice(-1));
}
export function positionIcon(key){
  if(!lineupSlots.includes(key))return '';
  return '<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+badges[roleKey(key)][2]+'"/></svg>';
}
export const teamColor=hex=>typeof hex==='string'&&/^#[a-f0-9]{6}$/i.test(hex)?hex:'#ff596a';
export const openPositions=team=>String(team?.settings?.positions||'').split(',').filter(k=>positions.includes(k));

export function invitationCode(input){
  const value=String(input??'').trim();
  if(/^[a-f0-9]{64}$/i.test(value))return value.toLowerCase();
  try{
    const url=new URL(value);
    if(url.origin!=='https://aimroutine-tracker.github.io'||url.pathname!=='/social.html'||url.username||url.password)return '';
    const code=new URLSearchParams(url.hash.substring(1)).get('join')||'';
    return /^[a-f0-9]{64}$/.test(code)?code:'';
  }catch{return ''}
}
