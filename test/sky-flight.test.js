import { describe, expect, test } from 'vitest'
import { DIFFS, createFlight, flareReward, hurt, probe, scoreOf, stepFlight, trimSpeed, tryRoll } from '../src/sky/flight.js'

const open = (o = {}) => ({ ground: () => 0, water: () => true, hits: [], drafts: [], gusts: [], ...o })
const fly = (s, input, seconds, world = open(), ev = []) => { for (let t = 0; t < seconds; t += 1 / 60) stepFlight(s, input, 1 / 60, world, ev); return ev }

describe('a paper plane only ever falls', () => {
  test('level flight, gentle climbing and hard climbing all lose height in the end', () => {
    for (const y of [0, 0.15, 0.3, 0.6, 1]) for (const id of ['easy', 'normal', 'hard']) {
      const s = createFlight({ diff: DIFFS[id] }); s.y = 40; s.folds = 99
      let landed = false
      for (let i = 0; i < 60 * 90 && !landed; i++) { const ev = []; stepFlight(s, { x: 0, y }, 1 / 60, open(), ev); landed = ev.some((e) => e.t === 'hurt') }
      expect(landed, `${id} at stick ${y}`).toBe(true)
    }
  })
  test('diving buys speed and climbing spends it, at a loss', () => {
    const s = createFlight(); s.y = 40
    fly(s, { x: 0, y: -1 }, 1.4); const fast = s.v, low = s.y
    expect(fast).toBeGreaterThan(trimSpeed(s) + 8)
    let top = low; for (let i = 0; i < 240; i++) { stepFlight(s, { x: 0, y: 1 }, 1 / 60, open()); top = Math.max(top, s.y) }
    expect(top).toBeGreaterThan(low + 6); expect(top).toBeLessThan(40); expect(s.v).toBeLessThan(fast)
  })
  test('rising air is the free gift', () => {
    const a = createFlight(), b = createFlight(); a.y = b.y = 12
    fly(a, { x: 0, y: 0 }, 1.5); fly(b, { x: 0, y: 0 }, 1.5, open({ drafts: [{ x: 0, z: -24, r: 9, top: 41 }] }))
    expect(b.y).toBeGreaterThan(a.y + 9)
  })
  test('the result barely depends on frame rate', () => {
    const a = createFlight(), b = createFlight()
    for (let i = 0; i < 120; i++) stepFlight(a, { x: 0.6, y: -0.3 }, 1 / 60, open())
    for (let i = 0; i < 60; i++) stepFlight(b, { x: 0.6, y: -0.3 }, 1 / 30, open())
    expect(Math.abs(a.x - b.x)).toBeLessThan(1.6); expect(Math.abs(a.z - b.z)).toBeLessThan(2.5)
  })
})

describe('folds', () => {
  test('a knock costs one fold, gives brief protection, and the last fold ends the flight', () => {
    const s = createFlight(), ev = []
    expect(s.folds).toBe(3)
    hurt(s, 'x', ev); expect(s.folds).toBe(2); hurt(s, 'x', ev); expect(s.folds).toBe(2)
    s.safe = 0; hurt(s, 'x', ev); s.safe = 0; hurt(s, 'gone', ev)
    expect(s.alive).toBe(false); expect(s.reason).toBe('gone'); expect(ev.map((e) => e.t)).toEqual(['hurt', 'hurt', 'crash'])
  })
  test('a shield takes the knock instead', () => { const s = createFlight(); s.shield = 5; hurt(s, 'x', []); expect(s.folds).toBe(3); expect(s.shield).toBe(0) })
  test('ground costs a fold but throws the plane back up', () => { const s = createFlight(); s.y = 1; const ev = fly(s, { x: 0, y: -1 }, 0.4); expect(ev.some((e) => e.t === 'hurt')).toBe(true); expect(s.vy).toBeGreaterThan(0) })
  test('a face-on wall never holds the plane', () => {
    const wall = { t: 0, x: 0, z: -40, y0: 0, y1: 20, a: 4, b: 2, c: 1, s: 0, kind: 'house' }
    const s = createFlight(); s.y = 10; s.folds = 9; fly(s, { x: 0, y: 0.2 }, 4, open({ hits: [wall] }))
    expect(s.z).toBeLessThan(-60)
  })
  test('probe measures boxes and drums', () => {
    expect(probe({ t: 0, x: 0, z: 0, y0: 0, y1: 4, a: 2, b: 2, c: 1, s: 0 }, 5, 2, 0)[0]).toBeCloseTo(3)
    expect(probe({ t: 1, x: 0, z: 0, y0: 0, y1: 4, a: 2, b: 2, c: 1, s: 0 }, 0, 2, 6)[0]).toBeCloseTo(4)
    expect(probe({ t: 0, x: 0, z: 0, y0: 0, y1: 4, a: 2, b: 2, c: 1, s: 0 }, 0, 2, 0)[0]).toBeLessThan(0)
  })
})

describe('upgrades change the flight', () => {
  test('a roll dodges sideways and has to recover', () => { const s = createFlight(), ev = []; s.y = 30; expect(tryRoll(s, 1, false, ev)).toBe(true); expect(tryRoll(s, 1, false, ev)).toBe(false); fly(s, { x: 0, y: 0 }, 0.7); expect(s.x).toBeGreaterThan(7) })
  test('the loop needs its upgrade', () => { const a = createFlight(), b = createFlight({ fx: { loopLevel: 1 } }); tryRoll(a, 0, true, []); tryRoll(b, 0, true, []); expect(a.loopT).toBe(0); expect(b.loopT).toBeGreaterThan(1) })
  test('a spring fold saves the first landing', () => { const s = createFlight({ fx: { bounceCharges: 1 } }); s.y = 1; const ev = fly(s, { x: 0, y: -1 }, 0.3); expect(ev.some((e) => e.t === 'spring')).toBe(true); expect(s.folds).toBe(3) })
  test('second wind lifts a slow, low plane', () => { const s = createFlight({ fx: { secondWinds: 1 } }); s.y = 4; s.v = 12; const ev = fly(s, { x: 0, y: 0.3 }, 0.5); expect(ev.some((e) => e.t === 'secondWind')).toBe(true); expect(s.y).toBeGreaterThan(6) })
  test('guardian adds folds and score counts risk', () => { expect(createFlight({ fx: { guardianCharges: 2 } }).folds).toBe(5); const s = createFlight(); s.dist = 100; s.bonus = 20; expect(scoreOf(s)).toBe(120) })
})

describe('roll timing', () => {
  test('an early tap waits for recovery and fires exactly once in the requested direction', () => {
    const s = createFlight(), events = []
    s.rollCool = 0.12
    tryRoll(s, -1, false, events)
    fly(s, { x: 0, y: 0 }, 0.08, open(), events)
    expect(s.stats.rolls).toBe(0)
    fly(s, { x: 0, y: 0 }, 0.2, open(), events)
    expect(events.filter(e => e.t === 'roll')).toEqual([{ t: 'roll', dir: -1 }])
  })
  test('a press well before recovery never starts a surprise roll', () => {
    const s = createFlight()
    s.rollCool = 0.3
    tryRoll(s, 1, false, [])
    fly(s, { x: 0, y: 0 }, 0.5)
    expect(s.stats.rolls).toBe(0)
  })
})

test('taking a hit clears a pending roll', () => {
  const s = createFlight()
  s.rollCool = 0.11
  tryRoll(s, 1, false, [])
  hurt(s, 'wall', [])
  fly(s, { x: 0, y: 0 }, 0.3)
  expect(s.stats.rolls).toBe(0)
})

test.each([
  [0.25, 5, 0],
  [0.9, 7, 1],
  [0.9, 6.99, 3],
  [0.45, 5, 2],
])('release after %ss at %sm previews and pays %i stars', (time, height, stars) => {
  const s = createFlight()
  Object.assign(s, { tucking: true, tuckTime: time, y: height })
  expect(flareReward(s, height).pay).toBe(stars)
  const events = stepFlight(s, { x: 0, y: 0 }, 0.01, open())
  expect(events.find(e => e.t === 'flare')?.pay ?? 0).toBe(stars)
})

test('releasing a hard bank settles within five metres without snapping to a stop', () => {
  const s = createFlight()
  fly(s, { x: 1, y: 0 }, 0.6)
  const start = s.x
  fly(s, { x: 0, y: 0 }, 1)
  expect(s.x - start).toBeGreaterThan(2)
  expect(s.x - start).toBeLessThan(5)
})

test.each([[0, 1], [4, 0], [10, 0]])('updraft at %im offset awards its centre once or never', (x, count) => {
  const s = createFlight()
  const events = fly(s, { x: 0, y: 0 }, 1.6, open({ drafts: [{ x, z: -20, r: 9, top: 41 }] }))
  expect(events.filter(e => e.t === 'core')).toHaveLength(count)
  expect(events.filter(e => e.t === 'draft')).toHaveLength(x < 9 ? 1 : 0)
})

test.each(['roll', 'boost', 'loop'])('a head-on building hit costs a fold during %s', move => {
  const wall = { t: 0, x: 0, z: -5, y0: 0, y1: 40, a: 8, b: 1, c: 1, s: 0, kind: 'house' }
  const s = createFlight()
  if (move === 'roll') tryRoll(s, 1, false, [])
  if (move === 'loop') s.loopT = 1.2
  if (move === 'boost') s.boost = 1
  const events = fly(s, { x: 0, y: 0 }, 0.35, open({ hits: [wall] }))
  expect(events.find(event => event.t === 'hurt')?.kind).toBe('house')
  expect(s.folds).toBe(2)
})

test('a head-on wall hit with one fold ends the flight', () => {
  const wall = { t: 0, x: 0, z: -5, y0: 0, y1: 40, a: 8, b: 1, c: 1, s: 0, kind: 'tower' }
  const s = createFlight()
  s.folds = 1
  s.boost = 1
  const events = fly(s, { x: 0, y: 0 }, 0.35, open({ hits: [wall] }))
  expect(events.filter(e => e.t === 'crash')).toHaveLength(1)
  expect(s.alive).toBe(false)
})

test('releasing an ordinary dive arrests the descent without granting a flare', () => {
  const s = createFlight()
  s.y = 35
  fly(s, { x: 0, y: -1 }, 0.45)
  const height = s.y
  fly(s, { x: 0, y: 0 }, 0.6)
  expect(height - s.y).toBeLessThan(5)
  expect(s.vy).toBeLessThan(0)
  expect(s.stats.flares).toBe(0)
})

test('countersteering rolls through level and reverses within 200ms', () => {
  const s = createFlight()
  fly(s, { x: 1, y: 0 }, 0.6)
  fly(s, { x: -1, y: 0 }, 0.05)
  expect(s.vx).toBeGreaterThan(0)
  fly(s, { x: -1, y: 0 }, 0.15)
  expect(s.vx).toBeLessThan(0)
})

test('expiring boost grants the full protection window before countdown', () => {
  const s = createFlight()
  s.boost = 0.01
  stepFlight(s, {}, 0.01, open())
  expect(s.grace).toBeCloseTo(0.35)
  stepFlight(s, {}, 0.01, open())
  expect(s.grace).toBeCloseTo(0.34)
})

test.each([0, 1])('glancing off a roof edge separates along the contact normal for shape %i', (t) => {
  const roof = { t, x: 0, z: 0, y0: 0, y1: 4, a: 2, b: 2, c: 1, s: 0 }
  const [gap, nx, ny, nz] = probe(roof, -2.3, 4.4, 0)
  expect(gap).toBeCloseTo(0.5)
  expect(nx).toBeCloseTo(-0.6)
  expect(ny).toBeCloseTo(0.8)
  expect(nz).toBeCloseTo(0)
})

test('a fatal tuck retains its cause for the debrief after ground recovery clears the controls', () => {
  const s = createFlight()
  s.folds = 1
  s.y = 0.7
  stepFlight(s, { tuck: true }, 0.01, open())
  expect(s.alive).toBe(false)
  expect(s.tucking).toBe(false)
  expect(s.crashedTucked).toBe(true)
})

describe('low passes', () => {
  const tick = s => stepFlight(s, { x: 0, y: 0 }, 1 / 60, open(), [])
  test('a loop counts only forward metres', () => {
    const s = Object.assign(createFlight(), { y: 2, loopT: 0.94 })
    const z = s.z
    tick(s)
    expect(s.skim).toBeCloseTo(z - s.z, 6)
  })
  test.each([1, 3])('ground contact breaks the pass with %i folds left', folds => {
    const s = Object.assign(createFlight(), { folds, y: 0.6, skim: 37.95, v: 36 })
    expect(tick(s).some(e => e.t === 'skim')).toBe(false)
    expect(s.skim).toBe(0)
  })
  test('a clean climb banks one exit bonus and the purse improves the tier', () => {
    const s = Object.assign(createFlight({ fx: { skimTierStarBonus: 2 } }), { y: 2, skim: 37.95 })
    expect(tick(s)).toContainEqual(expect.objectContaining({ t: 'skim', pay: 3 }))
    Object.assign(s, { y: 5.48, vy: 6 })
    expect(tick(s)).toContainEqual(expect.objectContaining({ t: 'skimExit', pay: 2 }))
    expect(tick(s).some(e => e.t === 'skimExit')).toBe(false)
    expect(s.skimTier).toBe(0)
  })
  test('a falling floor cannot earn a pull-up bonus', () => {
    const s = Object.assign(createFlight(), { y: 7, vy: -2, skim: 42, skimTier: 1 })
    expect(tick(s).some(e => e.t === 'skimExit')).toBe(false)
    expect(s.skim).toBe(0)
  })
})

test('letting go during a tailwind settles the turn within five metres', () => {
  const s = createFlight()
  s.v = 48; s.boost = 3
  fly(s, { x: 1, y: 0 }, 0.5)
  const x = s.x
  fly(s, { x: 0, y: 0 }, 0.7)
  expect(s.x - x).toBeGreaterThan(3)
  expect(s.x - x).toBeLessThan(5)
})

describe('crosswind control', () => {
  const gust = () => ({ z: -8, len: 54, dir: 1, push: 15 })
  test.each([0, 3])('holds a line once with Gust Reader level %i', level => {
    const s = createFlight({ fx: { windStarBonus: level } })
    const w = gust(), world = open({ gusts: [w] }), ev = []
    for (let i = 0; i < 240; i++) {
      const into = (w.z - s.z) / w.len
      const lean = Math.sin(Math.PI * Math.max(0, Math.min(1, into + 0.12)))
      stepFlight(s, { x: -0.56 * lean }, 1 / 60, world, ev)
    }
    expect(ev.filter(e => e.t === 'gust')).toHaveLength(1)
    expect(ev.filter(e => e.t === 'gustEnd')).toHaveLength(1)
    expect(s.stats.winds).toBe(1)
    expect(s.stats.steadyWinds).toBe(1)
    expect(s.stars).toBe(3 + level)
    expect(s.wind).toBeNull()
  })
  test('drifting out then returning to the entry line still misses the bonus', () => {
    const s = createFlight(), w = gust(), world = open({ gusts: [w] })
    fly(s, {}, 1.6, world)
    expect(s.x).toBeGreaterThan(7)
    s.x = 0; s.z = -63
    const ev = fly(s, {}, 0.1, world)
    expect(ev.find(e => e.t === 'gustEnd').pay).toBe(0)
    expect(s.stars).toBe(0)
  })
  test('losing a fold breaks the hold even if the plane stays in line', () => {
    const s = createFlight(), w = { ...gust(), push: 1 }, world = open({ gusts: [w] })
    fly(s, {}, 0.8, world)
    hurt(s, 'collision', [])
    fly(s, {}, 3, world)
    expect(s.stats.winds).toBe(1)
    expect(s.stars).toBe(0)
  })
})

test('an approach that ends in a shield hit is not a near miss', () => {
  const s = createFlight()
  s.shield = 5
  const wall = { t: 0, x: 2.9, z: -10, y0: 0, y1: 35, a: 2, b: 0.12, c: 1, s: 0 }
  const events = fly(s, {}, 1.4, open({ hits: [wall] }))
  expect(events.some(e => e.t === 'shieldHit')).toBe(true)
  expect(s.stats.nearMisses).toBe(0)
})

test('a full low flare after a real dive carries farther, then expires', () => {
  function release(drop, height = 6, rate = 1) {
    const s = createFlight({ fx: { flareChargeRate: rate } })
    Object.assign(s, { tucking: true, tuckTime: 0.9, tuckDrop: drop, y: height })
    const preview = flareReward(s, height)
    const event = stepFlight(s, { x: 0, y: 0 }, 1 / 60, open()).find(e => e.t === 'flare')
    expect(event.glide).toBe(preview.glide)
    return s
  }
  const a = release(4), b = release(3.99)
  expect(a.glide).toBeGreaterThan(0)
  expect(release(4, 6, 1.64).glide).toBeGreaterThan(a.glide)
  expect(release(4, 7).glide).toBe(0)
  expect(b.glide).toBe(0)
  for (const s of [a, b]) fly(s, { x: 0, y: 0 }, 1.1)
  expect(a.glide).toBe(0)
  expect(a.y).toBeGreaterThan(b.y)
  expect(a.z).toBeLessThan(b.z)
})

test('landing clears the dive distance before a new tuck', () => {
  const s = createFlight()
  Object.assign(s, { y: 0.6, tuckDrop: 8, vy: -9 })
  stepFlight(s, { x: 0, y: 0, tuck: true }, 1 / 60, open())
  expect(s.tuckDrop).toBe(0)
})

test('a continuous dive can earn a glide and a new tuck cancels it', () => {
  const s = createFlight()
  s.y = 23
  const world = open()
  const dive = { x: 0, y: 0, tuck: true }
  for (let i = 0; i < 120 && s.y >= 6; i++) stepFlight(s, dive, 1 / 60, world)
  expect(s.stats.hits).toBe(0)
  expect(flareReward(s, s.y).glide).toBeGreaterThan(0)
  stepFlight(s, { x: 0, y: 0 }, 1 / 60, world)
  expect(s.glide).toBeGreaterThan(0)
  stepFlight(s, dive, 1 / 60, world)
  expect(s.glide).toBe(0)
})
