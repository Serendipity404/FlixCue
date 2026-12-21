import type { QualityPreference, ResolutionKey } from '@/models/settings'

export interface Resolution {
  key: ResolutionKey
  width: number
  height: number
  label: string
}

function dimension(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 10 && value <= 9999
}

export function resolution(width: unknown, height: unknown): Resolution | undefined {
  if (!dimension(width) || !dimension(height)) return
  // Wide-aspect films can omit the letterbox pixels. Keep the exact size in the details.
  const label = (width === 3840 || width === 4096) && height >= 1440 && height <= 2160 ? '4K'
    : width === 2560 && height >= 960 && height <= 1440 ? '2K' : `${height}p`
  return { key: `${width}x${height}`, width, height, label }
}

export function preferenceSize(key: QualityPreference) {
  const [width, height] = key.split('x').map(Number)
  return resolution(width, height)
}

export function qualityLabel(key: QualityPreference) {
  if (key === 'highest') return '优先最高可用画质'
  if (key === 'auto') return 'Netflix 自动'
  const size = preferenceSize(key)!
  return `${size.label} · ${size.width} × ${size.height}`
}

export function availableResolutions(streams: Array<{ width: number, height: number }>) {
  const sizes = new Map<ResolutionKey, Resolution>()
  for (const stream of streams) {
    const size = resolution(stream?.width, stream?.height)
    if (size) sizes.set(size.key, size)
  }
  return [...sizes.values()].sort((a, b) => b.width * b.height - a.width * a.height || b.height - a.height)
}
