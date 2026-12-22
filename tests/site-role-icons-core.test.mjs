import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {positionIcon,positions,lineupSlots} from '../social-team-kit.mjs';
import {editor} from '../social-team-editor.mjs';
import {dashboard} from '../social-team-dashboard.mjs';

const classes = ['duelist','controller','initiator','sentinel'];
test('The four VALORANT symbols are self-contained and keep their original vector bounds', () => {
  const paths = new Set();
  for (const role of classes) {
    const svg = positionIcon(role);
    assert.ok(svg.includes('data-valorant-role="'+role+'"'));
    assert.match(svg,/viewBox="0 0 32 32"/);
    assert.match(svg,/fill="currentColor"/);
    assert.doesNotMatch(svg,/href|<script|<image/);
    paths.add(svg.match(/<path[^>]+ d="([^"]+)"/)[1]);
  }
  assert.equal(paths.size,4);
  for (const role of lineupSlots.slice(4)) {
    assert.match(positionIcon(role), /<svg/);
    assert.doesNotMatch(positionIcon(role), /data-valorant-role/);
  }
  assert.equal(positionIcon('unknown'),'');
  assert.equal(positions.length,7);
});

test('Team setup and lineup use the same accessible labels and role artwork', () => {
  const info={team:{size:0},members:[],role:'player',roles:{player:[]},lineup:{}};
  const cards=dashboard(info,{id:'tester'});
  const form=editor();
  for(const key of classes){
    assert.ok(form.includes(positionIcon(key)));
    assert.ok(cards.includes(positionIcon(key)));
  }
});

test('Team tour is available in the four public views with local portraits',async () => {
  const read=file=>readFile(new URL('../'+file,import.meta.url));
  for (const page of ['index','presentation','product','social']) {
    const html=(await read(page+'.html')).toString();
    assert.equal(html.match(/id="equipes"/g)?.length,1);
    assert.match(html,/src="team-tour\.mjs/);
    assert.match(html,/href="team-tour\.css/);
    if(page!=='social')assert.match(html,/href="social\.html\?section=teams"/);
  }
  for(const agent of ['jett','omen','sova','sage']){
    const bytes=await read('riot-role-'+agent+'.webp');
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
  }
});
