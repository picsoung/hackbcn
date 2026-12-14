import 'server-only'
import { and, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/db'
import { reviewNotifications } from '@/db/schema'
import {
  reviewNotificationSettings,
  type ReviewAlert,
} from './review-notifications'

export async function enqueueReviewNotification(
  database: Pick<ReturnType<typeof getDb>, 'insert' | 'update'>,
  event: {
    key: string
    projectKey: string
    revision?: number
    replacePendingRevision?: number
    claimId?: string
    requestedAt?: Date
    alert: ReviewAlert
  },
) {
  const settings = reviewNotificationSettings()
  if (!settings.enabled) return
  if (event.replacePendingRevision !== undefined) {
    // One first-listing review can span many saves. Keep its queued alert
    // current for the dispatcher's revision check, without repeating sent alerts.
    await database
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
    return
  }
  await database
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
}
