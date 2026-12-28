/**
 * Medal courses: one short ring race in each place, the same for everyone.
 * Nothing here draws. The rings come from the place's own scenery, so a course
 * threads its arches and squares, and every pilot flies the same plain plane.
 */
import { hashString, mulberry32 } from '../rng.js'
import { clearAt } from './course.js'
import { COURSES } from './medals.js'

export const RACE_LENGTH = 880
export const RING = 4.8
/** How long the air carries you after a ring. */
export const TAILWIND = 0.55
/** Rings on every course. */
export const RINGS = 21
export const raceSeed = (zone) => hashString(`race|${zone}|${COURSES[zone].seed}`)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lineClear = (hits, a, b) => { for (let i = 1; i <= 10; i++) { const t = i / 10; if (!clearAt(hits, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, 2)) return false } return true }

/** Two rings to a chunk, each one within reach of the last. `hits` is everything solid so far. */
export function layRings({ chunk, index, seed, hits, ground, last }) {
  const r = mulberry32(hashString(`${seed}|rings|${index}`)), out = []
  const arches = chunk.gates.filter((g) => g.pay > 0 && Math.abs(g.x) < 26).map((g) => ({ x: g.x, y: g.y, z: g.z, r: Math.min(RING, g.hw - 0.6, g.hh - 0.4), arch: g.name })).filter((g) => g.r >= 3.2)
    .sort((a, b) => Math.abs(a.x - (last?.x ?? 0)) - Math.abs(b.x - (last?.x ?? 0)))
  let from = last ?? { x: 0, y: 22, z: -12 }
  for (const into of index ? [20, 60] : [60]) {
    const slot = chunk.z0 - into
    if (-slot > RACE_LENGTH - 14) break
    let best = null
    const fits = (q) => q.y - ground(q.x, q.z) > q.r + 1.2 && clearAt(hits, q.x, q.y, q.z, q.r + (q.arch ? 0.2 : 0.6)) && lineClear(hits, from, q)
    // an arch on the way is the best ring of all, so the ring before it leads there
    const lead = arches.find((q) => q.z < slot + 21 && Math.abs(q.z - from.z) > 24)
    if (lead && slot - lead.z < 21 && Math.abs(lead.x - from.x) < 14 && lead.y - from.y < 5 && from.y - lead.y < 12 && fits(lead)) best = lead
    for (let i = 0; i < 40 && !best; i++) {
      const wide = 5 + r() * 9, side = Math.abs(from.x) > 15 ? -Math.sign(from.x) : r() < 0.5 ? -1 : 1
      const q = { x: clamp(from.x + side * wide, -26, 26), y: clamp(from.y + (r() * 13 - 8), 9, 27 + i * 0.2), z: slot, r: RING }
      if (lead && i < 24 && (Math.abs(q.x - lead.x) > 12 || q.y > lead.y + 9 || q.z - lead.z < 24)) continue
      if (fits(q)) best = q
    }
    best ??= { x: from.x * 0.7, y: 34, z: slot, r: RING }
    from = best
    out.push(best)
  }
  return out
}
