<script setup lang="ts">
import { computed, onUnmounted } from 'vue';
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
} from '../store';
import { currentWindowPosition, openAlertWindow, openMainPanelInPanel, startWindowDrag } from '../windows';

const { t } = useI18n();
const item = computed(() => sortedReminders.value[0] ?? null);
const late = computed(() => (item.value ? statusOf(item.value) === 'overdue' : false));
const countdown = computed(() => (item.value ? formatCountdown(remainingMs(item.value)) : '--:--'));
const positionText = computed(() => {
  if (!item.value) return '--';
  const index = sortedReminders.value.indexOf(item.value) + 1;
  return `${index}/${sortedReminders.value.length} · ${late.value ? t('statusOverdue') + ' ' + countdown.value : countdown.value}`;
});

async function onDragEnd(): Promise<void> {
  const position = await currentWindowPosition();
  if (position) saveMiniPosition(position);
}

const alertTimer = setInterval(async () => {
  for (const reminder of pendingAlerts()) await openAlertWindow(reminder.id);
}, 5000);

onUnmounted(() => clearInterval(alertTimer));
</script>

<template>
  <div class="mini-stage" @pointerdown="startWindowDrag" @pointerup="onDragEnd">
    <div class="mini-capsule">
      <span class="mini-glow"><i></i></span>
      <span class="mini-info">
        <strong>{{ item ? displayName(item, t) : '--' }}</strong>
        <small>{{ positionText }}</small>
      </span>
      <strong class="mini-count">{{ countdown }}</strong>
      <button v-if="item" class="mini-check" type="button" :title="t('checkin')" @pointerdown.stop @click.stop="checkIn(item.id)">
        <Icon name="check" :size="15" color="#1B2A21" />
      </button>
      <button class="mini-expand" type="button" :title="t('miniOpen')" @pointerdown.stop @click.stop="openMainPanelInPanel()">
        <Icon name="chevron" :size="18" color="#A8C4AE" />
      </button>
    </div>
  </div>
</template>
