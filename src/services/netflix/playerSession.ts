// A preview and a preloaded next episode can coexist with the feature.
export interface PlayerSession {
  getMovieId(): string | number
}

interface PlayerPage {
  netflix?: { appContext: { state: { playerApp: { getAPI(): { videoPlayer: {
    getAllPlayerSessionIds(): string[]
    getVideoPlayerBySessionId(id: string): PlayerSession
  } } } } } }
}

export function findSession<T>(page: Window | undefined, episodeKey: string, select: (session: PlayerSession) => T | undefined) {
  if (!page || !episodeKey) return
  try {
    const api = (page as PlayerPage).netflix?.appContext.state.playerApp.getAPI().videoPlayer
    if (!api) return
    for (const id of api.getAllPlayerSessionIds()) {
      try {
        const player = api.getVideoPlayerBySessionId(id)
        if (String(player.getMovieId()) !== episodeKey) continue
        const result = select(player)
        if (result !== undefined) return result
      } catch { /* A session can disappear during SPA navigation. */ }
    }
  } catch { /* The player API may not be ready yet. */ }
}
