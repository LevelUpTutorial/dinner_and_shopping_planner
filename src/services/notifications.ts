import { SUPERMARKETS } from '../constants/markets'
import type { RadarMatch, SupermarketId } from '../types'
import { formatEuro } from '../utils/dateAndFormat'

export type NotificationPermissionStatus = NotificationPermission | 'unsupported'

export function getNotificationPermissionStatus(): NotificationPermissionStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  return window.Notification.permission
}

export async function requestNotificationPermission(): Promise<NotificationPermissionStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  try {
    return await window.Notification.requestPermission()
  } catch {
    return window.Notification.permission
  }
}

export function sendRadarHitNotification(
  market: SupermarketId,
  matches: RadarMatch[],
): boolean {
  if (matches.length === 0) return false
  if (getNotificationPermissionStatus() !== 'granted') return false

  try {
    const marketName = SUPERMARKETS[market].name
    const title =
      matches.length === 1
        ? `🎯 Radar-Treffer bei ${marketName}!`
        : `🎯 ${matches.length} Radar-Treffer bei ${marketName}!`

    const preview = matches
      .slice(0, 3)
      .map((m) => `${m.offer.name ?? m.offer.title} (${formatEuro(m.offer.price)})`)
      .join(', ')
    const extra = matches.length > 3 ? ` +${matches.length - 3} weitere` : ''

    new window.Notification(title, {
      body: `${preview}${extra}`,
      icon: './icon.svg',
      badge: './icon.svg',
      tag: `radar-hit-${market}`,
    })
    return true
  } catch {
    return false
  }
}
