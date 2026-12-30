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

test('a Classic rematch keeps the starting sky and rival through pause and restart', async ({ page }) => {
  test.slow()
  await offline(page)
  await openApp(page)
  await tap(page.locator('#start-btn'))
  await launchPlane(page)
  await waitForGameText(page)
  const first = await readFlight(page)
  await page.keyboard.down('Space')
  await expect(page.locator('#gameover')).toBeVisible({ timeout: 80_000 })
  await page.keyboard.up('Space')
  const last = await readFlight(page)
  await expect(page.locator('#rematch-btn')).toContainText(`${last.distance}m`)
  await tap(page.locator('#rematch-btn'))
  await expect(page.locator('.launch-place')).toContainText(`beat ${last.distance}m`)
  const ready = await readFlight(page)
  expect(ready.place).toBe(first.place)
  expect(ready.rematchDistance).toBe(last.distance)
  expect(ready.stars).toBe(0)
  await launchPlane(page)
  await expect(page.locator('.fh-race')).toBeVisible()
  await tap(page.locator('#pause-btn'))
  await tap(page.locator('#pause-restart'))
  await expect(page.locator('#slingshot-plane')).toBeVisible()
  expect((await readFlight(page)).rematchDistance).toBe(last.distance)
})

test('portrait traffic warnings clear the chase meter', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 })
  await offline(page)
  await openApp(page)
  await tap(page.locator('#start-btn'))
  await launchPlane(page)
  await expect(page.locator('#hud')).toBeVisible()
  // Reproduce the simultaneous dragon chase and traffic warning from Paper City.
  const gap = await page.locator('#hud').evaluate(hud => {
    const chase = hud.querySelector('.fh-chase')
    const warning = hud.querySelector('.fh-warn')
    chase.firstChild.textContent = 'Catch the dragon'
    warning.textContent = 'Biplane ahead'
    chase.style.animation = 'none'
    chase.classList.add('on')
    warning.classList.add('on')
    return warning.getBoundingClientRect().top - chase.getBoundingClientRect().bottom
  })
  expect(gap).toBeGreaterThanOrEqual(4)
})
