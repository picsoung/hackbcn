import type { BuilderProfile } from '../builders'
import { claimRosterDigest } from '../projects/email-proof'
import type { BuilderBinding } from '../projects/privacy-model'

export type VerifiedEmailBinding = BuilderBinding & {
  keyId: string
  emailHash: string
}

type EmailGroup = { slugs: string[]; verifiedCredits: string[] }

/** Only active individual claims enter here. Keep proof keys and account IDs private. */
export function verifiedEmailGroups(
  profiles: BuilderProfile[],
  rosters: Map<string, { name: string; linkedinUrl?: string | null }[]>,
  bindings: VerifiedEmailBinding[],
): EmailGroup[] {
  const sources = new Map<string, BuilderProfile>()
  for (const profile of profiles)
    for (const credit of profile.credits)
      sources.set(`${credit.projectKey}:${credit.index}`, profile)

  const byEmail = new Map<string, VerifiedEmailBinding[]>()
  const bySlug = new Map<string, Set<string>>()
  for (const binding of bindings) {
    const { projectKey, creditIndex, rosterDigest, keyId, emailHash } = binding
    const roster = rosters.get(projectKey)
    const source = sources.get(`${projectKey}:${creditIndex}`)
    if (
      !source ||
      !roster?.[creditIndex] ||
      claimRosterDigest(roster) !== rosterDigest ||
      !keyId ||
      !emailHash
    )
      continue
    const key = `${keyId}:${emailHash}`
    const rows = byEmail.get(key) ?? []
    rows.push(binding)
    byEmail.set(key, rows)
    const keys = bySlug.get(source.slug) ?? new Set<string>()
    keys.add(key)
    bySlug.set(source.slug, keys)
  }

  const groups: EmailGroup[] = []
  for (const rows of Array.from(byEmail.values())) {
    if (rows.length < 2 || new Set(rows.map((row) => row.accountId)).size !== 1)
      continue
    const verifiedCredits = rows.map(
      (row) => `${row.projectKey}:${row.creditIndex}`,
    )
    const members = new Set(
      verifiedCredits.map((credit) => sources.get(credit)!),
    )
    const slugs = Array.from(members).map((profile) => profile.slug)
    if (slugs.length < 2 || slugs.some((slug) => bySlug.get(slug)!.size !== 1))
      continue
    // Do not collapse distinct team positions, even through an older social match.
    const projects = Array.from(members).flatMap(
      (profile) => profile.projectKeys,
    )
    if (new Set(projects).size !== projects.length) continue
    groups.push({ slugs, verifiedCredits })
  }
  return groups
}

function completeness(profile: BuilderProfile) {
  return (
    Object.keys(profile.links).length +
    Number(!!profile.image) +
    Number(!!profile.bio) +
    Number(/\s/.test(profile.name.trim()))
  )
}

/** Only evidence visible in this directory can connect two of its URLs. */
export function builderAliases(
  groups: EmailGroup[],
  visible: BuilderProfile[],
  originals: BuilderProfile[] = visible,
) {
  // Hiding links or a portrait should not change which record is primary.
  const scores = new Map(
    originals.map((profile) => [profile.slug, completeness(profile)]),
  )
  const byCredit = new Map<string, BuilderProfile>()
  for (const profile of visible)
    for (const credit of profile.credits)
      byCredit.set(`${credit.projectKey}:${credit.index}`, profile)
  const aliases = new Map<string, string>()
  for (const group of groups) {
    const candidates = new Set<BuilderProfile>()
    for (const credit of group.verifiedCredits) {
      const profile = byCredit.get(credit)
      if (profile) candidates.add(profile)
    }
    const [primary, ...others] = Array.from(candidates).sort(
      (a, b) =>
        (scores.get(b.slug) ?? completeness(b)) -
          (scores.get(a.slug) ?? completeness(a)) ||
        b.projectKeys.length - a.projectKeys.length ||
        a.slug.localeCompare(b.slug),
    )
    for (const other of others) aliases.set(other.slug, primary.slug)
  }
  return aliases
}

/** Preserve the primary display and all visible credits. This grants no project access. */
export function combineBuilderProfiles(
  profiles: BuilderProfile[],
  aliases: Map<string, string>,
) {
  const merged = new Map(profiles.map((profile) => [profile.slug, profile]))
  for (const [alias, target] of Array.from(aliases)) {
    const primary = merged.get(target)
    const secondary = merged.get(alias)
    if (!primary || !secondary) continue
    merged.set(target, {
      ...primary,
      credits: [...primary.credits, ...secondary.credits],
      projectKeys: Array.from(
        new Set([...primary.projectKeys, ...secondary.projectKeys]),
      ),
    })
    merged.delete(alias)
  }
  return Array.from(merged.values())
}
