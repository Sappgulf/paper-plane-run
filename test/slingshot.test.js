import { describe, expect, it } from 'vitest'
import { SWEET, heldCharge, isSweet, pullFrom } from '../src/game/slingshot.js'
import { REST, cutLaunchpad, pulledTo } from '../src/sky/launchpad.js'
import { createRun } from '../src/sky/run.js'
import { PLACE_ORDER } from '../src/sky/names.js'

describe('the pull', () => {
  it('only counts backwards, and further is harder up to full', () => {
    expect(pullFrom(0, -80, 180).charge).toBe(0)
    expect(pullFrom(120, 0, 180).charge).toBe(0)
    let last = 0
    for (let d = 10; d <= 180; d += 10) { const c = pullFrom(0, d, 180).charge; expect(c).toBeGreaterThan(last); last = c }
    expect(last).toBe(1); expect(pullFrom(0, 400, 180).charge).toBe(1); expect(pullFrom(0, 400, 180).over).toBeGreaterThan(1)
  })
  it('turns with the hand, both ways alike', () => {
    expect(pullFrom(60, 120, 180).x).toBeCloseTo(-pullFrom(-60, 120, 180).x)
    expect(Math.abs(pullFrom(900, 120, 180).x)).toBe(1)
  })
  it('a held key reaches the sweet spot, passes it, and comes back to it', () => {
    let visits = 0, inside = false
    for (let t = 0; t < 4; t += 1 / 60) { const c = heldCharge(t), s = isSweet(c); expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); if (s && !inside) visits++; inside = s }
    expect(visits).toBeGreaterThanOrEqual(3); expect(SWEET[1]).toBeLessThan(1)
  })
})

describe('letting go', () => {
  const shoot = (power, aim, sweet) => { const run = createRun({ seed: 11, start: 'harbor' }); [run.s.x, run.s.y, run.s.z] = pulledTo(power, -aim); run.launch(power, aim, sweet); return run }
  const fly = (run, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) run.step({ x: 0, y: 0, tuck: false }, 1 / 60); return run }
  it('a harder pull flies faster, and a sweet one carries a tailwind', () => {
    expect(shoot(1, 0).s.v).toBeGreaterThan(shoot(0.4, 0).s.v * 1.2)
    expect(shoot(0.9, 0, true).s.boost).toBeGreaterThan(0.5); expect(shoot(0.9, 0, false).s.boost).toBe(0)
  })
  it('goes the way it was aimed and is under way within a second', () => {
    const left = fly(shoot(0.9, -0.8), 1), right = fly(shoot(0.9, 0.8), 1)
    expect(left.s.x).toBeLessThan(-3); expect(right.s.x).toBeGreaterThan(3)
    for (const q of [left, right]) { expect(q.s.z).toBeLessThan(-20); expect(q.s.alive).toBe(true); expect(q.s.folds).toBe(q.s.maxFolds) }
  })
  it('the dotted line tells the truth in still air', () => {
    const run = createRun({ seed: 11, start: 'harbor' }); [run.s.x, run.s.y, run.s.z] = pulledTo(0.9, 0.3)
    const before = JSON.stringify(run.s), path = run.foresee(0.9, -0.3, true, 1.2, 12)
    expect(JSON.stringify(run.s)).toBe(before); expect(path).toHaveLength(12)
    run.launch(0.9, -0.3, true); fly(run, 1.2); const [x, , z] = path.at(-1)
    expect(Math.abs(run.s.x - x)).toBeLessThan(2.5); expect(Math.abs(run.s.z - z)).toBeLessThan(4)
  })
})

it('every place has a stand of its own that leaves the way clear', () => {
  const seen = new Set()
  for (const zone of PLACE_ORDER) {
    const a = cutLaunchpad(zone, 0); seen.add(a.n)
    expect(a.n).toBeGreaterThan(300); expect(a.n).toBeLessThan(12000); expect(a.pos.every(Number.isFinite)).toBe(true)
    // nothing solid stands between the posts at the height the plane leaves
    for (let i = 0; i < a.n; i++) { const [x, y, z] = a.pos.subarray(i * 3, i * 3 + 3); if (Math.abs(x) < 1.4 && z < 3 && z > -6) expect(y).toBeLessThan(REST.y) }
  }
  expect(seen.size).toBe(PLACE_ORDER.length)
})
