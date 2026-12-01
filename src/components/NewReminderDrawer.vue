<script setup lang="ts">
import { computed, ref } from 'vue';
import Icon from './Icon.vue';
import { useI18n } from '../i18n';
import { addReminder, displayName, state, updateReminder } from '../store';
import { PRESETS, PRESET_COLORS } from '../types';
import type { ReminderMode } from '../types';

const props = defineProps<{ editId?: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const editing = computed(() => (props.editId ? state.value.reminders.find((item) => item.id === props.editId) ?? null : null));

const tab = ref<'recommended' | 'custom'>('custom');
const source = editing.value;
// A remotely removed reminder is still an edit draft, never an implicit create form.
const isEditing = !!props.editId;
const editorRevision = source?.storageRevision ?? 0;
const saving = ref(false);
const name = ref(source ? displayName(source, t) : '喝水');
const mode = ref<ReminderMode>(source?.mode ?? 'interval');
const interval = ref(source?.intervalMinutes ?? 30);
const dailyTime = ref(source?.dailyTime ?? '10:00');
const color = ref<string>(source?.color ?? PRESET_COLORS[0]);

async function addPreset(preset: (typeof PRESETS)[number]): Promise<void> {
  if (saving.value) return; saving.value = true;
  try {
    const saved = await addReminder({name:t(preset.nameKey),nameKey:preset.nameKey,mode:preset.mode,intervalMinutes:preset.intervalMinutes,dailyTime:preset.dailyTime,color:preset.color});
    if (saved) emit('close');
  } finally { saving.value = false; }
}
async function submit(): Promise<void> {
  const trimmed = name.value.trim();
  if (!trimmed || saving.value) return;
  saving.value = true;
  try {
    if (props.editId) {
      const saved = await updateReminder(props.editId,{name:trimmed,mode:mode.value,intervalMinutes:interval.value,dailyTime:dailyTime.value,color:color.value},editorRevision);
      if (saved) emit('close');
    } else {
      const saved = await addReminder({name:trimmed,mode:mode.value,intervalMinutes:interval.value,dailyTime:dailyTime.value,color:color.value});
      if (saved) emit('close');
    }
  } finally { saving.value = false; }
}

</script>

<template>
  <aside class="drawer">
    <div class="drawer-head">
      <strong>{{ isEditing ? t('editTitle') : t('newTitle') }}</strong>
      <button class="icon-button" type="button" @click="emit('close')"><Icon name="close" :size="20" /></button>
    </div>
    <p class="muted tiny drawer-sub">{{ isEditing ? t('editSub') : t('newSub') }}</p>

    <template v-if="!isEditing">
      <div class="drawer-tabs">
        <button type="button" :class="{ active: tab === 'recommended' }" @click="tab = 'recommended'">{{ t('tabRecommended') }}</button>
        <button type="button" :class="{ active: tab === 'custom' }" @click="tab = 'custom'">{{ t('tabCustom') }}</button>
        <span class="tab-dot"></span>
      </div>
      <div class="drawer-line"></div>
    </template>

    <div v-if="!isEditing && tab === 'recommended'" class="drawer-form">
      <button v-for="preset in PRESETS" :key="preset.nameKey" class="preset-option" type="button" :disabled="saving" @click="addPreset(preset)">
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
      <button class="drawer-primary" type="button" :disabled="saving" @click="submit">{{ isEditing ? t('saveEdit') : t('addButton') }}</button>
    </div>
  </aside>
</template>
