<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import Icon from './Icon.vue';
import { useI18n } from '../i18n';
import { checkIn, displayName, dueAt, formatCountdown, remainingMs, snooze, state } from '../store';
import { closeCurrentWindow } from '../windows';

const props = defineProps<{ reminderId: string }>();
const { t } = useI18n();
const item = computed(() => state.value.reminders.find((entry) => entry.id === props.reminderId) ?? null);
const ms = computed(() => (item.value ? remainingMs(item.value) : 60000));
const display = computed(() => (ms.value <= 0 ? formatCountdown(ms.value) : formatCountdown(ms.value)));
const percent = computed(() => {
  const total = item.value && item.value.mode === 'interval' ? item.value.intervalMinutes * 60000 : 60000;
  return Math.max(0, Math.min(100, (ms.value / total) * 100));
});
const dash = computed(() => `${Math.round((percent.value / 100) * 289)} 289`);
const dueText = computed(() =>
  new Date(item.value ? dueAt(item.value) : Date.now()).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
);

const checked = ref(false);
async function onCheckIn(): Promise<void> {
  if (!item.value) return;
  if (!await checkIn(item.value.id)) return;
  checked.value = true;
  // 留出动效时间再关闭弹窗；store.checkIn 已统一播放提示音。
  await new Promise((resolve) => setTimeout(resolve, 340));
  await closeCurrentWindow();
}
async function onSnooze(): Promise<void> {
  if (item.value && !await snooze(item.value.id, 5)) return;
  await closeCurrentWindow();
}
function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') void closeCurrentWindow();
}
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="alert-stage">
    <div class="alert-card">
      <div class="alert-early"><span class="early-dot"></span><span class="muted tiny">{{ t('alertEarly') }}</span></div>
      <div class="alert-ring-wrap">
        <svg width="104" height="104" viewBox="0 0 104 104" fill="none" aria-hidden="true">
          <circle cx="52" cy="52" r="46" stroke="var(--line-soft)" stroke-width="6" />
          <circle cx="52" cy="52" r="46" stroke="var(--brand)" stroke-width="6" stroke-linecap="round" :stroke-dasharray="dash" transform="rotate(-90 52 52)" />
        </svg>
        <strong class="alert-count">{{ display }}</strong>
      </div>
      <h2>{{ item ? displayName(item, t) : t('appName') }}</h2>
      <p class="muted small">
        {{ item?.mode === 'daily'
          ? `${t('dailyTimeLabel')} ${item.dailyTime}`
          : t('alertSubtitle', { minutes: item?.intervalMinutes ?? 30, time: dueText }) }}
      </p>
      <div class="alert-actions">
        <button class="primary-button alert-primary" :class="{ celebrating: checked }" type="button" @click="onCheckIn">
          <Icon name="check" :size="16" color="#FFFFFF" />
          <span>{{ checked ? t('checkedIn') : t('checkin') }}</span>
        </button>
        <button class="secondary-button" type="button" @click="onSnooze">{{ t('snooze5') }}</button>
        <button class="text-button" type="button" @click="closeCurrentWindow">{{ t('ignore') }}</button>
      </div>
      <p class="muted tiny alert-foot">{{ t('alertFooter') }}</p>
    </div>
  </div>
</template>
