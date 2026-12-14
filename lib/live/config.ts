/**
 * Events that have a live project wall. Only slugs listed here accept submissions and votes,
 * so random /events/<slug>/wall URLs can't create orphan data.
 *
 * Kept as plain data (not read from events/*.mdx) so the dynamic routes don't depend on
 * MDX files being bundled into the serverless function.
 */
export type LiveEvent = {
  slug: string
  name: string
  date: string
  venue: string
  registrationUrl: string
  image?: string
  hashtag: string
  /** Set to false after the event to freeze the wall: no new submissions or votes. */
  open: boolean
  /** Account-based submissions have a separate window. They never enable legacy votes. */
  hub?: {
    startsAt: string
    endsAt: string
    demosAt: string
    demoAccess?: 'member' | 'check-in'
    zone: string
    lovable?: { url: string; access: 'member' | 'check-in' }
    ideas: import('@/data/event-hub').Idea[]
  }
  /** Removed test entries stay out of public pages, including after an import replay. */
  hiddenProjectSlugs?: string[]
}

export const LIVE_EVENTS: Record<string, LiveEvent> = {
  'hack-your-gift-2026': {
    slug: 'hack-your-gift-2026',
    name: 'Hack Your Gift',
    date: 'Mon 14 Dec 2026 · 17:30',
    venue: 'Itnig, Carrer de Pujades 100, Barcelona',
    registrationUrl: 'https://luma.com/yhqk9e81',
    image: '/events/hack-your-gift-2026/poster.jpg',
    hashtag: 'HackBarna',
    open: false,
    hub: {
      startsAt: '2026-12-14T17:30:00+01:00',
      endsAt: '2026-12-14T22:00:00+01:00',
      demosAt: '2026-12-14T20:15:00+01:00',
      demoAccess: 'member',
      zone: 'Europe/Madrid',
      lovable: { url: 'https://go.nicolas.dev/aqmQJEq', access: 'member' },
      ideas: ['bingo', 'tickets', 'tio', 'quiz'],
    },
  },
  'hacknight-5-jevathon-2026': {
    slug: 'hacknight-5-jevathon-2026',
    name: 'HackNight #5: Jev-a-thon',
    date: 'Tue 10 Nov 2026 · 17:30',
    venue: 'Itnig, Carrer de Pujades 100, Barcelona',
    registrationUrl: 'https://luma.com/fd8y5zmb',
    image:
      'https://images.lumacdn.com/uploads/dt/b80574ad-a7fa-468e-b802-c1da23ea9c47.jpg',
    hashtag: 'HackNightBCN',
    open: false,
    hiddenProjectSlugs: ['kiki'],
  },
}

export function getLiveEvent(slug: string): LiveEvent | null {
  return Object.hasOwn(LIVE_EVENTS, slug) ? LIVE_EVENTS[slug] : null
}

export function isHiddenProject(eventSlug: string, projectSlug: string) {
  return (
    getLiveEvent(eventSlug)?.hiddenProjectSlugs?.includes(projectSlug) ?? false
  )
}

export function wallPath(locale: string, eventSlug: string, project?: string) {
  return project
    ? `/${locale}/events/${eventSlug}/projects/${project}`
    : `/${locale}/events/${eventSlug}#projects`
}
