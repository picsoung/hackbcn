import { getPublicProject } from '@/lib/live/projects'
import { getPublicArchivedProject } from '@/lib/projects/archive-visibility'
import { projectReference } from '@/lib/projects/ownership'
import {
  captureTarget,
  previewKey,
  previewPath,
  previewStore,
} from '@/lib/projects/website-preview'

export const dynamic = 'force-dynamic'
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}
const missing = () => new Response(null, { status: 404, headers })

export async function GET(
  _request: Request,
  { params: { digest } }: { params: { digest: string } },
) {
  if (!/^[a-f0-9]{64}$/.test(digest)) return missing()
  const row = await previewStore().getWithMetadata(previewKey(digest), {
    type: 'arrayBuffer',
  })
  const ref = projectReference(row?.metadata.projectKey)
  if (!row || !ref) return missing()
  // The public lookup rechecks visibility, current link, and user-provided media.
  if (ref.kind === 'archive') {
    const project = await getPublicArchivedProject(ref.slug)
    if (
      project?.data.projectImage !== previewPath(digest) ||
      captureTarget(ref.key, project.data.links?.website)?.digest !== digest
    )
      return missing()
  } else {
    const project = await getPublicProject(ref.event, ref.slug)
    if (
      project?.imageUrl !== previewPath(digest) ||
      captureTarget(ref.key, project.url)?.digest !== digest
    )
      return missing()
  }
  return new Response(row.data, {
    headers: { ...headers, 'Content-Type': 'image/webp' },
  })
}
