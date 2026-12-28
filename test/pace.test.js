import { describe, expect, test } from 'vitest'
import { QUALITY, sharpness } from '../src/sky/stage.js'
import { PACE, createPace, heatCeiling } from '../src/game/pace.js'

const run = (pace, ms, windows = 1) => { for (let i = 0; i < PACE.frames * windows; i++) pace.frame(typeof ms === 'function' ? ms(pace.scale) : ms) }

describe('frame pacing', () => {
  test('a smooth flight keeps the full picture', () => { const p = createPace(); run(p, 16.7, 10); expect(p.scale).toBe(1) })
  test('a slow graphics chip gets fewer pixels until it keeps up', () => {
    const p = createPace(); run(p, (s) => 34 * s * s, 8)
    expect(p.scale).toBeLessThan(0.85); expect(p.scale).toBeGreaterThanOrEqual(PACE.min)
  })
  test('a screen held to 30 frames a second gets its sharpness back', () => { const p = createPace(); run(p, 33.4, 12); expect(p.scale).toBe(1) })
  test('a device drawing five frames a second is helped within a few seconds', () => { const p = createPace(); let t = 0; while (p.scale === 1 && t < 9000) { p.frame(210); t += 210 } expect(t).toBeLessThan(3000) })
  test('help that works on a very slow device is kept', () => { const p = createPace(); for (let i = 0; i < 400; i++) p.frame(240 * p.scale * p.scale); expect(p.scale).toBe(PACE.min) })
  test('a busy minute is forgotten by the next flight', () => { const p = createPace(); run(p, 25, 12); expect(p.scale).toBe(1); p.fresh(); run(p, 25); expect(p.scale).toBeLessThan(1) })
  test('low-power mode never trims at all', () => { const p = createPace(); p.halfRate(true); for (let i = 0; i < 900; i++) expect(p.frame(33.4)).toBe(false) })
  test('a stall while the app was away does not count', () => { const p = createPace(); for (let i = 0; i < 900; i++) p.frame(4000); expect(p.scale).toBe(1) })
  test('a screen that drops one frame in seven is helped, and a lone hiccup is not', () => {
    const p = createPace(); let i = 0; run(p, () => (i++ % 7 ? 16.7 : 33.4)); expect(p.scale).toBeLessThan(1)
    const q = createPace(); i = 0; run(q, () => (i++ % 90 === 40 ? 150 : 16.7), 6); expect(q.scale).toBe(1)
  })
  test('a big screen starts inside its budget and a phone keeps every dot', () => {
    expect(sharpness(393, 852, 3, 2, QUALITY.phone.pixels)).toBe(2)
    const pad = sharpness(1024, 1366, 2, 2, QUALITY.phone.pixels)
    expect(pad).toBeGreaterThan(1.4); expect(1024 * 1366 * pad * pad).toBeLessThanOrEqual(QUALITY.phone.pixels * 1.001)
    expect(sharpness(5120, 2880, 1, 2, QUALITY.high.pixels)).toBe(1)
  })
  test('a hot phone draws less', () => {
    expect(heatCeiling()).toBe(1); expect(heatCeiling({ thermalState: 'fair' })).toBe(1)
    expect(heatCeiling({ thermalState: 'critical' })).toBeLessThan(heatCeiling({ thermalState: 'serious' }))
    expect(heatCeiling({ memoryPressure: true })).toBeLessThan(1); expect(heatCeiling({ thermalState: 'odd' })).toBe(1)
  })
})
