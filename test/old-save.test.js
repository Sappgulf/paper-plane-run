import { beforeEach, describe, expect, test } from 'vitest'
import save from './fixtures/save-1.0.1.json'
import { getAllUpgradeLevels, getUpgradeEffects, getWallet } from '../src/upgrades.js'
import { getEquippedSkinId, getLifetimeStars, isUnlocked, SKINS } from '../src/skins.js'
import { loadSettings } from '../src/settings.js'
import { buildRunConfiguration } from '../src/journey.js'
import { loadJourney, isChapterUnlocked } from '../src/journey-storage.js'
import { loadPostcardAlbum } from '../src/journey-postcards.js'
import { loadAtlas } from '../src/sky/atlas.js'
import { createProgressBackup, parseProgressBackup } from '../src/game/progress-backup.js'
import { createRun } from '../src/sky/run.js'

const K = 'paper-plane-run-'

// Written by the code of App Store version 1.0.1 (commit 217918e), so an update never loses a pilot's progress.
describe('a save from the first App Store version', () => {
  beforeEach(() => { localStorage.clear(); for (const [k, v] of Object.entries(save)) localStorage.setItem(k, v) })

  test('keeps stars, folds, planes and settings', () => {
    expect(getWallet()).toBe(Number(save[`${K}wallet`]))
    expect(getLifetimeStars()).toBe(Number(save[`${K}lifetime-stars`]))
    expect(getAllUpgradeLevels()).toMatchObject(JSON.parse(save[`${K}upgrades`]))
    expect(getEquippedSkinId()).toBe(save[`${K}skin`])
    for (const id of JSON.parse(save[`${K}skins`])) expect(isUnlocked(id), id).toBe(true)
    expect(SKINS.length).toBeGreaterThanOrEqual(JSON.parse(save[`${K}skins`]).length)
    expect(loadSettings()).toMatchObject({ invertY: true, haptics: false, mouseSensitivity: 1.4 })
  })
  test('keeps the Journey half way through, and its postcard', () => {
    const old = JSON.parse(save[`${K}journey-v1`]), { journey } = loadJourney(localStorage)
    expect(journey).toMatchObject({ id: old.id, stepIndex: 2, totalStars: old.totalStars, earnedStampIds: old.earnedStampIds, selectedRouteId: old.selectedRouteId })
    expect(buildRunConfiguration(journey)).toMatchObject({ zone: expect.any(String), seed: expect.any(Number) })
    expect(loadPostcardAlbum(localStorage)).toHaveLength(1)
    expect(isChapterUnlocked(localStorage, 2)).toBe(true)
  })
  test('opens the places that a best flight had already reached', () => {
    expect(loadAtlas().places).toEqual(['city', 'harbor', 'reef', 'storm', 'sunset', 'desk', 'aurora', 'midnight'])
  })
  test('flies with the folds it had, and still exports and checks out as a backup', () => {
    const run = createRun({ seed: 5, fx: getUpgradeEffects() }); run.launch(0.8)
    for (let i = 0; i < 400; i++) run.step({ x: 0, y: 0.2, tuck: false }, 0.01)
    expect(run.s.dist).toBeGreaterThan(80)
    expect(parseProgressBackup(createProgressBackup(localStorage)).summary).toMatchObject({ pilot: 'Milo', postcards: 1 })
  })
})
