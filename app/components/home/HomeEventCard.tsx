'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { HomeEvent } from '@/lib/homepage'
import HomeEventActions from './HomeEventActions'
import { useIntl } from '../Intl'

export default function HomeEventCard({
  event,
  upcoming = false,
}: {
  event: HomeEvent
  upcoming?: boolean
}) {
  const intl = useIntl()
  const eventHref = `/${intl.locale}/events/${event.slug}`
  const title = event.name
    .replace(/^HackBarna\s+/, '')
    .replace(/\s*[—–]\s*Powered by\s*/i, ' · ')
    .replace(/\s+powered by.*$/i, '')

  const card = (
    <article className="hb-px relative h-full bg-band-2 p-px transition-colors group-hover:bg-accent group-focus-visible:bg-accent">
      <div className="hb-px flex h-full flex-col bg-ground-raised">
        <div className="relative flex aspect-square items-center justify-center bg-band-2">
          {event.imageUrl ? (
            <Image
              src={event.imageUrl}
              alt=""
              fill
              sizes={
                upcoming
                  ? '(min-width: 1024px) 390px, (min-width: 640px) 45vw, 90vw'
                  : '(min-width: 1024px) 390px, 45vw'
              }
              className="object-cover"
            />
          ) : (
            <span className="text-xl font-bold text-ink">HackBarna</span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-3 sm:p-5">
          <p className="text-xs leading-relaxed text-ink-dim">
            <time dateTime={event.startDate}>{event.dateLabel}</time>
          </p>
          <h3 className="mt-2 text-base font-semibold leading-snug text-ink group-hover:text-accent group-hover:underline group-hover:underline-offset-4 group-focus-visible:text-accent group-focus-visible:underline group-focus-visible:underline-offset-4 sm:text-xl">
            {title}
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-ink-dim sm:text-sm">
            {event.location}
          </p>
          {upcoming && (
            <div className="mt-auto pt-4">
              <HomeEventActions event={event} placement="upcoming" />
            </div>
          )}
        </div>
      </div>
    </article>
  )

  if (upcoming) return card

  return (
    <Link
      href={eventHref}
      aria-label={event.name}
      className="group block h-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      {card}
    </Link>
  )
}
