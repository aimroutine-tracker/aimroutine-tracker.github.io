import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWindowsProgressPage,normalizeWindowsProgressDevices} from '../progress-windows-v1.mjs';

const uid='a5c2d5f5-91be-4c57-9d3c-b2a3e45dc6c8';
const row={id:'attempt-1',date:'2026-12-16',software:'Aim Lab',exercise:'Microshot',
 durationSeconds:60,accuracy:0,score:null,notes:'Private notes',mood:3,headshot:42};

test('Windows progress preserves zero, null and duration and projects only needed fields',()=>{
 const page=normalizeWindowsProgressPage({results:[row],nextOffset:null});
 assert.deepEqual(page,{results:[{date:'2026-12-16',software:'Aim Lab',exercise:'Microshot',
 durationSeconds:60,accuracy:0,score:null}],nextOffset:null});
});
test('Windows pagination rejects invalid offsets, duplicate results and malformed measurements',()=>{
 for(const bad of [{...row,accuracy:101},{...row,score:-1},{...row,score:'100'},
  {...row,durationSeconds:0},{...row,date:'bad'},{...row,exercise:''}]){
  assert.throws(()=>normalizeWindowsProgressPage({results:[bad],nextOffset:null}),/invalid_windows_result/);
 }
 assert.throws(()=>normalizeWindowsProgressPage({results:[row,row],nextOffset:null}),/invalid_windows_result/);
 assert.throws(()=>normalizeWindowsProgressPage({results:[row],nextOffset:0}),/invalid_windows_page/);
 assert.throws(()=>normalizeWindowsProgressPage({results:[row],nextOffset:51}),/invalid_windows_page/);
 const full=Array.from({length:50},(_,i)=>({...row,id:'attempt-'+i}));
 assert.equal(normalizeWindowsProgressPage({results:full,nextOffset:100},50).nextOffset,100);
 assert.throws(()=>normalizeWindowsProgressPage({results:[...full,row],nextOffset:null}),/invalid_windows_page/);
});
test('device summaries preserve per-device totals and reject duplicate or invalid identities',()=>{
 assert.deepEqual(normalizeWindowsProgressDevices({devices:[{id:uid,resultCount:51,createdAt:'2026-12-16',digest:'never copied'}]}),
  [{id:uid,resultCount:51,createdAt:'2026-12-16'}]);
 assert.throws(()=>normalizeWindowsProgressDevices({devices:[{id:uid,resultCount:-1}]}),/invalid_windows_device/);
 assert.throws(()=>normalizeWindowsProgressDevices({devices:[{id:uid,resultCount:1},{id:uid,resultCount:2}]}),/invalid_windows_device/);
 assert.throws(()=>normalizeWindowsProgressDevices({devices:[{id:'bogus',resultCount:1}]}),/invalid_windows_device/);
});
