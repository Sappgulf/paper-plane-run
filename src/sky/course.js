/**
 * The route: which place comes next, which scenes it is dealt, and what is
 * laid along it. Everything comes from the seed, so a shared route is the same
 * route for everyone.
 */
import { hashString, mulberry32 } from '../rng.js'
import { CHUNK, LANDMARKS, OPENERS, ROOM, SCENES, groundAt } from './places.js'
import { probe } from './flight.js'
import { AIR } from './weather.js'
import { PLACE_NAMES, PLACE_ORDER, ROUTE_VERSION } from './names.js'

export { PLACE_NAMES, PLACE_ORDER, ROUTE_VERSION }

export const LEG_CHUNKS = 10
export const LEG = LEG_CHUNKS * CHUNK

const rngFor = (seed, ...parts) => mulberry32(hashString(`${seed}|${parts.join('|')}`))

/** The two ways on from a place: the next in the atlas, and one from further off. */
export function waysOn(seed, leg, zone) {
  const i = PLACE_ORDER.indexOf(zone), r = rngFor(seed, 'fork', leg, zone)
  const next = PLACE_ORDER[(i + 1) % PLACE_ORDER.length]
  const far = PLACE_ORDER[(i + 2 + Math.floor(r() * (PLACE_ORDER.length - 3))) % PLACE_ORDER.length]
  return r() < 0.5 ? [next, far] : [far, next]
}

/** Scene names for one leg. The last chunk is the crossroads (null). */
export function dealLeg(seed, leg, zone, chunks = LEG_CHUNKS, fork = true, chase = false, { medalCourse = false } = {}) {
  const r = rngFor(seed, 'leg', leg, zone)
  const all = Object.keys(SCENES[zone]), mark = LANDMARKS[zone]
  const body = chunks - (fork ? 1 : 0), out = [OPENERS[zone]]
  // a place builds up: a scene or two, the landmark, then the open air where the big moment happens
  const markAt = chase ? 2 : Math.min(body - 1, 2 + Math.floor(r() * 3))
  let bag = []
  while (out.length < body) {
    if (out.length === markAt) { out.push(mark); continue }
    if (chase && out.length > markAt && out.length < 7) { out.push(ROOM[zone]); continue }
    if (!bag.length) {
      bag = all.filter((s) => s !== mark)
      if (medalCourse) {
        // A race seed must deal the same scenery in WebKit and Chromium.
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1))
          const scene = bag[i]
          bag[i] = bag[j]
          bag[j] = scene
        }
      } else bag.sort(() => r() - 0.5)
    }
    const pick = bag.findIndex((s) => s !== out[out.length - 1])
    out.push(bag.splice(Math.max(0, pick), 1)[0])
  }
  if (fork) out.push(null)
  return out
}

const HAZARDS = {
  city: ['flock', 'flock', 'kite', 'balloon', 'plane'], harbor: ['flock', 'flock', 'balloon', 'plane', 'kite'],
  storm: ['scissors', 'scissors', 'plane', 'flock'], sunset: ['balloon', 'flock', 'plane', 'kite'],
  aurora: ['flock', 'hawk', 'plane', 'kite'], midnight: ['flock', 'scissors', 'hawk', 'plane'], dawn: ['flock', 'balloon', 'hawk', 'plane'],
  reef: ['flock', 'flock', 'balloon', 'balloon'], desk: ['scissors', 'plane', 'plane', 'flock', 'kite'],
}
const RIVAL_BIAS = { bird: 'flock', scissors: 'scissors', building: 'plane' }

/** Is this point clear of everything solid? */
export const clearAt = (hits, x, y, z, r) => { for (const h of hits) { if (Math.abs(h.z - z) > 24 || y > h.y1 + r || y < h.y0 - r) continue; if (probe(h, x, y, z)[0] < r) return false } return true }

/**
 * Lay stars, gifts, rising air and trouble along a chunk.
 * `flow` carries the line from the chunk before, so trails join up.
 */
export function dressChunk({ chunk, index, seed, zone, metres, danger = 1, luck = 1, power = 1, wealth = 0, gustiness = 1, bias = {}, flow, calm = false, starMul = 1, trail = null, weather = 'clear' }) {
  // Each kind of thing has its own dice, so a better plane never changes a friend's route.
  const r = rngFor(seed, 'dress', index, zone), rs = rngFor(seed, 'stars', index, zone), rp = rngFor(seed, 'gifts', index, zone), rf = rngFor(seed, 'foes', index, zone), z0 = chunk.z0
  const out = { stars: [], gifts: [], drafts: [], gusts: [], foes: [] }
  const span = (q) => (a, b) => a + (b - a) * q(), between = span(r), air = AIR[weather] ?? AIR.clear
  const g = (x, z) => groundAt(zone, x, z)
  const far = Math.min(1, metres / 3600)

  // rising air first: the line is drawn through it
  const gap = 250 + far * 70
  if (!flow.nextDraft) flow.nextDraft = 215
  while (flow.nextDraft < -z0 + CHUNK) {
    let x = Math.max(-26, Math.min(26, flow.x + between(-17, 17))), z = -flow.nextDraft
    for (let i = 0; i < 8 && !clearAt(chunk.hits, x, 16, z, 5); i++) { x = between(-24, 24); z -= 2 }
    out.drafts.push({ x, z, r: 9, top: 41, y: g(x, z), seed: r() * 100 })
    flow.nextDraft += gap * between(0.86, 1.14)
  }

  // the good line: through the best opening, over the updraft
  const marks = []
  for (const q of chunk.gates) if (q.pay > 0) marks.push({ z: q.z, x: q.x, y: q.y, w: q.pay + r() })
  marks.sort((a, b) => b.w - a.w)
  const line = marks.slice(0, 1)
  for (const d of out.drafts) line.push({ x: d.x, y: 24, z: d.z, draft: true })
  if (!line.length) line.push({ x: Math.max(-28, Math.min(28, flow.x + between(-22, 22))), y: between(7, 30), z: z0 - between(34, 56) })
  line.sort((a, b) => b.z - a.z)
  const end = { x: line[line.length - 1].x * 0.7 + between(-8, 8), y: between(12, 27), z: z0 - CHUNK }
  const pts = [{ x: flow.x, y: flow.y, z: z0 }, ...line, end]
  const line_ = (z) => { let i = 0; while (i < pts.length - 2 && z < pts[i + 1].z) i++; const a = pts[i], b = pts[i + 1], t = Math.max(0, Math.min(1, (a.z - z) / Math.max(0.01, a.z - b.z))), k = t * t * (3 - 2 * t); return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k] }
  const at = (z) => trail?.(z) ?? line_(z)
  flow.x = end.x; flow.y = end.y
  const sb = span(rs)
  const groups = Math.max(1, Math.round((1.5 + rs() * 0.8) * Math.min(2, 0.55 + 0.45 * luck * starMul)))
  for (let i = 0; i < groups; i++) {
    const n = 4 + Math.floor(rs() * 3 + wealth * 1.2), start = z0 - 6 - (i + rs() * 0.5) * (68 / groups), wavy = rs() < 0.35 ? sb(1.5, 3.5) : 0
    for (let j = 0; j < n; j++) {
      const z = start - j * 4.4
      let [x, y] = at(z); x += Math.sin(j * 1.1) * wavy; y = Math.max(y, g(x, z) + 2.6)
      if (z < z0 - CHUNK + 1 || !clearAt(chunk.hits, x, y, z, 1.5)) continue
      out.stars.push({ x, y, z, gold: false })
    }
  }
  // one gold star somewhere brave
  if (rs() < 0.3 * luck * air.gold) {
    const q = marks[marks.length > 1 && rs() < 0.6 ? marks.length - 1 : 0], z = z0 - sb(16, 70)
    const x = q ? q.x : sb(-33, 33), y = q ? Math.max(g(q.x, q.z) + 2.6, q.y - 2) : g(x, z) + 3
    const zz = q ? q.z : z
    if (clearAt(chunk.hits, x, y, zz, 1.2)) out.stars.push({ x, y, z: zz, gold: true })
  }

  // gifts
  const gb = span(rp)
  flow.giftIn = (flow.giftIn ?? 3) - power
  if (flow.giftIn <= 0 && !calm) {
    flow.giftIn = 3.4 + rp() * 1.6
    const z = z0 - gb(20, 66), [lx, ly] = at(z), kinds = ['shield', 'boost', 'magnet', 'tape', 'tape']
    const kind = kinds[Math.floor(rp() * kinds.length)]
    const x = Math.max(-34, Math.min(34, lx + (rp() < 0.5 ? -1 : 1) * gb(4, 11))), y = Math.max(ly, g(x, z) + 3)
    if (clearAt(chunk.hits, x, y, z, 2)) out.gifts.push({ kind, x, y, z })
  }

  // trouble
  const fb = span(rf)
  if (!calm && metres > 130) {
    const list = [...HAZARDS[zone]]
    for (const [k, v] of Object.entries(bias)) if (v > 1.2 && RIVAL_BIAS[k]) list.push(RIVAL_BIAS[k], RIVAL_BIAS[k], RIVAL_BIAS[k])
    const want = danger * (0.55 + far * 1.35), n = Math.floor(want) + (rf() < want % 1 ? 1 : 0)
    for (let i = 0; i < n; i++) {
      const kind = list[Math.floor(rf() * list.length)], z = z0 - 8 - ((i + rf()) / n) * 66, [lx, ly] = at(z)
      const f = { kind, z, x: 0, y: 0, dir: rf() < 0.5 ? -1 : 1, seed: rf() * 100, id: `${index}-${i}` }
      if (kind === 'flock') { f.n = 3 + Math.floor(rf() * 3 + far * 2); f.y = Math.max(g(0, z) + 5, ly + fb(-3, 5)); f.x = lx }
      if (kind === 'balloon') { f.x = Math.max(-34, Math.min(34, lx + fb(-12, 12))); f.y = fb(9, 30) }
      if (kind === 'kite') { f.x = lx + f.dir * fb(5, 14); f.y = Math.max(12, ly + fb(0, 8)) }
      if (kind === 'plane') { f.x = lx + fb(-7, 7); f.y = Math.max(g(f.x, z) + 7, ly + fb(-2, 4)) }
      if (kind === 'hawk') { f.x = lx; f.y = 40 }
      if (kind === 'scissors') { f.x = lx + fb(-8, 8); f.y = Math.max(g(f.x, z) + 6, ly) }
      if (kind !== 'flock' && kind !== 'hawk' && !clearAt(chunk.hits, f.x, f.y, z, kind === 'kite' || kind === 'plane' ? 2 : 3)) continue
      out.foes.push(f)
    }
    if (gustiness > 0 && rf() < 0.17 * gustiness * air.gust * (0.6 + far)) out.gusts.push({ z: z0 - fb(4, 20), len: 54, dir: rf() < 0.5 ? -1 : 1, push: 15 + far * 9 })
  }
  if (weather === 'thunder' && !calm && metres > 200 && rf() < 0.34 + far * 0.3) {
    const z = z0 - fb(12, 70), [lx] = at(z)
    out.foes.push({ kind: 'bolt', x: Math.max(-32, Math.min(32, lx + fb(-9, 9))), y: 20, z, dir: 1, seed: rf() * 100, id: `${index}-bolt` })
  }
  return out
}
