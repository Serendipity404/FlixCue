import { ref } from 'vue'
import type { StatusLevel, StatusMessage } from '@/models/status'

let nextId = 1

export function useStatusMessages() {
  const messages = ref<StatusMessage[]>([])
  const timers = new Map<string, number>()

  function dismiss(id: string): void {
    const timer = timers.get(id)
    if (timer !== undefined) window.clearTimeout(timer)
    timers.delete(id)
    messages.value = messages.value.filter((message) => message.id !== id)
  }

  function push(message: string, level: StatusLevel = 'info', durationMs = 6000): string {
    const id = `status-${nextId++}`
    messages.value.push({
      id,
      level,
      message,
      dismissible: true,
      createdAt: Date.now(),
    })
    if (durationMs > 0) timers.set(id, window.setTimeout(() => dismiss(id), durationMs))
    return id
  }

  function clear(): void {
    for (const timer of timers.values()) window.clearTimeout(timer)
    timers.clear()
    messages.value = []
  }

  return { messages, push, dismiss, clear }
}
