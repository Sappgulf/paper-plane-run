import { describe, expect, test } from 'vitest'
import { SKINS } from '../src/skins.js'
import { FOLDS } from '../src/sky/folds.js'
import { planeModel } from '../src/sky/models.js'

const FAMILIES = ['classic', 'dart', 'glider', 'stunt']

describe('folded planes', () => {
  test('there are four folds and every skin uses one of them', () => {
    expect(Object.keys(FOLDS)).toEqual(FAMILIES)
    for (const skin of SKINS) expect(FAMILIES, skin.id).toContain(skin.silhouette)
  })

  test.each(FAMILIES)('%s is a clean, symmetrical sheet with real wings', (id) => {
    const { pos } = planeModel(id, 0xfff6ec, 0xf0956a)
    let left = 0
    let right = 0
    for (let i = 0; i < pos.length; i++) {
      expect(Number.isFinite(pos[i])).toBe(true)
      if (i % 3 === 0) { left = Math.min(left, pos[i]); right = Math.max(right, pos[i]) }
    }
    expect(right).toBeCloseTo(-left, 2)
    expect(right - left).toBeGreaterThan(2)
  })

  test('each fold is its own shape', () => {
    expect(new Set(FAMILIES.map((id) => JSON.stringify([...planeModel(id, 1, 2).pos]))).size).toBe(4)
  })
})
