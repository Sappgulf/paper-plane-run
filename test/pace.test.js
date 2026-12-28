import { describe, expect, test } from 'vitest'
import { PACE, createPace, heatCeiling } from '../src/game/pace.js'

const run = (pace, ms, windows = 1) => { for (let i = 0; i < PACE.frames * windows; i++) pace.frame(typeof ms === 'function' ? ms(pace.scale) : ms) }

describe('frame pacing', () => {
  test('a smooth flight keeps the full picture', () => { const p = createPace(); run(p, 16.7, 10); expect(p.scale).toBe(1) })
  test('a slow graphics chip gets fewer pixels until it keeps up', () => {
    const p = createPace(); run(p, (s) => 34 * s * s, 8)
    expect(p.scale).toBeLessThan(0.85); expect(p.scale).toBeGreaterThanOrEqual(PACE.min)
  })
  test('a screen held to 30 frames a second gets its sharpness back', () => { const p = createPace(); run(p, 33.4, 12); expect(p.scale).toBe(1) })
  test('low-power mode never trims at all', () => { const p = createPace(); p.halfRate(true); for (let i = 0; i < 900; i++) expect(p.frame(33.4)).toBe(false) })
  test('a stall while the app was away does not count', () => { const p = createPace(); for (let i = 0; i < 900; i++) p.frame(4000); expect(p.scale).toBe(1) })
  test('a hot phone draws less', () => {
    expect(heatCeiling()).toBe(1); expect(heatCeiling({ thermalState: 'fair' })).toBe(1)
    expect(heatCeiling({ thermalState: 'critical' })).toBeLessThan(heatCeiling({ thermalState: 'serious' }))
    expect(heatCeiling({ memoryPressure: true })).toBeLessThan(1); expect(heatCeiling({ thermalState: 'odd' })).toBe(1)
  })
})
