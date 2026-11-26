<script setup lang="ts">
import { computed } from 'vue';
import MainPanel from './components/MainPanel.vue';
import MiniWindow from './components/MiniWindow.vue';
import AlertWindow from './components/AlertWindow.vue';
import { useI18n } from './i18n';

const params = new URLSearchParams(window.location.search);
const view = computed(() => (params.get('mini') === '1' ? 'mini' : params.get('alert') === '1' ? 'alert' : 'main'));
const reminderId = params.get('id') || '';
useI18n();
</script>

<template>
  <MiniWindow v-if="view === 'mini'" />
  <AlertWindow v-else-if="view === 'alert'" :reminder-id="reminderId" />
  <MainPanel v-else />
</template>
