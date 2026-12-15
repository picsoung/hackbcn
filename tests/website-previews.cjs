const assert = require('node:assert/strict')
const { eq } = require('drizzle-orm')
const sharp = require('sharp')
const { randomUUID } = require('node:crypto')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { setEnvironmentContext } = require('@netlify/blobs')
const { BlobsServer } = require('@netlify/blobs/server')

// The caller supplies an empty PostgreSQL schema. No requests leave this test.
module.exports = async function testWebsitePreviews(database, tables) {
  const { captureNextPreview } = require('../lib/projects/preview-worker.ts')
  const { getPublicProject } = require('../lib/live/projects.ts')
  const {
    getPublicArchivedProject,
  } = require('../lib/projects/archive-visibility.ts')
  const {
    captureTarget,
    previewStore,
    previewKey,
    submittedTarget,
    previewPath,
  } = require('../lib/projects/website-preview.ts')
  const { GET } = require('../app/api/project-previews/[digest]/route.ts')
  const { POST } = require('../app/api/internal/project-previews/route.ts')
  const { liveProjects, creatorPrivacy, projectContent } = tables
  const archiveKey = 'archive:aisummit26/ai-meeting-moderator'
  const eventSlug = 'hacknight-5-jevathon-2026'
  const slug = 'website-preview-fixture'
  const key = 'submitted:' + eventSlug + ':' + slug
  const url = 'https://demo.example.org/app'
  const target = captureTarget(key, url)
  assert.deepEqual(captureTarget(key, 'http://demo.example.org/app'), target)
  for (const unsafe of [
    '',
    'broken',
    'ftp://example.org',
    'https://demo.example.org:4444/',
    'https://127.0.0.1/',
    'https://[::1]',
    'https://localhost/',
    'https://intranet.local',
    'https://user:secret@example.org',
    url + '?token=private',
    url + '#private',
    'https://www.github.com/example/repo',
    'https://youtube.com/watch',
  ])
    assert.equal(captureTarget(key, unsafe), null)
  for (const field of ['imageUrl', 'screenshotKey', 'videoUrl']) {
    assert.equal(
      submittedTarget({ eventSlug, slug, url, [field]: 'media' }),
      null,
    )
  }
  await database.insert(liveProjects).values({
    eventSlug,
    slug,
    name: 'Demo',
    tagline: 'Public demo',
    url,
    creatorName: 'Fixture',
    creatorEmail: 'fixture@example.test',
    linkedinUrl: '',
  })
  const change = (values) =>
    database.update(liveProjects).set(values).where(eq(liveProjects.slug, slug))
  const read = (digest = target.digest) =>
    GET(new Request('https://example.test/'), { params: { digest } })
  const job = (token) =>
    POST(
      new Request('https://example.test/', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token },
      }),
    )
  const jpeg = await sharp({
    create: { width: 160, height: 100, channels: 3, background: '#ff3d9a' },
  })
    .jpeg()
    .toBuffer()
  const original = global.fetch
  const environment = process.env
  const directory = await mkdtemp(join(tmpdir(), 'hackbarna-previews-'))
  const localToken = randomUUID()
  const server = new BlobsServer({
    directory,
    token: localToken,
    logger: () => {},
  })
  const { address } = await server.start()
  const apiURL = new URL(address).origin
  const token = 'b'.repeat(64)
  process.env = {
    ...environment,
    HACKBARNA_PREVIEW_JOB_TOKEN: token,
    HACKBARNA_BROWSER_ACCOUNT_ID: 'a'.repeat(32),
    HACKBARNA_BROWSER_TOKEN: '',
  }
  try {
    setEnvironmentContext({ siteID: randomUUID(), token: localToken, apiURL })
    let calls = 0
    global.fetch = async (endpoint, init) => {
      if (new URL(endpoint.url ?? endpoint).origin === apiURL)
        return original(endpoint, init)
      calls++
      assert.equal(
        endpoint,
        'https://api.cloudflare.com/client/v4/accounts/' +
          'a'.repeat(32) +
          '/browser-run/screenshot',
      )
      assert.equal(init.redirect, 'error')
      assert.equal(JSON.parse(init.body).url, url)
      return new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
    }
    assert.equal((await job('f'.repeat(64))).status, 401)
    assert.equal((await job(token)).status, 503)
    assert.deepEqual((await previewStore().list()).blobs, [])
    process.env.HACKBARNA_BROWSER_TOKEN = 'fixture-token'
    assert.deepEqual(await (await job(token)).json(), { status: 'captured' })
    assert.equal(calls, 1)
    assert.equal(
      (await getPublicProject(eventSlug, slug)).imageUrl,
      previewPath(target.digest),
    )
    const result = await read()
    assert.equal(result.status, 200)
    assert.equal(result.headers.get('cache-control'), 'private, no-store')
    assert.equal(result.headers.get('content-type'), 'image/webp')
    const webp = Buffer.from(await result.arrayBuffer())
    assert.equal((await sharp(webp).metadata()).format, 'webp')
    assert.equal((await read('a'.repeat(64))).status, 404)
    const subjectKey = 'project:' + key
    await database
      .insert(creatorPrivacy)
      .values({ subjectKey, hiddenFields: ['otherLinks'] })
    assert.equal((await read()).status, 404)
    await database
      .delete(creatorPrivacy)
      .where(eq(creatorPrivacy.subjectKey, subjectKey))
    for (const update of [
      { visibility: 'private' },
      { visibility: 'public', listingApproved: false },
      { listingApproved: true, videoUrl: 'https://youtu.be/abcdefghijk' },
      { videoUrl: null, url: url + '/new' },
    ]) {
      await change(update)
      assert.equal((await read()).status, 404)
    }
    assert.equal(
      await captureNextPreview(async (candidate) => {
        assert.equal(candidate.url, url + '/new')
        await change({ visibility: 'private' })
        return webp
      }),
      'skipped',
    )
    assert.equal(
      (await read(captureTarget(key, url + '/new').digest)).status,
      404,
    )
    await change({ visibility: 'public' })
    // Keep an eligible archive entry even if all real projects add their own media.
    await database.insert(projectContent).values({
      projectKey: archiveKey,
      approvedContent: {
        name: 'Archive demo',
        description: 'Public demo',
        website: url + '/archive',
        video: '',
        image: '',
      },
    })
    // A reserved URL is on cooldown. The next eligible project comes from the archive.
    let archive
    assert.equal(
      await captureNextPreview(async (candidate) => {
        archive = candidate
        return webp
      }),
      'captured',
    )
    assert.match(archive.projectKey, /^archive:/)
    const archived = await getPublicArchivedProject(
      archive.projectKey.slice(8).split('/'),
    )
    assert.equal(archived.data.projectImage, previewPath(archive.digest))
    assert.equal((await read(archive.digest)).status, 200)
    assert.equal(calls, 1)
    await change({ url: url + '/unavailable' })
    const fail = async (candidate) => {
      assert.equal(candidate.projectKey, key)
      throw new Error('Renderer timeout')
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      await assert.rejects(() => captureNextPreview(fail), /Renderer timeout/)
      const { digest } = captureTarget(key, url + '/unavailable')
      const lock = 'attempts/' + digest
      const row = await previewStore().get(lock, { type: 'json' })
      assert.equal(row.attempts, attempt)
      assert.equal(await previewStore().getMetadata(previewKey(digest)), null)
      await previewStore().setJSON(lock, { ...row, nextAttemptAt: 0 })
    }
    await captureNextPreview(async (candidate) => {
      assert.notEqual(candidate.projectKey, key)
      return webp
    })
  } finally {
    global.fetch = original
    process.env = environment
    await server.stop()
    await rm(directory, { force: true, recursive: true })
    await database.delete(liveProjects).where(eq(liveProjects.slug, slug))
    await database
      .delete(projectContent)
      .where(eq(projectContent.projectKey, archiveKey))
  }
  console.log(
    'PASS website preview eligibility, authenticated renderer, privacy, replacement, cooldown and archive',
  )
}
