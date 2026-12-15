import { randomUUID } from 'node:crypto'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { getCurrentIdentity } from '@/lib/auth/identity-server'
import { getCommunityProfile } from '@/lib/community/profile-store'
import { hubCopy } from '@/data/event-hub'
import { availability, editPath, eventTime } from '@/lib/live/participation'
import { readEntry } from '@/lib/live/entries'
import { sponsorQuestions } from '@/lib/live/sponsor-questions'
import { publicWindow, canRequestDemo } from '@/lib/live/event-store'
import { getDb } from '@/db'
import AuthShell from '../auth/AuthShell'
import SubmitHack from './SubmitHack'

export default async function SubmissionPage({
  slug,
  locale,
  id,
}: {
  slug: string
  locale: string
  id?: string
}) {
  const path = '/' + locale + '/events/' + slug
  const timing = await publicWindow(slug),
    now = Date.now(),
    t = hubCopy(locale)
  if (!timing) notFound()
  const state = availability(timing, now)
  if (!id && !state.submissions)
    return (
      <AuthShell>
        <h1 className="mb-5 text-2xl font-bold">
          {state.upcoming
            ? t.opens +
              ' ' +
              eventTime(timing.starts, locale, timing.zone) +
              ' · ' +
              timing.zone
            : t.closed}
        </h1>
        <Link className="underline" href={path}>
          {t.open}
        </Link>
      </AuthShell>
    )
  const user = await getCurrentIdentity()
  if (!user)
    redirect(
      '/' +
        locale +
        '/auth?next=' +
        encodeURIComponent(
          path + '/submit' + (id ? '?draft=' + encodeURIComponent(id) : ''),
        ),
    )
  if (!user.emailVerified || !user.email)
    return (
      <AuthShell>
        <p>{t.verify}</p>
      </AuthShell>
    )
  const entry = id ? await readEntry(user, slug, id) : null
  if (id && !entry) notFound()
  if (entry?.submittedAt) redirect(editPath(locale, entry.projectKey))
  const [profile, demoEligible] = await Promise.all([
    getCommunityProfile(user),
    canRequestDemo(getDb(), user, slug),
  ])
  const name = profile.displayName
  const initial = entry?.draft ?? {
    name: '',
    description: '',
    website: '',
    video: '',
    image: '',
    credit:
      name.includes('@') || name === 'HackBarna member'
        ? ''
        : name.slice(0, 80),
    teammates: [],
    demo: false,
    publish: false,
  }
  return (
    <AuthShell wide>
      <SubmitHack
        sponsors={sponsorQuestions(slug)}
        key={entry?.id ?? slug}
        slug={slug}
        locale={locale}
        id={entry?.id ?? randomUUID()}
        projectKey={entry?.projectKey}
        revision={entry?.revision ?? 0}
        schedule={timing}
        now={now}
        initial={initial}
        demoEligible={demoEligible}
      />
    </AuthShell>
  )
}
