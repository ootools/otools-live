<script setup lang="ts">
import Icon from './Icon.vue';
import { useI18n } from '../i18n';
import { loadMiniPosition, state, updateSettings } from '../store';
import { broadcastCloseMini, openMiniWindow } from '../windows';
import type { ThemeChoice } from '../types';

const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();

const themes: { value: ThemeChoice; key: string }[] = [
  { value: 'light', key: 'themeLight' },
  { value: 'dark', key: 'themeDark' },
  { value: 'system', key: 'themeSystem' },
];

function setTheme(theme: ThemeChoice): void {
  updateSettings({ theme });
  try {
    window.localStorage.setItem('otools:theme-mode', theme);
  } catch {
    // 存储不可用时只影响下次启动。
  }
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches));
  root.classList.toggle('light', !root.classList.contains('dark'));
}

async function toggleMini(): Promise<void> {
  const enabled = !state.value.settings.miniEnabled;
  updateSettings({ miniEnabled: enabled });
  if (enabled) await openMiniWindow(loadMiniPosition() ?? undefined);
  else broadcastCloseMini();
}
</script>

<template>
  <aside class="drawer">
    <div class="drawer-head">
      <strong>{{ t('prefsTitle') }}</strong>
      <button class="icon-button" type="button" @click="emit('close')"><Icon name="close" :size="20" /></button>
    </div>

    <div class="drawer-form prefs-form">
      <strong class="group-title">{{ t('appearance') }}</strong>
      <div class="setting-row">
        <span>{{ t('themeLabel') }}</span>
        <span class="theme-options">
          <button
            v-for="item in themes"
            :key="item.value"
            type="button"
            :class="{ active: state.settings.theme === item.value }"
            @click="setTheme(item.value)"
          >{{ t(item.key) }}</button>
        </span>
      </div>
      <div class="setting-row">
        <span>{{ t('opacityLabel') }}</span>
        <span class="muted tiny">{{ Math.round(state.settings.opacity * 100) }}%</span>
      </div>
      <input
        class="range"
        type="range"
        min="60"
        max="100"
        :value="Math.round(state.settings.opacity * 100)"
        @input="updateSettings({ opacity: Number(($event.target as HTMLInputElement).value) / 100 })"
      />

      <strong class="group-title">{{ t('desktopWindows') }}</strong>
      <div class="setting-row">
        <span>{{ t('miniLabel') }}</span>
        <button class="switch" :class="{ on: state.settings.miniEnabled }" type="button" @click="toggleMini"><i></i></button>
      </div>
      <div class="setting-row">
        <span>{{ t('alertLabel') }}</span>
        <button class="switch" :class="{ on: state.settings.alertEnabled }" type="button" @click="updateSettings({ alertEnabled: !state.settings.alertEnabled })"><i></i></button>
      </div>
      <div class="setting-row">
        <span>{{ t('leadLabel') }}</span>
        <span class="muted tiny">{{ t('leadValue') }}</span>
      </div>

      <strong class="group-title">{{ t('feedback') }}</strong>
      <div class="setting-row">
        <span>{{ t('soundLabel') }}</span>
        <button class="switch" :class="{ on: state.settings.soundEnabled }" type="button" @click="updateSettings({ soundEnabled: !state.settings.soundEnabled })"><i></i></button>
      </div>

      <strong class="group-title">{{ t('hostSection') }}</strong>
      <div class="setting-row">
        <span>{{ t('hostKeys') }}</span>
        <span class="muted tiny">{{ t('hostValue') }}</span>
      </div>
      <div class="setting-row">
        <span>{{ t('storageLabel') }}</span>
        <span class="muted tiny">{{ t('storageValue') }}</span>
      </div>
      <div class="setting-row">
        <span>{{ t('updateLabel') }}</span>
        <span class="muted tiny">{{ t('updateValue') }}</span>
      </div>

      <span class="drawer-spacer"></span>
      <p class="muted tiny version">{{ t('version') }}</p>
    </div>
  </aside>
</template>
