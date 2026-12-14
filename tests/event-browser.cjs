const assert = require('node:assert/strict')
const { chromium } = require('playwright')
module.exports = async function verifyEvent(origin, tokens, pool, member) {
  const slug = 'hack-your-gift-2026',
    path = '/en/events/' + slug
  const room = (
    await pool.query(
      'SELECT room_code FROM event_settings WHERE event_slug=$1',
      [slug],
    )
  ).rows[0].room_code
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      timezoneId: 'Europe/Madrid',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    )
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.clock.setFixedTime(new Date())
    const signIn = async (i) => {
      await context.clearCookies()
      await context.addCookies([
        { name: 'hb_session', value: tokens[i], url: origin },
      ])
    }
    const mobile = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        'horizontal overflow at ' + new URL(page.url()).pathname,
      )
    const showTime = async (iso) => {
      await page.clock.setFixedTime(new Date(iso))
      await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    }
    const hub = page.locator('#participate')
    const lovable = hub.locator('details').filter({ hasText: 'Lovable' })
    const hero = page.locator('main section').first()
    const card = page
      .locator('#upcoming-events article')
      .filter({ hasText: 'Hack Your Gift' })
    for (const locale of ['en', 'es', 'ca', 'fr']) {
      const localizedPath = '/' + locale + '/events/' + slug
      const labels = require('../i18n/' + locale + '.json')
      const home = await page.goto(origin + '/' + locale)
      assert.equal(home.status(), 200)
      for (const [area, placement] of [
        [hero, 'hero'],
        [card, 'upcoming'],
      ]) {
        const details = area.getByRole('link', {
          name: labels['events.viewDetails'],
        })
        const register = area.getByRole('link', {
          name: labels['events.register'],
        })
        await details.waitFor()
        assert.equal(await details.getAttribute('href'), localizedPath)
        assert.equal(await register.getAttribute('target'), '_blank')
        const url = new URL(await register.getAttribute('href'))
        assert.equal(url.origin + url.pathname, 'https://luma.com/yhqk9e81')
        assert.equal(
          url.searchParams.get('utm_content'),
          'register-home-' + placement,
        )
        await register.click({ trial: true })
        await details.click({ trial: true })
        if (locale === 'en' && process.env.HACKBARNA_EVENT_SCREENSHOTS)
          await area.screenshot({
            path:
              process.env.HACKBARNA_EVENT_SCREENSHOTS +
              '/home-' +
              placement +
              '.png',
            animations: 'disabled',
          })
      }
      await mobile()
      if (locale === 'en') {
        // Tap the middle of the poster, outside the visible action buttons.
        const poster = card.locator('img')
        await poster.scrollIntoViewIfNeeded()
        const box = await poster.boundingBox()
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await page.waitForURL(origin + localizedPath)
        await hub.waitFor()
      }
      const response =
        locale === 'en'
          ? await page.reload()
          : await page.goto(origin + localizedPath)
      assert.equal(response.status(), 200)
      const html = await response.text()
      assert.ok(!html.includes(room) && !html.includes('TEST-PERK'))
      await page.locator('#participate a[href*="/auth?"]:visible').waitFor()
      await lovable.locator('summary').click()
      await lovable.getByText(/17:30.*22:00/).waitFor()
      if (locale === 'en') await lovable.getByText('100 free credits').waitFor()
      const login = lovable.locator('a[href*="/auth?"]')
      assert.equal(
        new URL(await login.getAttribute('href'), origin).searchParams.get(
          'next',
        ),
        localizedPath + '#participate',
      )
      assert.ok(!(await page.content()).includes('TEST-PERK'))
      await mobile()
    }
    await signIn(1)
    await page.goto(origin + path + '#participate')
    await hub.locator('[name=code]').waitFor()
    await lovable.locator('summary').click()
    if (process.env.HACKBARNA_EVENT_SCREENSHOTS)
      await hub.screenshot({
        path: process.env.HACKBARNA_EVENT_SCREENSHOTS + '/before-unlock.png',
      })
    const enterCode = lovable.getByRole('link', { name: 'Enter room code' })
    await enterCode.waitFor()
    await showTime('2026-12-14T17:29:00+01:00')
    await enterCode.waitFor({ state: 'detached' })
    await lovable.getByText(/17:30.*22:00/).waitFor()
    assert.equal(await hub.locator('[name=code]').count(), 0)
    await showTime('2026-12-14T18:00:00+01:00')
    await enterCode.click()
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      'event-room-code',
    )
    // A check-in from the room form must reveal the code even if the offer was closed.
    await lovable.locator('summary').click()
    assert.equal(await lovable.evaluate((details) => details.open), false)
    await hub.locator('[name=code]').fill(room)
    assert.ok(!(await page.content()).includes('TEST-PERK'))
    await hub.getByRole('button', { name: 'Unlock' }).click()
    await hub.getByText('Checked in', { exact: false }).first().waitFor()
    await lovable.getByText(/Coupon ready/).waitFor()
    await lovable
      .locator('.ph-mask.ph-no-capture')
      .getByText('TEST-PERK', { exact: true })
      .waitFor()
    await lovable.getByText(/Redeem by 22:00/).waitFor()
    await context.grantPermissions(['clipboard-write', 'clipboard-read'], {
      origin,
    })
    await lovable.getByRole('button', { name: 'Copy', exact: true }).click()
    await lovable.getByRole('button', { name: 'Copied', exact: true }).waitFor()
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      'TEST-PERK',
    )
    await page.reload()
    await lovable.getByText('TEST-PERK', { exact: true }).waitFor()
    assert.equal(await enterCode.count(), 0)
    if (process.env.HACKBARNA_EVENT_SCREENSHOTS)
      await hub.screenshot({
        path: process.env.HACKBARNA_EVENT_SCREENSHOTS + '/hub.png',
      })
    await mobile()
    assert.equal(
      await hub
        .getByRole('link', { name: 'Submit your hack' })
        .getAttribute('href'),
      path + '/submit',
    )
    const projects = origin + '/en/account/projects'
    const newProject = page.getByRole('link', {
      name: 'New project',
      exact: true,
    })
    const capture = async (name) => {
      if (process.env.HACKBARNA_EVENT_SCREENSHOTS)
        await page.screenshot({
          path: process.env.HACKBARNA_EVENT_SCREENSHOTS + '/' + name + '.png',
        })
    }
    await showTime('2026-12-14T22:00:00+01:00')
    await lovable
      .getByText('This offer has ended.')
      .waitFor({ state: 'attached' })
    await lovable.locator('summary').click()
    await lovable.getByText('This offer has ended.').waitFor()
    assert.ok(!(await page.content()).includes('TEST-PERK'))
    await hub.getByRole('link', { name: 'Submit your hack' }).waitFor()
    await showTime('2026-12-14T18:00:00+01:00')
    await page.goto(projects)
    await page
      .locator('a[href="/en/account"]')
      .first()
      .waitFor({ state: 'attached' })
    await newProject.waitFor()
    await showTime('2026-12-14T17:29:00+01:00')
    await page.getByRole('heading', { name: 'Upcoming events' }).waitFor()
    assert.equal(await newProject.count(), 0)
    await page.getByText(/Submissions open.*17:30/).waitFor()
    await capture('upcoming')
    await showTime('2026-12-14T17:30:00+01:00')
    await page.getByRole('heading', { name: 'Active events' }).waitFor()
    assert.equal(await newProject.getAttribute('href'), path + '/submit')
    assert.equal(
      await page.getByRole('link', { name: 'Open event' }).getAttribute('href'),
      path + '#participate',
    )
    await mobile()
    await capture('active')
    await newProject.click()
    const title = 'Gift browser fixture'
    await page.fill('input[name=name]', title)
    await page.fill(
      'textarea[name=description]',
      'A holiday puzzle made with friends.',
    )
    await page.getByText('Draft saved', { exact: true }).waitFor()
    const draftId = new URL(page.url()).searchParams.get('draft')
    assert.ok(draftId)
    await page.goto(projects)
    const resume = page.getByRole('link', { name: 'Continue draft' })
    assert.equal(
      await resume.getAttribute('href'),
      path + '/submit?draft=' + draftId,
    )
    await mobile()
    await capture('resume')
    await newProject.click()
    assert.equal(await page.inputValue('input[name=name]'), '')
    await page.goto(projects)
    await showTime('2026-12-14T22:00:00+01:00')
    await newProject.waitFor()
    await page.getByText(/Submit by.*22:00/).waitFor()
    await showTime('2026-12-15T22:00:00+01:00')
    await page.getByRole('link', { name: 'View draft' }).waitFor()
    assert.equal(await newProject.count(), 0)
    assert.equal(await resume.count(), 0)
    await showTime('2026-12-14T18:00:00+01:00')
    await resume.click()
    await page.waitForSelector('input[name=name]:enabled')
    assert.equal(await page.inputValue('input[name=name]'), title)
    await mobile()
    await page.getByRole('checkbox', { name: /demo at/ }).check()
    const publish = page.getByRole('checkbox', { name: /List this project/ })
    assert.equal(await publish.isChecked(), false)
    await publish.check()
    if (process.env.HACKBARNA_EVENT_SCREENSHOTS)
      await page
        .locator('form')
        .filter({ has: publish })
        .screenshot({
          path: process.env.HACKBARNA_EVENT_SCREENSHOTS + '/form.png',
        })
    await page
      .getByRole('button', { name: 'Submit your hack', exact: true })
      .click()
    await page.getByRole('heading', { name: 'Project submitted' }).waitFor()
    await mobile()
    const entries = await pool.query(
      'SELECT demo,project_key FROM event_entries WHERE account_id=$1 AND submitted_at IS NOT NULL',
      [member.id],
    )
    assert.equal(entries.rowCount, 1)
    assert.equal(entries.rows[0].demo, true)
    const project = entries.rows[0].project_key
    const response = await fetch(origin + '/api/live/' + slug + '/projects')
    assert.equal(response.status, 200)
    assert.ok(!(await response.text()).includes(title))
    await page.goto(projects)
    await page.getByText(title, { exact: true }).first().waitFor()
    await newProject.waitFor()
    assert.equal(await resume.count(), 0)
    await page.setViewportSize({ width: 1280, height: 875 })
    await capture('managed')
    await page.setViewportSize({ width: 390, height: 844 })
    for (const locale of ['es', 'ca', 'fr']) {
      await page.goto(origin + '/' + locale + '/account/projects')
      await page
        .locator('a[href="/' + locale + '/events/' + slug + '/submit"]')
        .waitFor()
      await mobile()
    }
    await signIn(0)
    await page.goto(origin + '/en/account/admin/events')
    await page.getByRole('heading', { name: '1. ' + title }).waitFor()
    await page
      .locator('summary')
      .filter({ hasText: /Room code/ })
      .click()
    assert.ok((await page.inputValue('[name=roomCode]')) === room)
    assert.ok(
      await page
        .locator('[name=roomCode]')
        .evaluate((el) => el.checkValidity()),
    )
    await mobile()
    await page.goto(
      origin + '/en/account/review?project=' + encodeURIComponent(project),
    )
    await page.getByText(title, { exact: false }).first().waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'PASS mobile event, language routes, private perks, draft recovery, submission, demo queue and review',
    )
  } finally {
    await browser.close()
    const { rows } = await pool.query(
      'DELETE FROM event_entries WHERE account_id=$1 RETURNING project_key',
      [member.id],
    )
    for (const { project_key: key } of rows) {
      for (const table of [
        'project_claims',
        'project_claim_evidence',
        'project_content_history',
        'project_content',
      ])
        await pool.query('DELETE FROM ' + table + ' WHERE project_key=$1', [
          key,
        ])
      await pool.query(
        'DELETE FROM live_projects WHERE event_slug=$1 AND slug=$2',
        [slug, key.split(':')[2]],
      )
    }
  }
}
