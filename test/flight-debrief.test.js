import { describe, expect, test } from 'vitest'
import { buildFlightDebrief, isCleanFlightEnd } from '../src/game/flight-debrief.js'

describe('flight debrief', () => {
  test('distinguishes a held tuck from an ordinary loss of height', () => {
    expect(buildFlightDebrief({ reason: 'Nosed into the paper ground', tucking: true }).advice).toContain('Release Tuck')
    expect(buildFlightDebrief({ reason: 'Came down in the water', tucking: false }).advice).toContain('Green streamers mark rising air')
    expect(buildFlightDebrief({ reason: 'Nosed into the paper ground', tucking: false }).advice).toContain('Green streamers mark rising air')
  })
  test('clean endings celebrate the actual mode', () => {
    expect(buildFlightDebrief({ reason: 'Tutorial complete!' }).title).toBe('Practice complete')
    expect(buildFlightDebrief({ reason: 'Journey route complete!' }).advice).toContain('route is stamped')
    expect(buildFlightDebrief({ reason: 'Tangled with paper birds' }).title).toBe('Find your next line')
  })
  test('shows at most three recorded achievements, in useful order', () => {
    expect(buildFlightDebrief({ stats: { threads: 1, flares: 3, updrafts: 2, fevers: 1, powers: 5 } }).highlights)
      .toEqual([
        { id: 'threads', label: 'Arch flown', value: 1 },
        { id: 'flares', label: 'Clean flares', value: 3 },
        { id: 'updrafts', label: 'Updrafts ridden', value: 2 },
      ])
  })
  test('a single count reads in the singular', () => {
    expect(buildFlightDebrief({ stats: { threads: 1, flares: 1, powers: 1 } }).highlights.map(({ label }) => label))
      .toEqual(['Arch flown', 'Clean flare', 'Gift caught'])
  })
  test('omits absent, zero and malformed counters instead of inventing achievements', () => {
    expect(buildFlightDebrief({ stats: { flares: NaN, fevers: Infinity, threads: -1, powers: 0 } }).highlights).toEqual([])
    expect(buildFlightDebrief({ stats: null }).highlights).toEqual([])
  })
})


test('custom course completion is a clean ending and gets route-specific advice', () => {
  expect(isCleanFlightEnd('Custom route complete!')).toBe(true)
  expect(isCleanFlightEnd('Nosed into the paper ground')).toBe(false)
  expect(buildFlightDebrief({reason:'Custom route complete!'})).toMatchObject({title:'A clean finish'})
})

test('advice speaks to what ended the flight', () => {
  const words = ['Singed by lightning', 'Caught by the hawk', 'Met a biplane head on', 'Snipped by the scissors', 'Flew into a flock', 'Tangled with a kite', 'Bumped a balloon basket'].map((reason) => buildFlightDebrief({ reason }).advice)
  expect(new Set(words).size).toBe(7)
  expect(words).not.toContain(buildFlightDebrief({ reason: 'Clipped a wall' }).advice)
})
