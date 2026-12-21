import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboard, lineup, weeklyGoals } from '../social-team-dashboard.mjs';
import { invitationCode, roleKey } from '../social-team-kit.mjs';
import { candidateMatches, matchesCandidate } from '../social-team-recruitment.mjs';

const slots = ['duelist', 'controller', 'initiator', 'sentinel', 'flex', 'sub', 'coach', 'coach2', 'coach3'];
function roster(rights = []) {
  const members = slots.map((slot, index) => ({ id: String(index), name: 'Member ' + index, role: 'player' }));
  return {
    team: { size: members.length }, members, role: 'player', roles: { player: rights },
    lineup: Object.fromEntries(slots.map((slot, index) => [slot, members[index]]))
  };
}

test('A standalone lineup refresh reflects moves without rebuilding the calendar or charts', () => {
  const info = roster(['members','stats']);
  const me = info.members[0];
  assert.ok(dashboard(info,me).includes(lineup(info,me)));
  info.lineup.flex = info.lineup.sub;
  delete info.lineup.sub;
  const html = lineup(info,me);
  assert.match(html.split('data-std-slot="flex"')[1].split('</article>')[0], /<strong dir="auto">Member 5<\/strong>/);
  assert.match(html, /data-std-slot="sub" class="std-slot std-open"/);
  assert.equal((html.match(/data-std-pick/g)||[]).length,9);
  assert.doesNotMatch(html, /data-std-agenda|data-std-analysis|data-std-goals/);
});

test('Five starters, one SUB and three distinct coaches render without granting access through a slot', () => {
  const info = roster();
  const html = dashboard(info, info.lineup.coach3);
  assert.deepEqual([...html.matchAll(/data-std-slot="(\w+)"/g)].map(m => m[1]), slots);
  assert.deepEqual([...html.matchAll(/<strong dir="auto">([^<]+)<\/strong>/g)].map(m => m[1]), info.members.map(m => m.name));
  assert.match(html, /5\/5 titulaires/);
  assert.match(html, /SUB · Remplaçant/);
  for (const n of [1, 2, 3]) assert.ok(html.includes('Coach ' + n));
  assert.doesNotMatch(html, /data-std-pick|slot-invite|data-std-staff|data-std-analysis|data-team-do="coach"/);
  delete info.lineup.flex;
  assert.match(dashboard(info, info.members[0]), /4\/5 titulaires/);
});

test('Teams with no lineup support separate member editing, invitation and coaching rights', () => {
  const info = roster(['invite']);
  delete info.lineup;
  const invites = dashboard(info, info.members[0]);
  assert.match(invites, /0\/5 titulaires/);
  assert.equal(invites.match(/data-team-do="slot-invite"/g).length, slots.length);
  assert.doesNotMatch(invites, /data-std-pick|<dialog/);
  info.roles.player = ['members'];
  const editor = dashboard(info, info.members[0]);
  assert.equal(editor.match(/data-std-pick/g).length, slots.length);
  assert.doesNotMatch(editor, /slot-invite|data-team-do="coach"/);
  info.roles.player = ['stats', 'staff'];
  const coach = dashboard(info, info.members[0]);
  assert.match(coach, /data-std-staff/);
  assert.match(coach, /data-std-analysis/);
  assert.match(coach, /data-team-do="coach"/);
  assert.doesNotMatch(coach, /data-std-pick|slot-invite/);
});

test('Untrusted roster values stay text in cards, presence and member pickers', () => {
  const info = roster(['members']);
  Object.assign(info.lineup.sub, {
    name: '</option><script>bad()</script>', avatar: 'https://example.test/remote.png', presence: 'online'
  });
  info.team.settings = { color: '#000000" onclick="bad()' };
  const html = dashboard(info, info.members[0]);
  assert.match(html, /&lt;\/option&gt;&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|example\.test|onclick=/);
});

test('Only complete codes and official social invitation links are accepted', () => {
  const code = 'a1'.repeat(32);
  const link = 'https://aimroutine-tracker.github.io/social.html#join=' + code;
  assert.equal(invitationCode('  ' + code.toUpperCase() + '  '), code);
  assert.equal(invitationCode(link), code);
  for (const value of [code.slice(1), code + 'b', link.replace('https:', 'http:'),
    link.replace('.io/', '.io.example.test/'), link.replace('social.html', 'index.html'),
    link.replace('#join', '?join'), link.replace('https://', 'https://user@')]) {
    assert.equal(invitationCode(value), '');
  }
});

test('Suggestions count only declared matches, with one coaching category and a separate SUB', () => {
  const team = { settings: { positions: 'sub,coach', level: 'Diamant', region: 'EU', language: 'Français', availability: 'Samedi soir' } };
  const person = { name: 'Éloïse', position: 'sub', level: 'diamant', region: 'eu', language: 'FRANCAIS', availability: 'Samedi   soir' };
  assert.deepEqual(candidateMatches(team, person), ['position', 'level', 'region', 'language', 'availability']);
  assert.deepEqual(candidateMatches(team, {}), []);
  assert.deepEqual(candidateMatches({ settings: {} }, {}), []);
  assert.equal(matchesCandidate(person, { query: 'eloise', position: 'sub' }), true);
  for (const slot of ['coach', 'coach2', 'coach3']) {
    assert.equal(matchesCandidate(person, { position: roleKey(slot) }), false);
    assert.deepEqual(candidateMatches(team, { position: roleKey(slot) }), ['position']);
  }
});

test('Weekly goals exclude private histories and goals outside the Monday to Sunday window', () => {
  const goal = { id: 'g', kind: 'goal', name: 'Aim', starts: '2026-12-14', ends: '2026-12-20', progress: { status: 'achieved', percent: 100 } };
  const players = [
    { name: 'A', history: [], assignments: [goal, { ...goal, id: 'next', starts: '2026-12-21', ends: '2026-12-27' }] },
    { name: 'B', history: [], assignments: [{ ...goal, progress: { status: 'active', percent: 30 } }] },
    { name: 'C', history: null, assignments: [goal] }
  ];
  assert.deepEqual(weeklyGoals(players, '2026-12-20'), {
    from: '2026-12-14', to: '2026-12-20',
    goals: [{ name: 'Aim', ends: '2026-12-20', people: ['A', 'B'], completed: 1, total: 130 }]
  });
});
