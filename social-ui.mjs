export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
}
export function t(fr,en) {
  return globalThis.document?.documentElement.lang?.startsWith('en') ? en : fr;
}

export const roles = {
  owner: ['Propriétaire', 'Owner'], manager: ['Manager', 'Manager'],
  head_coach: ['Coach principal', 'Head coach'], assistant_coach: ['Coach assistant', 'Assistant coach'],
  analyst: ['Analyste', 'Analyst'], captain: ['Capitaine', 'Captain'],
  player: ['Titulaire', 'Player'], substitute: ['SUB · Remplaçant', 'SUB · Substitute'],
};
export const roleLabel = role => Object.hasOwn(roles,role)?t(...roles[role]):(role||"—");
