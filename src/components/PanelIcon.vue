<script setup lang="ts">
const paths = {
  subtitles: 'M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM6 11h2m4 0h6M6 15h7m3 0h2',
  playback: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 4.5 5.5 3.5-5.5 3.5z',
  volume: 'M3 9h4l5-4v14l-5-4H3zM16 9a4.5 4.5 0 0 1 0 6m3-9a8.5 8.5 0 0 1 0 12',
  style: 'M4 8V5h16v3m-8-3v15m-4 0h8',
  timing: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  translation: 'M3 5h12M9 3v2m3 0c0 5-4 10-9 12m3-9c1 4 4 6 6 7m0 6 5-12 5 12m-8-4h6',
  appearance: 'M12 3a9 9 0 1 0 0 18 2 2 0 0 0 1.6-3.3 2.2 2.2 0 0 1 1.7-3.7H18a3 3 0 0 0 3-3c0-5-4-8-9-8ZM7 12h.2M9 8h.2M14 7h.2M17 10h.2',
  advanced: 'M3 7h3m5 0h10M3 17h10m5 0h3M6 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Zm7 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
  dark: 'M21 13a9 9 0 1 1-10-10A7 7 0 0 0 21 13Z',
  light: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-4-10v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  system: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm8 14v3m-4 0h8',
  close: 'm6 6 12 12M18 6 6 18',
  check: 'm5 12 4 4L19 6',
  cloud: 'M6 18a5 5 0 0 1-.8-9.93A7 7 0 0 1 18.6 9 4.5 4.5 0 0 1 18 18m-10-4 3 3 5-6',
  upload: 'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M7 9l5-5 5 5m-5-5v12',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
}
defineProps<{ name: keyof typeof paths }>()
</script>
<template>
  <svg aria-hidden="true" class="nbs-icon" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path :d="paths[name]" />
  </svg>
</template>
