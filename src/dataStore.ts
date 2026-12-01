import type {PluginState,Reminder,Settings} from './types.ts';
export interface DataRow {type:string;id:string;revision:number;deleted:boolean;data:unknown}
export interface DataApi {
  get(r:{type:string;id:string}):Promise<DataRow|null>;
  list(r:{type:string;cursor?:string;limit?:number}):Promise<{items:DataRow[];next:string|null;after:string}>;
  put(r:{type:string;id:string;expectedRevision:number;data:unknown;recreate?:boolean}):Promise<DataRow>;
  remove(r:{type:string;id:string;expectedRevision:number}):Promise<DataRow>;
}
export const REMINDER_TYPE='live.reminder.v1',LOCAL_TYPE='live.local.v1';
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
const object=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const failure=(code:string)=>Object.assign(new Error(code),{code});
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const idValid=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&new TextEncoder().encode(id).length<=256&&!/[\u0000-\u001f\u007f-\u009f]/.test(id);
function validateReminder(value:unknown):Reminder {
  if(!object(value)||!idValid(value.id)||typeof value.nameKey!=='string'||!['interval','daily'].includes(String(value.mode))
    ||!finite(value.intervalMinutes)||value.intervalMinutes<1||value.intervalMinutes>1440||typeof value.dailyTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.dailyTime)
    ||typeof value.color!=='string'||!finite(value.createdAt)||!finite(value.lastCheckInAt)||!finite(value.todayCount)||!Number.isInteger(value.todayCount)
    ||typeof value.dayStamp!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.dayStamp)||!Array.isArray(value.history)||value.history.length>400
    ||!value.history.every(v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v))||(value.customName!==undefined&&typeof value.customName!=='string')
    ||(value.snoozedUntil!==undefined&&!finite(value.snoozedUntil)))throw failure('invalidRequest');
  return copy({id:value.id,nameKey:value.nameKey,customName:value.customName,mode:value.mode,intervalMinutes:value.intervalMinutes,dailyTime:value.dailyTime,color:value.color,
    createdAt:value.createdAt,lastCheckInAt:value.lastCheckInAt,snoozedUntil:value.snoozedUntil,todayCount:value.todayCount,dayStamp:value.dayStamp,history:value.history}) as Reminder;
}
function position(value:unknown):{x:number;y:number}|undefined {
  if(value===undefined)return undefined;
  if(!object(value)||typeof value.x!=='number'||!Number.isFinite(value.x)||typeof value.y!=='number'||!Number.isFinite(value.y))throw failure('invalidRequest');
  return {x:value.x,y:value.y};
}
function settings(value:unknown,defaults:Settings):Settings {
  if(!object(value))throw failure('invalidRequest');
  const result={...defaults};
  for(const key of Object.keys(defaults) as (keyof Settings)[]) {
    const v=value[key];if(v===undefined)continue;
    if(typeof v!==typeof defaults[key])throw failure('invalidRequest');
    (result as unknown as Record<string,unknown>)[key]=v;
  }
  if(!['system','light','dark'].includes(result.theme)||!finite(result.opacity)||result.opacity<0.1||result.opacity>1||!finite(result.leadMinutes))throw failure('invalidRequest');
  return result;
}
function hydrate(row:DataRow):Reminder {
  if(row.deleted)throw failure('deleted');if(!object(row.data)||row.data.version!==1)throw failure('invalidRequest');
  const reminder=validateReminder(row.data.reminder);if(reminder.id!==row.id)throw failure('invalidRequest');
  return {...reminder,storageRevision:row.revision};
}
export function hostDataApi():DataApi|undefined {
  const data=(globalThis as unknown as {otools?:{data?:DataApi}}).otools?.data;
  return data&&['get','put','list','remove'].every(key=>typeof (data as unknown as Record<string,unknown>)[key]==='function')?data:undefined;
}
export function createLiveStore(data:DataApi|undefined,legacy:(()=>Promise<unknown>)|undefined,defaults:PluginState) {
  const api=()=>{if(!data)throw failure('unsupported');return data;};
  async function create(type:string,id:string,value:unknown) {
    if(await api().get({type,id}))return;
    try{await api().put({type,id,expectedRevision:0,data:value});}
    catch(error){if((error as {code?:string}).code!=='conflict'||!await api().get({type,id}))throw error;}
  }
  async function migrate() {
    if(await api().get({type:LOCAL_TYPE,id:'legacy-v1'}))return;
    const raw=await legacy?.();if(raw!==undefined&&!object(raw))throw failure('invalidRequest');
    const source=object(raw)&&raw.state!==undefined?raw.state:defaults;
    if(!object(source)||source.version!==1||!Array.isArray(source.reminders))throw failure('invalidRequest');
    const reminders=source.reminders.map(validateReminder);
    if(new Set(reminders.map(r=>r.id)).size!==reminders.length)throw failure('invalidRequest');
    const prefs=settings(source.settings??{},defaults.settings);
    const pos=position(object(raw)&&raw.position!==undefined?raw.position:source.miniPosition);
    for(const reminder of reminders)await create(REMINDER_TYPE,reminder.id,{version:1,reminder});
    await create(LOCAL_TYPE,'settings',{version:1,settings:prefs});
    if(pos)await create(LOCAL_TYPE,'mini-position',{version:1,position:pos});
    await create(LOCAL_TYPE,'legacy-v1',{version:1,completed:true});
  }
  async function list():Promise<Reminder[]> {
    for(let attempt=0;attempt<3;attempt++)try {
      const reminders=new Map<string,Reminder>(),seen=new Set<string>();let cursor:string|undefined;
      do {
        const page=await api().list({type:REMINDER_TYPE,cursor,limit:50});
        for(const row of page.items)if(!row.deleted)reminders.set(row.id,hydrate(row));
        cursor=page.next??undefined;if(cursor&&seen.has(cursor))throw failure('invalidCursor');if(cursor)seen.add(cursor);
      }while(cursor);
      return [...reminders.values()];
    }catch(error){if((error as {code?:string}).code!=='resyncRequired'||attempt===2)throw error;}
    throw failure('resyncRequired');
  }
  async function readPosition() {
    const row=await api().get({type:LOCAL_TYPE,id:'mini-position'});
    if(row&&!row.deleted&&(!object(row.data)||row.data.version!==1))throw failure('invalidRequest');
    return {position:row&&!row.deleted?position((row.data as Record<string,unknown>).position):undefined,positionRevision:row?.revision??0};
  }
  async function read() {
    const reminders=await list();
    const prefs=await api().get({type:LOCAL_TYPE,id:'settings'}),pos=await readPosition();
    if(prefs&&!prefs.deleted&&(!object(prefs.data)||prefs.data.version!==1))throw failure('invalidRequest');
    return {state:{version:1,reminders,settings:prefs&&!prefs.deleted?settings((prefs.data as Record<string,unknown>).settings,defaults.settings):copy(defaults.settings),
      miniPosition:pos.position} as PluginState,
      settingsRevision:prefs?.revision??0,positionRevision:pos.positionRevision};
  }
  return {
    async initialize(){await migrate();return read();},read,readPosition,
    async saveReminder(value:Reminder,expectedRevision:number){const reminder=validateReminder(value);return hydrate(await api().put({type:REMINDER_TYPE,id:reminder.id,expectedRevision,data:{version:1,reminder}}));},
    async removeReminder(id:string,expectedRevision:number){return api().remove({type:REMINDER_TYPE,id,expectedRevision});},
    async restoreReminder(value:Reminder,expectedRevision:number){const reminder=validateReminder(value);return hydrate(await api().put({type:REMINDER_TYPE,id:reminder.id,expectedRevision,recreate:true,data:{version:1,reminder}}));},
    async saveSettings(value:Settings,expectedRevision:number){const prefs=settings(value,defaults.settings);return (await api().put({type:LOCAL_TYPE,id:'settings',expectedRevision,data:{version:1,settings:prefs}})).revision;},
    async savePosition(value:{x:number;y:number},expectedRevision:number){const pos=position(value);return (await api().put({type:LOCAL_TYPE,id:'mini-position',expectedRevision,data:{version:1,position:pos}})).revision;},
    async claimAlert(id:string,due:number,expectedRevision:number):Promise<boolean> {
      if(!idValid(id)||!finite(due)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw failure('invalidRequest');
      // Reminder and fired-event records are not transactional. Reject observable stale events before
      // claiming, then recheck after the create-only claim to close the in-flight mutation window.
      const isCurrent=async()=>{
        const row=await api().get({type:REMINDER_TYPE,id});
        if(!row||row.deleted||row.revision!==expectedRevision)return false;
        hydrate(row);return true;
      };
      if(!await isCurrent())return false;
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([id,due])));
      const claim='fired-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      if(await api().get({type:LOCAL_TYPE,id:claim}))return false;
      try{await api().put({type:LOCAL_TYPE,id:claim,expectedRevision:0,data:{version:1,reminderId:id,due}});return await isCurrent();}
      catch(error){if((error as {code?:string}).code!=='conflict')throw error;return false;}
    },
  };
}
