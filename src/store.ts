import {computed,ref} from 'vue';
import type {PluginState,Reminder,ReminderMode,Settings} from './types.ts';
import {playCheckInSound} from './sfx.ts';
import {createLiveStore,hostDataApi} from './dataStore.ts';

const STORAGE_KEY='otools-live:state-v1',MINI_POS_KEY='otools-live:mini-position';
function dayStamp(date:Date):string {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function seedState():PluginState {
  const at=Date.now();
  const presets:[string,string,string,ReminderMode,number,string][]=[
    ['eyes','presetEyes','#C4785F','interval',20,'10:40'],['water','presetWater','#5C9A72','interval',30,'10:05'],
    ['move','presetMove','#7FB894','interval',45,'10:30'],['lunch','presetMeal','#A6C9AC','daily',1440,'12:00'],['focus','presetFocus','#7E90A8','interval',25,'10:02'],
  ];
  return {version:1,reminders:presets.map(([id,nameKey,color,mode,intervalMinutes,dailyTime])=>({id,nameKey,color,mode,intervalMinutes,dailyTime,
    createdAt:at,lastCheckInAt:at,todayCount:0,dayStamp:dayStamp(new Date(at)),history:[]})),
    settings:{theme:'system',opacity:0.85,miniEnabled:false,alertEnabled:true,leadMinutes:1,soundEnabled:true}};
}
const defaults=seedState();
// Browser storage is an import source only; a failed read is never an empty successful import.
const persistence=createLiveStore(hostDataApi(),async()=>{
  const state=window.localStorage.getItem(STORAGE_KEY),position=window.localStorage.getItem(MINI_POS_KEY);
  return {state:state===null?undefined:JSON.parse(state),position:position===null?undefined:JSON.parse(position)};
},defaults);
export const state=ref<PluginState>({...defaults,reminders:[]});
export const now=ref(Date.now());
export const storageReady=ref(false),storageLoading=ref(false),storageError=ref('');
let settingsRevision=0,positionRevision=0;
let tail:Promise<unknown>=Promise.resolve();
function report(error:unknown):void {
  const code=(error as {code?:string})?.code;
  storageError.value=code==='conflict'?'conflict':code==='unsupported'?'unsupported':'failed';
}
function action<T>(work:()=>Promise<T>,requireReady=true):Promise<T|undefined> {
  const task=tail.then(async()=>{
    if(requireReady&&(!storageReady.value||storageError.value))return undefined;
    try{return await work();}catch(error){report(error);return undefined;}
  });
  tail=task.then(()=>undefined,()=>undefined);return task;
}
function apply(loaded:Awaited<ReturnType<typeof persistence.read>>):void {
  state.value=loaded.state;settingsRevision=loaded.settingsRevision;positionRevision=loaded.positionRevision;rolloverDay();
}
export async function reloadStorage():Promise<boolean> {
  if(storageLoading.value)return false;storageLoading.value=true;
  try{return await action(async()=>{
    // Readiness is a first-load gate, not a recovery toggle: keep mounted drafts and their captured revisions.
    apply(await persistence.initialize());storageError.value='';storageReady.value=true;return true;
  },false)??false;}finally{storageLoading.value=false;}
}
export async function refreshStorage():Promise<void> {
  await action(async()=>{if(!storageLoading.value)apply(await persistence.read());});
}
function replace(reminder:Reminder):void {
  const index=state.value.reminders.findIndex(r=>r.id===reminder.id);
  if(index<0)state.value.reminders.push(reminder);else state.value.reminders.splice(index,1,reminder);
}
let timer:ReturnType<typeof setInterval>|null=null,refreshTimer:ReturnType<typeof setInterval>|null=null;
export function startClock():void {
  if(timer)return;timer=setInterval(()=>{now.value=Date.now();rolloverDay();},1000);
  refreshTimer=setInterval(()=>{void refreshStorage();},5000);
}
export function stopClock():void {
  if(timer)clearInterval(timer);if(refreshTimer)clearInterval(refreshTimer);timer=null;refreshTimer=null;
}
function rolloverDay():void {
  const today=dayStamp(new Date(now.value));
  for(const reminder of state.value.reminders)if(reminder.dayStamp!==today){reminder.dayStamp=today;reminder.todayCount=0;}
}

/** 下一次到期时间（毫秒时间戳）。 */
export function dueAt(item: Reminder, at = now.value): number {
  if (item.snoozedUntil && item.snoozedUntil > at) return item.snoozedUntil;
  if (item.mode === 'daily') {
    const day = new Date(at);
    const [hours, minutes] = item.dailyTime.split(':').map(Number);
    const target = new Date(day);
    target.setHours(hours || 0, minutes || 0, 0, 0);
    if (target.getTime() <= at) target.setDate(target.getDate() + 1);
    return target.getTime();
  }
  return item.lastCheckInAt + Math.max(1, item.intervalMinutes) * 60000;
}

export type ReminderStatus = 'normal' | 'soon' | 'overdue';

export function statusOf(item: Reminder, at = now.value): ReminderStatus {
  const due = dueAt(item, at);
  if (due <= at) return 'overdue';
  if (due - at <= Math.max(1, state.value.settings.leadMinutes) * 60000) return 'soon';
  return 'normal';
}

export function remainingMs(item: Reminder, at = now.value): number {
  return dueAt(item, at) - at;
}

export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const sortedReminders = computed(() =>
  state.value.reminders.slice().sort((a, b) => dueAt(a) - dueAt(b)),
);

export const todayStats = computed(() => {
  const today = dayStamp(new Date());
  const checkins = state.value.reminders.reduce(
    (sum, item) => sum + (item.dayStamp === today ? item.todayCount : 0),
    0,
  );
  const overdue = state.value.reminders.filter((item) => statusOf(item) === 'overdue').length;
  return { checkins, active: state.value.reminders.length - overdue, overdue };
});

export const weekCounts = computed(() => {
  const result: number[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const stamp = dayStamp(new Date(Date.now() - offset * 86400000));
    result.push(state.value.reminders.reduce((sum, item) => sum + item.history.filter((d) => d === stamp).length, 0));
  }
  return result;
});

export async function checkIn(id:string):Promise<boolean> {
  return await action(async()=>{
    const before=state.value.reminders.find(r=>r.id===id);if(!before)return false;
    const at=Date.now(),today=dayStamp(new Date(at));
    const next={...before,lastCheckInAt:at,todayCount:(before.dayStamp===today?before.todayCount:0)+1,dayStamp:today,history:[...before.history,today].slice(-400)};
    delete next.snoozedUntil;
    replace(await persistence.saveReminder(next,before.storageRevision!));
    if(state.value.settings.soundEnabled)playCheckInSound();return true;
  })??false;
}
export async function updateReminder(id:string,patch:{name:string;mode:ReminderMode;intervalMinutes:number;dailyTime:string;color:string},expectedRevision:number):Promise<boolean> {
  const input={...patch};
  return await action(async()=>{
    const before=state.value.reminders.find(r=>r.id===id);
    if(!before)throw Object.assign(new Error('Reminder was removed while editing'),{code:'conflict'});
    const next={...before,mode:input.mode,intervalMinutes:Math.min(1440,Math.max(1,Math.round(input.intervalMinutes))),dailyTime:input.dailyTime,color:input.color};
    if(input.name.trim()){next.customName=input.name.trim();next.nameKey='custom';}
    replace(await persistence.saveReminder(next,expectedRevision));return true;
  })??false;
}
export async function snooze(id:string,minutes=5):Promise<boolean> {
  return await action(async()=>{
    const before=state.value.reminders.find(r=>r.id===id);if(!before)return false;
    replace(await persistence.saveReminder({...before,snoozedUntil:Date.now()+minutes*60000},before.storageRevision!));return true;
  })??false;
}
export async function addReminder(input:{name:string;nameKey?:string;mode:ReminderMode;intervalMinutes:number;dailyTime:string;color:string}):Promise<Reminder|undefined> {
  const at=Date.now(),snapshot={...input};
  const reminder:Reminder={id:crypto.randomUUID(),nameKey:snapshot.nameKey??'custom',customName:snapshot.nameKey?undefined:snapshot.name,
    mode:snapshot.mode,intervalMinutes:Math.min(1440,Math.max(1,Math.round(snapshot.intervalMinutes))),dailyTime:snapshot.dailyTime,color:snapshot.color,
    createdAt:at,lastCheckInAt:at,todayCount:0,dayStamp:dayStamp(new Date(at)),history:[]};
  return action(async()=>{const saved=await persistence.saveReminder(reminder,0);replace(saved);return saved;});
}
/** Explicit undo recreates the exact tombstone, never another device's newer record. */
export async function removeReminder(id:string):Promise<(()=>Promise<void>)|undefined> {
  return action(async()=>{
    const before=state.value.reminders.find(r=>r.id===id);if(!before)return undefined;
    const removed=JSON.parse(JSON.stringify(before)) as Reminder;
    const tombstone=await persistence.removeReminder(id,before.storageRevision!);
    state.value.reminders=state.value.reminders.filter(r=>r.id!==id);
    const expires=Date.now()+5000;let active=true;
    return async()=>{
      if(!active||Date.now()>expires)return;
      await action(async()=>{if(!active||Date.now()>expires)return;replace(await persistence.restoreReminder(removed,tombstone.revision));active=false;});
    };
  });
}
export async function updateSettings(patch:Partial<Settings>):Promise<boolean> {
  const snapshot={...patch};return await action(async()=>{
    const next={...state.value.settings,...snapshot};const revision=await persistence.saveSettings(next,settingsRevision);
    state.value.settings=next;settingsRevision=revision;return true;
  })??false;
}
/** Explicit reopen reads authority; undefined means failure, null means no saved position. */
export async function loadMiniPosition():Promise<{x:number;y:number}|null|undefined> {
  return action(async()=>{
    const loaded=await persistence.readPosition();positionRevision=loaded.positionRevision;state.value.miniPosition=loaded.position;
    return loaded.position?{...loaded.position}:null;
  });
}
export async function saveMiniPosition(value:{x:number;y:number}):Promise<boolean> {
  const snapshot={...value};return await action(async()=>{
    const revision=await persistence.savePosition(snapshot,positionRevision);positionRevision=revision;state.value.miniPosition=snapshot;return true;
  })??false;
}
/** All windows compete for the same localOnly create-only due-event record. */
export async function pendingAlerts():Promise<Reminder[]> {
  return await action(async()=>{
    if(!state.value.settings.alertEnabled)return [];
    const claimed:Reminder[]=[];
    for(const reminder of state.value.reminders)if(statusOf(reminder)==='soon') {
      try{if(await persistence.claimAlert(reminder.id,dueAt(reminder),reminder.storageRevision!))claimed.push(reminder);}
      catch(error){report(error);break;}
    }
    return claimed;
  })??[];
}
export function displayName(item:Reminder,t:(key:string)=>string):string {
  return item.customName?.trim()||t(item.nameKey);
}
