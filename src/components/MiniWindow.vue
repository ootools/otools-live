<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import Icon from './Icon.vue';
import { useI18n } from '../i18n';
import {
  checkIn,
  displayName,
  formatCountdown,
  pendingAlerts,
  remainingMs,
  saveMiniPosition,
  sortedReminders,
  statusOf,
  updateSettings,
} from '../store';
import {
  closeCurrentWindow,
  currentWindowPosition,
  openAlertWindow,
  openMainPanelInPanel,
  startWindowDrag,
  watchCloseMiniRequest,
  watchWindowMove,
} from '../windows';

const { t } = useI18n();
const celebrating = ref(false);
let celebrateTimer: ReturnType<typeof setTimeout> | null = null;
async function onCheckIn(): Promise<void> {
  if (!item.value) return;
  if (!await checkIn(item.value.id)) return;
  celebrating.value = true;
  if (celebrateTimer) clearTimeout(celebrateTimer);
  celebrateTimer = setTimeout(() => { celebrating.value = false; }, 720);
}
const item = computed(() => sortedReminders.value[0] ?? null);
const late = computed(() => (item.value ? statusOf(item.value) === 'overdue' : false));
const countdown = computed(() => (item.value ? formatCountdown(remainingMs(item.value)) : '--:--'));
const positionText = computed(() => {
  if (!item.value) return '--';
  const index = sortedReminders.value.indexOf(item.value) + 1;
  return `${index}/${sortedReminders.value.length} · ${late.value ? t('statusOverdue') + ' ' + countdown.value : countdown.value}`;
});

let saveTimer: ReturnType<typeof setTimeout> | null = null;
async function persistMiniPosition(): Promise<void> {
  const position = await currentWindowPosition();
  if (position) saveMiniPosition(position);
}
/** 拖动过程中 tauri://move 会连发，去抖后只落最后一次。 */
function onWindowMoved(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persistMiniPosition();
  }, 250);
}
// 原生拖动没有 pointerup 兜底时，靠窗口移动事件落位。
const stopMoveWatchPromise = watchWindowMove(onWindowMoved);

const alertTimer = setInterval(async () => {
  for (const reminder of await pendingAlerts()) await openAlertWindow(reminder.id);
}, 5000);

// 主面板/偏好里的开关关掉时，广播过来让本窗口自行关闭。
const stopCloseWatch = watchCloseMiniRequest(() => {
  void closeCurrentWindow();
});

async function closeMini(): Promise<void> {
  if (!await updateSettings({ miniEnabled: false })) return;
  await closeCurrentWindow();
}

onUnmounted(() => {
  clearInterval(alertTimer);
  stopCloseWatch();
  if (saveTimer) clearTimeout(saveTimer);
  if (celebrateTimer) clearTimeout(celebrateTimer);
  void stopMoveWatchPromise.then((stop) => stop());
});
</script>

<template>
  <div class="mini-stage" @pointerdown="startWindowDrag" @pointerup="onWindowMoved">
    <div class="mini-capsule">
      <span class="mini-glow"><i></i></span>
      <span class="mini-info">
        <strong>{{ item ? displayName(item, t) : '--' }}</strong>
        <small>{{ positionText }}</small>
      </span>
      <strong class="mini-count">{{ countdown }}</strong>
      <button v-if="item" class="mini-check" :class="{ celebrating }" type="button" :title="t('checkin')" @pointerdown.stop @click.stop="onCheckIn">
        <Icon name="check" :size="15" color="#1B2A21" />
        <span class="check-burst"></span>
      </button>
      <button class="mini-expand" type="button" :title="t('miniOpen')" @pointerdown.stop @click.stop="openMainPanelInPanel()">
        <Icon name="chevron" :size="18" color="#A8C4AE" />
      </button>
      <button class="mini-close" type="button" :title="t('closeMini')" @pointerdown.stop @click.stop="closeMini">
        <Icon name="close" :size="12" color="#A8C4AE" />
      </button>
    </div>
  </div>
</template>
