import 'server-only'
import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import type { Project } from '@/app/helpers/projects'
import type { PublicProject } from '@/lib/live/projects'
import { archivedProjectContent } from '@/lib/project-detail'

export type CaptureTarget = { projectKey: string; url: string; digest: string }
export const previewPath = (digest: string) => '/api/project-previews/' + digest
export const previewStore = () =>
  getStore({ name: 'project-previews', consistency: 'strong' })
export const previewKey = (digest: string) => 'ready/' + digest

/** Render public demos only. Do not send query strings, credentials or private hosts to the renderer. */
export function captureTarget(
  projectKey: string,
  website?: string,
): CaptureTarget | null {
  if (!website || website.length > 2048) return null
  let url: URL
  try {
    url = new URL(website)
  } catch {
    return null
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(url.hostname) ||
    /\.(localhost|local|internal|test|invalid|lan|home|onion|arpa)$/.test(
      url.hostname,
    ) ||
    /(^|\.)(github\.com|gitlab\.com|bitbucket\.org|linkedin\.com|youtube\.com|youtu\.be|hackbarna\.com)$/.test(
      url.hostname,
    )
  )
    return null
  // Some submissions use an old HTTP link. Only attempt the secure version.
  url.protocol = 'https:'
  const digest = createHash('sha256')
    .update(projectKey + '\0' + url.href)
    .digest('hex')
  return { projectKey, url: url.href, digest }
}

export function submittedTarget(project: PublicProject) {
  if (project.imageUrl || project.screenshotKey || project.videoUrl) return null
  return captureTarget(
    'submitted:' + project.eventSlug + ':' + project.slug,
    project.url,
  )
}
export function archiveTarget(project: Project) {
  const { data } = project
  if (
    data.projectImage ||
    data.thumbnailUrl ||
    data.youtubeLink ||
    archivedProjectContent(project).media
  )
    return null
  return captureTarget('archive:' + project.slug, data.links?.website)
}

/** Called only after approval, project visibility and link privacy filtering. */
async function attach<T>(
  rows: T[],
  target: (row: T) => CaptureTarget | null,
  apply: (row: T, src: string) => T,
) {
  const candidates = rows.map(target)
  if (!candidates.some(Boolean)) return rows
  let available: Set<string>
  try {
    // Project reads and capture checks only need a single metadata lookup.
    const single = candidates[0]
    if (rows.length === 1 && single) {
      return (await previewStore().getMetadata(previewKey(single.digest)))
        ? [apply(rows[0], previewPath(single.digest))]
        : rows
    }
    // One listing for a grid, without downloading any image bytes.
    const { blobs } = await previewStore().list()
    available = new Set(blobs.map((blob) => blob.key))
  } catch {
    // A missing local store or unavailable image service must not break projects.
    return rows
  }
  return rows.map((row, index) => {
    const candidate = candidates[index]
    return candidate && available.has(previewKey(candidate.digest))
      ? apply(row, previewPath(candidate.digest))
      : row
  })
}
export function withSubmittedPreviews(projects: PublicProject[]) {
  return attach(projects, submittedTarget, (project, imageUrl) => ({
    ...project,
    imageUrl,
  }))
}
export function withArchivePreviews(projects: Project[]) {
  return attach(projects, archiveTarget, (project, thumbnailUrl) => ({
    ...project,
    data: { ...project.data, thumbnailUrl, projectImage: thumbnailUrl },
  }))
}
