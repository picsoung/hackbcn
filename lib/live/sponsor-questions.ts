import 'server-only'
import { getEventDataBySlug } from '@/lib/events-server'
import { ProjectAccessError } from '@/lib/projects/ownership'
import type { SponsorAnswer } from './participation'

/** Only product sponsors, never venue, partner or community sponsor rows. */
export function sponsorQuestions(slug: string) {
  const sponsors = getEventDataBySlug(slug)?.sponsors ?? []
  return Array.from(
    new Set(
      sponsors
        .filter((s) => s.askUsage !== false)
        .map((s) => s.name.trim())
        .filter(Boolean),
    ),
  )
}

export function sponsorAnswers(raw: unknown, names: string[]): SponsorAnswer[] {
  if (raw === undefined) return []
  const remaining = new Set(names)
  if (!Array.isArray(raw) || raw.length > remaining.size)
    throw new ProjectAccessError('invalid', 422)
  return raw.map((answer) => {
    if (
      !answer ||
      typeof answer.used !== 'boolean' ||
      !remaining.delete(answer.name)
    )
      throw new ProjectAccessError('invalid', 422)
    return { name: answer.name, used: answer.used }
  })
}
