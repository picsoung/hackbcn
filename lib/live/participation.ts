import type { LiveEvent } from './config'
import type { ProjectEditContent } from '../projects/edit-content'

export type EntryDraft = ProjectEditContent & {
  credit: string
  teammates: string[]
  publish: boolean
  demo: boolean
}
export type EventWindow = {
  starts: number
  ends: number
  demos: number
  closes: number
  zone: string
  enabled: boolean
}
export function eventWindow(
  hub: NonNullable<LiveEvent['hub']>,
  settings: { enabled: boolean; closesAt: Date | null },
): EventWindow {
  const ends = Date.parse(hub.endsAt)
  return {
    starts: Date.parse(hub.startsAt),
    ends,
    demos: Date.parse(hub.demosAt),
    closes: settings.closesAt?.getTime() ?? ends + 24 * 3600000,
    zone: hub.zone,
    enabled: settings.enabled,
  }
}
export function availability(window: EventWindow, now: number) {
  const started = now >= window.starts
  const submissions = window.enabled && started && now < window.closes
  return {
    submissions,
    resources: started && now < window.ends,
    demos: submissions && now < window.demos,
    upcoming: !started,
    archived: now >= Math.max(window.closes, window.ends),
  }
}
export function eventTime(
  at: number,
  locale: string,
  zone: string,
  withDay = true,
) {
  return new Intl.DateTimeFormat(locale, {
    ...(withDay ? ({ day: 'numeric', month: 'short' } as const) : {}),
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: zone,
  }).format(at)
}
export const resourceNames = ['lovable', 'hanse', 'wifi'] as const
export type ResourceName = (typeof resourceNames)[number]
export type Perks = Partial<Record<ResourceName, string>>
export type EntryLink = {
  id: string
  name: string
  projectKey: string
  submitted: boolean
  demo: boolean
  status: 'pending' | 'approved' | 'rejected' | null
}
export type ParticipantInfo = {
  verified: boolean
  perks: Perks
  available: ResourceName[]
  entries: EntryLink[]
  limited?: boolean
}
export function editPath(locale: string, key: string) {
  return (
    '/' + locale + '/account/projects/edit?project=' + encodeURIComponent(key)
  )
}
