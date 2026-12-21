<script setup lang="ts">
import type { LayoutSettings } from '@/models/settings'
import SubtitleLines from './SubtitleLines.vue'

defineProps<{ settings: LayoutSettings }>()
</script>
<template>
  <figure class="nbs-preview" aria-label="字幕预览">
    <svg aria-hidden="true" viewBox="0 0 680 180" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="nbs-sky" x2="0%" y2="100%">
          <stop stop-color="#14213e"/><stop offset=".43" stop-color="#65699c"/><stop offset=".72" stop-color="#ffa89b"/><stop offset="1" stop-color="#ffd19c"/>
        </linearGradient>
        <radialGradient id="nbs-sun"><stop stop-color="#ffcf93" stop-opacity=".95"/><stop offset="1" stop-color="#ff8b75" stop-opacity="0"/></radialGradient>
        <linearGradient id="nbs-lake" x2="0%" y2="100%"><stop stop-color="#9092b4"/><stop offset="1" stop-color="#162643"/></linearGradient>
        <path id="nbs-pine" d="M0 0l-3 10 2-1-4 9 3-1-5 9 6-2v4h2v-4l6 2-5-9 3 1-4-9 2 1z"/>
      </defs>
      <path fill="url(#nbs-sky)" d="M0 0h680v180H0z"/>
      <ellipse cx="483" cy="72" rx="157" ry="99" fill="url(#nbs-sun)"/>
      <circle cx="483" cy="72" r="19" fill="#ffe6ba"/>
      <path stroke="#fff" opacity=".65" stroke-linecap="round" stroke-width="1.4" d="M90 55h.2M150 23h.3M200 12h.1M371 34h.1M502 22h.1M550 42h.3M330 21h.1M425 14h.1M589 34h.2M262 47h.1M298 21h.1M355 9h.1M637 48h.1"/>
      <path fill="#ffd9c2" opacity=".45" d="M289 66l75-3 76 4-39 1zm126 10 61-3 99 4-61 1zM71 49l118-3 99 4-94 1z"/>
      <path fill="#64618c" d="M0 126L95 68l57 23 46-15 46 15 38-17 46 12 40-26 72 37 26-15 47 4 59-27 45 12 63-13v79H0z"/>
      <path fill="#43496e" d="M0 71l66 19 86-49 27 16 13-3 53 41 41-7 59 25 62-18 6-5 17 3 44-6 18 6 56-42 18 13 50-27 64 25v67H0z"/>
      <path fill="#efc1bf" opacity=".77" d="M95 74l57-33 27 16 13-3 31 24-30-17-5 7-10-9-26-13-20 21 6-12zm422 1 31-24 18 13 50-27-13 16-12 1-19 14-16-4-9-7-10 12 1-6z"/>
      <path fill="url(#nbs-lake)" d="M0 111h680v69H0z"/>
      <path fill="#1f3050" d="M0 60l55 2 42 22 89 15 88 13-97 7L0 126zm680-6-62 21-26-1-58 25-71 15 98 10 119 8z"/>
      <path fill="none" stroke="#ffd7b1" opacity=".42" d="M435 114h45m-64 4h78m-63 4h35m-12 5h20m-5 6h33m-275-9h52m-65 7h19m110-5h51m26 17h76"/>
      <g fill="#0f1d33">
        <path d="M0 77l65 15 50 26 30 9 28 1 37 10-101 11-109 24zm680-1-27 4-60 32-12 15-62 3-28 8 189 43z"/>
        <use v-for="i in 36" :key="i" href="#nbs-pine" :transform="`translate(${i*4-8} ${61+i*2-(i*7%17)}) scale(${1.6-i*.03})`"/>
        <use v-for="i in 33" :key="i" href="#nbs-pine" :transform="`translate(${688-i*4} ${53+i*2.5-(i*13%23)}) scale(${1.8-i*.04})`"/>
      </g>
      <path fill="#081324" d="M0 109q46 10 98 45l55 12 116 14H0zm680 5-74 26-32 3-24 17-107 20h237z"/>
    </svg>
    <figcaption>效果预览</figcaption>
    <SubtitleLines :settings="settings" original="Look at the sky." translation="抬头看看天空。" />
  </figure>
</template>
