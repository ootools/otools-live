<script setup lang="ts">
defineProps<{ name: string; size?: number; color?: string }>();
</script>

<template>
  <svg
    class="live-icon"
    :width="size || 20"
    :height="size || 20"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <template v-if="name === 'plus'">
      <path d="M5 12h14" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
      <path d="M12 5v14" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'minus'">
      <path d="M5 12h14" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'check'">
      <path d="M20 6 9 17l-5-5" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="M18 6 6 18" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
      <path d="m6 6 12 12" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'chevron'">
      <path d="m9 18 6-6-6-6" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else-if="name === 'settings'">
      <path
        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        :stroke="color || 'currentColor'"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="12" cy="12" r="3" :stroke="color || 'currentColor'" stroke-width="2" />
    </template>
    <template v-else-if="name === 'edit'">
      <path d="M12 20h9" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else-if="name === 'trash'">
      <path d="M3 6h18" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" />
      <path d="M8 6V4h8v2" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M19 6l-1 14H6L5 6" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else-if="name === 'bell'">
      <path d="M10.268 21a2 2 0 0 0 3.464 0" :stroke="color || 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      <path
        d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"
        :stroke="color || 'currentColor'"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </template>
  </svg>
</template>
