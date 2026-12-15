import { timingSafeEqual } from 'node:crypto'
import { captureNextPreview } from '@/lib/projects/preview-worker'

export const dynamic = 'force-dynamic'
export async function POST(request: Request) {
  const expected = process.env.HACKBARNA_PREVIEW_JOB_TOKEN ?? ''
  const supplied = request.headers
    .get('authorization')
    ?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1]
  if (
    !supplied ||
    !/^[a-f0-9]{64}$/i.test(expected) ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
  )
    return new Response(null, { status: 401 })
  try {
    return Response.json({ status: await captureNextPreview() })
  } catch {
    return new Response(null, { status: 503 })
  }
}
