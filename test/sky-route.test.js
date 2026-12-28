import { describe, expect, test } from 'vitest'
import { mulberry32 } from '../src/rng.js'
import { LEG_CHUNKS, dealLeg, waysOn } from '../src/sky/course.js'
import { Geo } from '../src/sky/geo.js'
import { PLACE_NAMES, PLACE_ORDER } from '../src/sky/names.js'
import { PALETTES } from '../src/sky/palettes.js'
import { CHUNK, LANDMARKS, OPENERS, SCENES, cutChunk, groundAt } from '../src/sky/places.js'
import { createRun } from '../src/sky/run.js'
import { TUTORIAL_LENGTH } from '../src/game/tutorial-lessons.js'
import { pilot } from './sky-pilot.js'

const geo = new Geo(60000)

describe('places', () => {
  test('all seven have light, a name, an opener and a landmark', () => {
    for (const id of PLACE_ORDER) { expect(PALETTES[id]).toBeTruthy(); expect(PLACE_NAMES[id]).toBeTruthy(); expect(SCENES[id][OPENERS[id]]).toBeTypeOf('function'); expect(SCENES[id][LANDMARKS[id]]).toBeTypeOf('function') }
  })
  const all = PLACE_ORDER.flatMap((zone) => Object.keys(SCENES[zone]).map((scene) => [zone, scene]))
  test.each(all)('%s %s is cut cleanly and can be flown through', (zone, scene) => {
    for (const seed of [1, 7, 42, 99]) {
      const c = cutChunk({ zone, scene, index: 2, rng: mulberry32(seed), geo })
      expect(geo.n).toBeGreaterThan(3000); expect(geo.n).toBeLessThan(48000)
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
  test('stars never sit inside anything solid', () => { for (let seed = 0; seed < 12; seed++) for (const zone of PLACE_ORDER) { const r = createRun({ seed, zone }); for (const p of r.stars) expect(p.y).toBeGreaterThan(groundAt(zone, p.x, p.z) + 1) } })
})

const play = (o, limit = 240) => {
  const run = createRun(o), seen = []
  run.launch(0.8)
  for (let t = 0; t < limit && run.s.alive && !run.ended; t += 0.1) { run.tend(1); const input = pilot(run); for (let i = 0; i < 6; i++) run.step(input, 1 / 60); seen.push(...run.events.splice(0)); if (!Number.isFinite(run.s.x + run.s.y + run.s.v)) throw new Error('lost the plane') }
  return { run, seen }
}
describe('whole flights', () => {
  test('a middling pilot crosses into new places, and forks lead where they say', () => {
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
  test('wingmates and a magnet gather more stars', () => { let plain = 0, helped = 0; for (let seed = 1; seed < 9; seed++) { plain += play({ seed, diff: 'easy' }, 25).run.s.stars; helped += play({ seed, diff: 'easy', fx: { wingmates: 2, magnetBonus: 1.6 } }, 25).run.s.stars } expect(helped).toBeGreaterThan(plain) })
})
