import { expect } from '@playwright/test'

// Shared e2e driving helpers so every spec boots
// the app and steers the engine the same way.

async function waitForShell(page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.waitForFunction(
        () => document.documentElement.dataset.shell === 'ready',
        null,
        { timeout: 60_000 },
      )
      return
    } catch {
      // The first-visit service worker claims the page and reloads it once;
      // the boot marker only exists on the settled document.
      await page.waitForTimeout(1_000)
    }
  }
  throw new Error('shell did not become ready')
}

function openApp(page, path = '/') {
  page.addInitScript(() => {
    localStorage.setItem('paper-plane-run-disable-sw', '1')
    // The one-time "rotate to landscape" nudge is injected into the menu card's
    // normal flow at module init, so on touch projects it appears after first
    // paint and shifts every button below it. `tap` force-clicks, which skips
    // Playwright's stability wait, so a click resolved before the shift lands
    // somewhere else — the Hangar tap silently missed and left the menu open.
    // Mark it seen so mobile layout is settled before any test touches it.
    localStorage.setItem('paper-plane-run-landscape-hint-seen', '1')
  })
  const goto = page.goto(path, { waitUntil: 'domcontentloaded' })
  return goto.then(() => waitForShell(page))
}

/**
 * Click something and actually land on it.
 *
 * This used to default to `click({ force: true })`, which skips Playwright's
 * actionability and stability checks. That does not make a click more
 * reliable — it makes a *missed* click silent: the click is dispatched at
 * whatever coordinates the element had, so a menu still settling or a banner
 * on top swallows it and the test fails much later somewhere unrelated
 * ("element not found" three steps down). Several mobile flakes traced back
 * here.
 *
 * Now the element must be visible and settled first, and a normal click is
 * tried before anything forceful. The escalation is kept because some overlays
 * legitimately sit over their own controls.
 */
async function tap(locator, options = {}) {
  await locator.scrollIntoViewIfNeeded().catch(() => {})
  await expect(locator).toBeVisible({ timeout: 15_000 })
  try {
    await locator.click({ timeout: 10_000 })
    return
  } catch {
    // Covered by an overlay, still moving — or the click landed and the click
    // itself tore the element down (tapping Hangar hides the menu that holds
    // the Hangar button), which surfaces as a post-click timeout. Escalating
    // blindly then fails against an element that is legitimately gone, so
    // check for that before trying anything else.
  }
  if (!(await locator.isVisible().catch(() => false))) return
  try {
    await locator.click({ force: true, timeout: 5_000 })
    return
  } catch {
    // Fall through to a direct DOM click.
  }
  if (!(await locator.isVisible().catch(() => false))) return
  const element = await locator.elementHandle({ timeout: 5_000 }).catch(() => null)
  await element?.evaluate((node) => node.click())
}

// `/api/*` are Vercel serverless functions. The e2e harness serves the app with
// `vite dev`, which does not host them, so a finished run posting its score
// 404s here and nowhere else. Filtering it keeps tests that let a run *end*
// from failing on the harness rather than on the app.
const ENVIRONMENT_ONLY_ERROR_URLS = [
  // Nunito is optional presentation with a system-font fallback.
  'https://fonts.gstatic.com/',
  '/api/leaderboard',
  '/api/analytics',
]

function collectConsoleErrors(page) {
  const errors = []
  page.on('console', (message) => {
    const url = message.location().url || 'inline'
    // A blocked third-party font host or an unserved API route must not hide
    // real app/runtime console failures.
    const environmentOnly = ENVIRONMENT_ONLY_ERROR_URLS.some((prefix) =>
      prefix.startsWith('http') ? url.startsWith(prefix) : url.includes(prefix))
    if (message.type() === 'error' && !environmentOnly) {
      errors.push(`${message.text()} @ ${url}`)
    }
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/** What the flight is doing right now, as plain facts. */
function readFlight(page) {
  return page.evaluate(() => JSON.parse(window.render_game_to_text()))
}

async function waitForGameText(page) {
  await expect.poll(
    () => page.evaluate(() => typeof window.render_game_to_text).catch((error) => {
      // A cold Vite dev server can re-optimize dependencies and full-reload
      // the page mid-boot, which destroys the execution context the poll is
      // evaluating in. That is the environment reloading, not a missing hook:
      // report a non-matching sample and let the poll re-read the new
      // document instead of failing the test on the reload itself.
      if (/Execution context was destroyed/.test(String(error?.message ?? error))) return 'navigating'
      throw error
    }),
    { timeout: 45_000 },
  ).toBe('function')
  // Flight scenarios enter gameplay through the interactive launcher.
  const launch = page.locator('#slingshot-plane')
  if (await launch.isVisible()) await launch.press('Space')
}

/** Complete the visible ready stage before testing airborne behavior. */
async function launchPlane(page) {
  const plane = page.locator('#slingshot-plane')
  await expect(plane).toBeVisible({timeout:45_000})
  await plane.press('Space')
  await expect(page.locator('#slingshot')).toBeHidden()
}

export {
  launchPlane,
  collectConsoleErrors,
  openApp,
  readFlight,
  tap,
  waitForGameText,
}
