'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ProjectFields from './ProjectFields'
import { hubCopy } from '@/data/event-hub'
import { editDeadline } from '@/lib/live/participation'
import { useEventTime } from '../events/useEventTime'
import { accountMediaCopy } from '@/data/account-media'
import { accountWorkspaceCopy } from '@/data/account-workspace'
import { projectManagementCopy } from '@/data/project-management'
import { accountButton, accountSecondary } from './ProjectManagement'
import type { projectEditor } from '@/lib/projects/edit-store'
import { organiserCopy } from '@/data/organiser'
import AdminProjectVisibility from './AdminProjectVisibility'
import CreatorPrivacyControls from './CreatorPrivacyControls'
import { privacyCopy } from '@/data/privacy-controls'

export default function ProjectEditor({
  data,
  locale,
}: {
  data: Awaited<ReturnType<typeof projectEditor>>
  locale: string
}) {
  const ui = accountWorkspaceCopy(locale),
    copy = projectManagementCopy(locale),
    media = accountMediaCopy(locale),
    router = useRouter()
  const hub = hubCopy(locale)
  const closes = data.editWindow?.closes
  const boundaries = useMemo(() => (closes ? [closes] : []), [closes])
  const now = useEventTime(0, boundaries)
  const openWindow =
    data.editWindow && now < data.editWindow.closes ? data.editWindow : null
  const admin = organiserCopy(locale),
    back = data.organiser
      ? `/${locale}/account/admin`
      : `/${locale}/account/projects`
  const [content, setContent] = useState(data.content),
    [revision, setRevision] = useState(data.revision),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [message, setMessage] = useState(''),
    [failed, setFailed] = useState(false),
    [saved, setSaved] = useState(data.content)
  // On direct visits the HTML arrives before React can capture keystrokes.
  useEffect(() => setReady(true), [])
  const dirty = JSON.stringify(content) !== JSON.stringify(saved)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setFailed(false)
    try {
      const response = await fetch('/api/account/projects/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: data.project.key, revision, content }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(
          result.error === 'conflict'
            ? copy.conflict
            : result.error === 'invalid'
              ? copy.invalid
              : result.error === 'forbidden'
                ? copy.forbidden
                : copy.error,
        )
      setRevision(result.revision)
      setSaved(content)
      setMessage(
        data.organiser
          ? admin.saved
          : result.status === 'approved'
            ? hub.editsSaved
            : !data.listingApproved
              ? copy.success + ' ' + hub.firstReview
              : ui.saved,
      )
      router.refresh()
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : copy.error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Link
        href={back}
        className="inline-flex min-h-11 items-center text-sm text-ink-dim underline underline-offset-4 hover:text-ink"
      >
        {data.organiser ? admin.back : ui.back}
      </Link>
      <header className="mb-8 mt-4">
        <p className="text-sm text-ink-dim">{data.project.eventName}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{ui.edit}</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-dim">
          {data.organiser
            ? admin.projectHelp
            : openWindow
              ? editDeadline(openWindow, locale)
              : ui.editHelp}
        </p>
      </header>
      <form onSubmit={save} className="max-w-2xl border-t border-ink/15 pt-7">
        {data.status &&
          !data.organiser &&
          !(openWindow && data.status === 'approved') && (
            <p className="mb-5 text-sm font-medium text-accent">
              {data.status === 'pending' && !data.listingApproved
                ? hub.held
                : ui[data.status]}
            </p>
          )}
        {data.status === 'pending' && !data.organiser && (
          <p className="mb-5 max-w-xl text-sm leading-relaxed text-ink-dim">
            {data.listingApproved ? media.pendingHelp : hub.firstReview}
          </p>
        )}
        {data.status === 'rejected' && data.reviewNote && (
          <div className="mb-6 border border-ink/20 bg-ground-raised p-4">
            <h2 className="text-sm font-semibold">{media.feedback}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-dim">
              {data.reviewNote}
            </p>
          </div>
        )}
        <ProjectFields
          content={content}
          onChange={(v) => {
            setContent({ ...v, image: v.image ?? '' })
            setMessage('')
          }}
          locale={locale}
          project={data.project.key}
          busy={busy || !ready}
          uploading={uploading}
          setUploading={setUploading}
        />
        {!data.organiser && !openWindow && (
          <details className="mt-7 border-y border-ink/15 py-1">
            <summary className="cursor-pointer py-3 text-sm font-medium text-ink-dim">
              {media.reviewTitle}
            </summary>
            <div
              id="review-help"
              className="max-w-xl space-y-3 pb-4 text-sm leading-relaxed text-ink-dim"
            >
              <p>{media.reviewDetails}</p>
              <p>{media.visibilityDetails}</p>
            </div>
          </details>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={busy || uploading || !dirty}
            className={accountButton}
          >
            {busy
              ? ui.saving
              : data.organiser || openWindow
                ? admin.save
                : ui.save}
          </button>
          <Link href={back} className={accountSecondary}>
            {ui.cancel}
          </Link>
        </div>
        <p
          role={failed ? 'alert' : 'status'}
          aria-live="polite"
          className={`mt-5 text-sm leading-relaxed ${failed ? 'text-red-300' : 'text-ink'}`}
        >
          {message}
        </p>
      </form>
      <AdminProjectVisibility data={data} locale={locale} />
      <CreatorPrivacyControls
        initial={data.privacyOptions.project}
        locale={locale}
      />
      <details className="mt-8 max-w-2xl border-t border-ink/15 pt-5">
        <summary className="min-h-11 cursor-pointer text-base font-semibold">
          {privacyCopy(locale).individual} ({data.privacyOptions.credits.length}
          )
        </summary>
        <p className="mt-2 text-sm leading-relaxed text-ink-dim">
          {privacyCopy(locale).individualHelp}
        </p>
        {data.privacyOptions.credits.map((credit) => (
          <CreatorPrivacyControls
            key={credit.setting.subjectKey}
            initial={credit.setting}
            locale={locale}
            name={credit.name}
          />
        ))}
      </details>
    </>
  )
}
