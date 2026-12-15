import 'server-only'
import { getPublicProject, listAllProjects } from '@/lib/live/projects'
import { normalizeImage, readImageBody } from '@/lib/media/images'
import {
  getPublicArchivedProject,
  getPublicArchivedProjects,
} from './archive-visibility'
import { projectReference } from './ownership'
import {
  previewKey,
  previewStore,
  submittedTarget,
  archiveTarget,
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

async function currentTarget(key: string) {
  const ref = projectReference(key)
  if (!ref) return null
  if (ref.kind === 'archive') {
    const project = await getPublicArchivedProject(ref.slug)
    return project && archiveTarget(project)
  }
  const project = await getPublicProject(ref.event, ref.slug)
  return project && submittedTarget(project)
}

/** Process at most one approved public website per scheduled invocation. */
export async function captureNextPreview(render = renderWebsite) {
  if (render === renderWebsite) browserConfig()
  const projects = await listAllProjects()
  const archive = await getPublicArchivedProjects()
  const candidates = [
    ...projects.map(submittedTarget),
    ...archive.map(archiveTarget),
  ].filter((target): target is CaptureTarget => !!target)
  if (!candidates.length) return 'idle'
  const store = previewStore()
  // The list includes ETags even when the local Blobs server omits them on GET.
  const { blobs } = await store.list()
  const existing = new Map(blobs.map(({ key, etag }) => [key, etag]))
  for (const target of candidates) {
    const { digest, projectKey } = target
    const key = previewKey(digest)
    if (existing.has(key)) continue
    const lock = 'attempts/' + digest
    const etag = existing.get(lock)
    const previous = etag ? await store.get(lock, { type: 'json' }) : null
    const now = Date.now()
    if (previous && (previous.attempts >= 3 || previous.nextAttemptAt > now))
      continue
    // Conditional writes prevent concurrent runs from rendering the same demo.
    const reservation = await store.setJSON(
      lock,
      {
        attempts: (previous?.attempts ?? 0) + 1,
        nextAttemptAt: now + 6 * 3600000,
      },
      etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
    )
    if (!reservation.modified) continue
    if (await store.getMetadata(key)) return 'idle'
    const image = await render(target)
    // Recheck the approved URL and visibility after rendering.
    if ((await currentTarget(projectKey))?.digest !== digest) return 'skipped'
    const { modified } = await store.set(key, Uint8Array.from(image).buffer, {
      metadata: { projectKey },
      onlyIfNew: true,
    })
    return modified ? 'captured' : 'idle'
  }
  return 'idle'
}
