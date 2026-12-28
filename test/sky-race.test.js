import { beforeEach, describe, expect, test } from 'vitest'
import { PLACE_ORDER } from '../src/sky/names.js'
import { COURSES, MISS, PAY, clockText, medalFor, nextMedal } from '../src/sky/medals.js'
import { RACE_LENGTH, RINGS, raceSeed } from '../src/sky/race.js'
import { loadAtlas, markRace, medalCount } from '../src/sky/atlas.js'
import { createProgressBackup, parseProgressBackup } from '../src/game/progress-backup.js'
import { ghostTimeAt, loadGhost, saveRaceGhost } from '../src/ghost.js'
import { createRun } from '../src/sky/run.js'
import { ringPilot } from './ring-pilot.js'

const fly = (zone, skill = 1, wander = 0, power = 0.9) => {
  const run = createRun({ kind: 'race', zone, seed: raceSeed(zone), length: RACE_LENGTH, initialChunks: 3 })
  run.launch(power, 0, power > 0.84 && power < 0.97)
  for (let n = 0; n < 9000 && !run.ended && run.s.alive; n++) { const i = ringPilot(run, skill); run.step({ ...i, x: i.x + Math.sin(n / 37) * wander, y: i.y + Math.cos(n / 51) * wander }, 1 / 100); run.tend(1); run.events.length = 0 }
  return run
}

describe('medal courses', () => {
  test('every place has a course with three times to beat', () => {
    expect(Object.keys(COURSES)).toEqual([...PLACE_ORDER])
    for (const c of Object.values(COURSES)) { expect(c.times).toHaveLength(3); expect(c.times[0]).toBeLessThan(c.times[1]); expect(c.times[1]).toBeLessThan(c.times[2]) }
    expect(new Set(Object.values(COURSES).map((c) => c.name)).size).toBe(PLACE_ORDER.length)
  })
  test.each([...PLACE_ORDER])('%s: a clean line wins gold, a wandering one still gets a medal', (zone) => {
    const clean = fly(zone)
    expect(clean.ended).toBe(true); expect(clean.ringTotal).toBe(RINGS); expect(clean.ringsMissed).toBe(0); expect(clean.ringsHit).toBe(RINGS); expect(clean.s.stats.hits).toBe(0)
    expect(medalFor(zone, clean.clock())).toBe('gold')
    expect(clean.clock()).toBeGreaterThan(COURSES[zone].times[0] * 0.85) // and gold is not given away
    const loose = fly(zone, 0.7, 0.15, 0.7)
    expect(loose.ended).toBe(true); expect(medalFor(zone, loose.clock())).not.toBeNull()
    expect(clean.foes).toEqual([])
  })
  test('the same course every time, and a missed ring costs time', () => {
    const options = { kind: 'race', zone: 'harbor', seed: raceSeed('harbor'), length: RACE_LENGTH }
    const staged = createRun({ ...options, initialChunks: 3 })
    expect(staged.chunks).toHaveLength(3)
    for (let i = 3; i <= staged.ahead; i++) staged.tend(1)
    expect(staged.rings).toEqual(createRun(options).rings)
    const run = createRun({ kind: 'race', zone: 'city', seed: raceSeed('city'), length: RACE_LENGTH }); run.launch(0.9, 1)
    while (!run.ringsMissed && run.s.alive) run.step({ x: 1, y: 0.2, tuck: false }, 1 / 100)
    expect(run.clock()).toBeCloseTo(run.s.time + MISS, 5)
  })
  test('times read like a stopwatch, and point to the next medal', () => {
    expect([clockText(23.456), clockText(5), clockText(61.05)]).toEqual(['23.45', '5.00', '1:01.05'])
    const [gold, silver, bronze] = COURSES.city.times
    expect(medalFor('city', gold)).toBe('gold'); expect(medalFor('city', bronze + 1)).toBeNull()
    expect(nextMedal('city', gold)).toBeNull(); expect(nextMedal('city', silver)).toMatchObject({ medal: 'gold' }); expect(nextMedal('city', bronze + 2)).toMatchObject({ medal: 'bronze', gap: 2 })
  })
})

describe('medals kept', () => {
  beforeEach(() => localStorage.clear())
  test('only a better medal pays, and only a better time is kept', () => {
    const [gold, silver, bronze] = COURSES.city.times
    expect(markRace('city', bronze)).toMatchObject({ best: true, was: null, medal: 'bronze', pay: PAY.bronze })
    expect(markRace('city', bronze + 5)).toMatchObject({ best: false, pay: 0 })
    expect(markRace('city', silver)).toMatchObject({ medal: 'silver', pay: PAY.silver - PAY.bronze })
    expect(markRace('city', gold)).toMatchObject({ medal: 'gold', pay: PAY.gold - PAY.silver })
    expect(markRace('city', gold - 1)).toMatchObject({ best: true, pay: 0 })
    expect(loadAtlas().races).toEqual({ city: gold - 1 }); expect(medalCount()).toEqual({ gold: 1, silver: 0, bronze: 0 })
  })
  test('a backup carries times and the flight behind them', () => {
    markRace('dawn', 25.5); saveRaceGhost('race-r40-dawn', 25.5, 880, [[0, 0, 17, 0], [400, 3, 20, 11], [880, 1, 18, 25.5]])
    const { entries } = parseProgressBackup(createProgressBackup(localStorage))
    expect(Object.keys(entries)).toEqual(expect.arrayContaining(['paper-plane-run-atlas-v1', 'paper-plane-run-ghost-race-r40-dawn']))
    const g = loadGhost('race-r40-dawn'); expect(g.time).toBe(25.5); expect(ghostTimeAt(g.path, 200)).toBeCloseTo(5.5); expect(ghostTimeAt(g.path, 9999)).toBe(25.5)
  })
  test('a new layout can keep its own fastest ghost alongside an earlier record', () => {
    const key = `race-r${raceSeed('dawn')}-dawn`
    const path = [[0, 0, 17, 0], [880, 1, 18, 26]]
    markRace('dawn', 24)
    saveRaceGhost('race-r40-dawn', 24, 880, path)
    saveRaceGhost(key, 26, 880, path)
    saveRaceGhost(key, 27, 880, path)
    expect(loadGhost(key).time).toBe(26)
    expect(loadGhost('race-r40-dawn').time).toBe(24)
    expect(loadAtlas().races.dawn).toBe(24)
  })
})
