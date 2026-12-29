import { expect, test } from 'vitest'
import { createFlight, tryRoll } from '../src/sky/flight.js'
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
