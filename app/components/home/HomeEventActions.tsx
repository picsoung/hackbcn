'use client'

import Link from 'next/link'
import type { HomeEvent } from '@/lib/homepage'
import { withUtm } from '../../helpers/utm'
import { trackOutbound } from '../../helpers/track'
import { useIntl } from '../Intl'

export default function HomeEventActions({
  event,
  placement,
}: {
  event: HomeEvent
  placement: 'hero' | 'upcoming'
}) {
  const intl = useIntl()
  const card = placement === 'upcoming'
  const source = `register-home-${placement}`
  const focus =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent'

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold">
      <Link
        href={`/${intl.locale}/events/${event.slug}`}
        aria-label={`${intl.t('events.viewDetails')}: ${event.name}`}
        className={`group/details ${focus} ${card ? 'after:absolute after:inset-0' : ''}`}
      >
        <span className="hb-px flex min-h-11 items-center justify-center bg-accent px-3 py-2 text-center text-ground transition-colors group-hover/details:bg-inversion sm:px-5">
          {intl.t('events.viewDetails')}
        </span>
      </Link>
      {event.registrationUrl && (
        <a
          href={withUtm(event.registrationUrl, {
            medium: 'cta',
            campaign: `hackbarna-${event.slug}`,
            content: source,
          })}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackOutbound('registration_click', {
              event_slug: event.slug,
              source,
            })
          }
          className={`relative inline-flex min-h-11 items-center text-ink underline underline-offset-4 hover:text-accent ${focus}`}
          aria-label={`${intl.t('events.register')}: ${event.name}`}
        >
          {intl.t('events.register')}
        </a>
      )}
    </div>
  )
}
