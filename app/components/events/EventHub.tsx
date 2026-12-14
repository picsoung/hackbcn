'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '../auth/AuthProvider'
import {
  accountButton,
  accountField,
  accountSecondary,
} from '../auth/account-styles'
import { accountWorkspaceCopy } from '@/data/account-workspace'
import { projectManagementCopy } from '@/data/project-management'
import { hubCopy, type Idea } from '@/data/event-hub'
import {
  availability,
  editPath,
  eventTime,
  type EventWindow,
  type ParticipantInfo,
} from '@/lib/live/participation'
import { getLiveEvent } from '@/lib/live/config'
import { eventRequest } from './participation-api'

function Copy({
  value,
  locale,
  secret = false,
}: {
  value: string
  locale: string
  secret?: boolean
}) {
  const [copied, setCopied] = useState(false),
    ref = useRef<HTMLSpanElement>(null),
    t = hubCopy(locale)
  return (
    <div
      className={
        'my-3 flex flex-wrap items-center justify-between gap-3 bg-band-2 p-3 ' +
        (secret ? 'ph-no-capture ph-mask' : '')
      }
    >
      <span
        ref={ref}
        className={
          'min-w-0 flex-1 select-all break-words ' +
          (secret ? 'font-mono' : 'basis-60')
        }
      >
        {value}
      </span>
      <button
        type="button"
        className={accountSecondary}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
          } catch {
            if (ref.current)
              window.getSelection()?.selectAllChildren(ref.current)
          }
        }}
      >
        {copied ? t.copied : t.copy}
      </button>
    </div>
  )
}
function Credit({
  locale,
  info,
  schedule,
  slug,
  onUnlock,
}: {
  locale: string
  info: ParticipantInfo
  slug: string
  schedule: EventWindow
  onUnlock: (v: ParticipantInfo) => void
}) {
  const t = hubCopy(locale),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  if (info.verified)
    return (
      <p className="text-sm font-semibold text-accent-alt">✓ {t.verified}</p>
    )
  return (
    <details>
      <summary className="cursor-pointer py-3 text-sm font-medium">
        {t.venueCheckIn}
      </summary>
      <form
        className="ph-no-capture ph-mask space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          const code = new FormData(e.currentTarget).get('code')
          setBusy(true)
          setError('')
          try {
            const response = await eventRequest<ParticipantInfo>(slug, locale, {
              action: 'unlock',
              code,
            })
            if (!response.verified)
              setError(response.limited ? t.limit : t.wrong)
            else if (availability(schedule, Date.now()).resources)
              onUnlock(response)
          } catch (err) {
            setError((err as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <p className="text-sm text-ink-dim">{t.roomHelp}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-medium">
            {t.room}
            <input
              required
              maxLength={32}
              type="text"
              id="event-room-code"
              name="code"
              autoComplete="off"
              autoCapitalize="characters"
              className={accountField + ' scroll-mt-24 uppercase'}
            />
          </label>
          <button disabled={busy} className={accountSecondary}>
            {t.unlock}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-accent">
            {error}
          </p>
        )}
      </form>
    </details>
  )
}

export default function EventHub({
  slug,
  locale,
  window: times,
  now: initial,
  ideas,
}: {
  slug: string
  locale: string
  window: EventWindow
  now: number
  ideas: Idea[]
}) {
  const t = hubCopy(locale),
    ui = accountWorkspaceCopy(locale),
    { user, loading } = useAuth()
  const [now, setNow] = useState(initial),
    [session, setSession] = useState<{
      account: string
      info: ParticipantInfo
    } | null>(null)
  const [error, setError] = useState(''),
    [retry, setRetry] = useState(0)
  const access = availability(times, now)
  const base = '/' + locale + '/events/' + slug
  const valid = user?.emailVerified && user.email ? user.id : null
  const info = valid && session?.account === valid ? session.info : null
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 10000)
    const timers = [times.starts, times.ends, times.demos, times.closes]
      .map((n) => n - Date.now())
      .filter((n) => n > 0 && n < 2147483647)
      .map((n) => setTimeout(tick, n + 20))
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(timer)
      timers.forEach(clearTimeout)
      window.removeEventListener('focus', tick)
    }
  }, [times])
  useEffect(() => {
    setSession(null)
    setError('')
    if (!valid || access.archived) return
    const stop = new AbortController()
    eventRequest<ParticipantInfo>(
      slug,
      locale,
      { action: 'access' },
      stop.signal,
    )
      .then((result) => {
        if (!stop.signal.aborted) setSession({ account: valid, info: result })
      })
      .catch(() => {
        if (!stop.signal.aborted) setError(projectManagementCopy(locale).error)
      })
    return () => stop.abort()
  }, [valid, slug, locale, access.resources, access.archived, retry])
  if (access.archived) return null
  const entries = info?.entries ?? []
  const draft = entries.find((e) => !e.submitted)
  const time = (when: number, day = true) =>
    eventTime(when, locale, times.zone, day)
  const signedOut = !loading && !user
  const signIn =
    '/' + locale + '/auth?next=' + encodeURIComponent(base + '#participate')
  const hub = getLiveEvent(slug)?.hub
  const lovable = hub?.lovable
  const directLovable = lovable?.access === 'member'
  const needsCheckIn =
    (access.demos && hub?.demoAccess !== 'member') ||
    info?.available.some((name) => name !== 'lovable' || !directLovable)
  const offerOpen = access.upcoming || access.resources
  const perks = access.resources
    ? info?.perks
    : access.upcoming && directLovable
      ? { lovable: info?.perks.lovable }
      : undefined
  const missingLovable =
    (access.resources || (directLovable && access.upcoming)) &&
    info &&
    !info.available.includes('lovable')
  function toolInfo(tool: 'lovable' | 'hanse') {
    const code = perks?.[tool]
    if (code) {
      return (
        <>
          <Copy locale={locale} secret value={code} />
          <p className="mb-2 font-semibold">
            {t.offerEnds} {time(times.ends, false)}
          </p>
          <p className="text-ink-dim">{t[tool]}</p>
        </>
      )
    }
    if (tool === 'hanse' && !info?.available.includes(tool))
      return <p className="text-ink-dim">{t.hanse}</p>
    if (!offerOpen) return <p className="text-ink-dim">{t.expired}</p>
    if (tool === 'lovable' && missingLovable)
      return <p className="text-ink-dim">{t.couponUnavailable}</p>

    const direct = tool === 'lovable' && directLovable
    const action =
      'mr-5 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4'
    return (
      <>
        <p className="mb-2 font-semibold">
          {direct ? t.offerEnds : time(times.starts) + ' –'}{' '}
          {time(times.ends, false)} · {times.zone}
        </p>
        {!direct && <p className="text-ink-dim">{t.coupon}</p>}
        {signedOut && (
          <Link className={action} href={signIn}>
            {direct ? t.signInCoupon : t.signIn}
          </Link>
        )}
        {user && !valid && <p>{t.verify}</p>}
        {!direct && access.resources && info && !info.verified && (
          <a className={action} href="#event-room-code">
            {t.enterCode}
          </a>
        )}
      </>
    )
  }

  return (
    <section
      id="participate"
      aria-label={t.open}
      className="scroll-mt-5 border-b border-band-2 py-8 text-ink sm:py-10"
    >
      <div className="grid items-start gap-8 md:grid-cols-[1fr_1.05fr] md:gap-12">
        <div className="min-w-0 space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">{t.participate}</h2>
          <p className="text-sm text-ink-dim">
            {access.upcoming
              ? t.opens + ' ' + time(times.starts)
              : access.submissions
                ? t.closes + ' ' + time(times.closes)
                : t.closed}{' '}
            · {times.zone}
          </p>
          {signedOut && (
            <Link href={signIn} className={accountButton}>
              {t.signIn}
            </Link>
          )}
          {user && !valid && <p>{t.verify}</p>}
          {user && valid && (
            <>
              {access.resources && needsCheckIn && info && (
                <Credit
                  key={valid}
                  info={info}
                  schedule={times}
                  slug={slug}
                  locale={locale}
                  onUnlock={(v) => setSession({ account: valid, info: v })}
                />
              )}
              {error && (
                <button
                  type="button"
                  className={accountSecondary}
                  onClick={() => setRetry((r) => r + 1)}
                >
                  {error} {t.refresh}
                </button>
              )}
              {entries
                .filter((r) => r.submitted)
                .map((r) => (
                  <Link
                    className="block border-b border-ink/15 py-3 font-semibold underline underline-offset-4"
                    key={r.id}
                    href={editPath(locale, r.projectKey)}
                  >
                    {r.name}{' '}
                    <span className="text-xs text-ink-dim">
                      {r.status && ui[r.status]}
                    </span>
                  </Link>
                ))}
              {access.submissions && (
                <Link
                  href={base + '/submit' + (draft ? '?draft=' + draft.id : '')}
                  className={accountButton}
                >
                  {draft ? t.resume : entries.length ? t.add : t.start}
                </Link>
              )}
            </>
          )}
        </div>
        <div className="min-w-0">
          <h2 className="pb-2 text-2xl font-bold tracking-tight">{t.tools}</h2>
          {(['lovable', 'hanse'] as const).map((tool) => (
            <details
              key={tool}
              open={
                tool === 'lovable' && directLovable
                  ? offerOpen
                  : Boolean(perks?.[tool])
              }
              className="border-b border-ink/20 py-1"
            >
              <summary className="cursor-pointer py-3 font-semibold">
                {tool === 'lovable' ? 'Lovable' : 'Hanse'}
                {tool === 'lovable' && offerOpen && !missingLovable && (
                  <span className="ml-2 text-sm font-medium text-ink-dim">
                    {t.lovableOffer}
                  </span>
                )}
                {perks?.[tool] && (
                  <span className="ml-2 text-xs text-accent-alt">
                    ✓ {t.couponReady}
                  </span>
                )}
              </summary>
              <div className="pb-4 text-sm leading-6">
                {toolInfo(tool)}
                <a
                  href={
                    tool === 'lovable'
                      ? (lovable?.url ?? 'https://lovable.dev/')
                      : 'https://app.gethanse.eu/'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mr-5 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                >
                  {tool === 'lovable' ? 'Lovable' : 'Hanse Playground'}
                </a>
                {tool === 'hanse' && (
                  <a
                    href="https://docs.gethanse.eu/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    API docs
                  </a>
                )}
              </div>
            </details>
          ))}
          {perks?.wifi && (
            <details className="border-b border-ink/20">
              <summary className="cursor-pointer py-3 font-semibold">
                Wi-Fi
              </summary>
              <Copy secret locale={locale} value={perks.wifi} />
            </details>
          )}
          {ideas.length > 0 && (
            <>
              <h2 className="mb-2 mt-7 text-xl font-bold tracking-tight">
                {t.ideas}
              </h2>
              {ideas.map((key) => (
                <details key={key} className="border-b border-ink/20 text-sm">
                  <summary className="cursor-pointer py-3 font-medium">
                    {t[key]}
                  </summary>
                  <Copy
                    value={t[(key + 'Prompt') as `${Idea}Prompt`]}
                    locale={locale}
                  />
                </details>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
