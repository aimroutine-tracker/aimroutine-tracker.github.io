import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEMO_MATCHES,matchMetrics,filterMatches,matchGroups,demoProfile} from '../riot-demo-core-v1.mjs';
test('match metrics are weighted by totals, not averages of ratios',()=>{
 const rows=DEMO_MATCHES.slice(0,2),m=matchMetrics(rows);
 assert.equal(m.count,2);assert.equal(m.kd,38/36);
 assert.equal(m.hs,28*100/88);assert.equal(m.acs,9690/45);assert.equal(m.adr,6218/45);
 assert.equal(m.winRate,50);assert.equal(matchMetrics([]).hs,null);assert.equal(matchMetrics([]).kd,null);
});
test('filters and separate sharing choices are deterministic',()=>{
 assert.equal(filterMatches(DEMO_MATCHES,{map:'Ascent'}).length,3);
 assert.equal(filterMatches(DEMO_MATCHES,{map:'Ascent',agent:'Jett'}).length,0);
 assert.equal(matchGroups(DEMO_MATCHES,'map',5).length,0);
 assert.equal(demoProfile('Demo#AIM',true,false),null);
 assert.equal(demoProfile('Demo#AIM',false,true),null);
 assert.equal(demoProfile(' demo#aim ',true,true).id,'Demo#AIM');
 assert.equal(demoProfile('someone#real',true,true),null);
});
test('Riot demo is packaged and does not request credentials or network data',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const js=read('riot-demo-v1.mjs');
 assert.doesNotMatch(js,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|WebSocket)\s*[.(]/);
 assert.match(read('riot-integration.html'),/id="rd-link" disabled/);
 assert.match(read('scripts/public-assets.txt'),/riot-demo-v1\.mjs/);
});
