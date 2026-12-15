'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { hubCopy } from '@/data/event-hub'
import { accountWorkspaceCopy } from '@/data/account-workspace'
import { projectManagementCopy } from '@/data/project-management'
import {
  availability,
  editDeadline,
  editPath,
  eventTime,
  type EventWindow,
  type EntryDraft,
} from '@/lib/live/participation'
import {
  accountButton,
  accountField,
  accountSecondary,
} from '../auth/account-styles'
import ProjectFields from '../auth/ProjectFields'
import { eventRequest } from './participation-api'

type Saved = { projectKey: string; revision: number; submitted: boolean }
export default function SubmitHack({
  sponsors,
  initial,
  locale,
  slug,
  id,
  revision,
  projectKey,
  demoEligible,
  schedule,
  now: initialNow,
}: {
  sponsors: string[]
  initial: EntryDraft
  locale: string
  slug: string
  id: string
  revision: number
  projectKey?: string
  demoEligible: boolean
  schedule: EventWindow
  now: number
}) {
  const t = hubCopy(locale),
    ui = accountWorkspaceCopy(locale),
    copy = projectManagementCopy(locale),
    router = useRouter()
  const [draft, setDraft] = useState(initial),
    [saved, setSaved] = useState(initial),
    [key, setKey] = useState(projectKey)
  const [current, setCurrent] = useState(revision),
    [pending, setPending] = useState(''),
    [error, setError] = useState(''),
    [confirm, setConfirm] = useState(false),
    [done, setDone] = useState(false),
    [uploading, setUploading] = useState(false)
  // On direct visits the HTML arrives before autosave can handle input.
  const [ready, setReady] = useState(false)
  const [now, setNow] = useState(initialNow),
    lock = useRef(false)
  const access = availability(schedule, now),
    back = '/' + locale + '/events/' + slug + '#participate'
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  const busy = !!pending && pending !== 'draft'
  const data = {
    ...draft,
    sponsorUsage: (draft.sponsorUsage ?? []).filter((answer) =>
      sponsors.includes(answer.name),
    ),
    teammates: draft.teammates.map((s) => s.trim()).filter(Boolean),
  }
  function change(next: Partial<EntryDraft>) {
    setDraft((d) => ({ ...d, ...next }))
    setError('')
    setConfirm(false)
  }
  async function send(action: 'draft' | 'submit' | 'discard') {
    if (lock.current) return
    lock.current = true
    setPending(action)
    setError('')
    try {
      const result = await eventRequest<Saved>(slug, locale, {
        action,
        id,
        revision: current,
        draft: data,
      })
      if (action === 'discard') {
        router.replace(back)
        return
      }
      setKey(result.projectKey)
      setCurrent(result.revision)
      setSaved(draft)
      if (result.submitted) {
        setDone(true)
        window.scrollTo(0, 0)
      } else if (!current)
        window.history.replaceState(window.history.state, '', '?draft=' + id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      lock.current = false
      setPending('')
    }
  }
  useEffect(() => {
    setReady(true)
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 5000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (
      !changed ||
      done ||
      pending ||
      uploading ||
      error ||
      !draft.name.trim() ||
      !access.submissions
    )
      return
    const timer = setTimeout(() => void send('draft'), 1100)
    return () => clearTimeout(timer)
    // Saving is tied to a specific draft snapshot. Later changes trigger a fresh timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    draft,
    current,
    changed,
    done,
    pending,
    uploading,
    error,
    access.submissions,
  ])
  useEffect(() => {
    if (!changed || done) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed, done])
  if (done && key)
    return (
      <section className="space-y-5" role="status">
        <h1 className="text-3xl font-bold">{t.thanks}</h1>
        <p className="break-words text-lg">
          {draft.name} · {draft.publish ? t.held : copy.private}
        </p>
        <p>
          {access.submissions && editDeadline(schedule, locale) + ' '}
          {t.after}
        </p>
        <div className="flex flex-wrap gap-3">
          <a className={accountButton} href={editPath(locale, key)}>
            {ui.edit}
          </a>
          <a
            href={'/' + locale + '/account/projects'}
            className={accountSecondary}
          >
            {ui.projects}
          </a>
          <a href={back} className={accountSecondary}>
            {t.open}
          </a>
        </div>
      </section>
    )
  return (
    <form
      className="ph-no-capture ph-mask max-w-2xl space-y-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (
          !draft.description.trim() ||
          !draft.credit.trim() ||
          !draft.name.trim()
        ) {
          setError(copy.invalid)
          return
        }
        void send('submit')
      }}
    >
      <header className="space-y-3">
        <Link
          href={back}
          className="text-sm font-semibold text-accent-alt underline underline-offset-4"
        >
          {t.open}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t.start}</h1>
        <p className="text-ink-dim">{t.help}</p>
        <p className="text-sm font-semibold">
          {access.submissions
            ? t.closes +
              ' ' +
              eventTime(schedule.closes, locale, schedule.zone) +
              ' · ' +
              schedule.zone
            : t.closed}
        </p>
      </header>
      <fieldset
        className="min-w-0 space-y-6"
        disabled={!ready || busy || !access.submissions}
      >
        <ProjectFields
          content={draft}
          onChange={change}
          creating
          project={key}
          locale={locale}
          busy={busy}
          uploading={uploading}
          setUploading={setUploading}
        />
        {sponsors.length > 0 && (
          <fieldset className="min-w-0 border-y border-ink/15 py-4">
            <legend className="pr-3 font-semibold">
              {t.sponsorTools}{' '}
              <span className="text-sm font-normal text-ink-dim">
                ({ui.optional})
              </span>
            </legend>
            <p className="mb-2 text-sm text-ink-dim">{t.sponsorHint}</p>
            {sponsors.map((name) => {
              const label = t.sponsorQuestion.replace('{sponsor}', () => name)
              const selected = data.sponsorUsage.find(
                (answer) => answer.name === name,
              )?.used
              return (
                <div
                  key={name}
                  role="group"
                  aria-label={label}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="min-w-0 flex-1 basis-40 break-words text-sm font-medium">
                    {label}
                  </span>
                  <div className="flex gap-2">
                    {[true, false].map((used) => (
                      <button
                        key={String(used)}
                        type="button"
                        aria-pressed={selected === used}
                        className="min-h-11 min-w-16 border border-ink/30 px-3 text-sm font-semibold hover:border-accent focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-ground"
                        onClick={() => {
                          const next = data.sponsorUsage.filter(
                            (answer) => answer.name !== name,
                          )
                          if (selected !== used) next.push({ name, used })
                          change({ sponsorUsage: next })
                        }}
                      >
                        {used ? t.yes : t.no}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </fieldset>
        )}
        <label className="block text-sm font-medium">
          {t.credit}
          <input
            required
            name="credit"
            maxLength={80}
            pattern="[^@]+"
            className={accountField}
            value={draft.credit}
            onChange={(e) => change({ credit: e.target.value })}
          />
        </label>
        <label className="block text-sm font-medium">
          {t.team} ({ui.optional})
          <textarea
            className={accountField}
            rows={2}
            maxLength={1540}
            value={draft.teammates.join('\n')}
            onChange={(e) => change({ teammates: e.target.value.split('\n') })}
          />
          <span className="mt-1 block font-normal text-ink-dim">
            {t.permission}
          </span>
        </label>
        {access.demos && !demoEligible && (
          <Link
            className="block text-sm underline underline-offset-4"
            href={back}
          >
            {t.attendance}
          </Link>
        )}
        {((access.demos && demoEligible) || draft.demo) && (
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0 accent-accent"
              checked={draft.demo}
              onChange={(e) => change({ demo: e.target.checked })}
            />
            {t.demo} {eventTime(schedule.demos, locale, schedule.zone, false)}
          </label>
        )}
        {draft.demo && !access.demos && <p role="alert">{t.demoClosed}</p>}
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 shrink-0 accent-accent"
            checked={draft.publish}
            onChange={(e) => change({ publish: e.target.checked })}
          />
          <span>
            {t.publish}
            <small className="mt-1 block text-ink-dim">{t.private}</small>
          </span>
        </label>
      </fieldset>
      <div role="status" className="text-sm text-accent-alt">
        {pending ? ui.saving : current && !changed ? t.saved : ''}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {access.submissions && (
          <>
            <button
              className={accountButton}
              disabled={
                !ready ||
                !!pending ||
                uploading ||
                !draft.name.trim() ||
                !draft.credit.trim() ||
                !draft.description.trim() ||
                (draft.demo && !access.demos)
              }
            >
              {t.start}
            </button>
            <button
              type="button"
              className={accountSecondary}
              disabled={
                !!pending || uploading || !draft.name.trim() || !changed
              }
              onClick={() => send('draft')}
            >
              {t.save}
            </button>
          </>
        )}
        {current > 0 && (
          <button
            type="button"
            className="min-h-11 px-2 text-sm text-ink-dim underline underline-offset-4"
            disabled={!ready || !!pending || uploading}
            onClick={() => (confirm ? void send('discard') : setConfirm(true))}
          >
            {confirm ? t.confirm : t.discard}
          </button>
        )}
        {confirm && (
          <button
            type="button"
            className={accountSecondary}
            onClick={() => setConfirm(false)}
          >
            {ui.cancel}
          </button>
        )}
      </div>
    </form>
  )
}
