import { expect, test } from '@playwright/test'
import { collectConsoleErrors, openApp, tap } from './smoke-helpers.js'

test('menu boots and the hangar returns to the main menu', async ({ page }) => {
  const errors = collectConsoleErrors(page)
  await openApp(page)

  await expect(page).toHaveTitle('Paper Plane Run')
  await expect(page.getByRole('heading', { name: 'Paper Plane Run' })).toBeVisible()
  await tap(page.getByRole('button', { name: /^Hangar/ }))
  await expect(page.getByRole('heading', { name: 'Hangar' })).toBeVisible()
  await tap(page.getByRole('button', { name: '← Main menu' }))
  await expect(page.locator('#start-btn')).toBeVisible()
  await expect(page.locator('#weekly-btn')).toBeVisible()
  await expect(page.locator('#daily-btn small')).toBeVisible()
  await expect(page.locator('#daily-btn small')).toHaveText('One route. A fresh challenge.')
  await expect(page.locator('#weekly-btn small')).toBeVisible()
  await expect(page.locator('#weekly-btn small')).toContainText('shared skies')
  expect(errors).toEqual([])
})

test('Hangar purchases wallet-priced planes and claims free seasonal planes before equipping', async ({ page }) => {
  test.slow()
  const errors = collectConsoleErrors(page)
  await page.addInitScript(() => {
    localStorage.setItem('paper-plane-run-wallet-migrated', '1')
    localStorage.setItem('paper-plane-run-wallet', '20')
    localStorage.setItem('paper-plane-run-lifetime-stars', '25')
    localStorage.setItem('paper-plane-run-skins', JSON.stringify(['classic']))
    localStorage.setItem('paper-plane-run-skin', 'classic')
    localStorage.setItem('paper-plane-run-skins-version', '1')
    localStorage.setItem('paper-plane-run-settings-v1', JSON.stringify({ forceSeason: 'halloween' }))
  })
  await openApp(page)
  await tap(page.getByRole('button', { name: /^Hangar/ }))
  await tap(page.getByRole('tab', { name: '🎨 Planes' }))

  const mint = page.locator('.skin-card', { hasText: 'Mint Fold' })
  await expect(mint).toContainText('Purchase 18★')
  await tap(mint)
  await expect(mint).toContainText('Equipped')
  await expect(page.locator('#hangar-wallet')).toHaveText('2')
  await expect(page.locator('#skins-status')).toHaveText('Mint Fold purchased and equipped.')

  const halloween = page.locator('.skin-card', { hasText: 'Jack-o-Plane' })
  await expect(halloween).toContainText('Claim free')
  await tap(halloween)
  await expect(halloween).toContainText('Equipped')
  await expect(page.locator('#hangar-wallet')).toHaveText('2')
  await expect(page.locator('#skins-status')).toHaveText('Jack-o-Plane claimed and equipped.')
  await expect.poll(() => page.evaluate(() => ({
    equipped: localStorage.getItem('paper-plane-run-skin'),
    owned: JSON.parse(localStorage.getItem('paper-plane-run-skins')),
  }))).toMatchObject({ equipped: 'halloween', owned: expect.arrayContaining(['mint', 'halloween']) })
  expect(errors).toEqual([])
})

test('Hangar Progress/Meta filter keeps only the active group tabs visible', async ({ page }) => {
  await openApp(page)
  await tap(page.getByRole('button', { name: /^Hangar/ }))

  await expect(page.getByRole('tab', { name: /Upgrades/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Editor/ })).toBeHidden()

  await tap(page.getByRole('button', { name: 'Logbook & tools' }))
  await expect(page.getByRole('tab', { name: /Board/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Upgrades/ })).toBeHidden()
  await expect(page.getByRole('tab', { name: /Editor/ })).toBeVisible()
})

test('leaderboard renders pilot names as text', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop')
  await page.addInitScript(() => {
    localStorage.setItem('paper-plane-run-lb-local', JSON.stringify([{
      name: '<b>pilot</b>',
      distance: 42,
      stars: 3,
      mode: 'normal',
      at: Date.now(),
    }]))
  })
  await openApp(page)
  await tap(page.getByRole('button', { name: /^Hangar/ }))
  await tap(page.getByRole('button', { name: 'Logbook & tools' }))
  await tap(page.getByRole('tab', { name: /Board/ }))
  await expect(page.getByRole('button', { name: 'Weekly' })).toBeVisible()
  await expect(page.locator('#board-source')).toHaveText('Scores saved on this device.')

  const row = page.locator('#board-list .board-row').first()
  await expect(row).toContainText('<b>pilot</b>')
  await expect(row.locator('b, img, script')).toHaveCount(0)
  await tap(page.getByRole('button', { name: 'Global', exact: true }))
  await expect(page.locator('#board-source')).toContainText('Online leaderboard')
})

test('daily scores come from the online board and weekly falls back when unavailable', async ({ page }) => {
  await page.route('**/api/leaderboard?*', async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('weekly') === '1') return route.fulfill({ status: 503, json: { error: 'unavailable' } })
    return route.fulfill({ json: { scores: [{ name: 'Online Pilot', distance: 800, stars: 8, mode: 'normal' }] } })
  })
  await openApp(page)
  await tap(page.getByRole('button', { name: /^Hangar/ }))
  await tap(page.getByRole('button', { name: 'Logbook & tools' }))
  await tap(page.getByRole('tab', { name: /Board/ }))
  await tap(page.getByRole('button', { name: 'Daily', exact: true }))
  await expect(page.locator('#board-list')).toContainText('Online Pilot')
  await expect(page.locator('#board-list .board-loading')).toHaveCount(0)
  await expect(page.locator('#board-source')).toContainText('Online leaderboard')
  await tap(page.getByRole('button', { name: 'Weekly', exact: true }))
  await expect(page.locator('#board-source')).toContainText('Showing scores saved on this device')
})

test('mobile Hangar tabs reset the shared scroll position', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile')
  await openApp(page)
  await tap(page.getByRole('button', { name: /^Hangar/ }))

  const hangarBody = page.locator('.hangar-body')
  await hangarBody.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await tap(page.getByRole('button', { name: 'Logbook & tools' }))
  await tap(page.getByRole('tab', { name: '🛠 Editor' }))

  await expect(page.getByRole('button', { name: '🏢 Building' })).toBeVisible()
  await expect.poll(() => hangarBody.evaluate((element) => element.scrollTop)).toBe(0)
})

test('workshop search keeps focus through a complete query and group filters recover empty results', async ({ page }) => {
  await openApp(page)
  await tap(page.locator('#hangar-btn'))
  const search = page.getByRole('searchbox', { name: 'Search upgrades' })
  await search.pressSequentially('Fold Handling')
  await expect(search).toHaveValue('Fold Handling')
  await expect(search).toBeFocused()
  await expect(page.locator('.upgrade-card')).toHaveCount(1)
  await tap(page.getByRole('button', { name: 'Clear search', exact: true }))
  await tap(page.getByRole('button', { name: 'Style', exact: true }))
  await expect(page.locator('.upgrade-card')).toHaveCount(4)
  await search.fill('unfindable fold')
  await expect(page.locator('#upgrade-empty')).toBeVisible()
  await tap(page.getByRole('button', { name: 'Reset filters', exact: true }))
  await expect(page.locator('.upgrade-card')).toHaveCount(30)
  await expect(search).toBeFocused()
})

test('progress export, invalid preview, restore and undo preserve the complete flight log', async ({ page }, testInfo) => {
  test.slow()
  await page.addInitScript(() => {
    if (localStorage.getItem('redesign-seeded')) return
    localStorage.setItem('redesign-seeded', '1')
    localStorage.setItem('paper-plane-run-wallet', '42')
    localStorage.setItem('paper-plane-run-wallet-migrated', '1')
    localStorage.setItem('paper-plane-run-lifetime-stars', '65')
    localStorage.setItem('paper-plane-run-name', 'Milo')
    localStorage.setItem('paper-plane-run-upgrades', '{"handling":1}')
    localStorage.setItem('paper-plane-run-settings-v1', '{"controlMode":"joystick","arDesk":false}')
  })
  const openKit = async () => {
    await tap(page.locator('#hangar-btn'))
    await tap(page.locator('#hangar-group-meta'))
    await tap(page.locator('#hangar-tab-settings'))
  }
  await openApp(page)
  await openKit()
  await tap(page.locator('#backup-export'))
  await expect(page.locator('#backup-share')).toBeHidden()
  const original = await page.locator('#backup-export-text').inputValue()
  const saved = JSON.parse(original)
  expect(saved.entries['paper-plane-run-wallet']).toBe('42')
  expect(saved.entries['paper-plane-run-upgrades']).toBe('{"handling":1}')
  expect(JSON.parse(saved.entries['paper-plane-run-settings-v1']).arDesk).toBe(false)
  expect(saved.entries['paper-plane-run-disable-sw']).toBeUndefined()
  // This verifies the real download path, including its bytes.
  const downloadPromise = page.waitForEvent('download')
  await tap(page.locator('#backup-download'))
  const download = await downloadPromise
  const { readFile } = await import('node:fs/promises')
  expect(await readFile(await download.path(), 'utf8')).toBe(original)
  await tap(page.locator('.backup-import summary'))
  await page.locator('#backup-import-text').fill('{bad save}')
  await tap(page.locator('#backup-preview-btn'))
  await expect(page.locator('#backup-status')).toContainText('not a readable')
  await expect(page.locator('#backup-preview')).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('paper-plane-run-wallet'))).toBe('42')
  saved.entries['paper-plane-run-wallet'] = '88'
  saved.entries['paper-plane-run-name'] = 'Pip'
  await page.locator('#backup-file').setInputFiles({
    name: 'paper-plane-progress.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)),
  })
  await expect(page.locator('#backup-preview-summary')).toContainText('Pip · 88★')
  // Editing after validation must invalidate the preview.
  await page.locator('#backup-import-text').fill(original)
  await expect(page.locator('#backup-preview')).toBeHidden()
  await page.locator('#backup-import-text').fill(JSON.stringify(saved))
  await tap(page.locator('#backup-preview-btn'))
  await page.screenshot({ path: `output/redesign-${testInfo.project.name}-restore-preview.png` })
  await tap(page.locator('#backup-restore'))
  await expect(page.locator('#menu')).toBeVisible()
  await expect(page.locator('#pilot-name')).toHaveValue('Pip')
  await expect(page.locator('#wallet-stars')).toHaveText('88')
  await openKit()
  await tap(page.locator('#backup-undo'))
  await expect(page.locator('#menu')).toBeVisible()
  await expect(page.locator('#pilot-name')).toHaveValue('Milo')
  await expect(page.locator('#wallet-stars')).toHaveText('42')
  expect(await page.evaluate(() => localStorage.getItem('paper-plane-run-upgrades'))).toBe('{"handling":1}')
  expect(await page.evaluate(() => localStorage.getItem('redesign-seeded'))).toBe('1')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paper-plane-run-settings-v1')).arDesk)).toBe(false)
})

test('native iOS progress export sends the portable save to the share bridge', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.__nativeBackupShares = []
    Object.defineProperty(window, 'webkit', {
      configurable: true,
      value: { messageHandlers: { shareBackup: { postMessage: text => window.__nativeBackupShares.push(text) } } },
    })
  })
  await openApp(page)
  await tap(page.locator('#hangar-btn'))
  await tap(page.locator('#hangar-group-meta'))
  await tap(page.locator('#hangar-tab-settings'))
  await tap(page.locator('#backup-export'))

  const text = await page.locator('#backup-export-text').inputValue()
  await expect(page.locator('#backup-share')).toBeVisible()
  await expect(page.locator('#backup-download')).toBeHidden()
  await expect(page.locator('#backup-export-label')).toHaveText('Your portable save · save or share the file')
  await tap(page.locator('#backup-share'))
  await expect(page.locator('#backup-status')).toHaveText('Choose where to save or share your progress backup.')
  const shared = await page.evaluate(() => window.__nativeBackupShares[0])
  expect(JSON.parse(shared)).toEqual(JSON.parse(text))
  expect(JSON.parse(shared)).toMatchObject({ format: 'paper-plane-run-save', version: 1 })
  if (testInfo.project.name === 'mobile') {
    await page.screenshot({ path: 'output/progress-share-mobile.png' })
  }
})

test('upgrade search describes filtered results without claiming the whole collection is maxed', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paper-plane-run-upgrades', JSON.stringify({ handling: 5 }))
    localStorage.setItem('paper-plane-run-wallet', '0')
    localStorage.setItem('paper-plane-run-wallet-migrated', '1')
  })
  await openApp(page)
  await tap(page.locator('#hangar-btn'))
  const search = page.getByRole('searchbox', { name: 'Search upgrades' })
  await search.fill('Fold Handling')
  await expect(page.locator('#upgrades-intro')).toHaveText('All matching folds are maxed. Clear the filter to see other upgrades.')
  await search.fill('unfindable fold')
  await expect(page.locator('#upgrades-intro')).toHaveText('No folds match these filters.')
})

test('touch text fields stay readable without iOS focus zoom', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'touch input sizing is checked on mobile')
  await openApp(page)
  const fields = page.locator('#pilot-name, #upgrade-search, #editor-import, .backup-text, .set-row select')
  const sizes = await fields.evaluateAll(nodes => nodes.map(node => ({ id: node.id, size: parseFloat(getComputedStyle(node).fontSize) })))
  expect(sizes.length).toBeGreaterThan(0)
  for (const { id, size } of sizes) expect(size, `${id} must be at least 16px`).toBeGreaterThanOrEqual(16)
})

test('flight guide contains keyboard focus and returns it on close', async ({ page }, testInfo) => {
  await openApp(page)
  // The guide link lives inside the collapsed Flight settings section.
  await tap(page.locator('.menu-setup > summary'))
  await expect(page.locator('#flight-guide-btn')).toBeVisible()
  const dialog = page.getByRole('dialog', { name: 'A good fold goes further.' })
  // A loaded host can time out after dispatching the click. If it already
  // opened the guide, do not force-click the background button a second time.
  await expect(async () => {
    if (!await dialog.isVisible()) {
      await page.locator('#flight-guide-btn').click({ timeout: 10_000 }).catch(async error => {
        if (!await dialog.isVisible()) throw error
      })
    }
    await expect(dialog).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 30_000 })
  await expect(page.locator('#flight-guide-close')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#flight-guide-close')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('#flight-guide-close')).toBeFocused()
  await page.screenshot({ path: `output/polish-${testInfo.project.name}-guide.png` })
  await page.keyboard.press('Escape')
  await expect(page.locator('#flight-guide')).toBeHidden()
  await expect(page.locator('#flight-guide-btn')).toBeFocused()
})

test('affordable folds update after purchase and reset without losing the saved rank', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('paper-plane-run-wallet', '10')
    localStorage.setItem('paper-plane-run-wallet-migrated', '1')
  })
  await openApp(page)
  await tap(page.locator('#hangar-btn'))
  const filter = page.locator('#upgrade-affordable')
  await tap(filter)
  await expect(page.locator('.upgrade-card:not(.affordable)')).toHaveCount(0)
  await tap(page.locator('[data-upgrade-id="handling"] .u-buy'))
  await expect(page.locator('#upgrade-feedback')).toContainText('Rank 1 of 5 · 0★ left')
  await expect(page.locator('#upgrade-empty')).toBeVisible()
  await tap(page.locator('#upgrade-reset'))
  await expect(filter).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('[data-upgrade-id="handling"] .u-bars')).toHaveText('1/5')
})
