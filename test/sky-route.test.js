import { describe, expect, test } from 'vitest'
import { mulberry32 } from '../src/rng.js'
import { LEG_CHUNKS, clearAt, dealLeg, waysOn } from '../src/sky/course.js'
import { Geo } from '../src/sky/geo.js'
import { PLACE_NAMES, PLACE_ORDER } from '../src/sky/names.js'
import { PALETTES } from '../src/sky/palettes.js'
import { CHUNK, LANDMARKS, OPENERS, SCENES, cutChunk, groundAt } from '../src/sky/places.js'
import { createRun } from '../src/sky/run.js'
import { createFlight, stepFlight } from '../src/sky/flight.js'
import { TUTORIAL_LENGTH } from '../src/game/tutorial-lessons.js'
import { pilot } from './sky-pilot.js'

const geo = new Geo(60000)
// These cases generate dozens of complete routes and can outlast the default on shared runners.
const routeSimulationTimeout = 25_000

describe('places', () => {
  test('all seven have light, a name, an opener and a landmark', () => {
    for (const id of PLACE_ORDER) { expect(PALETTES[id]).toBeTruthy(); expect(PLACE_NAMES[id]).toBeTruthy(); expect(SCENES[id][OPENERS[id]]).toBeTypeOf('function'); expect(SCENES[id][LANDMARKS[id]]).toBeTypeOf('function') }
  })
  const all = PLACE_ORDER.flatMap((zone) => Object.keys(SCENES[zone]).map((scene) => [zone, scene]))
  test.each(all)('%s %s is cut cleanly and can be flown through', (zone, scene) => {
    for (const seed of [1, 7, 42, 99]) {
      const c = cutChunk({ zone, scene, index: 2, rng: mulberry32(seed), geo })
      expect(geo.n).toBeGreaterThan(3000); expect(geo.n).toBeLessThan(60000)
      for (let i = 0; i < geo.n * 3; i++) if (!Number.isFinite(geo.pos[i])) throw new Error('hole in the paper')
      for (const h of c.hits) for (const k of ['x', 'z', 'y0', 'y1', 'a', 'b']) expect(Number.isFinite(h[k])).toBe(true)
    }
  })
  test('ground is continuous across a chunk edge', () => {
    for (const zone of PLACE_ORDER) for (let x = -80; x <= 80; x += 4) expect(Math.abs(groundAt(zone, x, -CHUNK + 0.001) - groundAt(zone, x, -CHUNK - 0.001))).toBeLessThan(0.01)
  })
})

describe('routes', () => {
  test('a leg opens gently, always shows its landmark and ends at a fork', () => {
    for (const zone of PLACE_ORDER) for (let seed = 0; seed < 20; seed++) { const leg = dealLeg(seed, 0, zone); expect(leg).toHaveLength(LEG_CHUNKS); expect(leg[0]).toBe(OPENERS[zone]); expect(leg).toContain(LANDMARKS[zone]); expect(leg.at(-1)).toBe(null) }
  })
  test('a fork offers two different places, never the one you are in', () => {
    for (const zone of PLACE_ORDER) for (let s = 0; s < 40; s++) { const [a, b] = waysOn(s, s % 5, zone); expect(a).not.toBe(b); expect([a, b]).not.toContain(zone) }
  })
  test('the same seed lays the same route', () => {
    const facts = (r) => JSON.stringify([r.stars.length, r.stars[3], r.foes.map((f) => [f.kind, f.x, f.z]), r.drafts.map((d) => d.x)])
    expect(facts(createRun({ seed: 5 }))).toBe(facts(createRun({ seed: 5 }))); expect(facts(createRun({ seed: 5 }))).not.toBe(facts(createRun({ seed: 6 })))
  })
  test('stars never sit inside anything solid', { timeout: routeSimulationTimeout }, () => { for (let seed = 0; seed < 12; seed++) for (const zone of PLACE_ORDER) { const r = createRun({ seed, zone }); for (const p of r.stars) expect(p.y).toBeGreaterThan(groundAt(zone, p.x, p.z) + 1) } })
})

const play = (o, limit = 240) => {
  const run = createRun(o), seen = []
  run.launch(0.8)
  for (let t = 0; t < limit && run.s.alive && !run.ended; t += 0.1) { run.tend(1); const input = pilot(run); for (let i = 0; i < 6; i++) run.step(input, 1 / 60); seen.push(...run.events.splice(0)); if (!Number.isFinite(run.s.x + run.s.y + run.s.v)) throw new Error('lost the plane') }
  return { run, seen }
}
describe('whole flights', () => {
  test('a middling pilot crosses into new places, and forks lead where they say', { timeout: routeSimulationTimeout }, () => {
    let crossed = 0, flown = 0
    for (let seed = 1; seed <= 6; seed++) { const { run, seen } = play({ seed, diff: 'easy', zone: PLACE_ORDER[seed] }); for (const e of seen) if (e.t === 'place') { crossed++; expect(waysOn(seed, e.leg - 1, run.legs[e.leg - 1].zone)).toContain(e.zone) } flown += run.s.dist }
    expect(flown / 6).toBeGreaterThan(700)
    expect(crossed).toBeGreaterThan(3)
  })
  test('the tutorial can be finished, rings and all', () => { const { run, seen } = play({ kind: 'tutorial', length: TUTORIAL_LENGTH, seed: 7 }); expect(run.ended).toBe(true); expect(seen.at(-1).reason).toBe('Tutorial complete!'); expect(seen.filter((e) => e.t === 'ring')).toHaveLength(14) })
  test('a journey route ends at the ribbon', () => { let done = 0; for (let seed = 1; seed < 7; seed++) done += play({ kind: 'journey', length: 720, zone: 'harbor', seed, diff: 'easy' }).run.ended ? 1 : 0; expect(done).toBeGreaterThan(2) })
  test('a hand-built course puts its pieces where the map says', () => {
    const layout = { v: 1, items: [{ t: 'star', x: 5, y: 10, z: 50 }, { t: 'building', x: -5, y: 0, z: 90 }, { t: 'bird', x: 0, y: 10, z: 60 }, { t: 'power', x: 0, y: 10, z: 70 }] }
    const run = createRun({ kind: 'layout', layout, length: 480, seed: 3 })
    expect(run.stars).toHaveLength(1); expect(run.stars[0].x).toBeCloseTo(12); expect(run.foes).toHaveLength(1); expect(run.gifts).toHaveLength(1); expect(run.hits.some((h) => h.kind === 'tower' && Math.abs(h.x + 12) < 1 && Math.abs(h.z + 216) < 1)).toBe(true)
  })
  test('wingmates and a magnet gather more stars', { timeout: routeSimulationTimeout }, () => { let plain = 0, helped = 0; for (let seed = 1; seed < 9; seed++) { plain += play({ seed, diff: 'easy' }, 25).run.s.stars; helped += play({ seed, diff: 'easy', fx: { wingmates: 2, magnetBonus: 1.6 } }, 25).run.s.stars } expect(helped).toBeGreaterThan(plain) })
})

describe('nothing holds the plane', () => {
  // A wall used to push the plane out to the edge of the valley, and the edge pushed it back onto the wall.
  test.each([['desk', 2, 'hard'], ['harbor', 5, 'hard'], ['reef', 7, 'normal'], ['storm', 8, 'hard']])('%s: a careless pilot always gets past', (zone, seed, diff) => {
    const run = createRun({ kind: 'classic', seed: seed * 977, diff, zone, letters: {}, ahead: 5 }), s = run.s, r = mulberry32(seed * 31 + zone.length)
    run.launch(0.8, 0, false)
    let input = { x: 0, y: 0, tuck: false }, from = 0
    for (let i = 1; i <= 5000; i++) {
      if (r() < 0.03) input = { x: r() * 2 - 1, y: r() * 2 - 1, tuck: r() < 0.2 }
      s.folds = 5; run.step(input, 0.01); run.tend(1); run.events.length = 0
      if (i % 400 === 0) { expect(s.dist - from).toBeGreaterThan(22); from = s.dist }
    }
  })
  test('one wall costs one fold', () => {
    const wall = { t: 0, x: 0, z: -40, y0: 0, y1: 40, a: 30, b: 6, c: 1, s: 0, kind: 'tower' }, s = createFlight(), ev = []
    for (let i = 0; i < 300; i++) stepFlight(s, { x: 0, y: 0 }, 0.01, { ground: () => -50, water: () => false, hits: [wall], drafts: [], gusts: [] }, ev)
    expect(s.stats.hits).toBe(1); expect(s.z).toBeLessThan(-46)
  })
  test('a lost letter is never inside a wall', { timeout: routeSimulationTimeout }, () => {
    for (const zone of PLACE_ORDER) for (let seed = 1; seed <= 6; seed++) {
      const run = createRun({ seed: seed * 131, zone, letters: {}, ahead: 9 })
      for (const p of run.letters) expect(clearAt(run.chunks.find((c) => c.letters.includes(p)).hits, p.x, p.y, p.z, 1.5)).toBe(true)
    }
  })
})

test('flying through the center of an updraft banks the updraft bonus just once', () => {
  const run = createRun({ seed: 8 })
  run.launch(0.8)
  run.drafts = [{ x: 0, z: run.s.z - 1, r: 9, top: 41 }]
  for (let i = 0; i < 8; i++) run.step({ x: 0, y: 0 }, 0.01)
  expect(run.events.filter(e => e.t === 'core')).toHaveLength(1)
  expect(run.s.stars).toBe(3)
})

describe('precision arches', () => {
  function approach() {
    const run = createRun({ zone: 'city', seed: 21 })
    run.launch(0.8)
    const { x, y, z } = run.s
    const gate = { x, y, z: z - 0.1, hw: 6, hh: 6, c: 1, name: 'bridge', pay: 4 }
    run.gates = run.chunks[0].gates = [gate, { ...gate, z: z - 8 }]
    return run
  }

  test('a centre pass pays once and keeps the next arch in the same chunk open', () => {
    const run = approach()
    run.step({}, 0.01)
    run.step({}, 0.01)
    expect(run.gates[1].done).toBeFalsy()
    expect(run.s.stats.threads).toBe(1)
    expect(run.s.stats.perfectArches).toBe(1)
    expect(run.s.stars).toBe(7)
  })

  test('an off-centre pass still earns the regular reward', () => {
    const run = approach()
    run.gates[0].x += 4
    run.step({}, 0.01)
    expect(run.s.stars).toBe(4)
    expect(run.s.stats.perfectArches).toBe(0)
  })

  test('the last fold cannot earn a gate reward after impact', () => {
    const run = approach()
    run.s.folds = 1
    run.s.safe = run.s.boost = 0
    run.s.y = run.gates[0].y = -1
    run.step({}, 0.01)
    expect(run.s.alive).toBe(false)
    expect(run.s.stats.threads).toBe(0)
  })
})

test('a wingmate collects a passing gold star once at its own position', () => {
  const run = createRun({ seed: 21, fx: { wingmates: 1 } })
  run.launch(0.8)
  const star = { x: run.s.x - 4.4, y: run.s.y, z: run.s.z + 2.6, gold: true }
  run.chunks[0].stars = [star]
  run.step({}, 0.01)
  run.step({}, 0.01)
  expect(run.s.stars).toBe(5)
  expect(run.s.stats.wingmateStars).toBe(5)
  expect(run.events.filter(e => e.t === 'star')).toHaveLength(1)
})

test('Storm leaves the first 78m clear for a straight launch', () => {
  for (const seed of [1, 6, 11, 17, 23, 32]) for (const power of [0.5, 1]) {
    const run = createRun({ seed, zone: 'storm', initialChunks: 2 })
    run.launch(power)
    for (let frame = 0; frame < 360 && run.s.dist < 78; frame++) run.step({}, 1 / 60)
    expect(run.s.dist).toBeGreaterThanOrEqual(78)
    expect(run.s.stats.hits, `seed ${seed}, power ${power}`).toBe(0)
  }
})

test('a tilted arch pays at the opening, not at its centre depth', () => {
  const run = createRun({ seed: 21, zone: 'city' })
  run.launch(0.8)
  const { x, y, z } = run.s
  const gate = { x: x - 2.2, y, z: z - 0.1, hw: 6, hh: 6, c: 0.8, s: 0.6, name: 'bridge', pay: 4 }
  run.gates = [gate]
  run.step({}, 0.01)
  expect(gate.done).toBeFalsy()
  for (let i = 0; i < 6; i++) run.step({}, 0.01)
  expect(run.s.stats.threads).toBe(1)
  expect(run.s.stats.perfectArches).toBe(0)
})

test('perfect passes build a bounty until a regular pass breaks the chain', () => {
  const run = createRun({ seed: 21, zone: 'city', fx: { gateStarBonus: 1 } })
  run.launch(0.8)
  for (const [offset, reward] of [[0, 8], [0, 9], [0, 10], [0, 11], [0, 11], [4, 5], [0, 8]]) {
    const { x, y, z, stars } = run.s
    run.gates = [{ x: x + offset, y, z: z - 0.1, hw: 6, hh: 6, c: 1, name: 'bridge', pay: 4 }]
    run.step({}, 0.01)
    expect(run.s.stars - stars).toBe(reward)
  }
  expect(run.s.stats.bestArchChain).toBe(5)
})

test.each([[0, 0, 0], [2, 0, 1], [6, 0, 3], [4, 8, 7.99]])('arch bounty %i respects existing magnet %i', (gateStarBonus, magnet, expected) => {
  const run = createRun({ seed: 21, zone: 'city', fx: { gateStarBonus } })
  run.launch(0.8)
  run.s.magnet = magnet
  const { x, y, z } = run.s
  run.gates = [{ x, y, z: z - 0.1, hw: 6, hh: 6, c: 1, name: 'bridge', pay: 4 }]
  run.step({}, 0.01)
  expect(run.s.magnet).toBeCloseTo(expected)
})

test.each([[0, true], [8, false]])('crossroads at %im on both axes pays only inside the hoop', (offset, ok) => {
  const run = createRun({ seed: 3, ahead: LEG_CHUNKS, initialChunks: LEG_CHUNKS, fx: { gateStarBonus: 4 } })
  const gate = run.gates.find(g => g.name.startsWith('to:'))
  run.launch(0.8)
  Object.assign(run.s, { x: gate.x + offset, y: gate.y + offset, z: gate.z + 0.1 })
  const event = run.step({ x: 0, y: 0 }, 1 / 60).find(e => e.sign)
  expect(event?.ok).toBe(ok)
  expect(run.s.stars).toBe(ok ? 9 : 0)
  expect(run.pick ?? null).toBe(ok ? gate.name.slice(3) : null)
  run.step({ x: 0, y: 0 }, 1 / 60)
  expect(run.s.stars).toBe(ok ? 9 : 0)
})
