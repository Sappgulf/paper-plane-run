import { describe, expect, test } from 'vitest'
import { TUNES, notesAt } from '../src/music.js'

describe('the paper band', () => {
  test('every note of every place is in tune and in a comfortable range', () => {
    for (const tune of Object.values(TUNES)) for (const o of [{}, { heat: 1, height: 2 }, { heat: 0.6, chase: true }]) for (let step = 0; step < 256; step++) for (const n of notesAt(tune, step, o)) {
      if (n.kind === 'drum' || n.kind === 'shaker') continue
      expect(tune.scale).toContain((((n.note - tune.root) % 12) + 12) % 12)
      expect(n.note).toBeGreaterThan(35); expect(n.note).toBeLessThan(101); expect(n.vol).toBeLessThanOrEqual(0.5)
    }
  })
  test('a chase brings the drum in, and calm flying leaves room', () => {
    const count = (o) => Array.from({ length: 64 }, (_, i) => notesAt(TUNES.city, i, o)).flat()
    expect(count({}).some((n) => n.kind === 'drum')).toBe(false); expect(count({ chase: true }).some((n) => n.kind === 'drum')).toBe(true); expect(count({ heat: 1 }).length).toBeGreaterThan(count({}).length)
  })
})
