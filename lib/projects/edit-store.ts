import 'server-only'
import { enqueueReviewNotification } from './review-queue'
import { reviewNotificationSettings, reviewText } from './review-notifications'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  projectContent,
  liveProjects,
  projectContentHistory,
  projectVisibility,
  creatorPrivacy,
  identityAccounts,
} from '@/db/schema'
import type { IdentityUser } from '@/lib/auth/types'
import { assertMediaReference } from '@/lib/media/store'
import { getBuiltProject } from '@/app/helpers/projects'
import { getProjectManagementSource } from '@/lib/live/projects'
import { openEditWindow } from '@/lib/live/event-store'
import { sourceProject } from './ownership-store'
import {
  ProjectAccessError,
  projectReference,
  isProjectOrganiser,
} from './ownership'
import { validateProjectEdit, type ProjectEditContent } from './edit-content'
import { assertProjectManager as membership } from './project-access'
import { projectPrivacyOptions } from './privacy-store'
import { captureOnPublication } from './preview-worker'
import { captureTarget } from './website-preview'

// Approval allows listing but never changes the builder's visibility preference.
async function allowListing(
  tx: import('@/lib/live/event-store').Tx,
  key: string,
  content: ProjectEditContent,
) {
  const ref = projectReference(key)
  if (ref?.kind !== 'submitted') return null
  // Only the transaction that changes the approval flag may start a capture.
  const [first] = await tx
    .update(liveProjects)
    .set({ listingApproved: true })
    .where(
      and(
        eq(liveProjects.eventSlug, ref.event),
        eq(liveProjects.slug, ref.slug),
        eq(liveProjects.listingApproved, false),
      ),
    )
    .returning({
      visibility: liveProjects.visibility,
      screenshot: liveProjects.screenshotKey,
    })
  if (
    first?.visibility !== 'public' ||
    first.screenshot ||
    content.image ||
    content.video
  )
    return null
  return captureTarget(ref.key, content.website)
}
async function sourceContent(key: string): Promise<ProjectEditContent | null> {
  const ref = projectReference(key)
  const image = (await sourceProject(key, 'en'))?.card.image ?? ''
  if (!ref) return null
  if (ref.kind === 'archive') {
    const source = getBuiltProject(ref.slug)
    return source
      ? {
          image,
          name: source.data.title,
          description: source.data.description,
          website: source.data.links?.website || '',
          video: source.data.youtubeLink || '',
        }
      : null
  }
  const source = await getProjectManagementSource(ref.event, ref.slug)
  return source
    ? {
        image,
        name: source.name,
        description: source.tagline,
        website: source.url,
        video: source.videoUrl || '',
      }
    : null
}
export async function projectEditor(
  user: IdentityUser,
  key: string,
  locale: string,
) {
  await membership(getDb(), user, key)
  const source = await sourceProject(key, locale),
    content = await sourceContent(key)
  if (!source || !content) throw new ProjectAccessError('not_found', 404)
  const [state] = await getDb()
    .select()
    .from(projectContent)
    .where(eq(projectContent.projectKey, key))
  const [visibility] = await getDb()
    .select()
    .from(projectVisibility)
    .where(eq(projectVisibility.projectKey, key))
  const [privacy] = await getDb()
    .select()
    .from(creatorPrivacy)
    .where(eq(creatorPrivacy.subjectKey, `project:${key}`))
  const organiser = isProjectOrganiser(user)
  return {
    editWindow: organiser
      ? null
      : await openEditWindow(getDb(), source.reference),
    privacyOptions: await projectPrivacyOptions(user, key),
    creatorPrivacy: {
      subjectKey: `project:${key}`,
      hidden: privacy?.hidden ?? false,
      hiddenFields: privacy?.hiddenFields ?? [],
      revision: privacy?.revision ?? 0,
    },
    listingApproved: !('listingApproved' in source) || source.listingApproved,
    organiser,
    visibility:
      source.reference.kind === 'submitted'
        ? source.visibility
        : (visibility?.visibility ?? source.visibility),
    visibilityRevision: visibility?.revision ?? 0,
    project: source.card,
    content: {
      ...(state?.currentContent ?? state?.approvedContent ?? content),
      image:
        state?.currentContent?.image ??
        state?.approvedContent?.image ??
        content.image ??
        '',
    },
    revision: state?.revision ?? 0,
    status: state?.status ?? null,
    reviewNote: state?.status === 'rejected' ? state.reviewNote : null,
  }
}
export async function saveProjectEdit(
  user: IdentityUser,
  key: string,
  revision: number,
  input: unknown,
) {
  const ref = projectReference(key),
    content = validateProjectEdit(input)
  if (!ref || !Number.isSafeInteger(revision) || revision < 0)
    throw new ProjectAccessError('invalid', 422)
  const { preview, ...result } = await getDb().transaction(async (tx) => {
    await membership(tx, user, ref.key)
    await assertMediaReference(content.image, user.id, 'project', ref.key, tx)
    const source = await sourceProject(ref.key, 'en', tx)
    if (!source) throw new ProjectAccessError('not_found', 404)
    await tx
      .insert(projectContent)
      .values({ projectKey: ref.key })
      .onConflictDoNothing()
    const [state] = await tx
      .select()
      .from(projectContent)
      .where(eq(projectContent.projectKey, ref.key))
      .for('update')
    if (state.revision !== revision)
      throw new ProjectAccessError('conflict', 409)
    const next = revision + 1
    const organiser = isProjectOrganiser(user)
    // Recheck after the revision lock. A tab may have stayed open past the
    // deadline or an organiser may have paused or extended submissions.
    const editWindow = organiser ? null : await openEditWindow(tx, ref)
    const firstListing = 'listingApproved' in source && !source.listingApproved
    const status =
      organiser || (editWindow && !firstListing)
        ? ('approved' as const)
        : ('pending' as const)
    const [updated] = await tx
      .update(projectContent)
      .set({
        currentContent: content,
        status,
        ...(status === 'approved' ? { approvedContent: content } : {}),
        revision: next,
        updatedBy: user.id,
        updatedAt: new Date(),
        reviewNote: null,
      })
      .where(
        and(
          eq(projectContent.projectKey, ref.key),
          eq(projectContent.revision, revision),
        ),
      )
      .returning({ revision: projectContent.revision })
    if (!updated) throw new ProjectAccessError('conflict', 409)
    await tx.insert(projectContentHistory).values({
      projectKey: ref.key,
      revision: next,
      content,
      status,
      actorId: user.id,
    })
    const preview = organiser ? await allowListing(tx, ref.key, content) : null
    if (status === 'pending' && reviewNotificationSettings().enabled) {
      const baseline =
        state.approvedContent ??
        (firstListing ? null : await sourceContent(ref.key))
      const privateSubmission = firstListing && source.visibility === 'private'
      const labels = {
        name: 'Name',
        description: 'Description',
        website: 'Website',
        video: 'Demo video',
        image: 'Picture',
      }
      const fields = (Object.keys(labels) as (keyof typeof labels)[])
        .filter(
          (key) =>
            content[key] !== undefined &&
            (content[key] ?? '').trim() !== (baseline?.[key] ?? '').trim(),
        )
        .map((key) => labels[key])
      await enqueueReviewNotification(tx, {
        key: `edit:${ref.key}:${next}`,
        projectKey: ref.key,
        revision: next,
        replacePendingRevision:
          editWindow && firstListing && state.status === 'pending'
            ? revision
            : undefined,
        alert: {
          kind: 'project_edit',
          project: privateSubmission
            ? 'Private submission'
            : reviewText(content.name, 'Project'),
          event: reviewText(source.card.eventName, 'HackBarna'),
          actor: privateSubmission
            ? 'HackBarna member'
            : reviewText(user.name, 'HackBarna member'),
          fields: firstListing
            ? ['New submission']
            : fields.length
              ? fields
              : ['Project details'],
          path: `/en/account/review?project=${encodeURIComponent(ref.key)}`,
        },
      })
    }
    return { revision: next, status, preview }
  })
  captureOnPublication(preview)
  return result
}
export async function projectEditsForReview(
  user: IdentityUser,
  locale: string,
) {
  if (!isProjectOrganiser(user)) throw new ProjectAccessError('forbidden', 403)
  const rows = await getDb()
    .select({
      state: projectContent,
      name: identityAccounts.name,
      email: identityAccounts.email,
    })
    .from(projectContent)
    .leftJoin(
      identityAccounts,
      eq(projectContent.updatedBy, identityAccounts.id),
    )
    .where(eq(projectContent.status, 'pending'))
    .orderBy(desc(projectContent.updatedAt))
    .limit(100)
  const visibility = rows.length
    ? await getDb()
        .select()
        .from(projectVisibility)
        .where(
          inArray(
            projectVisibility.projectKey,
            rows.map(({ state }) => state.projectKey),
          ),
        )
    : []
  return (
    await Promise.all(
      rows.map(async ({ state: row, name, email }) => {
        const source = await sourceProject(row.projectKey, locale),
          original = await sourceContent(row.projectKey)
        if (!source || !original || !row.currentContent) return null
        const firstListing =
          'listingApproved' in source && !source.listingApproved
        return {
          firstListing,
          credits: source.card.hackers.map((h) => h.name),
          key: row.projectKey,
          name: row.approvedContent?.name ?? source.card.name,
          eventName: source.card.eventName,
          href: source.card.href,
          submittedAt: row.updatedAt.toISOString(),
          submittedBy: { name, email },
          visibility:
            source.reference.kind === 'submitted'
              ? source.visibility
              : (visibility.find((entry) => entry.projectKey === row.projectKey)
                  ?.visibility ?? source.visibility),
          revision: row.revision,
          current: firstListing
            ? { name: '', description: '', website: '', video: '', image: '' }
            : {
                ...(row.approvedContent ?? original),
                image: row.approvedContent?.image ?? original.image ?? '',
              },
          proposed: {
            ...row.currentContent,
            image:
              row.currentContent.image ??
              row.approvedContent?.image ??
              original.image ??
              '',
          },
        }
      }),
    )
  ).filter((row): row is NonNullable<typeof row> => !!row)
}
export async function reviewProjectEdit(
  user: IdentityUser,
  key: string,
  revision: number,
  decision: 'approve' | 'reject',
  note: string,
) {
  if (!isProjectOrganiser(user)) throw new ProjectAccessError('forbidden', 403)
  if (
    !projectReference(key) ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !['approve', 'reject'].includes(decision) ||
    typeof note !== 'string' ||
    (decision === 'reject' && note.trim().length < 10) ||
    note.length > 2000
  )
    throw new ProjectAccessError('invalid', 422)
  const { preview, ...result } = await getDb().transaction(async (tx) => {
    const [state] = await tx
      .select()
      .from(projectContent)
      .where(eq(projectContent.projectKey, key))
      .for('update')
    if (
      !state ||
      state.revision !== revision ||
      state.status !== 'pending' ||
      !state.currentContent
    )
      throw new ProjectAccessError('conflict', 409)
    if (!(await sourceProject(key, 'en', tx)))
      throw new ProjectAccessError('not_found', 404)
    const next = revision + 1,
      status =
        decision === 'approve' ? ('approved' as const) : ('rejected' as const)
    const [updated] = await tx
      .update(projectContent)
      .set({
        revision: next,
        status,
        ...(decision === 'approve'
          ? { approvedContent: state.currentContent }
          : {}),
        reviewNote: note.trim(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(projectContent.projectKey, key),
          eq(projectContent.revision, revision),
          eq(projectContent.status, 'pending'),
        ),
      )
      .returning({ revision: projectContent.revision })
    if (!updated) throw new ProjectAccessError('conflict', 409)
    await tx.insert(projectContentHistory).values({
      projectKey: key,
      revision: next,
      status,
      content: state.currentContent,
      actorId: user.id,
      note: note.trim(),
    })
    const preview =
      status === 'approved'
        ? await allowListing(tx, key, state.currentContent)
        : null
    // Approval changes content only. It must never restore a hidden project.
    return { revision: next, status, preview }
  })
  captureOnPublication(preview)
  return result
}
