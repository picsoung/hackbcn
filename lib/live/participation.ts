import { hubCopy } from '@/data/event-hub'
import type { LiveEvent } from './config'
import type { ProjectEditContent } from '../projects/edit-content'

export type SponsorAnswer = { name: string; used: boolean }
export type EntryDraft = ProjectEditContent & {
  sponsorUsage?: SponsorAnswer[]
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
// Keep accepting projects after the event ends. A paused event can still offer
// check-in during the event, but must never show a link to create a project.
export function groupAccountEvents<T extends { timing: EventWindow }>(
  events: T[],
  now: number,
) {
  const active: T[] = [],
    upcoming: T[] = []
  for (const event of events) {
    const state = availability(event.timing, now)
    if (state.submissions || state.resources) active.push(event)
    else if (state.upcoming) upcoming.push(event)
  }
  active.sort((a, b) => a.timing.closes - b.timing.closes)
  upcoming.sort((a, b) => a.timing.starts - b.timing.starts)
  return { active, upcoming }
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
export function editDeadline(
  timing: Pick<EventWindow, 'closes' | 'zone'>,
  locale: string,
) {
  const deadline = eventTime(timing.closes, locale, timing.zone)
  return hubCopy(locale).editUntil.replace(
    '{deadline}',
    deadline + ' (' + timing.zone + ')',
  )
}

export const resourceNames = ['lovable', 'hanse', 'wifi'] as const
export type ResourceName = (typeof resourceNames)[number]
export type Perks = Partial<Record<ResourceName, string>>
export type EntryLink = {
  id: string
  eventSlug: string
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
