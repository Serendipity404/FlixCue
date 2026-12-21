import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { PlayerSnapshot } from '@/models/settings'
import { PlayerDetector, getPlayerSnapshot } from '@/services/netflix/playerDom'

export function usePlayer() {
  const snapshot = ref<PlayerSnapshot>(getPlayerSnapshot())
  const detector = new PlayerDetector()
  let unsubscribe: (() => void) | undefined

  onMounted(() => {
    unsubscribe = detector.subscribe((next) => {
      snapshot.value = next
    })
    detector.start()
  })

  onBeforeUnmount(() => {
    unsubscribe?.()
    detector.stop()
  })

  return {
    snapshot,
    detector,
  }
}
