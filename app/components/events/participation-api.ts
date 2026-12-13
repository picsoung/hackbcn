import { hubCopy } from '@/data/event-hub'
import { projectManagementCopy } from '@/data/project-management'

export async function eventRequest<T>(
  slug: string,
  locale: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const copy = projectManagementCopy(locale),
    hub = hubCopy(locale)
  const response = await fetch(
    '/api/account/events/' + encodeURIComponent(slug),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(body),
      signal,
    },
  )
  const data = await response.json()
  if (!response.ok) {
    const errors: Record<string, string> = {
      conflict: copy.conflict,
      invalid: copy.invalid,
      forbidden: copy.forbidden,
      closed: hub.closed,
      demo_closed: hub.demoClosed,
      unauthorized: hub.signIn,
    }
    throw new Error(errors[data.error] || copy.error)
  }
  return data
}
