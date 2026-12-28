import { describe, expect, test } from 'vitest'
import { PLACE_ORDER, LEG } from '../src/sky/course.js'
import { CHASE, CHASE_FROM, CHASE_SPAN, PAWS, PEARLS, chaseFor, chaseLine } from '../src/sky/chase.js'
import { EDGE_X, TOP_Y } from '../src/sky/flight.js'
import { createRun } from '../src/sky/run.js'
import { groundAt } from '../src/sky/places.js'

/** Fly a run on rails: `where` says which point of the sky to be at. */
function ride(kind, where) {
  let seed = 1, zone = null
  for (; !zone; seed++) zone = PLACE_ORDER.find((z) => chaseFor(seed, 0, z) === kind)
  seed--
  const run = createRun({ seed, zone, diff: 'normal' }), s = run.s, seen = []
  run.launch(1)
  for (let i = 0; i < 60 * 60 && s.dist < LEG - 60; i++) {
    run.tend(2); run.hits = []; run.chunks.forEach((c) => { c.hits = [] }); s.folds = 9; s.safe = 1
    run.step({ x: 0, y: 0 }, 1 / 60); s.v = 30
    const c = run.legs[0].chase, p = where(c, s.dist - c.from) ?? [0, 24]; s.x = p[0]; s.y = p[1]; s.vx = s.vy = 0
    seen.push(...run.events.splice(0))
  }
  return { run, seen, out: seen.find((e) => e.t === 'chaseOut') }
}

describe('the big moments', () => {
  test('the first place always has one, and it fits before the crossroads', () => {
    for (const zone of PLACE_ORDER) for (let seed = 0; seed < 40; seed++) expect(CHASE[chaseFor(seed, 0, zone)]).toBeTruthy()
    expect(CHASE_FROM + CHASE_SPAN).toBeLessThan(LEG - 100)
  })
  test('their lines stay inside the sky and over the ground', () => {
    for (const kind of ['dragon', 'cranes']) for (let seed = 0; seed < 25; seed++) { const line = chaseLine(seed, 0, kind); for (let u = 0; u < CHASE_SPAN; u += 5) { const [x, y] = line(u); expect(Math.abs(x)).toBeLessThan(EDGE_X - 6); expect(y).toBeLessThan(TOP_Y - 8); for (const zone of PLACE_ORDER) expect(y - groundAt(zone, x, -u)).toBeGreaterThan(5) } }
  })
  test('keep to the dragon’s tail wind and you catch it; ignore it and it goes', () => {
    const win = ride('dragon', (c, u) => (u > 60 ? c.line(u) : null)); expect(win.out).toMatchObject({ ok: true }); expect(win.run.s.stats.chases).toBe(1); expect(win.seen.some((e) => e.t === 'fever')).toBe(true)
    expect(ride('dragon', () => [0, 6]).out).toMatchObject({ ok: false })
  })
  test('three of the whale’s four rings win its shield', () => {
    const near = (c, u) => { const r = c.rings.find((q) => q.u > u - 0.6); return r ? [r.x, r.y] : null }
    const win = ride('whale', near); expect(win.seen.filter((e) => e.t === 'spray' && e.ok)).toHaveLength(4); expect(win.out).toMatchObject({ ok: true })
    const two = ride('whale', (c, u) => (u < 200 ? near(c, u) : [-30, 40])); expect(two.out).toMatchObject({ ok: false })
  })
  test('the cranes keep a place for whoever stays in it', () => {
    expect(ride('cranes', (c, u) => c.line(Math.max(0, u))).out).toMatchObject({ ok: true })
    expect(ride('cranes', () => [30, 8]).out).toMatchObject({ ok: false })
  })
  test('a better plane never changes the route a friend was given', () => {
    const lay = (fx) => { const run = createRun({ seed: 77, zone: 'storm', fx, ahead: 7 }); return run.chunks.flatMap((c) => [...c.foes.map((f) => [f.kind, f.x, f.z]), ...c.gates.map((g) => [g.x, g.z]), ...c.drafts.map((d) => [d.x, d.z])]) }
    expect(lay({ starChanceMul: 1.8, powerChanceMul: 2, doubleStarBonus: 0.5 })).toEqual(lay({}))
  })
  test('lightning warns first and only then strikes', () => {
    const run = createRun({ seed: 3, zone: 'storm' }), s = run.s
    run.launch(1); run.legs[0].chase = null
    run.chunks.forEach((c) => { c.foes = []; c.hits = [] }); run.hits = []
    const f = { kind: 'bolt', x: 0, y: 20, z: -120, seed: 1, parts: [{ x: 0, y: 20, z: -120, alive: true, near: 99, ph: 0 }], t: 0, pz: -120, done: false }
    run.foes = [f]; const order = []
    for (let i = 0; i < 400 && s.dist < 150; i++) { s.x = 0; s.y = 25; s.vy = 0; run.step({ x: 0, y: 0 }, 1 / 60); s.v = 28; for (const e of run.events.splice(0)) if (['warn', 'bolt', 'hurt'].includes(e.t)) order.push([e.t, s.dist]) }
    expect(order.map((o) => o[0])).toEqual(['warn', 'bolt', 'hurt']); expect(order[1][1] - order[0][1]).toBeGreaterThan(20)
  })
})

describe('the octopus and the cat', () => {
  test('go where the pearls are going and it bows; stay away and it leaves', () => {
    const win = ride('octopus', (c) => (c.pearls[0] ? c.pearls[0].to : null))
    expect(win.seen.filter((e) => e.t === 'catch' && e.ok)).toHaveLength(PEARLS.need); expect(win.out).toMatchObject({ ok: true }); expect(win.run.s.magnet).toBeGreaterThan(0)
    expect(ride('octopus', () => [-32, 42]).out).toMatchObject({ ok: false })
  })
  test('every pearl is thrown somewhere a plane can reach', () => {
    const { seen } = ride('octopus', () => [0, 24]), thrown = seen.filter((e) => e.t === 'catch')
    expect(thrown.length).toBeGreaterThan(4)
    for (const { p } of thrown) { expect(Math.abs(p.to[0])).toBeLessThan(EDGE_X - 8); expect(p.to[1]).toBeGreaterThan(8); expect(Math.hypot(p.to[0], p.to[1] - 24)).toBeLessThan(11) }
  })
  test('the cat warns, commits, and only then can you slip it; it never costs a fold', () => {
    const slip = (c) => (c.paw ? [c.paw.x, c.paw.locked ? c.paw.y + (c.paw.y > 26 ? -7 : 7) : 22] : null)
    const win = ride('cat', slip); expect(win.out).toMatchObject({ ok: true }); expect(win.seen.filter((e) => e.t === 'dodge' && e.ok)).toHaveLength(PAWS.need)
    const order = win.seen.filter((e) => ['paw', 'swat', 'dodge'].includes(e.t)).map((e) => e.t); expect(order.slice(0, 3)).toEqual(['paw', 'swat', 'dodge'])
    const still = ride('cat', () => [0, 22]); expect(still.out).toMatchObject({ ok: false }); expect(still.seen.some((e) => e.t === 'hurt')).toBe(false)
  })
})
