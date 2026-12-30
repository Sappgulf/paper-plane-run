import { expect, test } from 'vitest'
import { createFlight, gainStar, hurt, tryRoll } from '../src/sky/flight.js'
import { meetFoe, wakeFoe } from '../src/sky/foes.js'
import { createRun, gift } from '../src/sky/run.js'

const kite = ({ x, y, z }) => wakeFoe({ kind: 'kite', x, y, z })

test.each([0, 1, 3])('one perfect roll payout across repeated contacts at level %i', (rollLevel) => {
  const s = createFlight({ fx: { rollLevel } }), ev = []
  const first = kite(s)
  tryRoll(s, 1, false, ev)
  meetFoe(first, s, ev)
  meetFoe(first, s, ev)
  meetFoe(kite(s), s, ev)
  expect(s.stars).toBe(3 + rollLevel)
  expect(first.done).toBe(rollLevel > 0)
  expect(ev.filter(e => e.t === 'perfectRoll')).toHaveLength(1)
  s.rollT = s.rollCool = 0
  tryRoll(s, -1, false, ev)
  meetFoe(first, s, ev)
  meetFoe(kite(s), s, ev)
  expect(s.stats.perfectRolls).toBe(2)
  expect(s.stars).toBe(2 * (3 + rollLevel))
})

test.each([{ rollT: 0.31 }, { safe: 1 }, { boost: 1 }, { fever: 1 }])('no timing bonus for %o', state => {
  const s = createFlight()
  tryRoll(s, 1, false, [])
  Object.assign(s, state)
  meetFoe(kite(s), s, [])
  expect(s.stars).toBe(0)
})

test.each([['shield', 19.6], ['boost', 3.6], ['magnet', 10]])('%s carries time up to half an extra charge', (kind, duration) => {
  const s = createFlight({ fx: { shieldDurationMul: 1.4 } })
  gift(s, kind, [])
  expect(s[kind]).toBeCloseTo(duration)
  s[kind] = 1
  gift(s, kind, [])
  expect(s[kind]).toBeCloseTo(duration + 1)
  gift(s, kind, [])
  expect(s[kind]).toBeCloseTo(duration * 1.5)
})

test('a flare on the finishing step is paid before arrival', () => {
  const run = createRun({ kind: 'tutorial', length: 100 })
  run.launch(1)
  Object.assign(run.s, { z: -99.99, y: 18, tucking: true, tuckTime: 1 })
  const events = run.step({ x: 0, y: 0 }, 1 / 60)
  expect(run.ended).toBe(true)
  expect(run.s.stars).toBe(events.find(e => e.t === 'flare').pay)
})

test.each([[0, 1, 5], [3, 1, 10], [3, 2, 20]])('gold at rush %i and star multiplier %i shows the paid amount once', (fever, starMeterMul, pay) => {
  const run = createRun({ seed: 12, zone: 'city', twist: { starMeterMul } })
  run.launch(0.8)
  const { x, y, z } = run.s
  run.s.fever = fever
  run.chunks[0].stars = [{ x, y, z, gold: true }]
  const pickups = run.step({}, 0.01).filter(e => e.t === 'gold' || e.t === 'star')
  expect(pickups).toHaveLength(1)
  expect(pickups[0]).toMatchObject({ t: 'star', pay, bonus: 0 })
  expect(run.s.stars).toBe(pay)
})

test.each([0, 1, 2, 3])('Steady Hands level %i pays once every ten pickups, including gold', level => {
  const s = createFlight({ fx: { streakBonus: level } }), ev = []
  for (let i = 1; i <= 20; i++) gainStar(s, i === 10 ? 5 : 1, ev, { gold: i === 10 })
  expect(ev.filter(e => e.bonus).map(e => e.pay)).toEqual([7 + level, 3 + level])
  expect(s.stars).toBe(28 + 2 * level)
  hurt(s, 'collision', ev)
  expect(s.streak).toBe(0)
  expect(s.streakT).toBe(0)
  expect(s.stats.bestStreak).toBe(20)
})

function delivery({ offset = 0, found = 0, fx = {}, magnet = 0 } = {}) {
  const run = createRun({ seed: 14, zone: 'city', letters: { city: found }, fx })
  run.launch(1)
  const { x, y, z } = run.s
  run.s.magnet = magnet
  const letter = { x: x + offset, y, z: z - 0.35, zone: 'city' }
  run.chunks[0].letters = [letter]
  run.letters = [letter]
  run.step({}, 1 / 60)
  return run
}

test('collects a glancing letter between frames', () => {
  expect(delivery({ offset: 3.795 }).s.stats.letters).toBe(1)
  expect(delivery({ offset: 3.81 }).s.stats.letters).toBe(0)
})

test('the third letter pays its completion bonus once', () => {
  const run = delivery({ found: 2 })
  run.step({}, 1 / 60)
  expect(run.events.filter(e => e.t === 'letter')).toEqual([{ t: 'letter', zone: 'city', n: 3, pay: 25 }])
  expect(run.s.stars).toBe(25)
  expect(run.lost.city).toBe(3)
  expect(run.letters).toHaveLength(0)
  expect(createRun({ zone: 'city', letters: run.lost }).letters).toHaveLength(0)
})

test('a permanent or temporary magnet extends letter reach', () => {
  expect(delivery({ offset: 5 }).s.stars).toBe(0)
  expect(delivery({ offset: 5, fx: { magnetBonus: 2.2 } }).s.stars).toBe(10)
  expect(delivery({ offset: 6, magnet: 3 }).s.stars).toBe(10)
})

test('a glancing power-up is collected once along the flight segment', () => {
  const run = createRun({ seed: 14, zone: 'city' })
  run.launch(1)
  const { x, y, z } = run.s
  run.chunks[0].gifts = [{ x: x + 3.395, y, z: z - 0.35, kind: 'magnet' }]
  run.step({}, 1 / 60)
  run.step({}, 1 / 60)
  expect(run.s.stats.powers).toBe(1)
  expect(run.s.magnet).toBeGreaterThan(9)
})
