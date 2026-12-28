import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { UPGRADES } from '../src/upgrades.js'

/**
 * Scope guard: stars-only economy. New endless variants must reuse the
 * existing star wallet. Boss roster and Journey chapters may expand when
 * product-approved. Weekly Fold is an approved seeded endless variant.
 */
describe('product scope guard', () => {
  test('keeps the approved upgrade catalog exact ', () => {
    // Gust Guard and Thermal Sense are the approved late-tree expansion.
    // Gust Reader and Gate Bounty are the next approved round.
    // Fog Lens and Skim Purse follow them. Fan Mail and Patient Fold fill the
    // Style tree out to four. The Ink Blast weapons tree is the approved
    // combat expansion.
    expect(UPGRADES.map(({ id }) => id)).toEqual([
      'handling', 'lift', 'glide', 'magnet', 'shield', 'luck', 'wingspan',
      'trail', 'turbo', 'guardian', 'weapon', 'salvo', 'pierce', 'flare',
      'fever', 'streak', 'wealth', 'gust', 'thermal', 'reader', 'bounty',
      'lens', 'purse', 'mail', 'patient',
      // The Moves tree: five upgrades that change how the plane flies.
      'roll', 'loop', 'spring', 'breeze', 'wingman',
    ])
  })

  test('does not introduce a second wallet currency or new mode entry points in the shell', () => {
    const shell = readFileSync('src/main.js', 'utf8')
    const markup = readFileSync('index.html', 'utf8')
    expect(shell).not.toMatch(/gems?Wallet|secondCurrency|premiumCurrency/)
    expect(markup).not.toMatch(/id="mode-boss-rush"|id="mode-battle"|New Mode/)
  })
})
