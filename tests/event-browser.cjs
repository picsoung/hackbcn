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
    for (const locale of ['en', 'es', 'ca', 'fr']) {
      const response = await page.goto(
        origin + '/' + locale + '/events/' + slug + '#participate',
      )
      assert.equal(response.status(), 200)
      const html = await response.text()
      assert.ok(!html.includes(room) && !html.includes('TEST-PERK'))
      await page.locator('#participate a[href*="/auth?"]').waitFor()
      await mobile()
    }
    await signIn(1)
    await page.goto(origin + path + '#participate')
    const hub = page.locator('#participate')
    await hub.locator('[name=code]').fill(room)
    assert.ok(!(await page.content()).includes('TEST-PERK'))
    await hub.getByRole('button', { name: 'Unlock' }).click()
    await hub.getByText('Checked in', { exact: false }).first().waitFor()
    await hub.locator('summary').filter({ hasText: 'Lovable' }).click()
    await hub.getByText('TEST-PERK', { exact: true }).waitFor()
    if (process.env.HACKBARNA_EVENT_SCREENSHOTS)
      await hub.screenshot({
        path: process.env.HACKBARNA_EVENT_SCREENSHOTS + '/hub.png',
      })
    await mobile()
    await hub.getByRole('link', { name: 'Submit your hack' }).click()
    const title = 'Gift browser fixture'
    await page.fill('input[name=name]', title)
    await page.fill(
      'textarea[name=description]',
      'A holiday puzzle made with friends.',
    )
    await page.getByText('Draft saved', { exact: true }).waitFor()
    assert.ok(new URL(page.url()).searchParams.has('draft'))
    await page.reload()
    await page.waitForSelector('input[name=name]')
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
    await page.goto(origin + '/en/account/projects')
    await page.getByText(title, { exact: true }).first().waitFor()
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
