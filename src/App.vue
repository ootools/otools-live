<script setup lang="ts">
import { computed, watch } from 'vue';
import MainPanel from './components/MainPanel.vue';
import MiniWindow from './components/MiniWindow.vue';
import AlertWindow from './components/AlertWindow.vue';
import { useI18n } from './i18n';
import {state,storageReady,storageLoading,storageError,reloadStorage} from './store';
import {setLocalTheme} from './theme';
import {closeCurrentWindow} from './windows';

const params = new URLSearchParams(window.location.search);
const view = computed(() => (params.get('mini') === '1' ? 'mini' : params.get('alert') === '1' ? 'alert' : 'main'));
const reminderId = params.get('id') || '';
const {t}=useI18n();
watch([storageReady,()=>state.value.settings.theme],([ready,theme])=>{if(ready)setLocalTheme(theme);},{immediate:true});
</script>

<template>
  <div v-if="storageError || storageLoading || !storageReady" class="storage-notice" role="status">
    <span>{{ storageError === 'conflict' ? t('storageConflict') : storageError === 'unsupported' ? t('storageUnsupported') : storageError ? t('storageFailed') : t('storageLoading') }}</span>
    <button v-if="storageError" type="button" :disabled="storageLoading" @click="reloadStorage">{{ t('storageReload') }}</button>
    <button v-if="view !== 'main'" type="button" @click="closeCurrentWindow">{{ t('storageClose') }}</button>
  </div>
  <div v-if="storageReady" :inert="!!storageError || storageLoading">
    <MiniWindow v-if="view === 'mini'" />
    <AlertWindow v-else-if="view === 'alert'" :reminder-id="reminderId" />
    <MainPanel v-else />
  </div>
</template>
