import 'server-only'
import { getContext } from '@netlify/functions'
import { getPublicProject } from '@/lib/live/projects'
import { normalizeImage, readImageBody } from '@/lib/media/images'
import { projectReference } from './ownership'
import {
  previewKey,
  previewStore,
  submittedTarget,
  type CaptureTarget,
} from './website-preview'

function browserConfig() {
  const account = process.env.HACKBARNA_BROWSER_ACCOUNT_ID
  const token = process.env.HACKBARNA_BROWSER_TOKEN
  if (!account || !/^[a-f0-9]{32}$/i.test(account) || !token)
    throw new Error('Browser not configured')
  return { account, token }
}

export async function renderWebsite(target: CaptureTarget) {
  const { account, token } = browserConfig()
  // Only the renderer receives the public URL. Never follow a project URL from the app server.
  const result = await fetch(
    'https://api.cloudflare.com/client/v4/accounts/' +
      account +
      '/browser-run/screenshot',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: target.url,
        viewport: { width: 1440, height: 900 },
        gotoOptions: { waitUntil: 'networkidle2', timeout: 12000 },
        screenshotOptions: { type: 'jpeg', quality: 85, fullPage: false },
      }),
      signal: AbortSignal.timeout(15500),
      redirect: 'error',
      cache: 'no-store',
    },
  )
  if (!result.ok) throw new Error('Screenshot unavailable')
  const image = await normalizeImage(await readImageBody(result), 'project')
  if (image.length > 384 * 1024) throw new Error('Screenshot too large')
  return image
}

async function stillEligible(target: CaptureTarget) {
  const ref = projectReference(target.projectKey)
  if (ref?.kind !== 'submitted') return false
  const project = await getPublicProject(ref.event, ref.slug)
  return !!project && submittedTarget(project)?.digest === target.digest
}

/** One attempt per publication. Use only the approved URL, never a later edit. */
export async function capturePreview(
  target: CaptureTarget,
  render = renderWebsite,
) {
  if (!(await stillEligible(target))) return 'skipped'
  const { digest, projectKey } = target
  const store = previewStore()
  const reservation = await store.setJSON(
    'attempts/' + digest,
    { attemptedAt: Date.now() },
    { onlyIfNew: true },
  )
  if (!reservation.modified) return 'skipped'
  const image = await render(target)
  // Visibility, demo link and builder media can change during the render.
  if (!(await stillEligible(target))) return 'skipped'
  const { modified } = await store.set(
    previewKey(digest),
    Uint8Array.from(image).buffer,
    {
      metadata: { projectKey },
      onlyIfNew: true,
    },
  )
  return modified ? 'captured' : 'skipped'
}

/** Call after commit. Cover generation must never delay or fail publication. */
export function captureOnPublication(target: CaptureTarget | null) {
  if (
    !target ||
    !process.env.HACKBARNA_BROWSER_ACCOUNT_ID ||
    !process.env.HACKBARNA_BROWSER_TOKEN
  )
    return
  try {
    const context = getContext()
    if (context.deploy.context !== 'production') return
    context.waitUntil(
      capturePreview(target).catch(() => {
        console.warn(
          'Project screenshot unavailable. Keeping the default cover.',
        )
      }),
    )
  } catch {
    console.warn('No Netlify request context for project screenshot.')
  }
}
