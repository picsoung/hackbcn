// The scheduler runs on the published site, never on a deploy preview.
export default async function generateProjectPreview() {
  const token = process.env.HACKBARNA_PREVIEW_JOB_TOKEN
  if (
    (process.env.CONTEXT && process.env.CONTEXT !== 'production') ||
    !token ||
    !process.env.HACKBARNA_BROWSER_TOKEN ||
    !process.env.HACKBARNA_BROWSER_ACCOUNT_ID
  )
    return
  const response = await fetch(
    'https://www.hackbarna.com/api/internal/project-previews',
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(24000),
    },
  )
  if (!response.ok)
    throw new Error('Preview worker returned ' + response.status)
}
export const config = { schedule: '*/15 * * * *' }
