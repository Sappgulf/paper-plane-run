import { beforeEach, describe, expect, test } from 'vitest'
import { saveGhostIfBest } from '../src/ghost.js'
import { chooseStart, lettersFound, loadAtlas, markLetter, markPlace } from '../src/sky/atlas.js'

beforeEach(() => localStorage.clear())

describe('the travel map', () => {
  test('a new pilot starts from Paper City only', () => expect(loadAtlas()).toMatchObject({ places: ['city'], last: 'city' }))
  test('an earlier best keeps the places that flight had reached', () => {
    localStorage.setItem('paper-plane-run-best-normal', '900')
    expect(loadAtlas().places).toEqual(['city', 'harbor', 'reef', 'storm', 'sunset'])
  })
  test('a map from before the reef and the desk opens them for pilots who had flown past', () => {
    localStorage.setItem('paper-plane-run-atlas-v1', JSON.stringify({ places: ['city', 'harbor', 'storm', 'sunset', 'aurora'], letters: { storm: 2 }, last: 'storm' }))
    expect(loadAtlas()).toMatchObject({ places: ['city', 'harbor', 'reef', 'storm', 'sunset', 'desk', 'aurora'], last: 'storm' })
    localStorage.setItem('paper-plane-run-atlas-v1', JSON.stringify({ places: ['city', 'storm'], map: 2 })); expect(loadAtlas().places).toEqual(['city', 'storm'])
  })
  test('places are found once, letters count to three, and only found places can be a start', () => {
    expect(markPlace('dawn')).toBe(true)
    expect(markPlace('dawn')).toBe(false)
    for (let i = 0; i < 5; i++) markLetter('dawn')
    expect(lettersFound()).toBe(3)
    expect(chooseStart('dawn').last).toBe('dawn')
    expect(chooseStart('aurora').last).toBe('dawn')
  })
  test('broken data falls back to a fresh map', () => {
    localStorage.setItem('paper-plane-run-atlas-v1', '{"places":"no","letters":{"city":"many"}}')
    expect(loadAtlas().places).toEqual(['city'])
  })
})

test('yesterday\'s daily ghost makes way for today\'s', () => {
  const path = [[0, 0, 8, 0], [2, 1, 7, 1]]
  saveGhostIfBest('sky-daily-2026-12-27-normal', 100, path, 1)
  saveGhostIfBest('sky-normal', 100, path, 1)
  saveGhostIfBest('sky-daily-2026-12-28-normal', 50, path, 1)
  saveGhostIfBest('sky-daily-2026-12-28-hard', 50, path, 1)
  expect(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).map((k) => k.replace('paper-plane-run-ghost-', '')).sort()).toEqual(['sky-daily-2026-12-28-hard', 'sky-daily-2026-12-28-normal', 'sky-normal'])
})
