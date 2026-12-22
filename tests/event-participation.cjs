const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { eq } = require('drizzle-orm')
module.exports = async function testParticipation({
  database,
  reviewRequest,
  alice,
  bob,
  stranger,
  organiser,
  unverified,
  signIn,
}) {
  const slug = 'hack-your-gift-2026'
  const { getLiveEvent } = require('../lib/live/config.ts')
  const {
    eventWindow,
    availability,
    groupAccountEvents,
  } = require('../lib/live/participation.ts')
  const hub = getLiveEvent(slug).hub
  const event = eventWindow(hub, { enabled: true, closesAt: null })
  assert.equal(new Date(event.closes).toISOString(), '2026-12-15T21:00:00.000Z')
  assert.equal(availability(event, event.starts - 1).submissions, false)
  assert.equal(availability(event, event.starts).submissions, true)
  assert.equal(availability(event, event.demos - 1).demos, true)
  assert.equal(availability(event, event.demos).demos, false)
  assert.equal(availability(event, event.ends).resources, false)
  assert.equal(availability(event, event.closes - 1).submissions, true)
  assert.equal(availability(event, event.closes).submissions, false)
  assert.equal(
    availability({ ...event, enabled: false }, event.starts).submissions,
    false,
  )
  const open = { timing: event }
  const earlier = { timing: { ...event, closes: event.ends } }
  const future = {
    timing: {
      ...event,
      starts: event.closes + 10,
      ends: event.closes + 200,
      closes: event.closes + 300,
    },
  }
  const paused = { timing: { ...event, enabled: false } }
  assert.deepEqual(groupAccountEvents([future, open], event.starts - 1), {
    active: [],
    upcoming: [open, future],
  })
  assert.deepEqual(groupAccountEvents([open, future, earlier], event.starts), {
    active: [earlier, open],
    upcoming: [future],
  })
  assert.deepEqual(groupAccountEvents([open, earlier, paused], event.ends), {
    active: [open],
    upcoming: [],
  })
  assert.deepEqual(groupAccountEvents([open], event.closes), {
    active: [],
    upcoming: [],
  })
  assert.deepEqual(groupAccountEvents([paused], event.starts).active, [paused])
  const {
    accountEvents,
    participantInfo,
    eventAdmin,
    updateEvent,
    myEntries,
    openEditWindow,
  } = require('../lib/live/event-store.ts')
  const {
    saveEntry,
    readEntry,
    removeDraft,
  } = require('../lib/live/entries.ts')
  const {
    getPublicProject,
    listProjects,
    listProjectCounts,
    listProjectSitemapEntries,
    exportShareable,
  } = require('../lib/live/projects.ts')
  const {
    projectEditor,
    reviewProjectEdit,
    projectEditsForReview,
    saveProjectEdit,
  } = require('../lib/projects/edit-store.ts')
  const {
    accountProjects,
    changeProjectVisibility,
  } = require('../lib/projects/ownership-store.ts')
  const { canManageProjectImage } = require('../lib/media/store.ts')
  const {
    eventSettings,
    projectClaims,
    projectContentHistory,
    liveProjects,
    reviewNotifications,
    mediaAssets,
  } = require('../db/schema.ts')
  const { POST } = require('../app/api/account/events/[event]/route.ts')
  const call = (user, body, origin = 'http://localhost:8888', event = slug) => {
    signIn(user)
    return POST(
      new Request('http://localhost:8888/api/account/events/' + event, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
      { params: { event } },
    )
  }
  const draft = {
    name: 'Gift for two',
    description: 'Let’s play bingo!',
    website: '',
    video: '',
    credit: 'Alice',
    teammates: ['Bob'],
    sponsorUsage: [
      { name: 'Lovable', used: true },
      { name: 'Hanse', used: false },
    ],
    publish: true,
    demo: false,
  }
  const first = { action: 'draft', id: randomUUID(), revision: 0, draft }
  assert.equal((await call(null, first)).status, 401)
  assert.equal((await call(unverified, first)).status, 403)
  assert.equal((await call(alice, first, 'https://other.invalid')).status, 403)
  assert.equal((await call(alice, first, undefined, 'constructor')).status, 404)
  assert.equal(
    (await call(alice, first, undefined, 'hacknight-5-jevathon-2026')).status,
    404,
  )
  assert.equal((await call(bob, { action: 'settings' })).status, 403)
  await assert.rejects(() => eventAdmin(alice, slug), { status: 403 })
  const original = { ...hub }
  const now = Date.now(),
    iso = (delta) => new Date(now + delta).toISOString()
  const inRoom = () =>
    Object.assign(hub, {
      startsAt: iso(-600000),
      demosAt: iso(600000),
      endsAt: iso(1200000),
    })
  try {
    inRoom()
    const settings = {
      action: 'settings',
      revision: 0,
      hours: 24,
      roomCode: 'ROOM42',
      lovable: 'secret-perk',
      hanse: '',
      wifi: 'secret-wifi',
      enabled: true,
    }
    await updateEvent(organiser, slug, settings)
    const listed = (await accountEvents()).find((row) => row.slug === slug)
    assert.equal(listed.name, getLiveEvent(slug).name)
    assert.equal(listed.timing.closes, Date.parse(hub.endsAt) + 86400000)
    assert.ok(!JSON.stringify(listed).includes(settings.roomCode))
    await assert.rejects(() => updateEvent(organiser, slug, settings), {
      status: 409,
    })
    assert.equal(
      (await eventAdmin(organiser, slug)).perks.lovable,
      'secret-perk',
    )
    hub.startsAt = iso(30000)
    await assert.rejects(() => saveEntry(alice, slug, first), {
      code: 'closed',
    })
    await assert.rejects(() => participantInfo(alice, slug, 'ROOM42'), {
      code: 'closed',
    })
    assert.equal((await call(null, { action: 'access' })).status, 401)
    assert.equal((await call(unverified, { action: 'access' })).status, 403)
    const early = await participantInfo(alice, slug)
    assert.deepEqual(early.perks, { lovable: 'secret-perk' })
    assert.deepEqual(early.available, ['lovable'])
    assert.equal(early.verified, false)
    inRoom()
    const guest = await call(alice, { action: 'access' })
    assert.match(guest.headers.get('cache-control'), /no-store/)
    const body = await guest.json()
    assert.doesNotMatch(JSON.stringify(body), /secret-wifi|ROOM42/)
    assert.deepEqual(body.perks, { lovable: 'secret-perk' })
    assert.equal(body.verified, false)
    for (let n = 0; n < 6; n++)
      assert.equal((await participantInfo(bob, slug, 'bad')).verified, false)
    assert.equal((await participantInfo(bob, slug, 'ROOM42')).limited, true)
    assert.equal(
      (await participantInfo(alice, slug, ' room42 ')).verified,
      true,
    )
    assert.equal(
      (await participantInfo(alice, slug)).perks.lovable,
      'secret-perk',
    )
    assert.deepEqual((await participantInfo(stranger, slug)).perks, {
      lovable: 'secret-perk',
    })
    hub.lovable = undefined
    assert.deepEqual((await participantInfo(stranger, slug)).perks, {})
    hub.lovable = original.lovable
    for (const sponsorUsage of [
      [{ name: 'Itnig', used: true }],
      [{ name: 'Hanse', used: 'true' }],
      [draft.sponsorUsage[0], draft.sponsorUsage[0]],
      { Lovable: true },
    ])
      await assert.rejects(
        () =>
          saveEntry(alice, slug, {
            ...first,
            draft: { ...draft, sponsorUsage },
          }),
        { code: 'invalid' },
      )
    const saved = await saveEntry(alice, slug, first)
    assert.deepEqual(
      (await readEntry(alice, slug, first.id)).draft.sponsorUsage,
      draft.sponsorUsage,
    )
    const { projectReference } = require('../lib/projects/ownership.ts')
    for (const key of [saved.projectKey, 'submitted:' + slug + ':imported']) {
      assert.equal(await openEditWindow(database, projectReference(key)), null)
    }
    assert.equal((await myEntries(alice, slug, true)).length, 1)
    assert.equal(await readEntry(bob, slug, first.id), null)
    assert.equal(await canManageProjectImage(alice, saved.projectKey), true)
    assert.equal(await canManageProjectImage(bob, saved.projectKey), false)
    assert.equal((await listProjectCounts(slug)).length, 0)
    const submit = {
      ...first,
      action: 'submit',
      revision: 1,
      draft: { ...draft, demo: true },
    }
    await assert.rejects(() => saveEntry(bob, slug, submit), {
      code: 'conflict',
    })
    await assert.rejects(() => saveEntry(alice, slug, first), {
      code: 'conflict',
    })
    await assert.rejects(
      () =>
        saveEntry(alice, slug, {
          ...submit,
          draft: { ...draft, website: 'javascript:alert(1)' },
        }),
      { code: 'invalid' },
    )
    await assert.rejects(
      () =>
        saveEntry(alice, slug, {
          ...submit,
          draft: { ...draft, teammates: ['exposed@example.org'] },
        }),
      { code: 'invalid' },
    )
    await assert.rejects(
      () =>
        saveEntry(alice, slug, {
          ...submit,
          draft: { ...draft, image: 'https://example.org/pixel' },
        }),
      { code: 'invalid' },
    )
    const [asset] = await database
      .insert(mediaAssets)
      .values({
        purpose: 'project',
        ownerId: bob.id,
        projectKey: 'archive:another',
        ready: true,
      })
      .returning()
    await assert.rejects(
      () =>
        saveEntry(alice, slug, {
          ...submit,
          draft: { ...draft, image: '/api/media/' + asset.id },
        }),
      { code: 'invalid' },
    )
    assert.equal(hub.demoAccess, 'member')
    delete hub.demoAccess
    await assert.rejects(
      () =>
        saveEntry(stranger, slug, { ...submit, id: randomUUID(), revision: 0 }),
      { code: 'forbidden' },
    )
    hub.demoAccess = original.demoAccess
    hub.demosAt = iso(-1000)
    await assert.rejects(() => saveEntry(alice, slug, submit), {
      code: 'demo_closed',
    })
    inRoom()
    process.env.HACKBARNA_REVIEW_NOTIFICATIONS_ENABLED = 'true'
    process.env.HACKBARNA_REVIEW_SLACK_WEBHOOK =
      'https://hooks.slack.com/services/TEST/TEST/TEST'
    const [result, retry] = await reviewRequest(
      () =>
        Promise.all([
          saveEntry(alice, slug, submit),
          saveEntry(alice, slug, submit),
        ]),
      1,
    )
    assert.deepEqual(result, retry)
    const key = result.projectKey,
      short = key.split(':')[2]
    const notifications = await database
      .select()
      .from(reviewNotifications)
      .where(eq(reviewNotifications.projectKey, key))
    assert.equal(notifications.length, 1)
    assert.equal(notifications[0].status, 'sent')
    assert.equal(
      (
        await database
          .select()
          .from(projectClaims)
          .where(eq(projectClaims.projectKey, key))
      ).length,
      1,
    )
    assert.equal(
      (await accountProjects(alice, 'en')).projects.some(
        (r) => r.project.key === key,
      ),
      true,
    )
    assert.equal(
      (await accountProjects(bob, 'en')).projects.some(
        (r) => r.project.key === key,
      ),
      false,
    )
    assert.equal((await myEntries(alice, slug, true)).length, 0)
    const board = await eventAdmin(organiser, slug)
    assert.deepEqual(board.sponsors, ['Lovable', 'Hanse'])
    assert.deepEqual(board.entries[0].sponsorUsage, draft.sponsorUsage)
    assert.ok(!('sponsorUsage' in board.entries[0].content))
    assert.equal(board.entries.length, 1)
    assert.equal(board.entries[0].demo, true)
    await updateEvent(organiser, slug, {
      action: 'presented',
      id: first.id,
      presented: true,
    })
    assert.equal((await eventAdmin(organiser, slug)).entries[0].presented, true)
    assert.equal((await listProjects(slug)).length, 0)
    assert.equal(
      (await listProjectSitemapEntries()).some((p) => p.eventSlug === slug),
      false,
    )
    assert.equal(await getPublicProject(slug, short), null)
    const item = (await projectEditsForReview(organiser, 'en')).find(
      (i) => i.key === key,
    )
    assert.equal(item.firstListing, true)
    assert.equal(item.current.name, '')
    assert.equal(item.proposed.name, draft.name)
    assert.deepEqual(item.credits, ['Alice', 'Bob'])
    await assert.rejects(() => reviewProjectEdit(bob, key, 1, 'approve', ''), {
      status: 403,
    })
    await reviewProjectEdit(
      organiser,
      key,
      1,
      'reject',
      'Please update the description.',
    )
    await changeProjectVisibility(alice, key, 'private', 0)
    await changeProjectVisibility(alice, key, 'public', 1)
    assert.equal(await getPublicProject(slug, short), null)
    await saveProjectEdit(alice, key, 2, {
      ...item.proposed,
      description: 'New description',
    })
    await assert.rejects(
      () => reviewProjectEdit(organiser, key, 1, 'approve', ''),
      { status: 409 },
    )
    await reviewProjectEdit(organiser, key, 3, 'approve', '')
    const published = await getPublicProject(slug, short)
    assert(!('sponsorUsage' in published))
    assert.equal(published.tagline, 'New description')
    assert.equal(published.voteCount, 0)
    assert(!JSON.stringify(published).includes(alice.email))
    assert.equal((await exportShareable(slug)).length, 0)
    const alerts = (projectKey) =>
      database
        .select()
        .from(reviewNotifications)
        .where(eq(reviewNotifications.projectKey, projectKey))
    const before = (await alerts(key)).length
    const editor = await projectEditor(alice, key, 'en')
    assert.deepEqual(editor.editWindow, {
      closes: listed.timing.closes,
      zone: hub.zone,
    })
    const update = {
      ...editor.content,
      name: 'Updated gift',
      website: 'https://example.org/demo',
    }
    // A name on the team is not an ownership claim.
    for (const other of [bob, stranger, unverified])
      await assert.rejects(() => saveProjectEdit(other, key, 4, update), {
        status: 403,
      })
    await assert.rejects(
      () =>
        saveProjectEdit(alice, key, 4, {
          ...update,
          website: 'javascript:alert(1)',
        }),
      { status: 422 },
    )
    assert.deepEqual(await saveProjectEdit(alice, key, 4, update), {
      revision: 5,
      status: 'approved',
    })
    assert.equal((await getPublicProject(slug, short)).url, update.website)
    assert.equal((await listProjects(slug))[0].name, update.name)
    assert.equal((await alerts(key)).length, before)
    assert.ok(
      !(await projectEditsForReview(organiser, 'en')).some(
        (r) => r.key === key,
      ),
    )
    await assert.rejects(() => saveProjectEdit(alice, key, 4, update), {
      status: 409,
    })
    await database.insert(projectClaims).values({
      projectKey: key,
      accountId: bob.id,
      status: 'verified',
      verificationMethod: 'organiser',
    })
    const privateEntry = await saveEntry(bob, slug, {
      ...first,
      id: randomUUID(),
      action: 'submit',
      draft: { ...draft, credit: 'Bob', teammates: [], publish: false },
    })
    // An edit replaces the submission in its existing first review. It cannot
    // grant publication or send private data in a new alert.
    const privateKey = privateEntry.projectKey
    const privateEdit = { ...update, name: 'Private new name' }
    assert.equal(
      (await saveProjectEdit(bob, privateKey, 1, privateEdit)).status,
      'pending',
    )
    const privateAlerts = await alerts(privateKey)
    assert.equal(privateAlerts.length, 1)
    assert.equal(privateAlerts[0].revision, 2)
    assert.equal(privateAlerts[0].payload.project, 'Private submission')
    assert.equal(
      (await accountProjects(bob, 'en')).projects.find(
        (r) => r.project.key === privateKey,
      ).project.name,
      privateEdit.name,
    )
    await assert.rejects(
      () => reviewProjectEdit(organiser, privateKey, 1, 'approve', ''),
      { status: 409 },
    )
    await database
      .update(reviewNotifications)
      .set({
        status: 'sending',
        lease: randomUUID(),
        lockedUntil: new Date(now + 60000),
      })
      .where(eq(reviewNotifications.id, privateAlerts[0].id))
    await saveProjectEdit(bob, privateKey, 2, update)
    assert.equal((await alerts(privateKey))[0].revision, 3)
    await database
      .update(reviewNotifications)
      .set({
        status: 'sent',
        sentAt: new Date(),
        lease: null,
        lockedUntil: null,
      })
      .where(eq(reviewNotifications.id, privateAlerts[0].id))
    await saveProjectEdit(bob, privateKey, 3, privateEdit)
    assert.equal((await alerts(privateKey)).length, 1)
    assert.equal((await alerts(privateKey))[0].revision, 3)
    await reviewProjectEdit(organiser, privateKey, 4, 'approve', '')
    assert.equal(
      (await saveProjectEdit(bob, privateKey, 5, update)).status,
      'approved',
    )
    assert.equal(
      (await projectEditor(bob, privateKey, 'en')).visibility,
      'private',
    )
    assert.equal((await listProjectCounts(slug))[0].count, 2)
    assert.equal((await listProjects(slug)).length, 1)
    const hidden = await saveEntry(alice, slug, {
      ...first,
      id: randomUUID(),
      action: 'submit',
    })
    await changeProjectVisibility(alice, hidden.projectKey, 'private', 0)
    await reviewProjectEdit(organiser, hidden.projectKey, 1, 'approve', '')
    assert.equal((await listProjects(slug)).length, 1)
    hub.endsAt = iso(-1000)
    assert.deepEqual((await participantInfo(alice, slug)).perks, {})
    const late = { ...first, id: randomUUID() }
    await saveEntry(alice, slug, late)
    // Ending the event doesn't close submissions. The organiser's pause does.
    const schedule = (changes) =>
      database
        .update(eventSettings)
        .set(changes)
        .where(eq(eventSettings.eventSlug, slug))
    await schedule({ enabled: false })
    assert.equal((await projectEditor(alice, key, 'en')).editWindow, null)
    assert.equal(
      (
        await saveProjectEdit(alice, key, 5, {
          ...update,
          description: 'Paused',
        })
      ).status,
      'pending',
    )
    assert.equal(
      (await getPublicProject(slug, short)).tagline,
      update.description,
    )
    const extended = now + 48 * 3600000
    await schedule({ enabled: true, closesAt: new Date(extended) })
    assert.equal(
      (await projectEditor(bob, key, 'en')).editWindow.closes,
      extended,
    )
    const finalEdit = { ...update, description: 'Final teammate edit' }
    const realNow = Date.now
    try {
      Date.now = () => extended - 1
      assert.equal(
        (await saveProjectEdit(bob, key, 6, finalEdit)).status,
        'approved',
      )
      Date.now = () => extended
      assert.equal((await projectEditor(alice, key, 'en')).editWindow, null)
      assert.equal(
        (await saveProjectEdit(alice, key, 7, update)).status,
        'pending',
      )
    } finally {
      Date.now = realNow
    }
    const history = await database
      .select()
      .from(projectContentHistory)
      .where(eq(projectContentHistory.projectKey, key))
    assert.equal(history.find((h) => h.revision === 7).actorId, bob.id)
    assert.equal((await alerts(key)).length, before + 2)
    assert.equal(
      (await getPublicProject(slug, short)).tagline,
      finalEdit.description,
    )
    await database
      .update(eventSettings)
      .set({ closesAt: new Date(now - 1) })
      .where(eq(eventSettings.eventSlug, slug))
    await assert.rejects(
      () => saveEntry(alice, slug, { ...late, revision: 1, action: 'submit' }),
      { code: 'closed' },
    )
    await assert.rejects(() => removeDraft(bob, slug, late.id, 1), {
      status: 409,
    })
    await removeDraft(alice, slug, late.id, 1)
    await assert.rejects(
      () => removeDraft(alice, slug, first.id, result.revision),
      { status: 409 },
    )
    await saveProjectEdit(alice, key, 8, {
      ...item.proposed,
      description: 'After event',
    })
    assert.equal(
      (await getPublicProject(slug, short)).tagline,
      finalEdit.description,
    )
    await database
      .update(projectClaims)
      .set({ status: 'revoked' })
      .where(eq(projectClaims.projectKey, key))
    assert.ok(
      !(await myEntries(alice, slug)).some((entry) => entry.projectKey === key),
    )
    console.log(
      'PASS event gates, attendance, drafts, uploads, team, concurrency, review, privacy, demos and deadline',
    )
  } finally {
    Object.assign(hub, original)
    signIn(null)
  }
}
