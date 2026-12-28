import { expect, test } from '@playwright/test'
import { openApp, tap } from './smoke-helpers.js'

test('a delayed engine chunk shows preparation before flight starts', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop')
  // The production bundle strips the DEV-only hooks this test relies on (module
  // interception / advanceTime); it skips itself there rather than failing on
  // a missing hook. Run it under npm run test:e2e.
  test.skip(process.env.PLAYWRIGHT_PREVIEW === '1', 'needs the dev server (module path / advanceTime hooks)')
  test.slow()
  let engineRequests = 0
  let releaseEngine
  const engineGate = new Promise((resolve) => {
    releaseEngine = resolve
  })
  await page.route(/\/(?:src\/flight-engine\.js|assets\/flight-engine-[^/]+\.js)(?:\?.*)?$/, async (route) => {
    engineRequests += 1
    await engineGate
    await route.continue()
  })

  await openApp(page)
  await tap(page.locator('#start-btn'))

  await expect(page.locator('#engine-status')).toHaveText('Preparing your plane...')
  releaseEngine()
  await expect(page.locator('#slingshot-plane')).toBeVisible({ timeout: 45_000 })
  expect(engineRequests).toBe(1)
})

test('an aborted engine chunk offers a retry that can start flight', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop')
  // The production bundle strips the DEV-only hooks this test relies on (module
  // interception / advanceTime); it skips itself there rather than failing on
  // a missing hook. Run it under npm run test:e2e.
  test.skip(process.env.PLAYWRIGHT_PREVIEW === '1', 'needs the dev server (module path / advanceTime hooks)')
  test.slow()
  const engineWarnings = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('Flight engine')) {
      engineWarnings.push(message.text())
    }
  })
  let engineRequests = 0
  // Stay down until the retry: Start asks for the engine again by itself, so
  // failing only the first request lets that tap recover and clear the error.
  let connected = false
  await page.route(/\/(?:src\/flight-engine\.js|assets\/flight-engine-[^/]+\.js)(?:\?.*)?$/, async (route) => {
    engineRequests += 1
    if (!connected) await route.abort('failed')
    else await route.continue()
  })

  await openApp(page)
  await tap(page.locator('#start-btn'))

  await expect(page.locator('#engine-status')).toContainText('Couldn’t prepare your plane')
  await expect(page.locator('#engine-retry')).toBeVisible()
  await expect(page.locator('#start-btn')).toBeEnabled()
  connected = true
  await tap(page.locator('#engine-retry'))
  await expect(page.locator('#slingshot-plane')).toBeVisible({ timeout: 45_000 })
  // A registered service worker may satisfy the reload from cache, bypassing
  // page.route; the visible HUD is the authoritative recovery assertion.
  expect(engineRequests).toBeGreaterThanOrEqual(1)
  expect(engineWarnings.filter((message) => message.includes('Flight engine preload failed'))).toHaveLength(1)
})
