export type ReminderMode = 'interval' | 'daily';

export interface Reminder {
  id: string;
  /** Host CAS revision; never stored inside public reminder content. */
  storageRevision?: number;
  /** 预设的语言键；自定义提醒用 customName。 */
  nameKey: string;
  customName?: string;
  mode: ReminderMode;
  intervalMinutes: number;
  /** HH:MM，24 小时制。 */
  dailyTime: string;
  color: string;
  createdAt: number;
  /** 上次打卡时间；循环提醒的下一到期 = 该时间 + 间隔。 */
  lastCheckInAt: number;
  /** 延后后的临时到期时间。 */
  snoozedUntil?: number;
  todayCount: number;
  /** todayCount 归属的本地日期 YYYY-MM-DD。 */
  dayStamp: string;
  /** 打卡发生的本地日期，近 7 日柱状图用。 */
  history: string[];
}

export type ThemeChoice = 'light' | 'dark' | 'system';

export interface Settings {
  theme: ThemeChoice;
  opacity: number;
  miniEnabled: boolean;
  alertEnabled: boolean;
  leadMinutes: number;
  /** 打卡提示音；默认开启。 */
  soundEnabled: boolean;
}

export interface PluginState {
  version: 1;
  reminders: Reminder[];
  settings: Settings;
  miniPosition?: { x: number; y: number };
}

export const PRESET_COLORS = [
  '#5C9A72',
  '#7FB894',
  '#7E90A8',
  '#C4785F',
  '#9B8AA8',
  '#A0856C',
  '#8C8577',
  '#3B4A3D',
] as const;

export const PRESETS = [
  { nameKey: 'presetWater', color: '#5C9A72', mode: 'interval' as const, intervalMinutes: 30, dailyTime: '10:05' },
  { nameKey: 'presetMove', color: '#7FB894', mode: 'interval' as const, intervalMinutes: 45, dailyTime: '10:30' },
  { nameKey: 'presetEyes', color: '#A6C9AC', mode: 'interval' as const, intervalMinutes: 20, dailyTime: '10:40' },
  { nameKey: 'presetFocus', color: '#7E90A8', mode: 'interval' as const, intervalMinutes: 25, dailyTime: '10:02' },
  { nameKey: 'presetMeal', color: '#A0856C', mode: 'daily' as const, intervalMinutes: 1440, dailyTime: '12:00' },
  { nameKey: 'presetStretch', color: '#9B8AA8', mode: 'interval' as const, intervalMinutes: 60, dailyTime: '11:00' },
  { nameKey: 'presetBreakfast', color: '#C4785F', mode: 'daily' as const, intervalMinutes: 1440, dailyTime: '08:00' },
  { nameKey: 'presetDinner', color: '#8C8577', mode: 'daily' as const, intervalMinutes: 1440, dailyTime: '18:30' },
  { nameKey: 'presetOffWork', color: '#3B4A3D', mode: 'daily' as const, intervalMinutes: 1440, dailyTime: '18:00' },
  { nameKey: 'presetSleep', color: '#5C9A72', mode: 'daily' as const, intervalMinutes: 1440, dailyTime: '23:00' },
  { nameKey: 'presetMedicine', color: '#C4785F', mode: 'daily' as const, intervalMinutes: 1440, dailyTime: '09:00' },
] as const;
