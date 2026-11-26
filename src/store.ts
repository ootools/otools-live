import { computed, ref } from 'vue';
import type { PluginState, Reminder, ReminderMode, Settings } from './types';
import { playCheckInSound } from './sfx';

const STORAGE_KEY = 'otools-live:state-v1';
const CHANNEL_NAME = 'otools-live:sync';
/**
 * 迷你窗位置单独存放，绝不进共享 state。
 *
 * 三个窗口（主面板/迷你窗/提醒窗）共享同一份 state，任一窗口的
 * checkIn/snooze/updateSettings 都会 persist() 广播整份 state。若把
 * miniPosition 放进 state，提醒窗用一份旧副本广播就会把已记住的位置
 * 覆盖掉，下次 toggleMini 打开时没有 x/y，宿主就 center()——表现为
 * 「提醒出现后迷你窗跑回屏幕中间」。位置是窗口实例级数据，独立持久化。
 */
const MINI_POS_KEY = 'otools-live:mini-position';

function dayStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seedState(): PluginState {
  const now = Date.now();
  const today = dayStamp(new Date(now));
  const history: string[] = [];
  const counts = [3, 5, 4, 6, 2, 7, 4];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(now - offset * 86400000);
    const stamp = dayStamp(day);
    for (let i = 0; i < counts[6 - offset]; i += 1) history.push(stamp);
  }
  const make = (
    id: string,
    nameKey: string,
    color: string,
    mode: ReminderMode,
    intervalMinutes: number,
    dailyTime: string,
    overdueByMs: number,
    todayCount: number,
  ): Reminder => ({
    id,
    nameKey,
    color,
    mode,
    intervalMinutes,
    dailyTime,
    createdAt: now - 86400000,
    lastCheckInAt: now - (intervalMinutes * 60000 + overdueByMs),
    todayCount,
    dayStamp: today,
    history: history.slice(),
  });

  return {
    version: 1,
    reminders: [
      make('eyes', 'presetEyes', '#C4785F', 'interval', 20, '10:40', 2 * 60000 + 14000, 2),
      make('water', 'presetWater', '#5C9A72', 'interval', 30, '10:05', -12 * 60000 - 48000, 3),
      make('move', 'presetMove', '#7FB894', 'interval', 45, '10:30', -18 * 60000 - 50000, 1),
      {
        ...make('lunch', 'presetMeal', '#A6C9AC', 'daily', 1440, '12:00', 0, 1),
        lastCheckInAt: now - 86400000,
      },
      make('focus', 'presetFocus', '#7E90A8', 'interval', 25, '10:02', -16 * 60000 - 28000, 1),
    ],
    settings: {
      theme: 'system',
      opacity: 0.85,
      miniEnabled: false,
      alertEnabled: true,
      leadMinutes: 1,
      soundEnabled: true,
    },
  };
}

function normalize(raw: unknown): PluginState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<PluginState>;
  if (value.version !== 1 || !Array.isArray(value.reminders)) return null;
  const defaults = seedState().settings;
  const settings = { ...defaults, ...(value.settings ?? {}) } as Settings;
  return {
    version: 1,
    reminders: value.reminders.filter((item): item is Reminder => !!item && typeof item.id === 'string'),
    settings,
    miniPosition: value.miniPosition,
  };
}

function loadState(): PluginState {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (text) {
      const parsed = normalize(JSON.parse(text));
      if (parsed) return parsed;
    }
  } catch {
    // 存储不可用时退回种子数据。
  }
  return seedState();
}

export const state = ref<PluginState>(loadState());
export const now = ref(Date.now());

let channel: BroadcastChannel | null = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent) => {
      const incoming = normalize(event.data);
      if (incoming) state.value = incoming;
    };
  }
} catch {
  channel = null;
}

function persist(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.value));
  } catch {
    // 隐私模式下写不进去，内存态仍然可用。
  }
  try {
    channel?.postMessage(state.value);
  } catch {
    // 某些 webview 不允许跨窗口通道，忽略。
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const incoming = normalize(JSON.parse(event.newValue));
      if (incoming) state.value = incoming;
    } catch {
      // 忽略坏数据。
    }
  });
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startClock(): void {
  if (timer) return;
  timer = setInterval(() => {
    now.value = Date.now();
    rolloverDay();
  }, 1000);
}
export function stopClock(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

function rolloverDay(): void {
  const today = dayStamp(new Date());
  let changed = false;
  for (const item of state.value.reminders) {
    if (item.dayStamp !== today) {
      item.dayStamp = today;
      item.todayCount = 0;
      changed = true;
    }
  }
  if (changed) persist();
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

export function checkIn(id: string): void {
  const item = state.value.reminders.find((entry) => entry.id === id);
  if (!item) return;
  const today = dayStamp(new Date());
  if (item.dayStamp !== today) {
    item.dayStamp = today;
    item.todayCount = 0;
  }
  item.lastCheckInAt = Date.now();
  delete item.snoozedUntil;
  item.todayCount += 1;
  item.history.push(today);
  if (item.history.length > 400) item.history = item.history.slice(-400);
  persist();
  if (state.value.settings.soundEnabled) playCheckInSound();
}

/** 编辑提醒：只改用户可编辑字段，计时与历史保持连续。 */
export function updateReminder(
  id: string,
  patch: { name: string; mode: ReminderMode; intervalMinutes: number; dailyTime: string; color: string },
): void {
  const item = state.value.reminders.find((entry) => entry.id === id);
  if (!item) return;
  const trimmed = patch.name.trim();
  if (trimmed) {
    item.customName = trimmed;
    item.nameKey = 'custom';
  }
  item.mode = patch.mode;
  item.intervalMinutes = Math.min(1440, Math.max(1, Math.round(patch.intervalMinutes)));
  item.dailyTime = patch.dailyTime;
  item.color = patch.color;
  persist();
}

export function snooze(id: string, minutes = 5): void {
  const item = state.value.reminders.find((entry) => entry.id === id);
  if (!item) return;
  item.snoozedUntil = Date.now() + minutes * 60000;
  persist();
}

export function addReminder(input: {
  name: string;
  nameKey?: string;
  mode: ReminderMode;
  intervalMinutes: number;
  dailyTime: string;
  color: string;
}): Reminder {
  const nowMs = Date.now();
  const item: Reminder = {
    id: `r-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    nameKey: input.nameKey ?? 'custom',
    customName: input.nameKey ? undefined : input.name,
    mode: input.mode,
    intervalMinutes: Math.min(1440, Math.max(1, Math.round(input.intervalMinutes))),
    dailyTime: input.dailyTime,
    color: input.color,
    createdAt: nowMs,
    lastCheckInAt: nowMs,
    todayCount: 0,
    dayStamp: dayStamp(new Date(nowMs)),
    history: [],
  };
  state.value.reminders.push(item);
  persist();
  return item;
}

/** 删除后 5 秒内可撤销；返回撤销闭包。 */
export function removeReminder(id: string): () => void {
  const index = state.value.reminders.findIndex((item) => item.id === id);
  if (index < 0) return () => undefined;
  const [removed] = state.value.reminders.splice(index, 1);
  persist();
  let active = true;
  setTimeout(() => {
    active = false;
  }, 5000);
  return () => {
    if (!active) return;
    state.value.reminders.splice(Math.min(index, state.value.reminders.length), 0, removed);
    persist();
    active = false;
  };
}

export function updateSettings(patch: Partial<Settings>): void {
  state.value.settings = { ...state.value.settings, ...patch };
  persist();
}

/** 读取迷你窗位置（独立于共享 state，不受其他窗口广播影响）。 */
export function loadMiniPosition(): { x: number; y: number } | null {
  try {
    const text = window.localStorage.getItem(MINI_POS_KEY);
    if (text) {
      const parsed = JSON.parse(text) as { x?: unknown; y?: unknown };
      if (
        typeof parsed?.x === 'number' && Number.isFinite(parsed.x) &&
        typeof parsed?.y === 'number' && Number.isFinite(parsed.y)
      ) {
        return { x: parsed.x, y: parsed.y };
      }
    }
  } catch {
    // 存储不可用时按未记住处理。
  }
  // 兼容旧版本存在 state 里的位置，但不回写，避免再次进入广播链。
  const legacy = state.value.miniPosition;
  if (legacy && Number.isFinite(legacy.x) && Number.isFinite(legacy.y)) {
    return { x: legacy.x, y: legacy.y };
  }
  return null;
}

export function saveMiniPosition(position: { x: number; y: number }): void {
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) return;
  const next = { x: position.x, y: position.y };
  try {
    window.localStorage.setItem(MINI_POS_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式下写不进去，本次会话内仍可通过 state 旧字段兜底。
    state.value.miniPosition = next;
  }
}

/** 到点前需要弹窗的提醒；同一到期时刻只弹一次（跨窗口 localStorage 去重）。 */
const firedInMemory = new Set<string>();
export function pendingAlerts(): Reminder[] {
  if (!state.value.settings.alertEnabled) return [];
  return state.value.reminders.filter((item) => {
    if (statusOf(item) !== 'soon') return false;
    const key = `otools-live:fired:${item.id}:${dueAt(item)}`;
    if (firedInMemory.has(key)) return false;
    firedInMemory.add(key);
    try {
      if (window.localStorage.getItem(key)) return false;
      window.localStorage.setItem(key, '1');
    } catch {
      // 存储不可用时靠内存集合去重。
    }
    return true;
  });
}

export function displayName(item: Reminder, t: (key: string) => string): string {
  return item.customName?.trim() || t(item.nameKey);
}
