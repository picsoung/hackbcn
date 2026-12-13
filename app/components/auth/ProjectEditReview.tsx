'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { hubCopy } from '@/data/event-hub'
import Link from 'next/link'
import { projectReviewCopy, projectReviewDate } from '@/data/project-review'
import {
  projectEditChanges,
  changedWords,
} from '@/lib/projects/edit-comparison'
import { accountMediaCopy } from '@/data/account-media'
import { accountWorkspaceCopy } from '@/data/account-workspace'
import { projectManagementCopy } from '@/data/project-management'
import {
  accountButton,
  accountSecondary,
  accountField,
} from './ProjectManagement'
import type { projectEditsForReview } from '@/lib/projects/edit-store'

export default function ProjectEditReview({
  edits,
  locale,
  selectedProject = '',
}: {
  edits: Awaited<ReturnType<typeof projectEditsForReview>>
  locale: string
  selectedProject?: string
}) {
  const ui = accountWorkspaceCopy(locale),
    copy = projectManagementCopy(locale),
    media = accountMediaCopy(locale),
    review = projectReviewCopy(locale),
    router = useRouter()
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [failed, setFailed] = useState(false)
  async function decide(
    event: FormEvent<HTMLFormElement>,
    key: string,
    revision: number,
  ) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setFailed(false)
    const form = new FormData(event.currentTarget),
      submitter = (event.nativeEvent as SubmitEvent)
        .submitter as HTMLButtonElement | null
    try {
      const response = await fetch('/api/account/projects/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: key,
          revision,
          decision: submitter?.value,
          note: form.get('note'),
        }),
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(
          result.error === 'conflict'
            ? copy.conflict
            : result.error === 'invalid'
              ? media.reviewFeedbackError
              : copy.error,
        )
      }
      setMessage(copy.success)
      router.refresh()
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : copy.error)
    } finally {
      setBusy(false)
    }
  }
  const label = (
    field: 'name' | 'description' | 'website' | 'video' | 'image',
  ) => (field === 'image' ? media.projectPicture : ui[field])
  return (
    <section
      id="project-review"
      aria-labelledby="edit-review-title"
      className="scroll-mt-24"
    >
      <h2 id="edit-review-title" className="text-2xl font-semibold">
        {ui.reviewEdits} ({edits.length})
      </h2>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-dim">
        {edits.length ? review.editSummary : ui.reviewEmpty}
      </p>
      {!edits.length && (
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-dim">
          {review.noEditsHelp}
        </p>
      )}
      {message && (
        <p
          role={failed ? 'alert' : 'status'}
          className="mt-3 text-sm text-ink-dim"
        >
          {message}
        </p>
      )}
      <div className={edits.length ? 'mt-5 border-t border-ink/15' : ''}>
        {edits.map((edit, index) => {
          const changes = projectEditChanges(edit.current, edit.proposed)
          const fields = new Set(changes.map(({ field }) => field))
          const unchanged = (
            ['name', 'description', 'website', 'video', 'image'] as const
          ).filter((field) => !fields.has(field))
          return (
            <details
              key={`${edit.key}:${edit.revision}`}
              open={
                selectedProject ? edit.key === selectedProject : index === 0
              }
              data-project-edit={edit.key}
              className="group border-b border-ink/15"
            >
              <summary className="cursor-pointer py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                <span className="text-lg font-semibold">{edit.name}</span>
                <span className="mt-1 block text-sm text-ink-dim">
                  {edit.eventName}{' '}
                  {edit.firstListing && ' · ' + hubCopy(locale).first}
                </span>
                <span className="mt-2 block text-sm font-medium">
                  {changes.length
                    ? `${review.changes} (${changes.length}): ${changes.map(({ field }) => label(field)).join(', ')}`
                    : review.noChanges}
                </span>
              </summary>
              <form
                onSubmit={(event) => decide(event, edit.key, edit.revision)}
                className="pb-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 text-sm">
                  <div className="min-w-0">
                    <p className="break-words">
                      {edit.firstListing && (
                        <strong className="mb-2 block">
                          {edit.credits.join(' · ')}
                        </strong>
                      )}
                      {review.submittedBy}:{' '}
                      <strong>
                        {edit.submittedBy.name ||
                          edit.submittedBy.email ||
                          review.notProvided}
                      </strong>
                    </p>
                    {edit.submittedBy.name &&
                      edit.submittedBy.email &&
                      edit.submittedBy.name !== edit.submittedBy.email && (
                        <p className="mt-1 break-all text-ink-dim">
                          {edit.submittedBy.email}
                        </p>
                      )}
                    <p className="mt-2 text-xs text-ink-dim">
                      {review.submitted}:{' '}
                      <time dateTime={edit.submittedAt}>
                        {projectReviewDate(edit.submittedAt, locale)}
                      </time>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-2">
                    {!edit.firstListing && edit.visibility === 'public' && (
                      <Link
                        href={edit.href}
                        className="inline-flex min-h-11 items-center underline underline-offset-4"
                      >
                        {review.viewProject}
                      </Link>
                    )}
                    <Link
                      href={`/${locale}/account/projects/edit?project=${encodeURIComponent(edit.key)}`}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      {review.editProject}
                    </Link>
                  </div>
                </div>
                {edit.visibility === 'private' && (
                  <p className="mb-5 bg-ground-raised p-4 text-sm leading-relaxed">
                    {review.hiddenNotice}
                  </p>
                )}
                {changes.map(({ field, before, after }) => {
                  const diff = changedWords(before, after)
                  return (
                    <section
                      key={field}
                      data-changed-field={field}
                      className="border-t border-ink/15 py-5"
                      aria-label={label(field)}
                    >
                      <h3 className="mb-4 text-base font-semibold">
                        {label(field)}
                      </h3>
                      <div className="grid gap-5 sm:grid-cols-2 sm:gap-8">
                        {(['before', 'after'] as const).map((version) => {
                          const value = version === 'before' ? before : after
                          return (
                            <div key={version} className="min-w-0">
                              <h4 className="mb-2 text-xs font-semibold text-ink-dim">
                                {review[version]}
                              </h4>
                              {field === 'image' ? (
                                value ? (
                                  <Image
                                    unoptimized
                                    src={value}
                                    width={640}
                                    height={400}
                                    alt={`${label(field)}: ${review[version]}`}
                                    className="max-h-56 w-full bg-ground-raised object-contain"
                                  />
                                ) : (
                                  <p className="text-sm text-ink-dim">
                                    {media.noPicture}
                                  </p>
                                )
                              ) : (
                                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">
                                  {value ? (
                                    diff[version].map((part, i) =>
                                      !part.changed ? (
                                        <span key={i}>{part.text}</span>
                                      ) : version === 'before' ? (
                                        <del
                                          key={i}
                                          className="text-ink-dim decoration-ink-dim/60"
                                        >
                                          {part.text}
                                        </del>
                                      ) : (
                                        <ins
                                          key={i}
                                          className="bg-accent/15 text-ink decoration-accent underline-offset-4"
                                        >
                                          {part.text}
                                        </ins>
                                      ),
                                    )
                                  ) : (
                                    <span className="text-ink-dim">
                                      {review.notProvided}
                                    </span>
                                  )}
                                </p>
                              )}
                              {(field === 'website' || field === 'video') &&
                                /^https?:\/\//i.test(value) && (
                                  <a
                                    href={value}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-1 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
                                  >
                                    {review.openLink}
                                  </a>
                                )}
                            </div>
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
                {unchanged.length > 0 && (
                  <details className="border-t border-ink/15 py-4">
                    <summary className="min-h-11 cursor-pointer text-sm text-ink-dim">
                      {review.unchanged} ({unchanged.length})
                    </summary>
                    <dl className="space-y-4 pb-3">
                      {unchanged.map((field) => (
                        <div key={field}>
                          <dt className="text-xs font-semibold text-ink-dim">
                            {label(field)}
                          </dt>
                          <dd className="mt-1 whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">
                            {field === 'image' ? (
                              edit.current.image ? (
                                <Image
                                  unoptimized
                                  src={edit.current.image}
                                  width={320}
                                  height={200}
                                  alt={media.projectPicture}
                                  className="max-h-40 object-contain"
                                />
                              ) : (
                                media.noPicture
                              )
                            ) : (
                              edit.current[field] || review.notProvided
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
                <label className="mt-5 block text-sm font-medium">
                  {media.reviewNote}
                  <textarea
                    name="note"
                    maxLength={2000}
                    rows={2}
                    aria-describedby={`review-note-${encodeURIComponent(edit.key)}`}
                    className={accountField}
                  />
                </label>
                <p
                  id={`review-note-${encodeURIComponent(edit.key)}`}
                  className="mt-2 max-w-prose text-xs leading-relaxed text-ink-dim"
                >
                  {media.reviewNoteHelp}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    name="decision"
                    value="approve"
                    type="submit"
                    disabled={busy}
                    className={accountButton}
                  >
                    {busy ? copy.working : ui.publish}
                  </button>
                  <button
                    name="decision"
                    value="reject"
                    type="submit"
                    disabled={busy}
                    className={accountSecondary}
                  >
                    {ui.rejectEdit}
                  </button>
                </div>
              </form>
            </details>
          )
        })}
      </div>
    </section>
  )
}
