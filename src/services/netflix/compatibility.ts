export function getSubtitleRecoveryMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    if (/format|parse|xml|subtitle/i.test(error.message)) return `字幕文件无法读取：${error.message}`
    if (/translation|http|endpoint|service/i.test(error.message)) return `翻译服务不可用：${error.message}`
  }
  return '字幕暂时无法显示。请确认字幕轨道、文件格式或网络连接，然后重试。'
}

export function debugLog(enabled: boolean, message: string, details?: Record<string, unknown>): void {
  if (!enabled) return
  if (details) console.debug(`[FlixCue] ${message}`, details)
  else console.debug(`[FlixCue] ${message}`)
}
