import { describe, expect, test } from 'vitest'
import { PALETTES } from '../src/sky/palettes.js'
import { PLACE_ORDER } from '../src/sky/course.js'
import { AIR, OWN_TIME, TIMES, paint, skyFor, skyWords, turnOfLight } from '../src/sky/weather.js'

const light = (h) => 0.3 * ((h >> 16) & 255) + 0.55 * ((h >> 8) & 255) + 0.15 * (h & 255)
describe('light and weather', () => {
  test('the same seed always has the same sky, and the first place opens in its own light', () => {
    for (const zone of PLACE_ORDER) for (let seed = 1; seed < 30; seed++) {
      const a = skyFor({ seed, leg: 0, zone })
      expect(skyFor({ seed, leg: 0, zone })).toEqual(a)
      expect(a.from).toBe(OWN_TIME[zone]); expect(TIMES).toContain(a.to); expect(AIR[a.weather]).toBeTruthy(); expect(skyWords(a)).toBeTruthy()
    }
  })
  test('time runs on from leg to leg, and a long flight sees every light', () => {
    const seen = new Set()
    let was = null
    for (let leg = 0; leg < 6; leg++) { const s = skyFor({ seed: 5, leg, zone: PLACE_ORDER[leg], first: 'city' }); if (was) expect(s.from).toBe(was); was = s.to; seen.add(s.from) }
    expect(seen.size).toBe(4)
  })
  test('every place can have night and more than one kind of weather', () => {
    for (const zone of PLACE_ORDER) { const w = new Set(); for (let seed = 0; seed < 80; seed++) w.add(skyFor({ seed, leg: 1, zone }).weather); expect(w.size).toBeGreaterThan(2) }
  })
  test('practice skies stay plain', () => { expect(skyFor({ seed: 1, leg: 0, zone: 'city', kind: 'tutorial' })).toEqual({ from: 'day', to: 'day', weather: 'clear' }) })
  test('the light only ever turns forward', () => { let p = 0; for (let t = 0; t <= 1; t += 0.05) { const k = turnOfLight(t); expect(k).toBeGreaterThanOrEqual(p); p = k } expect(turnOfLight(0)).toBe(0); expect(turnOfLight(1)).toBe(1) })
  test('nights are dark, days are bright, and every mix is a full palette', () => {
    for (const zone of PLACE_ORDER) for (const time of TIMES) for (const weather of Object.keys(AIR)) {
      const p = paint(PALETTES, zone, time, weather)
      expect(Object.keys(p).sort()).toEqual(Object.keys(PALETTES[zone]).sort())
      for (const v of JSON.stringify(p).match(/-?\d+(\.\d+)?/g)) expect(Number.isFinite(Number(v))).toBe(true)
      if (weather === 'clear' && time !== OWN_TIME[zone]) time === 'night' ? expect(light(p.skyTop)).toBeLessThan(70) : time === 'day' && expect(light(p.skyMid)).toBeGreaterThan(150)
    }
  })
})

test('changing motion or power settings mid-storm immediately adjusts particle density', async () => {
  const { Scene, Vector3 } = await import('three')
  const { createDownpour } = await import('../src/sky/downpour.js')
  const stage = { scene: new Scene(), quality: 'phone', kit: { U: { uCam: { value: new Vector3() }, uTime: { value: 0 } } } }
  const weather = createDownpour(stage)
  const count = () => {
    weather.update('storm', 'rain', 25, 0.1)
    return weather.mesh.geometry.instanceCount
  }
  const full = count()
  stage.reduced = true
  const reduced = count()
  expect(reduced).toBeLessThan(full)
  stage.lean = true
  expect(count()).toBeLessThan(reduced)
  stage.lean = stage.reduced = false
  expect(count()).toBe(full)
})
