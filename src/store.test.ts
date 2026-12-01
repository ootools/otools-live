import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {DataApi,DataRow} from './dataStore.ts';
const rows=new Map<string,DataRow>();let rejectSave=false,rejectRead=false;
let beforeRead:(()=>Promise<void>)|undefined;
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const error=(code:string)=>Object.assign(new Error(code),{code});
const api:DataApi={
 async get({type,id}){if(rejectRead)throw error('storageFailed');return copy(rows.get(`${type}/${id}`)??null);},
 async list({type}){if(beforeRead)await beforeRead();if(rejectRead)throw error('storageFailed');return {items:copy([...rows.values()].filter(r=>r.type===type)),next:null,after:'x'};},
 async put(input){if(rejectSave&&input.type==='live.reminder.v1')throw error('storageFailed');const key=`${input.type}/${input.id}`,old=rows.get(key);if((old?.revision??0)!==input.expectedRevision)throw error('conflict');if(old?.deleted&&!input.recreate)throw error('deleted');const next={...copy(input),revision:input.expectedRevision+1,deleted:false};rows.set(key,next);return copy(next);},
 async remove(input){const key=`${input.type}/${input.id}`,old=rows.get(key);if(!old||old.revision!==input.expectedRevision)throw error('conflict');const next={...old,revision:old.revision+1,deleted:true,data:null};rows.set(key,next);return copy(next);},
};
Object.assign(globalThis,{otools:{data:api},window:{localStorage:{getItem(){return null;},setItem(){throw new Error('browser writes forbidden');}},addEventListener(){}}});
Object.defineProperty(globalThis,'BroadcastChannel',{value:undefined,configurable:true});
const store=await import('./store.ts');
test('UI actions only show success after persisted records, conflicts preserve drafts and surface failure',async()=>{
 assert.equal(await store.reloadStorage(),true);assert.equal(store.storageReady.value,true);
 const before=copy(store.state.value.reminders[0]);
 assert.equal(before.todayCount,0);assert.equal(before.history.length,0);
 rejectSave=true;assert.equal(await store.checkIn(before.id),false);
 assert.deepEqual(store.state.value.reminders[0],before);assert.notEqual(store.storageError.value,'');
 rejectSave=false;await store.reloadStorage();assert.equal(await store.checkIn(before.id),true);
 const after=store.state.value.reminders.find(r=>r.id===before.id)!;assert.equal(after.todayCount,1);assert.equal(after.history.length,1);
 const staleRevision=after.storageRevision!;await store.snooze(before.id,5);
 assert.equal(await store.updateReminder(before.id,{name:'stale edit',mode:'interval',intervalMinutes:40,dailyTime:'10:00',color:'#123456'},staleRevision),false);
 assert.notEqual(store.state.value.reminders.find(r=>r.id===before.id)!.customName,'stale edit');
 await store.reloadStorage();const undo=await store.removeReminder(before.id);assert.equal(typeof undo,'function');assert.equal(store.state.value.reminders.some(r=>r.id===before.id),false);
 await undo!();assert.equal(store.state.value.reminders.some(r=>r.id===before.id),true);
 store.stopClock();
});

test('recovery retains the initialized view while a reload is pending or fails',async()=>{
 await store.reloadStorage();assert.equal(store.storageReady.value,true);
 let release!:()=>void;let started!:()=>void;
 const reading=new Promise<void>(resolve=>{started=resolve;});
 const blocked=new Promise<void>(resolve=>{release=resolve;});
 beforeRead=async()=>{started();await blocked;};
 const reload=store.reloadStorage();await reading;
 try {assert.equal(store.storageLoading.value,true);assert.equal(store.storageReady.value,true,'recovery must not unmount the open editor');}
 finally {release();beforeRead=undefined;await reload;}
 rejectRead=true;
 try {assert.equal(await store.reloadStorage(),false);assert.equal(store.storageReady.value,true);assert.notEqual(store.storageError.value,'');}
 finally {rejectRead=false;await store.reloadStorage();}
});
test('mini reopen reads the latest separate position instead of the main panel cache',async()=>{
 await store.reloadStorage();await store.saveMiniPosition({x:10,y:20});
 const position=rows.get('live.local.v1/mini-position')!;
 await api.put({type:position.type,id:position.id,expectedRevision:position.revision,data:{version:1,position:{x:400,y:500}}});
 assert.deepEqual(store.state.value.miniPosition,{x:10,y:20});
 assert.deepEqual(await store.loadMiniPosition(),{x:400,y:500});
 rejectRead=true;
 try {assert.equal(await store.loadMiniPosition(),undefined,'a failed authority read must not reopen at cached/default coordinates');}
 finally {rejectRead=false;await store.reloadStorage();}
});
test('an editor whose reminder was removed by a refresh gets explicit conflict feedback',async()=>{
 await store.reloadStorage();const reminder=await store.addReminder({name:'delete me',mode:'interval',intervalMinutes:20,dailyTime:'10:00',color:'#123456'});
 assert.ok(reminder);await api.remove({type:'live.reminder.v1',id:reminder.id,expectedRevision:reminder.storageRevision!});await store.refreshStorage();
 assert.equal(await store.updateReminder(reminder.id,{name:'unsaved draft',mode:'interval',intervalMinutes:40,dailyTime:'11:00',color:'#123456'},reminder.storageRevision!),false);
 assert.equal(store.storageError.value,'conflict');
 await store.reloadStorage();
});

test('real App and editor retain the unsaved draft and opening revision through conflict recovery',async()=>{
 const {component,mount}=await import('./testing/renderSfc.ts');
 const vue=await import('vue'),types=await import('./types.ts');
 Object.assign(window,{location:{search:''}});Object.assign(globalThis,{document:{activeElement:null}});
 await store.reloadStorage();const reminder=await store.addReminder({name:'original',mode:'interval',intervalMinutes:20,dailyTime:'10:00',color:'#123456'});assert.ok(reminder);
 let closes=0;
 const Drawer=component(new URL('./components/NewReminderDrawer.vue',import.meta.url),{
  './Icon.vue':{default:{render:()=>null}},'../i18n':{useI18n:()=>({t:(key:string)=>key})},'../store':store,'../types':types,
 });
 const Main={setup:()=>()=>vue.h(Drawer,{editId:reminder.id,onClose:()=>{closes++;}})};
 const App=component(new URL('./App.vue',import.meta.url),{
  './components/MainPanel.vue':{default:Main},'./components/MiniWindow.vue':{default:{render:()=>null}},'./components/AlertWindow.vue':{default:{render:()=>null}},
  './i18n':{useI18n:()=>({t:(key:string)=>key})},'./store':store,'./theme':{setLocalTheme(){}},'./windows':{closeCurrentWindow(){}},
 });
 const view=mount(App);
 try {
  const field=view.find(node=>node.tag==='input'&&node.props.type==='text')!;assert.ok(field);
  field.value='my unsaved draft';field.listeners.input({target:field});await vue.nextTick();
  await store.snooze(reminder.id,5);
  await view.find(node=>node.props.class==='drawer-primary')!.props.onClick();await vue.nextTick();
  assert.equal(store.storageError.value,'conflict');assert.equal(closes,0);
  let release!:()=>void,started!:()=>void;
  const reading=new Promise<void>(resolve=>{started=resolve;}),blocked=new Promise<void>(resolve=>{release=resolve;});
  beforeRead=async()=>{started();await blocked;};const reload=store.reloadStorage();await reading;await vue.nextTick();
  try {assert.ok(view.find(node=>node.tag==='input'&&node.props.type==='text')===field,'the actual input node must survive recovery');}
  finally {release();beforeRead=undefined;await reload;await vue.nextTick();}
  assert.equal(view.find(node=>node.tag==='input'&&node.props.type==='text')!.value,'my unsaved draft');
  await view.find(node=>node.props.class==='drawer-primary')!.props.onClick();await vue.nextTick();
  assert.equal(store.storageError.value,'conflict','recovery must not grant the old draft a newer revision');assert.equal(closes,0);
  await store.reloadStorage();await api.remove({type:'live.reminder.v1',id:reminder.id,expectedRevision:store.state.value.reminders.find(r=>r.id===reminder.id)!.storageRevision!});await store.refreshStorage();await vue.nextTick();
  assert.equal(view.find(node=>node.props.class==='drawer-primary')!.text,'saveEdit','remote deletion must not turn the draft into a new-reminder form');
  assert.equal(view.find(node=>node.tag==='input'&&node.props.type==='text')!.value,'my unsaved draft');
 } finally {view.unmount();beforeRead=undefined;await store.reloadStorage();}
});

test('both real mini toggles reopen at the authoritative position and do not open on read failure',async()=>{
 const {component,mount}=await import('./testing/renderSfc.ts');
 const windows={broadcastCloseMini(){},openAlertWindow:async()=>true,openMiniWindow:async(position:unknown)=>{opened.push(position);return true;}};
 const opened:unknown[]=[];
 Object.assign(window,{removeEventListener(){}});
 for(const file of ['MainPanel','PreferencesDrawer']) {
  await store.reloadStorage();await store.updateSettings({miniEnabled:false});await store.saveMiniPosition({x:1,y:2});
  const old=rows.get('live.local.v1/mini-position')!;await api.put({type:old.type,id:old.id,expectedRevision:old.revision,data:{version:1,position:{x:700,y:800}}});
  const View=component(new URL(`./components/${file}.vue`,import.meta.url),{
   './Icon.vue':{default:{render:()=>null}},'./NewReminderDrawer.vue':{default:{render:()=>null}},'./PreferencesDrawer.vue':{default:{render:()=>null}},
   '../i18n':{useI18n:()=>({t:(key:string)=>key})},'../store':store,'../windows':windows,
  });
  const view=mount(View);
  try {
   const toggle=view.find(node=>file==='MainPanel'?node.props.class==='mini-toggle':node.tag==='button'&&String(node.props.class).startsWith('switch'))!;assert.ok(toggle);
   await toggle.props.onClick();assert.deepEqual(opened.at(-1),{x:700,y:800},file);
   await store.updateSettings({miniEnabled:false});const count=opened.length;rejectRead=true;
   try {await toggle.props.onClick();assert.equal(opened.length,count,'do not open using a failed read');}
   finally {rejectRead=false;await store.reloadStorage();}
  } finally {view.unmount();}
 }
});
