import { expect, test } from 'vitest'
import { rollDirection } from '../src/game/input-boundary.js'

test.each([0.25, 0.75, 1])('rolls follow either stick direction at %f deflection', (x) => {
  expect(rollDirection(-x)).toBe(-1)
  expect(rollDirection(x)).toBe(1)
})

test('small stick drift leaves the roll direction to the bank', () => {
  for (const x of [-0.24, 0, 0.24]) expect(rollDirection(x)).toBe(0)
})
