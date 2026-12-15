import 'server-only'
import { and, or, eq, asc, desc, isNull, isNotNull, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  eventSettings,
  eventParticipants,
  eventResources,
  eventEntries,
  projectContent,
  projectClaims,
} from '@/db/schema'
import type { IdentityUser } from '@/lib/auth/types'
import {
  isProjectOrganiser,
  ProjectAccessError,
  type ProjectReference,
} from '@/lib/projects/ownership'
import { getLiveEvent, LIVE_EVENTS } from './config'
import { sponsorQuestions } from './sponsor-questions'
import {
  availability,
  eventWindow,
  resourceNames,
  type ParticipantInfo,
  type Perks,
  type ResourceName,
} from './participation'

type DB = ReturnType<typeof getDb>
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0]
export function requireMember(user: IdentityUser) {
  if (!user.emailVerified || !user.email)
    throw new ProjectAccessError('forbidden', 403)
}
export function requireAdmin(user: IdentityUser) {
  if (!isProjectOrganiser(user)) throw new ProjectAccessError('forbidden', 403)
}
export function hubEvent(slug: string) {
  const event = getLiveEvent(slug)
  if (!event?.hub) throw new ProjectAccessError('not_found', 404)
  return { ...event, hub: event.hub }
}
export async function lockedSettings(tx: Tx, slug: string) {
  const event = hubEvent(slug)
  const [row] = await tx
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.eventSlug, slug))
    .for('share')
  if (!row) throw new ProjectAccessError('not_found', 404)
  return { event, row, window: eventWindow(event.hub, row) }
}
// Only schedule information crosses the public page boundary.
export async function publicWindow(slug: string) {
  const event = hubEvent(slug)
  const [row] = await getDb()
    .select({
      enabled: eventSettings.enabled,
      closesAt: eventSettings.closesAt,
    })
    .from(eventSettings)
    .where(eq(eventSettings.eventSlug, slug))
  return row ? eventWindow(event.hub, row) : null
}

// Only completed account submissions qualify. An imported project with the
// same event slug must not inherit the event's editing window.
export async function openEditWindow(
  database: Pick<DB, 'select'>,
  ref: ProjectReference,
) {
  if (ref.kind !== 'submitted') return null
  const hub = getLiveEvent(ref.event)?.hub
  if (!hub) return null
  const [settings] = await database
    .select({
      enabled: eventSettings.enabled,
      closesAt: eventSettings.closesAt,
    })
    .from(eventSettings)
    .innerJoin(
      eventEntries,
      eq(eventEntries.eventSlug, eventSettings.eventSlug),
    )
    .where(
      and(
        eq(eventSettings.eventSlug, ref.event),
        eq(eventEntries.projectKey, ref.key),
        isNotNull(eventEntries.submittedAt),
      ),
    )
    .for('share', { of: eventSettings })
  if (!settings) return null
  const timing = eventWindow(hub, settings)
  return availability(timing, Date.now()).submissions
    ? { closes: timing.closes, zone: timing.zone }
    : null
}

export const hubEvents = Object.values(LIVE_EVENTS).filter((e) => e.hub)

// The two account screens share a single public schedule query, even when events overlap.
export async function accountEvents() {
  const settings = await getDb()
    .select({
      slug: eventSettings.eventSlug,
      enabled: eventSettings.enabled,
      closesAt: eventSettings.closesAt,
    })
    .from(eventSettings)
  return settings.flatMap((row) => {
    const event = getLiveEvent(row.slug)
    if (!event?.hub) return []
    return [
      {
        slug: row.slug,
        name: event.name,
        image: event.image,
        timing: eventWindow(event.hub, row),
      },
    ]
  })
}

export async function myEntries(
  user: IdentityUser,
  slug?: string,
  draftsOnly = false,
  database: Pick<DB, 'select'> = getDb(),
) {
  requireMember(user)
  const rows = await database
    .select({
      id: eventEntries.id,
      slug: eventEntries.eventSlug,
      key: eventEntries.projectKey,
      submitted: eventEntries.submittedAt,
      demo: eventEntries.demo,
      status: projectContent.status,
      name: sql<string>`coalesce(${eventEntries.draft}->>'name',${projectContent.currentContent}->>'name','')`,
    })
    .from(eventEntries)
    .leftJoin(
      projectContent,
      eq(projectContent.projectKey, eventEntries.projectKey),
    )
    .leftJoin(
      projectClaims,
      and(
        eq(projectClaims.accountId, user.id),
        eq(projectClaims.projectKey, eventEntries.projectKey),
      ),
    )
    .where(
      and(
        eq(eventEntries.accountId, user.id),
        slug ? eq(eventEntries.eventSlug, slug) : undefined,
        draftsOnly
          ? isNull(eventEntries.submittedAt)
          : or(
              isNull(eventEntries.submittedAt),
              eq(projectClaims.status, 'verified'),
            ),
      ),
    )
    .orderBy(desc(eventEntries.updatedAt))
  return rows.map((r) => ({
    id: r.id,
    eventSlug: r.slug,
    name: r.name,
    projectKey: r.key,
    submitted: !!r.submitted,
    demo: r.demo,
    status: r.status,
  }))
}

const verifiedWhere = (account: string, slug: string) =>
  and(
    eq(eventParticipants.eventSlug, slug),
    eq(eventParticipants.accountId, account),
  )
export async function isAttending(
  tx: Pick<DB, 'select'>,
  user: IdentityUser,
  slug: string,
) {
  const [match] = await tx
    .select({ at: eventParticipants.verifiedAt })
    .from(eventParticipants)
    .where(verifiedWhere(user.id, slug))
  return !!match?.at
}
export async function canRequestDemo(
  tx: Pick<DB, 'select'>,
  user: IdentityUser,
  slug: string,
) {
  requireMember(user)
  return (
    hubEvent(slug).hub.demoAccess === 'member' || isAttending(tx, user, slug)
  )
}

// Optional server-only fallback for the production offer. Never pass it to the public page.
function managedLovable(slug: string) {
  return slug === 'hack-your-gift-2026'
    ? process.env.HACKBARNA_GIFT_LOVABLE?.trim()
    : undefined
}
export async function participantInfo(
  user: IdentityUser,
  slug: string,
  code?: string,
): Promise<ParticipantInfo> {
  requireMember(user)
  return getDb().transaction(async (tx) => {
    const { event, row, window } = await lockedSettings(tx, slug)
    const now = new Date(),
      live = availability(window, now.getTime()).resources
    let limited = false
    if (code !== undefined) {
      if (!live) throw new ProjectAccessError('closed', 403)
      await tx
        .insert(eventParticipants)
        .values({ eventSlug: slug, accountId: user.id })
        .onConflictDoNothing()
      const where = verifiedWhere(user.id, slug)
      const [record] = await tx
        .select()
        .from(eventParticipants)
        .where(where)
        .for('update')
      if (!record.verifiedAt) {
        const attempts =
          record.attemptedAt &&
          now.getTime() - record.attemptedAt.getTime() < 5 * 60000
            ? record.attempts
            : 0
        limited = attempts >= 6
        if (!limited) {
          const verified = row.roomCode === code.trim().toUpperCase()
          // A failed attempt must commit as well, including concurrent attempts.
          await tx
            .update(eventParticipants)
            .set({
              attempts: verified ? 0 : attempts + 1,
              attemptedAt: now,
              verifiedAt: verified ? now : null,
            })
            .where(where)
        }
      }
    }
    const verified = await isAttending(tx, user, slug)
    const perks: Perks = {},
      available: ResourceName[] = []
    // A member offer opens on sign-in. It never grants venue attendance.
    const memberOffer =
      event.hub.lovable?.access === 'member' && now.getTime() < window.ends
    if (live || memberOffer) {
      const managed = managedLovable(slug)
      if (managed) {
        available.push('lovable')
        if (memberOffer || verified) perks.lovable = managed
      }
      for (const r of await tx
        .select()
        .from(eventResources)
        .where(eq(eventResources.eventSlug, slug))) {
        const name = resourceNames.find((key) => key === r.resource)
        if (!name || !r.value) continue
        const direct = name === 'lovable' && memberOffer
        if (!live && !direct) continue
        if (!available.includes(name)) available.push(name)
        if (direct || verified) perks[name] = r.value
      }
    }
    return {
      verified,
      limited,
      perks,
      available,
      entries: await myEntries(user, slug, false, tx),
    }
  })
}
export async function eventAdmin(user: IdentityUser, slug: string) {
  requireAdmin(user)
  const event = hubEvent(slug)
  const [settings] = await getDb()
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.eventSlug, slug))
  if (!settings) throw new ProjectAccessError('not_found', 404)
  const perks: Perks = {}
  for (const r of await getDb()
    .select()
    .from(eventResources)
    .where(eq(eventResources.eventSlug, slug))) {
    const name = resourceNames.find((key) => key === r.resource)
    if (name) perks[name] = r.value
  }
  const [attendance] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(eventParticipants)
    .where(
      and(
        eq(eventParticipants.eventSlug, slug),
        isNotNull(eventParticipants.verifiedAt),
      ),
    )
  const entries = await getDb()
    .select({
      id: eventEntries.id,
      key: eventEntries.projectKey,
      demo: eventEntries.demo,
      presented: eventEntries.presented,
      sponsorUsage: eventEntries.sponsorUsage,
      content: projectContent.currentContent,
      status: projectContent.status,
    })
    .from(eventEntries)
    .innerJoin(
      projectContent,
      eq(projectContent.projectKey, eventEntries.projectKey),
    )
    .where(
      and(
        eq(eventEntries.eventSlug, slug),
        isNotNull(eventEntries.submittedAt),
      ),
    )
    .orderBy(asc(eventEntries.submittedAt))
  return {
    entries,
    sponsors: sponsorQuestions(event.slug),
    perks,
    managed: !!managedLovable(slug),
    attendance: attendance.n,
    roomCode: settings.roomCode,
    revision: settings.revision,
    window: eventWindow(event.hub, settings),
  }
}
export async function updateEvent(
  user: IdentityUser,
  slug: string,
  input: Record<string, unknown>,
) {
  requireAdmin(user)
  const event = hubEvent(slug)
  if (input.action === 'presented') {
    if (
      typeof input.id !== 'string' ||
      !isId(input.id) ||
      typeof input.presented !== 'boolean'
    )
      throw new ProjectAccessError('invalid', 422)
    const [result] = await getDb()
      .update(eventEntries)
      .set({ presented: input.presented })
      .where(
        and(
          eq(eventEntries.eventSlug, slug),
          eq(eventEntries.demo, true),
          eq(eventEntries.id, input.id),
          isNotNull(eventEntries.submittedAt),
        ),
      )
      .returning({ id: eventEntries.id })
    if (!result) throw new ProjectAccessError('not_found', 404)
    return result
  }
  const hours = input.hours
  if (
    input.action !== 'settings' ||
    typeof hours !== 'number' ||
    !Number.isSafeInteger(hours) ||
    hours < 0 ||
    hours > 8760 ||
    typeof input.enabled !== 'boolean' ||
    typeof input.revision !== 'number' ||
    !Number.isSafeInteger(input.revision) ||
    typeof input.roomCode !== 'string' ||
    !/^[A-Z0-9-]{6,32}$/.test(input.roomCode)
  )
    throw new ProjectAccessError('invalid', 422)
  const { roomCode, enabled, revision } = input
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(eventSettings)
      .set({
        roomCode,
        enabled,
        revision: revision + 1,
        closesAt: new Date(Date.parse(event.hub.endsAt) + hours * 3600000),
      })
      .where(
        and(
          eq(eventSettings.eventSlug, slug),
          eq(eventSettings.revision, revision),
        ),
      )
      .returning({ revision: eventSettings.revision })
    if (!row) throw new ProjectAccessError('conflict', 409)
    for (const name of resourceNames) {
      const value = input[name]
      if (typeof value !== 'string' || value.length > 240)
        throw new ProjectAccessError('invalid', 422)
      await tx
        .insert(eventResources)
        .values({ eventSlug: slug, resource: name, value: value.trim() })
        .onConflictDoUpdate({
          target: [eventResources.eventSlug, eventResources.resource],
          set: { value: value.trim() },
        })
    }
    return row
  })
}
export function isId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
      value,
    )
  )
}
