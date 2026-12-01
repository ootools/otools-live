import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLiveStore,type DataApi,type DataRow} from './dataStore.ts';
import type {PluginState,Reminder} from './types.ts';
const R='live.reminder.v1',L='live.local.v1';
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const fail=(code:string)=>Object.assign(new Error(code),{code});
const reminder=(id='water'):Reminder=>({id,nameKey:'presetWater',mode:'interval',intervalMinutes:30,dailyTime:'10:00',color:'#123456',createdAt:1,lastCheckInAt:1,todayCount:0,dayStamp:'2026-12-01',history:[]});
const defaults=():PluginState=>({version:1,reminders:[reminder()],settings:{theme:'system',opacity:0.85,miniEnabled:false,alertEnabled:true,leadMinutes:1,soundEnabled:true}});
function memory(){
 const rows=new Map<string,DataRow>();const writes:unknown[]=[];let failing='';let resync=false;
 const api:DataApi={
  async get({type,id}){return copy(rows.get(`${type}/${id}`)??null);},
  async put(input){const key=`${input.type}/${input.id}`,old=rows.get(key);writes.push(copy(input));if(input.id===failing){failing='';throw fail('storageFailed');}
   if((old?.revision??0)!==input.expectedRevision)throw fail('conflict');if(old?.deleted&&!input.recreate)throw fail('deleted');
   const row={...copy(input),revision:input.expectedRevision+1,deleted:false};rows.set(key,row);return copy(row);},
  async remove(input){const key=`${input.type}/${input.id}`,old=rows.get(key);if(!old||old.revision!==input.expectedRevision)throw fail('conflict');const next={...old,revision:old.revision+1,deleted:true,data:null};rows.set(key,next);return copy(next);},
  async list({type,cursor}){if(resync&&cursor){resync=false;throw fail('resyncRequired');}const all=[...rows.values()].filter(r=>r.type===type).sort((a,b)=>a.id.localeCompare(b.id));const start=Number(cursor??0);return {items:copy(all.slice(start,start+2)),next:start+2<all.length?String(start+2):null,after:'snapshot'};},
 };
 return {api,rows,writes,fail(id:string){failing=id;},resync(){resync=true;}};
}
test('reminder business records sync independently; device settings and position remain separate',async()=>{
 const m=memory(),store=createLiveStore(m.api,undefined,defaults());const loaded=await store.initialize();
 assert.equal(loaded.state.reminders.length,1);assert.equal(loaded.state.reminders[0].storageRevision,1);
 assert.deepEqual([...m.rows.values()].filter(r=>r.type===R).map(r=>r.id),['water']);
 const publicText=JSON.stringify(m.rows.get(`${R}/water`)!.data);assert.doesNotMatch(publicText,/miniEnabled|miniPosition|opacity|storageRevision/);
 await store.savePosition({x:120,y:80},loaded.positionRevision);
 await store.saveSettings({...loaded.state.settings,miniEnabled:true},loaded.settingsRevision);
 assert.deepEqual((await store.read()).state.miniPosition,{x:120,y:80});
});
test('legacy import is fully validated, create-only, retryable and tombstone/source preserving',async()=>{
 const m=memory(),source={state:{...defaults(),reminders:[reminder('a'),reminder('b'),reminder('c')]},position:{x:3,y:4}};
 m.rows.set(`${R}/b`,{type:R,id:'b',revision:4,deleted:true,data:null});m.fail('c');const store=createLiveStore(m.api,async()=>copy(source),defaults());
 await assert.rejects(store.initialize());assert.equal(m.rows.has(`${L}/legacy-v1`),false);const first=copy(m.rows.get(`${R}/a`));
 const loaded=await store.initialize();assert.deepEqual(m.rows.get(`${R}/a`),first);assert.equal(m.rows.get(`${R}/b`)!.deleted,true);
 assert.deepEqual(loaded.state.reminders.map(r=>r.id),['a','c']);assert.deepEqual(loaded.state.miniPosition,source.position);assert.equal(source.state.reminders.length,3);
});
test('invalid late legacy entries or position fail before any write',async()=>{
 for(const bad of [{state:{...defaults(),reminders:[reminder('good'),{...reminder('bad'),history:'not-array'}]}},{state:{...defaults(),reminders:[reminder('good'),reminder('bad\nname')]}},{state:defaults(),position:{x:'wrong',y:1}}]){
  const m=memory();await assert.rejects(createLiveStore(m.api,async()=>bad,defaults()).initialize(),(e:any)=>e.code==='invalidRequest');assert.equal(m.writes.length,0);
 }
});
test('stale editors cannot borrow a new revision; save inputs are immutable snapshots',async()=>{
 const m=memory(),store=createLiveStore(m.api,undefined,defaults());const loaded=await store.initialize();const editor=loaded.state.reminders[0];
 await store.saveReminder({...editor,customName:'remote'},editor.storageRevision!);await store.read();
 await assert.rejects(store.saveReminder({...editor,customName:'stale'},editor.storageRevision!),(e:any)=>e.code==='conflict');
 const draft=reminder('new');const pending=store.saveReminder(draft,0);draft.customName='mutated';const saved=await pending;assert.equal(saved.customName,undefined);
});
test('undo is explicit tombstone CAS recreation and cannot overwrite a concurrent restore',async()=>{
 const m=memory(),store=createLiveStore(m.api,undefined,defaults());const loaded=await store.initialize();const r=loaded.state.reminders[0];
 const tombstone=await store.removeReminder(r.id,r.storageRevision!);assert.equal(tombstone.deleted,true);
 const restored=await store.restoreReminder(r,tombstone.revision);assert.equal(restored.storageRevision,tombstone.revision+1);
 await assert.rejects(store.restoreReminder(r,tombstone.revision),(e:any)=>e.code==='conflict');
});
test('cross-window due-alert claims are atomic, durable and device-local',async()=>{
 const m=memory(),a=createLiveStore(m.api,undefined,defaults()),b=createLiveStore(m.api,undefined,defaults());await a.initialize();await b.initialize();
 const claims=await Promise.all([a.claimAlert('water',1234,1),b.claimAlert('water',1234,1)]);assert.equal(claims.filter(Boolean).length,1);
 assert.equal(await createLiveStore(m.api,undefined,defaults()).claimAlert('water',1234,1),false);
 assert.equal(await a.claimAlert('water',1235,1),true);
 assert.equal([...m.rows.values()].filter(r=>r.id.startsWith('fired-')).every(r=>r.type===L),true);
});
test('paging resync rebuilds the full snapshot instead of mixing pages',async()=>{
 const m=memory(),store=createLiveStore(m.api,undefined,defaults());await store.initialize();for(let i=0;i<6;i++)await store.saveReminder(reminder(`r-${i}`),0);
 m.resync();assert.equal((await store.read()).state.reminders.length,7);
});
test('unsupported hosts and failed legacy reads never fall back to browser writes',async()=>{
 await assert.rejects(createLiveStore(undefined,undefined,defaults()).initialize(),(e:any)=>e.code==='unsupported');
 const m=memory();await assert.rejects(createLiveStore(m.api,async()=>{throw fail('unavailable');},defaults()).initialize(),(e:any)=>e.code==='unavailable');assert.equal(m.writes.length,0);
});

test('stale due events cannot claim after an authoritative check-in, snooze or deletion',async()=>{
 for(const mutation of ['check-in','snooze','delete']) {
  const m=memory(),a=createLiveStore(m.api,undefined,defaults()),b=createLiveStore(m.api,undefined,defaults());
  const old=(await a.initialize()).state.reminders[0];
  if(mutation==='delete')await b.removeReminder(old.id,old.storageRevision!);
  else await b.saveReminder({...old,...(mutation==='snooze'?{snoozedUntil:9000000}:{lastCheckInAt:8000000})},old.storageRevision!);
  assert.equal(await a.claimAlert(old.id,1800001,old.storageRevision!),false,mutation);
  assert.equal([...m.rows.values()].some(row=>row.id.startsWith('fired-')),false,'already-observable stale events must not consume a claim');
 }
});
test('a reminder changed during claim creation is rechecked before opening an alert',async()=>{
 const m=memory(),a=createLiveStore(m.api,undefined,defaults()),b=createLiveStore(m.api,undefined,defaults());
 const old=(await a.initialize()).state.reminders[0],put=m.api.put;
 m.api.put=async input=>{
  if(input.id.startsWith('fired-')) {m.api.put=put;await b.saveReminder({...old,snoozedUntil:9000000},old.storageRevision!);}
  return put(input);
 };
 assert.equal(await a.claimAlert(old.id,1800001,old.storageRevision!),false);
 const latest=(await b.read()).state.reminders[0];
 assert.equal(await b.claimAlert(old.id,9000000,latest.storageRevision!),true,'the new due event remains independently claimable');
});
