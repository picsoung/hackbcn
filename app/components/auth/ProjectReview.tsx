'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { projectReviewCopy, projectReviewDate } from '@/data/project-review'
import { projectManagementCopy } from '@/data/project-management'
import type { organiserProjectClaims } from '@/lib/projects/ownership-store'

type ReviewData = Awaited<ReturnType<typeof organiserProjectClaims>>
import {
  accountButton as button,
  accountField as field,
  accountSecondary,
} from './ProjectManagement'

export default function ProjectReview({
  review,
  locale,
  selectedClaim = '',
}: {
  review: ReviewData
  locale: string
  selectedClaim?: string
}) {
  const router = useRouter(),
    copy = projectManagementCopy(locale),
    ui = projectReviewCopy(locale)
  const pending = review.filter((item) => item.status === 'pending'),
    reviewed = review.filter((item) => item.status === 'verified')
  const [busy, setBusy] = useState<string | null>(null),
    [status, setStatus] = useState(''),
    [failed, setFailed] = useState(false)
  async function change(
    id: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: unknown,
    success: string,
  ) {
    setBusy(id)
    setStatus('')
    setFailed(false)
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await response.json()
      if (!response.ok) {
        const messages: Record<string, string> = {
          conflict: copy.conflict,
          forbidden: copy.forbidden,
          not_found: copy.missing,
          limit: copy.limit,
          invalid: copy.invalid,
        }
        throw new Error(messages[result.error] ?? copy.error)
      }
      setStatus(
        id === 'claim' && result.status === 'verified' ? copy.claimed : success,
      )
      router.refresh()
    } catch (error) {
      setFailed(true)
      setStatus(error instanceof Error ? error.message : copy.error)
    } finally {
      setBusy(null)
    }
  }
  function request(item: ReviewData[number], open: boolean) {
    const name = item.name && item.name !== item.email ? item.name : null
    return (
      <details
        key={item.id}
        open={open}
        data-ownership-request={item.id}
        className="group border-b border-ink/15"
      >
        <summary className="flex min-h-20 cursor-pointer list-none flex-wrap items-center justify-between gap-3 py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block text-lg font-semibold group-open:text-accent">
              {item.projectName}
            </span>
            <span className="mt-1 block break-words text-sm font-normal text-ink-dim">
              {item.project?.eventName}
            </span>
            <span className="mt-2 block break-all text-sm font-normal">
              {ui.requester}: {name || item.email}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-4 text-xs text-ink-dim">
            {copy[item.status]}
            <span aria-hidden="true" className="text-lg group-open:rotate-180">
              ⌄
            </span>
          </span>
        </summary>
        <div className="grid gap-7 pb-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-10">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-dim">
              {ui.project}
            </h3>
            {item.project ? (
              <>
                {item.project.image && (
                  <Image
                    unoptimized
                    src={item.project.image}
                    alt=""
                    width={560}
                    height={315}
                    className="mt-4 aspect-video max-h-48 w-full bg-ground-raised object-contain"
                  />
                )}
                <p className="mt-4 max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-dim">
                  {item.project.description}
                </p>
                <h4 className="mt-5 text-sm font-semibold">
                  {ui.recordedBuilders}
                </h4>
                {item.project.builders.length ? (
                  <ul className="mt-2 space-y-1 text-sm text-ink-dim">
                    {item.project.builders.map((builder, i) => (
                      <li key={i}>{builder.name}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-dim">
                    {ui.emptyBuilders}
                  </p>
                )}
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  <Link
                    href={item.project.href}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {ui.viewProject}
                  </Link>
                  <Link
                    href={`/${locale}/account/projects/edit?project=${encodeURIComponent(item.projectKey)}`}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {ui.editProject}
                  </Link>
                  {item.project.eventHref && (
                    <Link
                      href={item.project.eventHref}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      {ui.viewEvent}
                    </Link>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-ink-dim">
                {ui.missingProject}
              </p>
            )}
          </div>
          <form
            className="min-w-0"
            onSubmit={(event) => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              const submitter = (event.nativeEvent as SubmitEvent)
                .submitter as HTMLButtonElement | null
              change(
                item.id,
                `/api/account/projects/claims/${item.id}`,
                'PATCH',
                { decision: submitter?.value, note: form.get('note') },
                copy.success,
              )
            }}
          >
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-xs text-ink-dim">{ui.requester}</dt>
                <dd className="mt-1 break-words font-medium">
                  {name || item.email}
                </dd>
                {name && (
                  <dd className="mt-1 break-all text-ink-dim">{item.email}</dd>
                )}
              </div>
              <div>
                <dt className="text-xs text-ink-dim">{ui.requested}</dt>
                <dd className="mt-1">
                  <time dateTime={item.requestedAt}>
                    {projectReviewDate(item.requestedAt, locale)}
                  </time>
                </dd>
              </div>
            </dl>
            <p
              className={`mt-4 text-xs font-medium ${item.emailVerified ? 'text-ink-dim' : 'text-accent'}`}
            >
              {item.emailVerified ? ui.accountVerified : ui.accountUnverified}
            </p>
            <div className="mt-5 border-y border-ink/15 py-4">
              <h3 className="text-sm font-semibold">{ui.message}</h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
                {item.message || ui.noMessage}
              </p>
            </div>
            {item.status === 'pending' && (
              <div className="mt-5">
                <h3 className="text-sm font-semibold">{ui.evidence}</h3>
                <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-dim">
                  {item.matchedCredit
                    ? ui.matchedEvidence
                    : ui.unmatchedEvidence}
                </p>
                {item.matchedCredit && (
                  <p className="mt-2 text-sm">
                    {ui.matchedCredit}: <strong>{item.matchedCredit}</strong>
                  </p>
                )}
                <p className="mt-4 max-w-prose text-sm leading-relaxed text-ink-dim">
                  {ui.approvalEffect}
                </p>
              </div>
            )}
            <label className="mt-5 block text-sm font-semibold">
              {copy.note}
              <textarea
                name="note"
                required
                minLength={10}
                maxLength={2000}
                rows={3}
                aria-describedby={`claim-note-${item.id}`}
                className={field}
              />
            </label>
            <p
              id={`claim-note-${item.id}`}
              className="mt-2 text-xs leading-relaxed text-ink-dim"
            >
              {ui.decisionHelp}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {(item.status === 'verified'
                ? ['revoke']
                : ['approve', 'reject']
              ).map((decision) => (
                <button
                  key={decision}
                  type="submit"
                  name="decision"
                  value={decision}
                  disabled={
                    busy !== null ||
                    (decision === 'approve' &&
                      (!item.emailVerified || !item.project))
                  }
                  className={decision === 'approve' ? button : accountSecondary}
                >
                  {busy === item.id
                    ? copy.working
                    : copy[decision as 'approve' | 'reject' | 'revoke']}
                </button>
              ))}
            </div>
          </form>
        </div>
      </details>
    )
  }
  return (
    <section
      id="ownership-review"
      className="scroll-mt-24"
      aria-labelledby="review-title"
    >
      <h2 id="review-title" className="text-2xl font-semibold">
        {copy.reviewTitle} ({pending.length})
      </h2>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-dim">
        {ui.ownershipSummary}
      </p>
      {status && (
        <p
          role={failed ? 'alert' : 'status'}
          className="mt-4 text-sm text-ink-dim"
        >
          {status}
        </p>
      )}
      <div className="mt-5 border-t border-ink/15">
        {!pending.length && (
          <p className="py-5 text-sm text-ink-dim">{ui.nonePending}</p>
        )}
        {pending.map((item, index) =>
          request(
            item,
            selectedClaim ? item.id === selectedClaim : index === 0,
          ),
        )}
      </div>
      {reviewed.length > 0 && (
        <details
          open={reviewed.some((item) => item.id === selectedClaim)}
          className="mt-7 border-b border-ink/15 pb-5"
        >
          <summary className="min-h-11 cursor-pointer text-sm font-semibold">
            {ui.existingAccess} ({reviewed.length})
          </summary>
          {reviewed.map((item) => request(item, item.id === selectedClaim))}
        </details>
      )}
      <details className="mt-10 border-t border-ink/15 pt-5">
        <summary className="min-h-11 cursor-pointer text-sm font-semibold">
          {copy.importTitle}
        </summary>{' '}
        <form
          className="mt-8 border border-band-2 p-5"
          onSubmit={async (event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const file = form.get('evidence')
            if (!(file instanceof File) || file.size > 131072) {
              setFailed(true)
              setStatus(copy.invalid)
              return
            }
            try {
              await change(
                'import',
                '/api/account/projects/evidence',
                'POST',
                JSON.parse(await file.text()),
                copy.imported,
              )
            } catch {
              setFailed(true)
              setStatus(copy.invalid)
            }
          }}
        >
          <h3 className="font-semibold">{copy.importTitle}</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-dim">
            {copy.importHelp}
          </p>
          <label className="mt-4 block text-sm font-semibold">
            {copy.importFile}
            <input
              name="evidence"
              type="file"
              accept="application/json,.json"
              required
              className="mt-2 block min-h-11 w-full text-sm text-ink-dim file:mr-4 file:border-0 file:bg-band-2 file:px-4 file:py-3 file:text-ink"
            />
          </label>
          <button
            type="submit"
            disabled={busy !== null}
            className={`${button} mt-4`}
          >
            {busy === 'import' ? copy.working : copy.importAction}
          </button>
        </form>
      </details>
    </section>
  )
}
