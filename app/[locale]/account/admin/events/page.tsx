import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import AccountWorkspace from '@/app/components/auth/AccountWorkspace'
import { getCurrentIdentity } from '@/lib/auth/identity-server'
import { isProjectOrganiser } from '@/lib/projects/ownership'
import { eventAdmin, hubEvents } from '@/lib/live/event-store'
import { hubCopy } from '@/data/event-hub'
import EventConsole from '@/app/components/events/EventConsole'
import { accountSecondary } from '@/app/components/auth/account-styles'
export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false } }
export default async function AdminEvents({
  params: { locale },
  searchParams,
}: {
  params: { locale: string }
  searchParams: { event?: string }
}) {
  const path = '/' + locale + '/account/admin/events'
  const user = await getCurrentIdentity()
  if (!user)
    redirect(
      '/' +
        locale +
        '/auth?next=' +
        encodeURIComponent(
          path +
            (searchParams.event
              ? '?event=' + encodeURIComponent(searchParams.event)
              : ''),
        ),
    )
  if (!isProjectOrganiser(user)) notFound()
  const event = searchParams.event
    ? hubEvents.find((e) => e.slug === searchParams.event)
    : hubEvents[0]
  if (!event) notFound()
  const data = await eventAdmin(user, event.slug)
  return (
    <AccountWorkspace locale={locale} active="organiser" organiser>
      <nav className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-3 text-2xl font-bold">{hubCopy(locale).admin}</h1>
        {hubEvents.map((e) => (
          <Link
            className={accountSecondary}
            key={e.slug}
            href={path + '?event=' + e.slug}
            aria-current={e.slug === event.slug ? 'page' : undefined}
          >
            {e.name}
          </Link>
        ))}
      </nav>
      <EventConsole
        key={event.slug + ':' + data.revision}
        data={data}
        locale={locale}
        slug={event.slug}
      />
    </AccountWorkspace>
  )
}
