'use client'

import { useIntl } from '../Intl'
import type { Event } from '@/types/events'
import type { Sponsor } from '@/data/sponsors'
import type { Person } from '@/app/helpers/projects'
import Link from 'next/link'
import Image from 'next/image'
import { Disclosure } from '@headlessui/react'
import {
  CalendarIcon,
  MapPinIcon,
  ArrowLeftIcon,
  ChevronDownIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline'
import Polaroid from '../Polaroid'
import RecapVideo from './RecapVideo'
import EventTestimonialsSection from '../testimonials/EventTestimonialsSection'
import { getTestimonialsForEvent } from '@/data/testimonials'
import { withUtm } from '../../helpers/utm'
import { trackOutbound } from '../../helpers/track'
import { sponsorBookingUrl } from '@/lib/sponsorship'
import EventHub from './EventHub'
import { availability, type EventWindow } from '@/lib/live/participation'
import { hubCopy } from '@/data/event-hub'
import { getLiveEvent } from '@/lib/live/config'

// Render a small subset of markdown — inline [label](url) links — inside
// otherwise plain event copy (perks, challenge descriptions). Anything that
// isn't a well-formed http(s) link stays literal text.
function renderWithLinks(text: string): React.ReactNode {
  const regex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let key = 0
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index))
    parts.push(
      <a
        key={key++}
        href={match[2]}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent underline underline-offset-2 hover:text-inversion"
      >
        {match[1]}
      </a>
    )
    lastIndex = regex.lastIndex
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))
  return parts
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function formatDateRange(startDate: string, endDate: string) {
  const start = new Date(startDate)
  const end = new Date(endDate)
  const sameDay =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCDate() === end.getUTCDate()

  if (sameDay) {
    return `${DAYS[start.getUTCDay()]}, ${MONTHS[start.getUTCMonth()]} ${start.getUTCDate()}, ${start.getUTCFullYear()}`
  }
  const startStr = `${DAYS[start.getUTCDay()]}, ${MONTHS[start.getUTCMonth()]} ${start.getUTCDate()}`
  const endStr = `${DAYS[end.getUTCDay()]}, ${MONTHS[end.getUTCMonth()]} ${end.getUTCDate()}, ${end.getUTCFullYear()}`
  return `${startStr} – ${endStr}`
}

function formatTimeRange(startDate: string, endDate: string, timeZone = 'Europe/Madrid') {
  const start = new Date(startDate)
  const end = new Date(endDate)
  const fmt = (d: Date) =>
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone })
  return `${fmt(start)} – ${fmt(end)}`
}

function Section({
  title,
  defaultOpen = false,
  keepMounted = false,
  children,
}: {
  title: string
  defaultOpen?: boolean
  keepMounted?: boolean
  children: React.ReactNode
}) {
  return (
    <Disclosure defaultOpen={defaultOpen}>
      {({ open }) => (
        <div className="border-b border-band-2">
          <Disclosure.Button className="flex w-full items-center justify-between gap-4 py-5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
            <h2 className="text-xl font-semibold text-ink">{title}</h2>
            <ChevronDownIcon
              className={`h-5 w-5 text-ink-dim transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </Disclosure.Button>
          <Disclosure.Panel className="pb-8" unmount={!keepMounted}>
            {children}
          </Disclosure.Panel>
        </div>
      )}
    </Disclosure>
  )
}

const TIER_ORDER: Array<'supergold' | 'gold' | 'silver' | 'bronze'> = [
  'supergold',
  'gold',
  'silver',
  'bronze',
]
// Podium presentation for the top prizes: medals by rank, and — on desktop —
// stepped pedestal heights with the classic 2nd · 1st · 3rd column ordering.
const PODIUM_MEDALS = ['🥇', '🥈', '🥉']
const PODIUM_PEDESTAL_H = ['sm:h-24', 'sm:h-16', 'sm:h-10']
const PODIUM_ORDER = ['sm:order-2', 'sm:order-1', 'sm:order-3']

const TIER_SIZE: Record<string, { h: number; max: number; label: string }> = {
  supergold: { h: 80, max: 280, label: 'Founding partners' },
  gold: { h: 64, max: 220, label: 'Gold' },
  silver: { h: 52, max: 180, label: 'Silver' },
  bronze: { h: 44, max: 140, label: 'Bronze' },
  default: { h: 56, max: 200, label: 'Partners' },
}

function SponsorBlock({
  sponsors,
  communitySponsors,
  isPast,
  isHackNight,
  hackNightSponsor,
  eventSlug,
  eventName,
}: {
  sponsors: Sponsor[]
  communitySponsors: Sponsor[]
  isPast: boolean
  isHackNight: boolean
  hackNightSponsor?: string
  eventSlug: string
  eventName: string
}) {
  const intl = useIntl()
  const campaign = `hackbarna-${eventSlug}`
  const deckCampaign = `hackbarna-${eventSlug}-deck`
  // Hack nights surface their "presented by" sponsor in the hero pill; no logo block.
  if (isHackNight) return null

  const hasAny = sponsors.length > 0 || communitySponsors.length > 0

  // Past events with no data: hide entirely. No nag.
  if (isPast && !hasAny) return null

  // Future events with no data: quiet one-line CTA.
  if (!hasAny) {
    return (
      <section className="py-10 border-b border-band-2">
        <p className="text-sm text-ink-dim">
          No sponsors yet. Want to be the first?{' '}
          <a
            href={`/${intl.locale}/sponsor`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackOutbound('sponsorship_page_click', {
                event_slug: eventSlug,
                source: 'empty-state',
              })
            }
            className="font-semibold text-accent hover:text-inversion underline underline-offset-2"
          >
            {intl.t('partner.nav')}
          </a>
        </p>
      </section>
    )
  }

  const byTier = sponsors.reduce<Record<string, Sponsor[]>>((acc, s) => {
    const t = s.tier || 'default'
    if (!acc[t]) acc[t] = []
    acc[t].push(s)
    return acc
  }, {})

  return (
    <section className="py-10 border-b border-band-2">
      <h2 className="text-xl font-semibold text-ink mb-6">Sponsors</h2>
      <div className="space-y-8">
        {TIER_ORDER.map((tier) => {
          const tierSponsors = byTier[tier]
          if (!tierSponsors?.length) return null
          const { h, max, label } = TIER_SIZE[tier]
          return (
            <div key={tier}>
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-ink-dim mb-3">
                {label}
              </p>
              <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
                {tierSponsors.map((s) => (
                  <a
                    key={s.name}
                    href={withUtm(s.url, { medium: 'sponsor', campaign, content: s.tier ?? tier })}
                    target="_blank"
                    rel="noopener"
                    aria-label={s.name}
                    onClick={() =>
                      trackOutbound('sponsor_click', {
                        sponsor: s.name,
                        tier: s.tier ?? tier,
                        event_slug: eventSlug,
                        source: 'event_detail',
                      })
                    }
                    className="hb-px hb-px-sm block bg-paper px-4 py-3 transition-transform hover:-rotate-1 focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground motion-reduce:transition-none motion-reduce:hover:rotate-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={s.logo}
                      alt={s.name}
                      style={{ height: h, maxWidth: max, width: 'auto' }}
                      className="object-contain"
                    />
                  </a>
                ))}
              </div>
            </div>
          )
        })}
        {byTier['default']?.length > 0 && (
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-ink-dim mb-3">
              {TIER_SIZE['default'].label}
            </p>
            <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
              {byTier['default'].map((s) => (
                <a
                  key={s.name}
                  href={withUtm(s.url, { medium: 'sponsor', campaign, content: 'untiered' })}
                  target="_blank"
                  rel="noopener"
                  aria-label={s.name}
                  onClick={() =>
                    trackOutbound('sponsor_click', {
                      sponsor: s.name,
                      tier: 'untiered',
                      event_slug: eventSlug,
                      source: 'event_detail',
                    })
                  }
                  className="hb-px hb-px-sm block bg-paper px-4 py-3 transition-transform hover:-rotate-1 focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground motion-reduce:transition-none motion-reduce:hover:rotate-0"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={s.logo}
                    alt={s.name}
                    style={{ height: TIER_SIZE['default'].h, maxWidth: TIER_SIZE['default'].max, width: 'auto' }}
                    className="object-contain"
                  />
                </a>
              ))}
            </div>
          </div>
        )}
        {communitySponsors.length > 0 && (
          <div className="pt-6 border-t border-band-2">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-ink-dim mb-3">
              Community partners
            </p>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
              {communitySponsors.map((cs) => (
                <a
                  key={cs.name}
                  href={withUtm(cs.url, { medium: 'community-sponsor', campaign })}
                  target="_blank"
                  rel="noopener"
                  aria-label={cs.name}
                  onClick={() =>
                    trackOutbound('community_sponsor_click', {
                      sponsor: cs.name,
                      event_slug: eventSlug,
                      source: 'event_detail',
                    })
                  }
                  className="hb-px hb-px-sm flex h-[76px] w-[152px] items-center justify-center bg-paper px-4 py-3 focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground"
                >
                  {/* A fixed plate rather than a fixed height: sizing logos by
                      height alone shrinks a square mark to a third of the width
                      of a wide one. Every plate is the same box and each logo
                      scales to fit it, so they read as equal partners. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cs.logo}
                    alt={cs.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Someone reading the sponsor list is exactly who might want to join
            it, so the pitch sits here rather than at the foot of the page.
            accent-alt is deliberately the opposite channel to the Register
            button in both registers — cyan when Register is pink, pink when
            Register is cyan — so it reads as a second audience, not a
            competing primary action. */}
        {!isPast && (
          <div className="hb-px hb-px-shadow mt-2 bg-accent-alt/40 p-px">
            <div className="hb-px flex flex-col gap-5 bg-ground-raised p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                <p className="text-lg font-semibold text-ink">
                  Want your logo here?
                </p>
                <p className="mt-1.5 text-sm text-ink-dim max-w-md">
                  We build every edition with companies that want to spend a
                  weekend with the people they hire.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:flex-shrink-0">
                <a
                  href={`/${intl.locale}/sponsor`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackOutbound('sponsorship_page_click', {
                      event_slug: eventSlug,
                      source: 'sponsor-block',
                    })
                  }
                  className="hb-px inline-flex items-center gap-2 bg-accent-alt px-5 py-2.5 text-sm font-semibold text-ground transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground"
                >
                  {intl.t('partner.nav')}
                </a>
                <a
                  href={sponsorBookingUrl(`event-${eventSlug}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackOutbound('sponsor_booking_click', {
                      event_slug: eventSlug,
                      source: 'sponsor-block',
                    })
                  }
                  className="text-sm font-semibold text-ink-dim underline underline-offset-4 transition-colors hover:text-ink"
                >
                  {intl.t('partner.book')}
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function PolaroidPeopleGrid({
  people,
  emptyLabel,
  showEmpty,
}: {
  people: Person[]
  emptyLabel: string
  showEmpty: boolean
}) {
  if (people.length === 0) {
    if (!showEmpty) return null
    return <p className="text-sm text-ink-dim italic">{emptyLabel}</p>
  }
  // Alternating rotations for the polaroid hand-placed feel.
  const ROTATIONS = [-2, 2, -1, 1, -3, 3]
  // Prefer a person's public profile in a stable order; undefined leaves the
  // card non-navigating rather than a dead "#" link.
  const primaryLink = (p: Person) =>
    p.links?.linkedin || p.links?.website || p.links?.twitter || p.links?.github
  return (
    <ul className="flex flex-wrap justify-center sm:justify-start gap-x-6 gap-y-8">
      {people.map((p, i) => {
        const link = primaryLink(p)
        return (
        <li key={p.name} className="w-32">
          <Polaroid
            src={p.image?.src || '/hackbcnlogo.png'}
            alt={p.name}
            label={p.name}
            href={link}
            target={link ? '_blank' : undefined}
            rel={link ? 'noopener' : undefined}
            ariaLabel={link ? `${p.name}: view profile` : p.name}
            rotate={ROTATIONS[i % ROTATIONS.length]}
            translateY={0}
            width="w-32"
            tapeColor="alt"
            showOverlay={false}
          />
          {p.description && (
            <p className="mt-2 text-center text-[11px] text-ink-dim leading-snug px-1">
              {p.description}
            </p>
          )}
        </li>
        )
      })}
    </ul>
  )
}

export default function EventDetail({
  event,
  sponsors,
  communitySponsors,
  judges,
  mentors,
  locale,
  projectCount = 0,
  participation,
  projectsSection,
}: {
  event: Event
  sponsors: Sponsor[]
  communitySponsors: Sponsor[]
  judges: Person[]
  mentors: Person[]
  locale: string
  projectCount?: number
  participation?: {window: EventWindow; now: number}
  projectsSection?: React.ReactNode
}) {
  const intl = useIntl()
  const description = event.description?.[intl.locale] || event.description?.en || ''
  const isPast = event.past ?? new Date(event.endDate) < new Date()
  const isHackNight = event.eventType === 'hacknight'
  const liveEvent = getLiveEvent(event.slug)
  const phase = participation && availability(participation.window, participation.now)
  const activeHub = phase && !phase.archived
  const eventTestimonials = getTestimonialsForEvent(event.slug)
  const schedule = event.schedule?.[intl.locale] || event.schedule?.en || []
  const challenges = event.challenges?.[intl.locale] || event.challenges?.en || []
  const prizes = event.prizes?.[intl.locale] || event.prizes?.en || []
  // Resolve a challenge's `sponsor` name to its logo/url from this event's sponsor list.
  const sponsorByName = new Map(sponsors.map((s) => [s.name, s]))
  const eventFaq = event.faq?.[intl.locale] || event.faq?.en
  const sharedFaq = !isHackNight
    ? new Array(11)
        .fill(0)
        .map((_, i) => {
          const q = intl.t(`faq.item.${i}.title`)
          const a = intl.t(`faq.item.${i}.answer`)
          if (q === `faq.item.${i}.title`) return null
          return { q, a }
        })
        .filter((item): item is { q: string; a: string } => item !== null)
    : []
  const faq = eventFaq ?? sharedFaq

  return (
    <div className="bg-ground">
      {/* Hero */}
      <div className={isHackNight ? 'bg-ground border-b border-band-2' : 'bg-ground-raised'}>
        <div className="mx-auto max-w-4xl px-6 py-8 sm:py-16 lg:px-8">
          <Link
            href={`/${locale}/events`}
            className="mb-4 inline-flex min-h-11 items-center text-sm text-ink-dim transition-colors hover:text-ink sm:mb-8"
          >
            <ArrowLeftIcon className="h-4 w-4 mr-1" />
            {intl.t('events.backToEvents')}
          </Link>

          <div className="grid items-start gap-6 lg:grid-cols-[1fr_280px] lg:gap-10">
            <div className="contents lg:block lg:min-w-0">
              <div className="order-1 min-w-0">
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <span
                    className={`hb-px hb-px-sm inline-flex items-center px-2.5 py-0.5 text-xs font-medium ${
                      isHackNight ? 'bg-band-2 text-ink' : 'bg-accent/15 text-accent'
                    }`}
                  >
                    {isHackNight ? intl.t('events.hacknight') : intl.t('events.hackathon')}
                  </span>
                  {isHackNight && event.sponsor && (
                    <span className="hb-px hb-px-sm inline-flex items-center px-2.5 py-0.5 text-xs font-medium bg-accent/15 text-accent">
                      presented by {event.sponsor}
                    </span>
                  )}
                  {isPast && (
                    <span className="hb-px hb-px-sm inline-flex items-center px-2.5 py-0.5 text-xs font-medium bg-band-2 text-ink-dim">
                      {intl.t('events.past.label')}
                    </span>
                  )}
                </div>

                <h1 className="mb-2 break-words text-3xl font-bold text-ink sm:text-4xl">
                  {event.name}
                </h1>
                {isHackNight && event.topic && (
                  <p className="mb-6 text-base text-ink-dim sm:text-lg">{event.topic}</p>
                )}
                {!isHackNight && <div className="mb-6" />}

                <div className="space-y-3 lg:mb-6 lg:space-y-2">
                  <div className="flex items-start gap-3 text-ink-dim">
                    <CalendarIcon className="mt-0.5 h-5 w-5 shrink-0" />
                    <span className="min-w-0">
                      {formatDateRange(event.startDate, event.endDate)}
                      {isHackNight && (
                        <span className="mt-1 block sm:ml-2 sm:mt-0 sm:inline">
                          <span className="hidden sm:inline">· </span>{formatTimeRange(event.startDate, event.endDate, event.timeZone)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-start gap-3 text-ink-dim">
                    <MapPinIcon className="mt-0.5 h-5 w-5 shrink-0" />
                    <span className="min-w-0 break-words">{event.location}</span>
                  </div>
                  {event.capacity && (
                    <div className="flex items-start gap-3 text-ink-dim">
                      <UserGroupIcon className="mt-0.5 h-5 w-5 shrink-0" />
                      <span>up to {event.capacity}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="order-3 min-w-0">
                {activeHub && <Link href="#participate" className="hb-px mb-4 inline-flex min-h-12 items-center justify-center bg-accent px-5 py-3 font-semibold text-ground hover:bg-inversion">{hubCopy(locale).participate}</Link>}
                {description && (
                  <p className="mb-6 break-words text-base leading-relaxed text-ink-dim sm:mb-8 sm:text-lg">{description}</p>
                )}

                <div className="flex flex-wrap gap-3">
                  {event.registrationUrl && !isPast && !phase?.resources && (
                    <a
                      href={withUtm(event.registrationUrl, {
                        medium: 'cta',
                        campaign: `hackbarna-${event.slug}`,
                        content: 'register-hero',
                      })}
                      target="_blank"
                      rel="noopener"
                      onClick={() =>
                        trackOutbound('registration_click', {
                          event_slug: event.slug,
                          source: 'register-hero',
                        })
                      }
                      className="hb-px inline-flex items-center px-6 py-3 text-base font-semibold bg-accent text-ground hover:bg-inversion transition-colors focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground"
                    >
                      {intl.t('events.register')} →
                    </a>
                  )}
                  {((liveEvent && !liveEvent.hub) || projectCount > 0) && (
                    <Link
                      href="#projects"
                      className="hb-px inline-flex items-center px-6 py-3 text-base font-semibold bg-band-2 text-ink hover:bg-band-3 transition-colors focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {intl.t('events.viewProjects')}
                    </Link>
                  )}
                </div>
              </div>
            </div>

            {event.imageUrl && (
              <div className={activeHub && !phase?.upcoming ? 'order-2 hidden min-w-0 lg:sticky lg:top-8 lg:block' : 'order-2 min-w-0 lg:sticky lg:top-8'}>
                <div className="hb-dither hb-px hb-px-shadow">
                  <Image
                    src={event.imageUrl}
                    alt={event.name}
                    width={event.imageWidth ?? 1200}
                    height={event.imageHeight ?? 630}
                    priority
                    sizes="(min-width: 1024px) 280px, calc(100vw - 48px)"
                    className="hb-dither-img w-full h-auto"
                  />
                  <span aria-hidden="true" className="hb-dither-tex" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 lg:px-8">
        {activeHub && participation && liveEvent?.hub && <EventHub slug={event.slug} locale={locale} ideas={liveEvent.hub.ideas} {...participation} />}
        {/* Relive this edition — long-form recap or vertical Shorts (self-hides if none) */}
        <RecapVideo
          recapVideoUrl={event.recapVideoUrl}
          shorts={event.shorts}
          eventName={event.name}
          tone="night"
        />

        {/* Partners with roles (e.g. co-organizers) — surfaced above sponsors
            because a co-organizer runs the event, not just backs it. */}
        {event.partners && event.partners.length > 0 && (
          <section className="py-10 border-b border-band-2">
            <h2 className="text-xl font-semibold text-ink mb-6">Partners</h2>
            <div className="grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:flex sm:flex-wrap sm:gap-x-12 sm:gap-y-8">
              {event.partners.map((p) => {
                const inner = p.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.logo}
                    alt={p.name}
                    style={{ height: p.logoHeight ?? 36, maxWidth: '100%', width: 'auto' }}
                    className="object-contain"
                  />
                ) : (
                  <span className="text-lg font-semibold text-ground">{p.name}</span>
                )
                const cardClass = 'hb-px hb-px-sm flex h-20 w-full items-center justify-center bg-paper px-3 py-3 sm:h-24 sm:w-48 sm:px-4'
                return (
                  <div key={p.name} className="flex min-w-0 flex-col gap-2">
                    {p.url ? (
                      <a
                        href={withUtm(p.url, { medium: 'partner', campaign: `hackbarna-${event.slug}`, content: p.role })}
                        target="_blank"
                        rel="noopener"
                        aria-label={p.name}
                        onClick={() =>
                          trackOutbound('sponsor_click', {
                            sponsor: p.name,
                            tier: p.role,
                            event_slug: event.slug,
                            source: 'event_detail_partners',
                          })
                        }
                        className={`${cardClass} transition-transform hover:-rotate-1 focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground motion-reduce:transition-none motion-reduce:hover:rotate-0`}
                      >
                        {inner}
                      </a>
                    ) : (
                      <div className={cardClass}>{inner}</div>
                    )}
                    <span className="break-words font-mono text-xs uppercase tracking-[0.12em] text-ink-dim sm:tracking-[0.18em]">
                      {p.role}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Sponsors — always-visible block (or quiet empty-state CTA / suppressed for past) */}
        <SponsorBlock
          sponsors={sponsors}
          communitySponsors={communitySponsors}
          isPast={isPast}
          isHackNight={isHackNight}
          hackNightSponsor={event.sponsor}
          eventSlug={event.slug}
          eventName={event.name}
        />

        {/* Challenges — sponsored problem statements (hackathon only). Shown while
            upcoming even if empty ("announced soon"); hidden when empty + past. */}
        {!isHackNight && (challenges.length > 0 || !isPast) && (
          <Section title={intl.t('challenges.title')} keepMounted>
            {challenges.length === 0 ? (
              <p className="text-sm text-ink-dim italic">Challenges announced soon.</p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                {challenges.map((c) => {
                  const sponsor = c.sponsor ? sponsorByName.get(c.sponsor) : undefined
                  return (
                    <div
                      key={c.title}
                      className="hb-px hb-px-shadow flex flex-col gap-3 bg-ground-raised p-6"
                    >
                      {(sponsor || c.sponsor) && (
                        <div>
                          {sponsor ? (
                            <a
                              href={withUtm(sponsor.url, {
                                medium: 'challenge',
                                campaign: `hackbarna-${event.slug}`,
                                content: c.title,
                              })}
                              target="_blank"
                              rel="noopener"
                              aria-label={sponsor.name}
                              onClick={() =>
                                trackOutbound('sponsor_click', {
                                  sponsor: sponsor.name,
                                  tier: 'challenge',
                                  event_slug: event.slug,
                                  source: 'event_detail_challenges',
                                })
                              }
                              className="hb-px hb-px-sm inline-block bg-paper px-3 py-2"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={sponsor.logo}
                                alt={sponsor.name}
                                style={{ height: 28, maxWidth: 120, width: 'auto' }}
                                className="object-contain"
                              />
                            </a>
                          ) : (
                            <span className="font-mono text-xs uppercase tracking-[0.18em] text-ink-dim">
                              {c.sponsor}
                            </span>
                          )}
                        </div>
                      )}
                      <h3 className="text-lg font-semibold text-ink">{c.title}</h3>
                      <p className="text-sm text-ink-dim leading-relaxed">
                        {renderWithLinks(c.description)}
                      </p>
                      {c.details?.map((group) => (
                        <div key={group.heading}>
                          <p className="font-mono text-xs uppercase tracking-[0.18em] text-ink-dim mb-2">
                            {group.heading}
                          </p>
                          <ul className="space-y-1">
                            {group.items.map((item, i) => (
                              <li
                                key={i}
                                className="flex gap-2 text-sm text-ink-dim leading-relaxed"
                              >
                                <span aria-hidden="true" className="text-accent">
                                  ›
                                </span>
                                <span>{renderWithLinks(item)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      {c.prize && (
                        <p className="mt-auto pt-1 text-sm font-semibold text-accent">
                          🏆 {renderWithLinks(c.prize)}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Section>
        )}

        {/* Top prizes — overall awards, distinct from per-challenge prizes. */}
        {!isHackNight && (prizes.length > 0 || !isPast) && (
          <section className="py-10 border-b border-band-2">
            <h2 className="text-xl font-semibold text-ink mb-6">{intl.t('prizes.title')}</h2>
            {prizes.length === 0 ? (
              <p className="text-sm text-ink-dim italic">Prizes announced soon.</p>
            ) : (
              // 2nd · 1st · 3rd on desktop with stepped pedestals; a plain
              // 1 · 2 · 3 stack on mobile. First place's fuller perk list makes
              // the centre column naturally the tallest.
              <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-center sm:gap-4">
                {prizes.map((p, idx) => {
                  const isFirst = idx === 0
                  return (
                    <div
                      key={p.place}
                      className={`flex w-full flex-col sm:max-w-xs sm:flex-1 ${PODIUM_ORDER[idx] ?? ''}`}
                    >
                      <div
                        className={`hb-px hb-px-shadow flex flex-col gap-3 bg-ground-raised p-6 ${
                          isFirst ? 'ring-2 ring-accent' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-2xl" aria-hidden="true">
                            {PODIUM_MEDALS[idx] ?? '🏅'}
                          </span>
                          <span className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
                            {p.place}
                          </span>
                        </div>
                        {p.title && <p className="text-base font-semibold text-ink">{p.title}</p>}
                        {p.value && <p className="text-lg font-semibold text-ink">{p.value}</p>}
                        {p.description && (
                          <p className="text-sm text-ink-dim leading-relaxed">
                            {renderWithLinks(p.description)}
                          </p>
                        )}
                        {p.perks && p.perks.length > 0 && (
                          <ul className="space-y-1">
                            {p.perks.map((perk, i) => (
                              <li
                                key={i}
                                className="flex gap-2 text-sm text-ink-dim leading-relaxed"
                              >
                                <span aria-hidden="true" className="text-accent">
                                  ›
                                </span>
                                <span>{renderWithLinks(perk)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      {/* Pedestal step — desktop only; height encodes the rank. */}
                      <div
                        aria-hidden="true"
                        className={`hidden items-center justify-center bg-accent/15 text-2xl font-bold text-accent sm:flex ${
                          PODIUM_PEDESTAL_H[idx] ?? 'sm:h-10'
                        }`}
                      >
                        {idx + 1}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* Event gallery */}
        {event.gallery && event.gallery.length > 0 && (
          <section
            id="gallery"
            aria-labelledby="event-gallery-heading"
            className="scroll-mt-8 py-10 border-b border-band-2"
          >
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <h2
                id="event-gallery-heading"
                className="text-xl font-semibold text-ink"
              >
                Gallery
              </h2>
              {event.galleryCredit && (
                <p className="text-sm text-ink-dim">
                  Photos by{' '}
                  <a
                    href={event.galleryCredit.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center text-ink underline decoration-accent/50 underline-offset-4 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {event.galleryCredit.name}
                  </a>
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {event.gallery.map((photo) => (
                <a
                  key={photo.src}
                  href={photo.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-ground"
                >
                  <span
                    className="hb-px relative block aspect-[3/2] overflow-hidden bg-band-2"
                    style={
                      photo.width && photo.height
                        ? { aspectRatio: `${photo.width} / ${photo.height}` }
                        : undefined
                    }
                  >
                    <Image
                      src={photo.src}
                      alt={photo.alt}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 512px"
                      className="object-cover"
                    />
                  </span>
                </a>
              ))}
            </div>
            {event.galleryUrl && (
              <a
                href={event.galleryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex min-h-11 items-center text-sm text-ink underline decoration-accent/50 underline-offset-4 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                View full album
              </a>
            )}
          </section>
        )}

        {/* Hack-night project links */}
        {isHackNight && event.projectLinks && event.projectLinks.length > 0 && (
          <section className="py-10 border-b border-band-2">
            <h2 className="text-xl font-semibold text-ink mb-4">Projects shipped</h2>
            <ul className="space-y-2">
              {event.projectLinks.map((url, i) => (
                <li key={i}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:text-inversion underline underline-offset-2 text-sm break-all"
                  >
                    {url}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Schedule */}
        {schedule.length > 0 && (
          <Section title={intl.t('schedule.title')} defaultOpen={!isPast}>
            <div className="space-y-8">
              {schedule.map((day, i) => (
                <div key={i}>
                  <h3 className="text-lg font-semibold text-ink mb-4 pb-2 border-b border-band-2">
                    {day.title}
                  </h3>
                  <div className="space-y-4">
                    {day.sections.map((section, j) => (
                      <div key={j}>
                        <h4 className="text-sm font-medium text-accent uppercase tracking-wide mb-2">
                          {section.name}
                        </h4>
                        <ul className="space-y-1.5">
                          {section.items.map((item, k) => (
                            <li
                              key={k}
                              className="text-sm text-ink-dim pl-4 border-l border-band-2"
                            >
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* Judges — hackathon only. Default open whenever something is shown,
            including the "announced soon" placeholder for upcoming events. */}
        {!isHackNight && (judges.length > 0 || !isPast) && (
          <Section title={intl.t('judges.title')} defaultOpen>
            <PolaroidPeopleGrid
              people={judges}
              emptyLabel="Judges announced soon."
              showEmpty={!isPast}
            />
          </Section>
        )}

        {/* Mentors — hackathon only. Same default-open rule. */}
        {!isHackNight && (mentors.length > 0 || !isPast) && (
          <Section title={intl.t('mentors.title')} defaultOpen>
            <PolaroidPeopleGrid
              people={mentors}
              emptyLabel="Mentors signing on. Know one we should call? team@hackbarna.com"
              showEmpty={!isPast}
            />
          </Section>
        )}

        {/* Event-specific FAQ takes precedence; legacy hackathons use shared copy. */}
        {faq.length > 0 && (
          <Section title={intl.t('faq.title')}>
            <div className="space-y-0 divide-y divide-band-2">
              {faq.map((item, i) => (
                <Disclosure key={i}>
                  {({ open }) => (
                    <div>
                      <Disclosure.Button className="flex w-full items-center justify-between py-4 text-left">
                        <span className="text-sm font-medium text-ink">{item.q}</span>
                        <ChevronDownIcon
                          className={`h-4 w-4 text-ink-dim flex-shrink-0 ml-4 transition-transform ${open ? 'rotate-180' : ''}`}
                        />
                      </Disclosure.Button>
                      <Disclosure.Panel className="pb-4 text-sm text-ink-dim">
                        {item.a}
                      </Disclosure.Panel>
                    </div>
                  )}
                </Disclosure>
              ))}
            </div>
          </Section>
        )}

        {/* Bottom CTA — repeat register button when future + has registration link */}
        {event.registrationUrl && !isPast && !phase?.resources && (
          <div className="py-12 text-center">
            <p className="text-lg text-ink mb-4">{intl.t('signupCTA.description')}</p>
            <a
              href={withUtm(event.registrationUrl, {
                medium: 'cta',
                campaign: `hackbarna-${event.slug}`,
                content: 'register-bottom',
              })}
              target="_blank"
              rel="noopener"
              onClick={() =>
                trackOutbound('registration_click', {
                  event_slug: event.slug,
                  source: 'register-bottom',
                })
              }
              className="hb-px inline-flex items-center px-8 py-4 text-lg font-semibold bg-accent text-ground hover:bg-inversion transition-colors focus-visible:outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ground"
            >
              {intl.t('events.register')} →
            </a>
          </div>
        )}
        {eventTestimonials.length > 0 && (
          <EventTestimonialsSection
            posts={eventTestimonials}
            locale={locale}
            eventSlug={event.slug}
          />
        )}
        {projectsSection}
      </div>
    </div>
  )
}
