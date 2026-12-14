'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { hubCopy } from '@/data/event-hub'
import type { accountEvents } from '@/lib/live/event-store'
import {
  availability,
  eventTime,
  groupAccountEvents,
  type EntryLink,
} from '@/lib/live/participation'
import { accountButton, accountSecondary } from '../auth/account-styles'

type Events = Awaited<ReturnType<typeof accountEvents>>

// A tab opened before check-in should offer the form as soon as the event opens.
function useEventTime(events: Events, initial: number) {
  const [now, setNow] = useState(initial)
  useEffect(() => {
    const boundaries = events
      .flatMap(({ timing }) => [timing.starts, timing.ends, timing.closes])
      .sort((a, b) => a - b)
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      const next = boundaries.find((time) => time > current)
      if (next) timer = setTimeout(update, Math.min(next - current, 2147483647))
    }
    update()
    window.addEventListener('focus', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
    }
  }, [events])
  return now
}

export default function ProjectEvents({
  events,
  drafts,
  locale,
  verified,
  now: initial,
}: {
  events: Events
  drafts: Pick<EntryLink, 'id' | 'name' | 'eventSlug'>[]
  locale: string
  verified: boolean
  now: number
}) {
  const now = useEventTime(events, initial)
  const { active, upcoming } = groupAccountEvents(events, now)
  const t = hubCopy(locale)
  const base = '/' + locale + '/events'
  return (
    <>
      {[
        { title: t.activeEvents, rows: active },
        { title: t.upcomingEvents, rows: upcoming },
      ].map(
        ({ title, rows }) =>
          rows.length > 0 && (
            <section key={title} aria-label={title} className="mt-8">
              <h2 className="mb-3 text-xl font-semibold">{title}</h2>
              <ul className="divide-y divide-ink/15 rounded-pixel bg-band-2 px-4 sm:px-5">
                {rows.map(({ slug, name, image, timing }) => {
                  const state = availability(timing, now)
                  const when = state.upcoming ? timing.starts : timing.closes
                  const path = base + '/' + slug
                  return (
                    <li
                      key={slug}
                      className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:py-5"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        {image && (
                          <Image
                            unoptimized
                            src={image}
                            alt=""
                            width={72}
                            height={72}
                            className="h-16 w-16 shrink-0 rounded-pixel object-cover sm:h-[72px] sm:w-[72px]"
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="break-words text-lg font-semibold leading-6">
                            {name}
                          </h3>
                          <p className="mt-1 text-sm leading-5 text-ink-dim">
                            {timing.enabled ? (
                              <>
                                {state.upcoming ? t.opens : t.closes}{' '}
                                <time dateTime={new Date(when).toISOString()}>
                                  {eventTime(when, locale, timing.zone)} ·{' '}
                                  {timing.zone}
                                </time>
                              </>
                            ) : (
                              t.closed
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-3 sm:gap-5">
                        <Link
                          className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:text-accent-alt focus-visible:outline-accent"
                          href={path + '#participate'}
                        >
                          {t.open}
                        </Link>
                        {state.submissions && verified && (
                          <a
                            className={accountButton + ' grow sm:grow-0'}
                            href={path + '/submit'}
                            aria-label={
                              active.length > 1
                                ? t.newProject + ' · ' + name
                                : undefined
                            }
                          >
                            <Plus aria-hidden="true" size={17} />
                            {t.newProject}
                          </a>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ),
      )}
      {!active.length && !upcoming.length && (
        <p className="mt-6 text-sm text-ink-dim">
          {t.noneOpen}{' '}
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4"
            href={base}
          >
            {t.browse}
          </Link>
        </p>
      )}
      {drafts.length > 0 && (
        <section aria-label={t.drafts} className="mt-8">
          <h2 className="text-xl font-semibold">{t.drafts}</h2>
          <ul className="divide-y divide-ink/15">
            {drafts.map((entry) => {
              const event = events.find((e) => e.slug === entry.eventSlug)
              const editable =
                event && availability(event.timing, now).submissions
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold">{entry.name}</h3>
                    <p className="text-sm text-ink-dim">
                      {event?.name}
                      {!editable && ' · ' + t.closed}
                    </p>
                  </div>
                  <a
                    className={accountSecondary}
                    href={
                      base + '/' + entry.eventSlug + '/submit?draft=' + entry.id
                    }
                  >
                    {editable ? t.resume : t.viewDraft}
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
