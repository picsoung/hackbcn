import 'server-only'
import { randomUUID, createHash } from 'node:crypto'
import { eq, and, isNull } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  eventEntries,
  liveProjects,
  projectClaims,
  projectClaimEvidence,
  projectContent,
  projectContentHistory,
  communityProfiles,
} from '@/db/schema'
import type { IdentityUser } from '@/lib/auth/types'
import { validateProjectEdit } from '@/lib/projects/edit-content'
import { ProjectAccessError } from '@/lib/projects/ownership'
import {
  claimEmailHash,
  claimKeyId,
  claimLookupKey,
  claimRosterDigest,
} from '@/lib/projects/email-proof'
import { enqueueReviewNotification } from '@/lib/projects/review-queue'
import { reviewText } from '@/lib/projects/review-notifications'
import { assertMediaReference } from '@/lib/media/store'
import { managedImageId } from '@/lib/media/shared'
import { availability, type EntryDraft } from './participation'
import { sponsorQuestions, sponsorAnswers } from './sponsor-questions'
import {
  isId,
  requireMember,
  lockedSettings,
  canRequestDemo,
} from './event-store'

function invalid(): never {
  throw new ProjectAccessError('invalid', 422)
}
function draftInput(
  raw: unknown,
  submit: boolean,
  sponsors: string[],
): EntryDraft {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) invalid()
  const data = raw as Record<string, unknown>
  function field(value: unknown, max: number) {
    if (
      typeof value !== 'string' ||
      value.length > max ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
    )
      invalid()
    return value.trim()
  }
  function person(value: unknown) {
    const name = field(value, 80)
    if (/[@\r\n]/.test(name) || (submit && !name)) invalid()
    return name
  }
  if (
    !Array.isArray(data.teammates) ||
    data.teammates.length > 19 ||
    typeof data.demo !== 'boolean' ||
    typeof data.publish !== 'boolean'
  )
    invalid()
  const fields = {
    name: field(data.name, 160),
    description: field(data.description, 2000),
    website: field(data.website, 2048),
    video: field(data.video, 2048),
    image: field(data.image ?? '', 2048),
  }
  if (!fields.name || (fields.image && !managedImageId(fields.image))) invalid()
  return {
    ...(submit ? validateProjectEdit(fields) : fields),
    credit: person(data.credit),
    teammates: data.teammates.map(person),
    sponsorUsage: sponsorAnswers(data.sponsorUsage, sponsors),
    demo: data.demo,
    publish: data.publish,
  }
}
const ownerEntry = (user: IdentityUser, slug: string, id: string) =>
  and(
    eq(eventEntries.accountId, user.id),
    eq(eventEntries.eventSlug, slug),
    eq(eventEntries.id, id),
  )

export async function readEntry(user: IdentityUser, slug: string, id: string) {
  requireMember(user)
  if (!isId(id)) return null
  const [row] = await getDb()
    .select()
    .from(eventEntries)
    .where(ownerEntry(user, slug, id))
  return row ?? null
}
export async function saveEntry(
  user: IdentityUser,
  slug: string,
  input: Record<string, unknown>,
) {
  requireMember(user)
  const { id, revision, action } = input
  if (
    !isId(id) ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !['draft', 'submit'].includes(String(action))
  )
    invalid()
  const submit = action === 'submit'
  return getDb().transaction(async (tx) => {
    const { event, window } = await lockedSettings(tx, slug)
    const draft = draftInput(input.draft, submit, sponsorQuestions(event.slug))
    // The client keeps the same UUID across retries. A conflicting UUID owned by
    // someone else is never looked up outside the current account and event.
    if (revision === 0 && availability(window, Date.now()).submissions) {
      // An early working title can be private even when the final project is public.
      const key =
        'submitted:' +
        slug +
        ':hack-' +
        randomUUID().replaceAll('-', '').slice(0, 16)
      await tx
        .insert(eventEntries)
        .values({
          id,
          eventSlug: slug,
          accountId: user.id,
          projectKey: key,
          draft,
        })
        .onConflictDoNothing()
    }
    const [entry] = await tx
      .select()
      .from(eventEntries)
      .where(ownerEntry(user, slug, id))
      .for('update')
    if (entry?.submittedAt && submit)
      return {
        projectKey: entry.projectKey,
        revision: entry.revision,
        submitted: true,
      }
    const now = new Date(),
      access = availability(window, now.getTime())
    if (!access.submissions) throw new ProjectAccessError('closed', 403)
    if (!entry || entry.submittedAt || entry.revision !== revision)
      throw new ProjectAccessError('conflict', 409)
    const key = entry.projectKey
    await assertMediaReference(draft.image, user.id, 'project', key, tx)
    if (submit && draft.demo) {
      if (!access.demos) throw new ProjectAccessError('demo_closed', 409)
      if (!(await canRequestDemo(tx, user, slug)))
        throw new ProjectAccessError('forbidden', 403)
    }
    const next = revision + 1
    await tx
      .update(eventEntries)
      .set({
        revision: next,
        updatedAt: now,
        draft: submit ? null : draft,
        sponsorUsage: submit ? draft.sponsorUsage : null,
        submittedAt: submit ? now : null,
        demo: submit && draft.demo,
      })
      .where(eq(eventEntries.id, id))
    if (submit) {
      const { credit, teammates, demo, publish, sponsorUsage, ...content } =
        draft
      const [profile] = await tx
        .select({ linkedin: communityProfiles.linkedinUrl })
        .from(communityProfiles)
        .where(eq(communityProfiles.accountId, user.id))
      const hackers = [
        { name: credit, linkedinUrl: profile?.linkedin || null },
        ...teammates.map((name) => ({ name, linkedinUrl: null })),
      ]
      await tx.insert(liveProjects).values({
        eventSlug: slug,
        slug: key.split(':')[2],
        name: content.name,
        tagline: content.description,
        url: content.website,
        videoUrl: content.video || null,
        creatorName: credit,
        creatorEmail: user.email!,
        linkedinUrl: profile?.linkedin || '',
        hackers,
        visibility: publish ? 'public' : 'private',
        listingApproved: false,
        shareConsent: false,
      })
      // Bind only the signed-in builder's own credit. A typed teammate is never a manager.
      const lookup = claimLookupKey()
      let evidenceId: string | undefined
      if (lookup) {
        const [proof] = await tx
          .insert(projectClaimEvidence)
          .values({
            projectKey: key,
            creditIndex: 0,
            emailHash: claimEmailHash(user.email!, lookup),
            keyId: claimKeyId(lookup),
            rosterDigest: claimRosterDigest(hackers),
            sourceDigest: createHash('sha256')
              .update('submission:' + id)
              .digest('hex'),
          })
          .returning({ id: projectClaimEvidence.id })
        evidenceId = proof.id
      }
      await tx.insert(projectClaims).values({
        projectKey: key,
        accountId: user.id,
        status: 'verified',
        verificationMethod: evidenceId ? 'email' : 'submission',
        evidenceId,
        reviewedAt: now,
        reviewNote: 'Verified account submitted this project.',
      })
      await tx.insert(projectContent).values({
        projectKey: key,
        currentContent: content,
        revision: 1,
        status: 'pending',
        updatedBy: user.id,
      })
      await tx.insert(projectContentHistory).values({
        projectKey: key,
        content,
        revision: 1,
        status: 'pending',
        actorId: user.id,
      })
      await enqueueReviewNotification(tx, {
        key: 'edit:' + key + ':1',
        projectKey: key,
        revision: 1,
        alert: {
          kind: 'project_edit',
          project: publish
            ? reviewText(content.name, 'Project')
            : 'Private submission',
          event: event.name,
          actor: publish
            ? reviewText(user.name, 'HackBarna member')
            : 'HackBarna member',
          fields: ['New submission'],
          path: '/en/account/review?project=' + encodeURIComponent(key),
        },
      })
    }
    return { projectKey: key, revision: next, submitted: submit }
  })
}

export async function removeDraft(
  user: IdentityUser,
  slug: string,
  id: unknown,
  revision: unknown,
) {
  requireMember(user)
  if (
    !isId(id) ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision)
  )
    invalid()
  const [deleted] = await getDb()
    .delete(eventEntries)
    .where(
      and(
        ownerEntry(user, slug, id),
        isNull(eventEntries.submittedAt),
        eq(eventEntries.revision, revision),
      ),
    )
    .returning({ id: eventEntries.id })
  if (!deleted) throw new ProjectAccessError('conflict', 409)
  return deleted
}
