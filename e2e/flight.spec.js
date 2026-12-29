import { expect, test } from '@playwright/test'
import { collectConsoleErrors, launchPlane, openApp, readFlight, tap, waitForGameText } from './smoke-helpers.js'

const offline = (page) => page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'unavailable' } }))

for (const [button, kind] of [['start-btn', 'classic'], ['daily-btn', 'daily'], ['weekly-btn', 'weekly'], ['tutorial-btn', 'tutorial']]) {
  test(`${kind} launches, flies, pauses and goes back to the menu`, async ({ page }) => {
    test.slow()
    const errors = collectConsoleErrors(page)
    await offline(page)
    await openApp(page)
    await tap(page.locator(`#${button}`))
    await launchPlane(page)
    await waitForGameText(page)
    await expect.poll(async () => (await readFlight(page)).distance, { timeout: 45_000 }).toBeGreaterThan(3)
    expect((await readFlight(page)).kind).toBe(kind)
    await expect(page.locator('#hud')).toBeVisible()
    await tap(page.locator('#pause-btn'))
    await expect(page.locator('#pause-overlay')).toBeVisible()
    const held = await readFlight(page)
    expect(held.paused).toBe(true)
    await expect(page.locator('#pause-place')).toHaveAttribute('data-zone', held.place)
    await expect(page.locator('#pause-context')).toContainText(`${held.folds} of`)
    await page.waitForTimeout(400)
    expect((await readFlight(page)).distance).toBe(held.distance)
    await tap(page.locator('#pause-menu'))
    await expect(page.locator('#menu')).toBeVisible()
    await expect(page.locator('#pause-btn')).toHaveAttribute('aria-pressed', 'false')
    expect(errors).toEqual([])
  })
}

test('a dive uses up every fold, then the results offer another go', async ({ page }) => {
  test.slow()
  await offline(page)
  await openApp(page)
  await tap(page.locator('#start-btn'))
  await launchPlane(page)
  await waitForGameText(page)
  expect((await readFlight(page)).folds).toBe(3)
  await page.keyboard.down('Space')
  await expect.poll(async () => (await readFlight(page)).state, { timeout: 80_000 }).toBe('over')
  await page.keyboard.up('Space')
  await expect(page.locator('#gameover')).toBeVisible()
  await expect(page.locator('#retry-btn')).toBeInViewport()
  await expect(page.locator('#final-score')).toContainText('m')
  await tap(page.locator('#retry-btn'))
  await expect(page.locator('#slingshot-plane')).toBeVisible()
  const again = await readFlight(page)
  expect(again.folds).toBe(3)
  expect(again.stars).toBe(0)
})

test('Journey takes the route you pick and counts down to its ribbon', async ({ page }) => {
  test.slow()
  await offline(page)
  await openApp(page)
  await tap(page.locator('#journey-btn'))
  await tap(page.locator('.journey-route-card').first())
  await launchPlane(page)
  await waitForGameText(page)
  await expect.poll(async () => (await readFlight(page)).state, { timeout: 45_000 }).toBe('flying')
  expect((await readFlight(page)).kind).toBe('journey')
  await expect(page.locator('#hud')).toContainText('to land')
})

test('phones get Tuck and Roll buttons, a mouse does not need them', async ({ page }, testInfo) => {
  test.slow()
  await offline(page)
  await openApp(page)
  await tap(page.locator('#start-btn'))
  await launchPlane(page)
  for (const id of ['#fire-btn', '#roll-btn']) {
    if (testInfo.project.name === 'mobile') await expect(page.locator(id)).toBeInViewport({ ratio: 1 })
    else await expect(page.locator(id)).toBeHidden()
  }
})
