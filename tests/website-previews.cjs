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
module.exports = async function testWebsitePreviews(
  database,
  tables,
  organiser,
) {
  const {
    capturePreview,
    captureOnPublication,
  } = require('../lib/projects/preview-worker.ts')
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
  const {
    saveProjectEdit,
    reviewProjectEdit,
  } = require('../lib/projects/edit-store.ts')
  const { projectContentHistory } = tables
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
    listingApproved: false,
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
  // Use the real getContext() helper with a local Netlify request context.
  const requests =
    globalThis[Symbol.for('@netlify/functions/request-context-store')]
  const tasks = []
  const request = (fn, context = 'production') =>
    requests.run(
      {
        context: { deploy: { context }, waitUntil: (task) => tasks.push(task) },
      },
      fn,
    )
  const content = {
    name: 'Fixture',
    description: 'Demo',
    website: url,
    video: '',
    image: '',
  }
  const clearContent = async () => {
    await database
      .delete(projectContentHistory)
      .where(eq(projectContentHistory.projectKey, key))
    await database
      .delete(projectContent)
      .where(eq(projectContent.projectKey, key))
  }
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
  process.env = {
    ...environment,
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
      assert.equal(
        JSON.parse(init.body).url,
        calls === 1 ? url : url + '/direct',
      )
      return new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })
    }
    request(() => captureOnPublication(target))
    assert.equal(tasks.length, 0)
    process.env.HACKBARNA_BROWSER_TOKEN = 'fixture-token'
    request(() => captureOnPublication(target), 'deploy-preview')
    assert.equal(tasks.length, 0)
    // Approval, including an organiser's direct save, must never capture a
    // private project, an ineligible link or a project with its own media.
    for (const [changes, edit] of [
      [{ visibility: 'private' }, {}],
      [{ screenshotKey: 'existing' }, {}],
      [{}, { video: 'https://youtu.be/abcdefghijk' }],
      [{}, { image: 'https://demo.example.org/image.jpg' }],
      [{}, { website: 'https://github.com/example/repo' }],
      [{}, { website: '' }],
    ]) {
      await change({
        visibility: 'public',
        screenshotKey: null,
        listingApproved: false,
        ...changes,
      })
      await database
        .insert(projectContent)
        .values({
          projectKey: key,
          currentContent: { ...content, ...edit },
          revision: 1,
          status: 'pending',
        })
      await request(() => reviewProjectEdit(organiser, key, 1, 'approve', ''))
      await request(() => saveProjectEdit(organiser, key, 2, content))
      assert.equal(tasks.length, 0)
      await clearContent()
    }
    await change({ listingApproved: false })
    await database
      .insert(projectContent)
      .values({
        projectKey: key,
        currentContent: content,
        revision: 1,
        status: 'pending',
      })
    await request(() =>
      reviewProjectEdit(organiser, key, 1, 'reject', 'Needs clarification'),
    )
    assert.equal(tasks.length, 0)
    await clearContent()
    await database
      .insert(projectContent)
      .values({
        projectKey: key,
        currentContent: content,
        revision: 1,
        status: 'pending',
      })
    assert.equal(await capturePreview(target), 'skipped')
    assert.equal(calls, 0)
    const approvals = await request(() =>
      Promise.allSettled(
        [1, 2].map(() => reviewProjectEdit(organiser, key, 1, 'approve', '')),
      ),
    )
    assert.equal(approvals.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal(tasks.length, 1)
    assert.equal(await tasks.pop(), 'captured')
    await request(() =>
      saveProjectEdit(organiser, key, 2, {
        ...content,
        website: url + '/other',
      }),
    )
    assert.equal(tasks.length, 0)
    await clearContent()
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
      await capturePreview(
        captureTarget(key, url + '/new'),
        async (candidate) => {
          assert.equal(candidate.url, url + '/new')
          await change({ visibility: 'private' })
          return webp
        },
      ),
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
    // Already generated archive covers remain readable, but no archive is rendered.
    const archive = captureTarget(archiveKey, url + '/archive')
    assert.equal(await capturePreview(archive), 'skipped')
    await previewStore().set(
      previewKey(archive.digest),
      Uint8Array.from(webp).buffer,
      { metadata: { projectKey: archiveKey } },
    )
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
    const failed = captureTarget(key, url + '/unavailable')
    await assert.rejects(() => capturePreview(failed, fail), /Renderer timeout/)
    assert.equal(await capturePreview(failed, fail), 'skipped')
    assert.equal(
      await previewStore().getMetadata(previewKey(failed.digest)),
      null,
    )
    // An upload during rendering wins. A changed URL must not be sent to Cloudflare.
    await change({ url: url + '/race' })
    const race = captureTarget(key, url + '/race')
    assert.equal(
      await capturePreview(race, async () => {
        await change({ screenshotKey: 'uploaded' })
        return webp
      }),
      'skipped',
    )
    assert.equal(
      await previewStore().getMetadata(previewKey(race.digest)),
      null,
    )
    await change({ screenshotKey: null, listingApproved: false })
    assert.equal(
      await capturePreview(captureTarget(key, url + '/stale'), fail),
      'skipped',
    )
    await request(() =>
      saveProjectEdit(organiser, key, 0, {
        ...content,
        website: url + '/direct',
      }),
    )
    assert.equal(tasks.length, 1)
    await tasks.pop()
    assert.equal(calls, 2)
    await clearContent()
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
    'PASS website preview eligibility, first publication, duplicate approval, privacy, media races and legacy covers',
  )
}
