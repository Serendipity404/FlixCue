<script setup lang="ts">
import type { StatusMessage } from '@/models/status'

defineProps<{
  messages: StatusMessage[]
}>()

defineEmits<{
  dismiss: [id: string]
}>()
</script>

<template>
  <div class="nbs-status-stack" aria-live="polite">
    <div v-for="message in messages" :key="message.id" class="nbs-status" :class="`nbs-status--${message.level}`" role="status">
      <span class="nbs-status__text">{{ message.message }}</span>
      <button v-if="message.dismissible" type="button" aria-label="关闭提示" @click="$emit('dismiss', message.id)">×</button>
    </div>
  </div>
</template>
