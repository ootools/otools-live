<script setup lang="ts">
import { ref } from 'vue';
import Icon from './Icon.vue';
import { useI18n } from '../i18n';
import { addReminder } from '../store';
import { PRESETS, PRESET_COLORS } from '../types';
import type { ReminderMode } from '../types';

const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const tab = ref<'recommended' | 'custom'>('custom');
const name = ref('喝水');
const mode = ref<ReminderMode>('interval');
const interval = ref(30);
const dailyTime = ref('10:00');
const color = ref<string>(PRESET_COLORS[0]);

function addPreset(preset: (typeof PRESETS)[number]): void {
  addReminder({
    name: t(preset.nameKey),
    nameKey: preset.nameKey,
    mode: preset.mode,
    intervalMinutes: preset.intervalMinutes,
    dailyTime: preset.dailyTime,
    color: preset.color,
  });
  emit('close');
}

function addCustom(): void {
  const trimmed = name.value.trim();
  if (!trimmed) return;
  addReminder({
    name: trimmed,
    mode: mode.value,
    intervalMinutes: interval.value,
    dailyTime: dailyTime.value,
    color: color.value,
  });
  emit('close');
}
</script>

<template>
  <aside class="drawer">
    <div class="drawer-head">
      <strong>{{ t('newTitle') }}</strong>
      <button class="icon-button" type="button" @click="emit('close')"><Icon name="close" :size="20" /></button>
    </div>
    <p class="muted tiny drawer-sub">{{ t('newSub') }}</p>

    <div class="drawer-tabs">
      <button type="button" :class="{ active: tab === 'recommended' }" @click="tab = 'recommended'">{{ t('tabRecommended') }}</button>
      <button type="button" :class="{ active: tab === 'custom' }" @click="tab = 'custom'">{{ t('tabCustom') }}</button>
      <span class="tab-dot"></span>
    </div>
    <div class="drawer-line"></div>

    <div v-if="tab === 'recommended'" class="drawer-form">
      <button v-for="preset in PRESETS" :key="preset.nameKey" class="preset-option" type="button" @click="addPreset(preset)">
        <span class="preset-color" :style="{ background: preset.color }"></span>
        <span>{{ t(preset.nameKey) }}</span>
        <small class="muted">{{ preset.mode === 'daily' ? preset.dailyTime : t('minutes', { count: preset.intervalMinutes }) }}</small>
      </button>
    </div>

    <div v-else class="drawer-form">
      <label class="field-label">{{ t('nameLabel') }}</label>
      <input v-model="name" class="field-input" type="text" :placeholder="t('namePlaceholder')" />

      <label class="field-label">{{ t('rhythmLabel') }}</label>
      <div class="segment">
        <button type="button" :class="{ active: mode === 'interval' }" @click="mode = 'interval'">{{ t('intervalOption') }}</button>
        <button type="button" :class="{ active: mode === 'daily' }" @click="mode = 'daily'">{{ t('dailyOption') }}</button>
      </div>

      <template v-if="mode === 'interval'">
        <label class="field-label">{{ t('intervalLabel') }}</label>
        <div class="stepper">
          <strong>{{ t('minutes', { count: interval }) }}</strong>
          <span>
            <button type="button" @click="interval = Math.max(1, interval - 5)"><Icon name="minus" :size="16" /></button>
            <button type="button" @click="interval = Math.min(1440, interval + 5)"><Icon name="plus" :size="16" /></button>
          </span>
        </div>
      </template>
      <template v-else>
        <label class="field-label">{{ t('dailyTimeLabel') }}</label>
        <input v-model="dailyTime" class="field-input" type="time" />
      </template>

      <label class="field-label">{{ t('colorLabel') }}</label>
      <div class="color-row">
        <button
          v-for="(item, index) in PRESET_COLORS"
          :key="item"
          class="color-dot"
          :class="{ selected: color === item }"
          type="button"
          :style="{ background: item }"
          :aria-label="`color-${index}`"
          @click="color = item"
        ></button>
      </div>

      <span class="drawer-spacer"></span>
      <p class="muted tiny form-hint">{{ t('formHint') }}</p>
      <button class="drawer-primary" type="button" @click="addCustom">{{ t('addButton') }}</button>
    </div>
  </aside>
</template>
