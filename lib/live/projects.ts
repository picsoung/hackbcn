import 'server-only'
import { applySubmittedContent } from '@/lib/projects/approved-content'
import {
  publicSubmittedCreators,
  type CreatorPrivacyReader,
} from '@/lib/projects/creator-privacy'
import { withSubmittedPreviews } from '@/lib/projects/website-preview'
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm'
import { getDb } from '@/db'
import { liveProjects as projects, liveVotes as votes } from '@/db/schema'
import { CATEGORIES, categorizeProject } from './jev'
import {
  projectHackers,
  slugify,
  type ProjectHacker,
  type ProjectInput,
} from './validate'
import { isHiddenProject, LIVE_EVENTS } from './config'

// Test entries are excluded even from anonymous totals. Real private projects count.
function countedProjectVisibility() {
  return and(
    ...Object.values(LIVE_EVENTS).flatMap((event) =>
      event.hiddenProjectSlugs?.length
        ? [
            or(
              ne(projects.eventSlug, event.slug),
              notInArray(projects.slug, event.hiddenProjectSlugs),
            ),
          ]
        : [],
    ),
  )
}

function publicProjectVisibility() {
  return and(
    eq(projects.visibility, 'public'),
    eq(projects.listingApproved, true),
    countedProjectVisibility(),
  )
}

/** Aggregate participation only: private records never leave this query. */
export async function listProjectCounts(eventSlug?: string) {
  const events = eventSlug ? [eventSlug] : Object.keys(LIVE_EVENTS)
  if (
    !events.length ||
    events.some((slug) => !Object.hasOwn(LIVE_EVENTS, slug))
  )
    return []
  return getDb()
    .select({
      eventSlug: projects.eventSlug,
      count: sql<number>`count(*)::int`,
    })
    .from(projects)
    .where(and(inArray(projects.eventSlug, events), countedProjectVisibility()))
    .groupBy(projects.eventSlug)
}

/** Public shape of a project. Email is deliberately left out. */
const publicColumns = {
  id: projects.id,
  eventSlug: projects.eventSlug,
  slug: projects.slug,
  name: projects.name,
  tagline: projects.tagline,
  url: projects.url,
  videoUrl: projects.videoUrl,
  screenshotKey: projects.screenshotKey,
  creatorName: projects.creatorName,
  linkedinUrl: projects.linkedinUrl,
  hackers: projects.hackers,
  award: projects.award,
  shareConsent: projects.shareConsent,
  usedLovable: projects.usedLovable,
  jevUsage: projects.jevUsage,
  judgeImpact: projects.judgeImpact,
  judgeCreativity: projects.judgeCreativity,
  judgeJevUse: projects.judgeJevUse,
  judgeScore: projects.judgeScore,
  category: projects.category,
  categoryConfidence: projects.categoryConfidence,
  voteCount: projects.voteCount,
  shareCount: projects.shareCount,
  createdAt: projects.createdAt,
}

export type PublicProject = {
  id: number
  eventSlug: string
  slug: string
  name: string
  tagline: string
  url: string
  videoUrl: string | null
  screenshotKey: string | null
  imageUrl?: string
  creatorCreditsHidden?: boolean
  creatorName: string
  linkedinUrl: string
  hackers: ProjectHacker[]
  award: string | null
  shareConsent: boolean
  usedLovable: boolean
  jevUsage: string | null
  judgeImpact: number | null
  judgeCreativity: number | null
  judgeJevUse: number | null
  judgeScore: number | null
  category: string | null
  categoryConfidence: number | null
  voteCount: number
  shareCount: number
  createdAt: Date
}

export function categoryLabel(key: string | null) {
  if (!key) return null
  return (CATEGORIES as Record<string, { label: string }>)[key]?.label ?? key
}

export const categoryLabels = Object.fromEntries(
  Object.entries(CATEGORIES).map(([k, v]) => [k, v.label]),
) as Record<string, string>

export async function listProjects(
  eventSlug: string,
  readPrivacy?: CreatorPrivacyReader,
): Promise<PublicProject[]> {
  return getDb()
    .select(publicColumns)
    .from(projects)
    .where(and(eq(projects.eventSlug, eventSlug), publicProjectVisibility()))
    .orderBy(
      desc(projects.voteCount),
      desc(projects.shareCount),
      projects.createdAt,
    )
    .then((rows) =>
      applySubmittedContent(
        rows.map((row) => ({ ...row, hackers: projectHackers(row) })),
      ),
    )
    .then((rows) => publicSubmittedCreators(rows, readPrivacy))
    .then(withSubmittedPreviews)
}

export async function listAllProjects(
  readPrivacy?: CreatorPrivacyReader,
): Promise<PublicProject[]> {
  const events = Object.keys(LIVE_EVENTS)
  if (!events.length) return []
  return getDb()
    .select(publicColumns)
    .from(projects)
    .where(and(inArray(projects.eventSlug, events), publicProjectVisibility()))
    .orderBy(desc(projects.createdAt), projects.name)
    .then((rows) =>
      applySubmittedContent(
        rows.map((row) => ({ ...row, hackers: projectHackers(row) })),
      ),
    )
    .then((rows) => publicSubmittedCreators(rows, readPrivacy))
    .then(withSubmittedPreviews)
}

/** Private directory source; the organiser caller must authorize before calling. */
export async function listManagedProjects() {
  return getDb()
    .select({
      ...publicColumns,
      visibility: projects.visibility,
      listingApproved: projects.listingApproved,
    })
    .from(projects)
    .where(
      and(
        inArray(projects.eventSlug, Object.keys(LIVE_EVENTS)),
        countedProjectVisibility(),
      ),
    )
    .then((rows) =>
      applySubmittedContent(
        rows.map((row) => ({ ...row, hackers: projectHackers(row) })),
      ),
    )
}

/** Small public query for crawler discovery, without cookies or private contact data. */
export async function listProjectSitemapEntries() {
  return getDb()
    .select({
      eventSlug: projects.eventSlug,
      slug: projects.slug,
      name: projects.name,
      createdAt: projects.createdAt,
    })
    .from(projects)
    .where(publicProjectVisibility())
    .orderBy(projects.eventSlug, projects.slug)
}

export async function getPublicProject(
  eventSlug: string,
  slug: string,
  readPrivacy?: CreatorPrivacyReader,
): Promise<PublicProject | null> {
  if (isHiddenProject(eventSlug, slug)) return null
  const [project] = await getDb()
    .select(publicColumns)
    .from(projects)
    .where(
      and(
        eq(projects.eventSlug, eventSlug),
        eq(projects.slug, slug),
        publicProjectVisibility(),
      ),
    )
    .limit(1)
  return project
    ? (
        await publicSubmittedCreators(
          await applySubmittedContent([
            { ...project, hackers: projectHackers(project) },
          ]),
          readPrivacy,
        ).then(withSubmittedPreviews)
      )[0]
    : null
}

/** Private source lookup. Call only after the account/organiser authorization gate. */
export async function getProjectManagementSource(
  eventSlug: string,
  slug: string,
  database: Pick<ReturnType<typeof getDb>, 'select'> = getDb(),
) {
  if (
    !Object.hasOwn(LIVE_EVENTS, eventSlug) ||
    isHiddenProject(eventSlug, slug)
  )
    return null
  const [project] = await database
    .select({
      ...publicColumns,
      visibility: projects.visibility,
      listingApproved: projects.listingApproved,
    })
    .from(projects)
    .where(and(eq(projects.eventSlug, eventSlug), eq(projects.slug, slug)))
    .limit(1)
  return project ? { ...project, hackers: projectHackers(project) } : null
}
export async function getJevAnswers(id: number) {
  const [row] = await getDb()
    .select({ jevAnswers: projects.jevAnswers })
    .from(projects)
    .where(and(eq(projects.id, id), publicProjectVisibility()))
    .limit(1)
  return (row?.jevAnswers ?? null) as {
    probabilities?: Record<string, number>
    decisionPowered?: number
  } | null
}

export async function votedProjectIds(
  voterId: string | undefined,
): Promise<Set<number>> {
  if (!voterId) return new Set()
  const rows = await getDb()
    .select({ id: votes.projectId })
    .from(votes)
    .where(eq(votes.voterId, voterId))
  return new Set(rows.map((r) => r.id))
}

async function findId(eventSlug: string, slug: string, publicOnly = false) {
  const [p] = await getDb()
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.eventSlug, eventSlug),
        eq(projects.slug, slug),
        publicOnly ? publicProjectVisibility() : undefined,
      ),
    )
    .limit(1)
  return p?.id ?? null
}

async function uniqueSlug(eventSlug: string, name: string) {
  const base = slugify(name)
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`
    if (!(await findId(eventSlug, candidate))) return candidate
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`
}

export async function createProject(eventSlug: string, input: ProjectInput) {
  // Categorize before insert so the project lands with its Jev label. If Jev is slow or
  // unavailable the project is still saved and categorized later by backfill().
  const jev = await categorizeProject(input).catch((err) => {
    console.error('Jev categorization failed', err)
    return null
  })

  const slug = await uniqueSlug(eventSlug, input.name)
  const [row] = await getDb()
    .insert(projects)
    .values({
      ...input,
      eventSlug,
      slug,
      category: jev?.category ?? null,
      categoryConfidence: jev?.confidence ?? null,
      jevAnswers: jev
        ? {
            probabilities: jev.probabilities,
            decisionPowered: jev.decisionPowered,
          }
        : null,
      jevModel: jev?.model ?? null,
    })
    .returning({ slug: projects.slug, category: projects.category })
  return row
}

/**
 * Retries Jev for up to 3 projects saved while it was unavailable. Callers await it with a
 * short cap, because Next 14 has no after()/waitUntil for route handlers.
 */
const lastAttempt = new Map<number, number>()
export async function backfill(list: PublicProject[], capMs = 2500) {
  const now = Date.now()
  const pending = list
    .filter((p) => !p.category && now - (lastAttempt.get(p.id) ?? 0) > 60_000)
    .slice(0, 3)
  if (!pending.length) return
  pending.forEach((p) => lastAttempt.set(p.id, now))
  const work = Promise.allSettled(
    pending.map(async (p) => {
      const jev = await categorizeProject(p)
      await getDb()
        .update(projects)
        .set({
          category: jev.category,
          categoryConfidence: jev.confidence,
          jevAnswers: {
            probabilities: jev.probabilities,
            decisionPowered: jev.decisionPowered,
          },
          jevModel: jev.model,
        })
        .where(and(eq(projects.id, p.id), isNull(projects.category)))
    }),
  )
  await Promise.race([work, new Promise((r) => setTimeout(r, capMs))])
}

async function refreshVoteCount(projectId: number) {
  const [row] = await getDb()
    .update(projects)
    .set({
      voteCount: sql`(select count(*)::int from ${votes} where ${votes.projectId} = ${projectId})`,
    })
    .where(eq(projects.id, projectId))
    .returning({ voteCount: projects.voteCount })
  return row?.voteCount ?? 0
}

export async function setVote(
  eventSlug: string,
  slug: string,
  voterId: string,
  on: boolean,
) {
  if (isHiddenProject(eventSlug, slug)) return null
  const id = await findId(eventSlug, slug, true)
  if (!id) return null
  if (on) {
    await getDb()
      .insert(votes)
      .values({ projectId: id, voterId })
      .onConflictDoNothing()
  } else {
    await getDb()
      .delete(votes)
      .where(and(eq(votes.projectId, id), eq(votes.voterId, voterId)))
  }
  return { voted: on, voteCount: await refreshVoteCount(id) }
}

export async function addShare(eventSlug: string, slug: string) {
  if (isHiddenProject(eventSlug, slug)) return null
  const [row] = await getDb()
    .update(projects)
    .set({ shareCount: sql`${projects.shareCount} + 1` })
    .where(
      and(
        eq(projects.eventSlug, eventSlug),
        eq(projects.slug, slug),
        publicProjectVisibility(),
      ),
    )
    .returning({ shareCount: projects.shareCount })
  return row ?? null
}

/** Projects whose builders agreed to be featured on hackbarna.com. No emails. */
export async function exportShareable(eventSlug: string) {
  return getDb()
    .select({
      eventSlug: projects.eventSlug,
      slug: projects.slug,
      name: projects.name,
      tagline: projects.tagline,
      url: projects.url,
      videoUrl: projects.videoUrl,
      screenshotKey: projects.screenshotKey,
      usedLovable: projects.usedLovable,
      jevUsage: projects.jevUsage,
      judgeScore: projects.judgeScore,
      creatorName: projects.creatorName,
      linkedinUrl: projects.linkedinUrl,
      hackers: projects.hackers,
      award: projects.award,
      category: projects.category,
      voteCount: projects.voteCount,
      createdAt: projects.createdAt,
    })
    .from(projects)
    .where(
      and(
        eq(projects.eventSlug, eventSlug),
        eq(projects.shareConsent, true),
        publicProjectVisibility(),
      ),
    )
    .orderBy(desc(projects.voteCount))
    .then((rows) =>
      applySubmittedContent(
        rows.map((row) => ({ ...row, hackers: projectHackers(row) })),
      ),
    )
    .then(publicSubmittedCreators)
    .then((rows) => rows.map(({ eventSlug, ...row }) => row))
}
