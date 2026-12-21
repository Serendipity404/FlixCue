export type StatusLevel = 'info' | 'success' | 'warning' | 'error'

export interface StatusMessage {
  id: string
  level: StatusLevel
  message: string
  dismissible: boolean
  createdAt: number
}
