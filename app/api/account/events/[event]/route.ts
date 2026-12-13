import { projectMutation } from '@/lib/projects/ownership-api'
import { ProjectAccessError } from '@/lib/projects/ownership'
import { participantInfo, updateEvent } from '@/lib/live/event-store'
import { removeDraft, saveEntry } from '@/lib/live/entries'

export const dynamic = 'force-dynamic'
export async function POST(
  request: Request,
  { params }: { params: { event: string } },
) {
  return projectMutation(
    request,
    async (user, body) => {
      const slug = params.event
      switch (body.action) {
        case 'access':
          return participantInfo(user, slug)
        case 'unlock':
          if (typeof body.code !== 'string' || body.code.length > 64)
            throw new ProjectAccessError('invalid', 422)
          return participantInfo(user, slug, body.code)
        case 'draft':
        case 'submit':
          return saveEntry(user, slug, body)
        case 'discard':
          return removeDraft(user, slug, body.id, body.revision)
        case 'settings':
        case 'presented':
          return updateEvent(user, slug, body)
        default:
          throw new ProjectAccessError('invalid', 422)
      }
    },
    32768,
  )
}
