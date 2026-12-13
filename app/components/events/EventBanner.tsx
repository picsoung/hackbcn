import Link from 'next/link'
import { hubEvents, publicWindow } from '@/lib/live/event-store'
import { availability } from '@/lib/live/participation'
import { hubCopy } from '@/data/event-hub'

export default async function EventBanner({ locale }: { locale: string }) {
  const copy = hubCopy(locale)
  const active = await Promise.all(
    hubEvents.map(async (event) => {
      const timing = await publicWindow(event.slug)
      if (!timing) return null
      const state = availability(timing, Date.now())
      if (!state.resources && !state.submissions) return null
      return (
        <Link
          key={event.slug}
          className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-pixel bg-band-2 p-4 font-semibold"
          href={'/' + locale + '/events/' + event.slug + '#participate'}
        >
          {event.name}
          <span className="text-sm text-accent-alt underline underline-offset-4">
            {copy.open}
          </span>
        </Link>
      )
    }),
  )
  return <>{active}</>
}
