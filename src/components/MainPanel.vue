<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import Icon from './Icon.vue';
import NewReminderDrawer from './NewReminderDrawer.vue';
import PreferencesDrawer from './PreferencesDrawer.vue';
import { useI18n } from '../i18n';
import {
  checkIn,
  displayName,
  dueAt,
  formatCountdown,
  now,
  loadMiniPosition,
  pendingAlerts,
  removeReminder,
  remainingMs,
  sortedReminders,
  state,
  statusOf,
  todayStats,
  updateSettings,
} from '../store';
import { broadcastCloseMini, openAlertWindow, openMiniWindow } from '../windows';
import type { Reminder } from '../types';

const { t } = useI18n();
const initialDrawer = new URLSearchParams(window.location.search).get('drawer');
type Drawer = '' | 'new' | 'prefs' | 'edit';
const drawer = ref<Drawer>(initialDrawer === 'new' || initialDrawer === 'prefs' ? initialDrawer : '');
const editingId = ref<string | null>(null);
const openMenu = ref<string | null>(null);
const celebrating = ref<string | null>(null);
const toast = ref('');
const undo = ref<(() => Promise<void>) | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let celebrateTimer: ReturnType<typeof setTimeout> | null = null;

function closeDrawer(): void {
  drawer.value = '';
  editingId.value = null;
}

function onDocumentClick(): void {
  openMenu.value = null;
}

function openEditor(item: Reminder): void {
  openMenu.value = null;
  editingId.value = item.id;
  drawer.value = 'edit';
}

function deleteFromMenu(item: Reminder): void {
  openMenu.value = null;
  remove(item);
}

async function checkInWithFx(item: Reminder): Promise<void> {
  if (!await checkIn(item.id)) return;
  celebrating.value = item.id;
  if (celebrateTimer) clearTimeout(celebrateTimer);
  celebrateTimer = setTimeout(() => {
    celebrating.value = null;
  }, 720);
}

const weekdayKeys = ['weekSun', 'weekMon', 'weekTue', 'weekWed', 'weekThu', 'weekFri', 'weekSat'];
const dateLabel = computed(() => {
  const d = new Date(now.value);
  return t('dayMonth', { month: d.getMonth() + 1, day: d.getDate(), weekday: t(weekdayKeys[d.getDay()]) });
});
const progress = computed(() => Math.min(100, Math.round((todayStats.value.checkins / 12) * 100)));
const ringDash = computed(() => `${Math.round((progress.value / 100) * 415)} 415`);
const next = computed(() => sortedReminders.value.find((item) => statusOf(item) !== 'overdue') ?? sortedReminders.value[0] ?? null);
const nextDueText = computed(() => {
  if (!next.value) return '--:--';
  return new Date(dueAt(next.value)).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
});
const checkinDots = computed(() => {
  const count = Math.min(12, todayStats.value.checkins);
  return Array.from({ length: 12 }, (_, index) => index < count);
});
const breathRadii = [3, 4, 5, 6, 7, 6, 5, 4];

function nameOf(item: Reminder): string {
  return displayName(item, t);
}

function countdown(item: Reminder): string {
  const ms = remainingMs(item);
  if (ms <= 0) return `${t('statusOverdue')} ${formatCountdown(ms)}`;
  if (item.mode === 'daily') return item.dailyTime;
  return formatCountdown(ms);
}

function meta(item: Reminder): string {
  if (item.mode === 'daily') return `${t('dailyTimeLabel')} ${item.dailyTime} · ${t('today')} ${item.todayCount} 次`;
  return `${t('minutes', { count: item.intervalMinutes })} · ${t('today')} ${item.todayCount} 次`;
}

async function remove(item: Reminder): Promise<void> {
  const savedUndo = await removeReminder(item.id);
  if (!savedUndo) return;
  undo.value = savedUndo;
  toast.value = t('toastDeleted', { name: nameOf(item) });
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = '';
    undo.value = null;
  }, 5000);
}

async function doUndo(): Promise<void> {
  await undo.value?.();
  toast.value = '';
  undo.value = null;
}

async function toggleMini(): Promise<void> {
  const enabled = !state.value.settings.miniEnabled;
  if (!await updateSettings({ miniEnabled: enabled })) return;
  if (enabled) {
    const position = await loadMiniPosition();
    if (position !== undefined) await openMiniWindow(position ?? undefined);
  } else broadcastCloseMini();
}

async function openAlertFor(item: Reminder): Promise<void> {
  await openAlertWindow(item.id);
}

// 所有窗口通过宿主 localOnly 原子声明竞争同一到期事件。
const alertTimer = setInterval(async () => {
  for (const item of await pendingAlerts()) await openAlertWindow(item.id);
}, 5000);

window.addEventListener('click', onDocumentClick);

onUnmounted(() => {
  clearInterval(alertTimer);
  if (toastTimer) clearTimeout(toastTimer);
  if (celebrateTimer) clearTimeout(celebrateTimer);
  window.removeEventListener('click', onDocumentClick);
});
</script>

<template>
  <div class="live-stage" :style="{ opacity: state.settings.opacity }">
    <div class="ambient ambient-a"></div>
    <div class="ambient ambient-b"></div>

    <div class="live-window">
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark"><span class="brand-dot"></span></span>
          <span class="brand-text">
            <strong>{{ t('appName') }}</strong>
            <small>{{ t('panelSpec') }}</small>
          </span>
        </div>
        <div class="top-actions">
          <button class="mini-toggle" type="button" @click="toggleMini">
            <span>{{ t('miniToggle') }}</span>
            <span class="switch" :class="{ on: state.settings.miniEnabled }"><i></i></span>
          </button>
          <button class="primary-button" type="button" @click="drawer = 'new'">
            <Icon name="plus" :size="14" color="#FFFFFF" />
            <span>{{ t('newReminder') }}</span>
          </button>
          <button class="icon-button" type="button" :title="t('settings')" @click="drawer = 'prefs'">
            <Icon name="settings" :size="20" />
          </button>
          <button class="icon-button" type="button" :title="t('collapse')">
            <Icon name="minus" :size="20" />
          </button>
        </div>
      </header>

      <section class="overview-card float-card">
        <div class="overview-inner">
          <span class="muted tiny">{{ dateLabel }}</span>
          <h1>{{ t('todayTitle') }}</h1>
          <p class="muted small">
            {{ t('todayStats', { checkins: todayStats.checkins, active: todayStats.active, overdue: todayStats.overdue }) }}
          </p>
          <svg class="breath-dots" width="240" height="16" viewBox="0 0 240 16" fill="none" aria-hidden="true">
            <circle v-for="(r, i) in breathRadii" :key="i" :cx="8 + i * 30" cy="8" :r="r" :fill="i === 4 ? 'var(--brand)' : `var(--brand-${Math.min(4, 5 - Math.abs(4 - i))})`" />
          </svg>
        </div>
      </section>

      <section class="ring-card float-card">
        <div class="ring-glow"></div>
        <svg class="ring-svg" width="150" height="150" viewBox="0 0 170 170" fill="none" aria-hidden="true">
          <circle cx="85" cy="85" r="79" stroke="var(--line-strong)" stroke-width="1.5" />
          <circle cx="85" cy="85" r="66" stroke="var(--line-soft)" stroke-width="8" />
          <circle
            cx="85" cy="85" r="66" stroke="var(--brand)" stroke-width="8" stroke-linecap="round"
            :stroke-dasharray="ringDash" transform="rotate(-90 85 85)"
          />
        </svg>
        <div class="ring-value">{{ progress }}%</div>
        <div class="ring-label muted tiny">{{ t('ringLabel') }}</div>
      </section>

      <section class="timeline-card float-card">
        <div class="timeline-head">
          <strong>{{ t('listTitle') }}</strong>
          <span class="muted tiny">{{ t('listMeta', { count: sortedReminders.length }) }}</span>
        </div>
        <div class="timeline-axis"></div>
        <div
          v-for="(item, index) in sortedReminders"
          :key="item.id"
          class="timeline-row"
          :class="[`shift-${index % 5}`, { overdue: statusOf(item) === 'overdue' }]"
          :style="{ '--dot': item.color, top: `${42 + index * 56}px` }"
        >
          <span class="row-dot"></span>
          <span class="row-info">
            <strong>{{ nameOf(item) }}</strong>
            <small class="muted">{{ meta(item) }}</small>
          </span>
          <span class="row-countdown" :class="{ late: statusOf(item) === 'overdue' }">{{ countdown(item) }}</span>
          <button
            class="row-check"
            :class="{ celebrating: celebrating === item.id }"
            type="button"
            :title="t('checkin')"
            @click.stop="checkInWithFx(item)"
          >
            <Icon name="check" :size="16" color="#FFFFFF" />
            <span class="check-burst"></span>
          </button>
          <span class="row-more-wrap">
            <button
              class="row-more"
              :class="{ active: openMenu === item.id }"
              type="button"
              :title="t('more')"
              @click.stop="openMenu = openMenu === item.id ? null : item.id"
            >···</button>
            <span v-if="openMenu === item.id" class="row-menu" :class="{ up: index >= 3 }" @click.stop>
              <button type="button" @click="openEditor(item)">
                <Icon name="edit" :size="13" />
                <span>{{ t('edit') }}</span>
              </button>
              <button class="danger" type="button" @click="deleteFromMenu(item)">
                <Icon name="trash" :size="13" />
                <span>{{ t('delete') }}</span>
              </button>
            </span>
          </span>
        </div>
      </section>

      <section class="preset-card float-card">
        <strong>{{ t('presetTitle') }}</strong>
        <span class="muted tiny">{{ t('presetHint') }}</span>
        <p>{{ t('presetLine1') }}</p>
        <p>{{ t('presetLine2') }}</p>
        <p>{{ t('presetLine3') }}</p>
      </section>

      <section class="next-card">
        <div class="next-glow"></div>
        <span class="muted tiny next-label">{{ t('nextLabel') }}</span>
        <strong class="next-value">{{ nextDueText }} · {{ next ? nameOf(next) : '--' }}</strong>
        <span class="muted tiny next-hint">{{ t('alertHint', { minutes: state.settings.leadMinutes }) }}</span>
        <button v-if="next" class="next-open" type="button" @click="openAlertFor(next)">{{ t('alertEarly') }}</button>
      </section>

      <div class="footer-line"></div>
      <footer class="footer">
        <svg class="checkin-dots" width="132" height="12" viewBox="0 0 132 12" fill="none" aria-hidden="true">
          <circle v-for="(filled, i) in checkinDots" :key="i" :cx="6 + i * 11" cy="6" r="4" :fill="filled ? 'var(--brand)' : 'var(--dot-off)'" />
        </svg>
        <span class="muted tiny">{{ t('footerLocal') }}</span>
        <span class="muted tiny">{{ t('footerHost') }}</span>
      </footer>

      <div v-if="drawer" class="drawer-mask" @click.self="closeDrawer"></div>
      <NewReminderDrawer v-if="drawer === 'new'" @close="closeDrawer" />
      <NewReminderDrawer v-if="drawer === 'edit'" :edit-id="editingId ?? undefined" @close="closeDrawer" />
      <PreferencesDrawer v-if="drawer === 'prefs'" @close="closeDrawer" />

      <div v-if="toast" class="toast">
        <span>{{ toast }}</span>
        <button type="button" @click="doUndo">{{ t('undo') }}</button>
      </div>
    </div>
  </div>
</template>
