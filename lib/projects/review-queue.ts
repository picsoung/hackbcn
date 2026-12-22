import 'server-only'
import { getContext } from '@netlify/functions'
import { and, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/db'
import { reviewNotifications } from '@/db/schema'
import type { Tx } from '@/lib/live/event-store'
import {
  reviewNotificationSettings,
  type ReviewAlert,
} from './review-notifications'

type ReviewEvent = {
  key: string
  projectKey: string
  revision?: number
  replacePendingRevision?: number
  claimId?: string
  requestedAt?: Date
  alert: ReviewAlert
}

/** Commit the outbox with the change, then start at most one delivery worker. */
export async function reviewTransaction<T>(
  work: (tx: Tx, notify: (event: ReviewEvent) => Promise<void>) => Promise<T>,
) {
  let queued = false
  const result = await getDb().transaction((tx) =>
    work(tx, async (event) => {
      if (await enqueueReviewNotification(tx, event)) queued = true
    }),
  )
  if (queued) dispatchAfterCommit()
  return result
}

function dispatchAfterCommit() {
  try {
    const context = getContext()
    if (context.deploy.context !== 'production') return
    context.waitUntil(
      import('./review-dispatch')
        .then(({ dispatchReviewNotifications }) =>
          dispatchReviewNotifications(),
        )
        .catch(() => {
          console.warn('Review delivery deferred to hourly recovery.')
        }),
    )
  } catch {
    // Outside a Netlify request the committed outbox is still recoverable.
    console.warn('No Netlify request context for review delivery.')
  }
}

async function enqueueReviewNotification(database: Tx, event: ReviewEvent) {
  const settings = reviewNotificationSettings()
  if (!settings.enabled) return false
  if (event.replacePendingRevision !== undefined) {
    // One first-listing review can span many saves. Keep its queued alert
    // current for the dispatcher's revision check, without repeating sent alerts.
    const [updated] = await database
      .update(reviewNotifications)
      .set({
        revision: event.revision,
        eventKey: event.key,
        payload: event.alert,
      })
      .where(
        and(
          eq(reviewNotifications.projectKey, event.projectKey),
          eq(reviewNotifications.revision, event.replacePendingRevision),
          inArray(reviewNotifications.status, ['pending', 'sending']),
          eq(reviewNotifications.webhookFingerprint, settings.fingerprint),
        ),
      )
      .returning({ status: reviewNotifications.status })
    return updated?.status === 'pending'
  }
  const [inserted] = await database
    .insert(reviewNotifications)
    .values({
      eventKey: event.key,
      projectKey: event.projectKey,
      revision: event.revision,
      claimId: event.claimId,
      requestedAt: event.requestedAt,
      webhookFingerprint: settings.fingerprint,
      payload: event.alert,
    })
    .onConflictDoNothing()
    .returning({ id: reviewNotifications.id })
  return !!inserted
}
