/**
 * The big moment of each place: something enormous made of paper joins the
 * flight. Pure like the rest of the rules: distances in, positions and events out.
 *
 *  dragon  rides ahead on the wind; stay in its tail wind to reel it in
 *  whale   leaps ahead and leaves rings of spray to fly through
 *  cranes  a whole flock with one empty place, kept for you
 */
import { mulberry32, hashString } from '../rng.js'

const CAST = { city: ['dragon'], harbor: ['whale'], storm: ['dragon'], sunset: ['cranes', 'dragon'], aurora: ['whale'], midnight: ['dragon', 'cranes'], dawn: ['cranes', 'whale'] }
export const CHASE = Object.freeze({
  dragon: { name: 'Paper dragon', line: 'Fly in its tail wind to catch it', won: 'You caught the dragon!', lost: 'The dragon slips away', stars: 20 },
  whale: { name: 'Paper whale', line: 'Fly through the rings it leaves', won: 'The whale salutes you!', lost: 'The whale dives away', stars: 15 },
  cranes: { name: 'A thousand cranes', line: 'Fill the empty place in the flock', won: 'You fly like one of them!', lost: 'The flock turns for home', stars: 12 },
})
/** Where in a place the moment starts and how long it lasts, in metres. */
export const CHASE_FROM = 238, CHASE_SPAN = 352
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }

/** Which moment a leg holds, if any. The first place always has one; after that, most do. */
export function chaseFor(seed, leg, zone) {
  const r = mulberry32(hashString(`${seed}|chase|${leg}|${zone}`)), list = CAST[zone]
  if (r() > 0.7 && leg > 0) return null
  return list[Math.floor(r() * list.length)]
}

/** The line it flies, as [x, y] at u metres past its start. */
export function chaseLine(seed, leg, kind) {
  const r = mulberry32(hashString(`${seed}|line|${leg}|${kind}`)), a = r() * TAU, b = r() * TAU, c = r() * TAU, d = r() * TAU
  const wide = kind === 'cranes' ? 11 : 16
  return (u) => [wide * Math.sin(u * 0.018 + a) + 4.2 * Math.sin(u * 0.045 + b), 23 + 5.5 * Math.sin(u * 0.023 + c) + 1.6 * Math.sin(u * 0.055 + d)]
}
/** The whale's four leaps: where each ring of spray is left hanging. */
export function whaleRings(seed, leg) {
  const r = mulberry32(hashString(`${seed}|rings|${leg}`)), out = []
  let x = r() * 16 - 8
  for (let i = 0; i < 4; i++) { out.push({ u: 92 + i * 74, x, y: 17 + r() * 8, r: 6.4, done: false, ok: false, up: false }); x = clamp(x + (r() < 0.5 ? -1 : 1) * (8 + r() * 8), -21, 21) }
  return out
}

const DRAGON = 24, STEP = 2.7
export function createChase({ kind, seed, leg, from }) {
  return { kind, leg, from, line: chaseLine(seed, leg, kind), rings: kind === 'whale' ? whaleRings(seed, leg) : [], stage: 'wait', t: 0, fill: 0, gap: 22, wake: false, segs: [], out: 0, ok: false, home: [0, 20] }
}

/** Is the plane where the wind is? The dragon and the flock carry whoever flies with them. */
export function stepChase(c, s, dt, ev) {
  const u = s.dist - c.from
  if (c.stage === 'done' || u < 0) return
  if (c.stage === 'wait') { c.stage = 'in'; c.home = [s.x, s.y]; ev.push({ t: 'chaseIn', kind: c.kind, c }) }
  c.t += dt
  if (c.kind === 'dragon') dragon(c, s, u, dt, ev)
  else if (c.kind === 'whale') whale(c, s, u, dt, ev)
  else cranes(c, s, u, dt, ev)
  s.wake = c.wake ? 0.2 : 0
}
function end(c, s, ok, ev) {
  if (c.stage === 'out') return
  c.stage = 'out'; c.out = 0; c.ok = ok; c.wake = false; s.wake = 0
  if (ok) {
    const pay = CHASE[c.kind].stars
    s.stars += pay; s.bonus += 40; s.stats.chases = (s.stats.chases ?? 0) + 1
    if (c.kind === 'dragon') { s.fever = Math.max(s.fever, 6 + s.fx.feverDurationBonus); s.fevers++; ev.push({ t: 'fever', quiet: true }) }
    if (c.kind === 'whale') { s.shield = Math.max(s.shield, 14 * s.fx.shieldDurationMul); s.usedShield = true }
    if (c.kind === 'cranes' && s.folds < s.maxFolds) { s.folds++; c.mended = true }
  }
  ev.push({ t: 'chaseOut', ok, kind: c.kind, c })
}

/** Leaves the line it entered on, high over the plane's head, and settles onto its own. */
function dragonAt(c, u) {
  const [x, y] = c.line(u), k = smooth(u / 72)
  let X = c.home[0] + (x - c.home[0]) * k, Y = Math.min(41, c.home[1] + 8.5) * (1 - k) + y * k
  if (c.stage === 'out') { const o = c.out * c.out; if (c.ok) { const a = c.out * 2.6 - u * 0.05; X += Math.cos(a) * Math.min(9, c.out * 7); Y += Math.sin(a) * Math.min(9, c.out * 7) + o * 1.4 } else Y += o * 5 }
  return [X, Y]
}
function dragon(c, s, u, dt, ev) {
  const long = DRAGON * STEP
  c.head = c.stage === 'in' ? -16 + (c.gap + long + 16) * smooth(c.t / 2.5) : c.gap + long
  if (c.stage === 'in' && c.t > 2.5) c.stage = 'on'
  if (c.stage === 'on') {
    const [x, y] = c.line(u), off = Math.hypot(s.x - x, s.y - y)
    const was = c.wake
    c.wake = off < (c.wake ? 8 : 6.6)
    if (c.wake && !was) ev.push({ t: 'wake', c })
    c.gap = clamp(c.gap + (c.wake ? -3.7 : 1.3) * dt, 0, 24)
    c.fill = clamp(1 - (c.gap - 1.5) / 20.5, 0, 1)
    if (c.wake) { s.x += (x - s.x) * 0.9 * dt; s.y += (y - s.y) * 0.9 * dt }
    if (c.gap <= 1.5) end(c, s, true, ev)
    else if (u > CHASE_SPAN) end(c, s, false, ev)
  } else if (c.stage === 'out') { c.out += dt; c.head += c.out * 26; if (c.out > 3.2) { c.stage = 'done'; c.segs = [] ; return } }
  c.segs.length = 0
  for (let i = 0; i < DRAGON; i++) {
    const d = c.head - i * STEP, at = u + d; if (at < -30) continue
    // the tail keeps to the line; the rest of it coils, so there is always a dragon to look at and not just the end of one
    const [x, y] = dragonAt(c, Math.max(0, at)), far = clamp((DRAGON - 1 - i) / 9, 0, 1), k = c.t * 2.3 - i * 0.5
    c.segs.push([x + Math.sin(k) * 5.5 * far + Math.sin(c.t * 4.6 - i * 0.55) * 0.4, Math.max(y + Math.cos(k * 0.86) * 3.4 * far + far * 1.5, 5), s.z - d])
  }
}

const LEAD = 46, LEAP = 37
/** Height along a leap: under the paper sea between rings, through the ring at the top of each. */
export function whaleAt(c, u) {
  const R = c.rings; let i = 0
  while (i < R.length - 1 && u > (R[i].u + R[i + 1].u) / 2) i++
  const a = R[i], n = clamp((u - a.u) / LEAP, -1, 1), b = n < 0 ? R[i - 1] ?? a : R[i + 1] ?? a
  return [a.x + (b.x - a.x) * 0.5 * Math.abs(n) * Math.abs(n), -8 + (a.y + 8) * Math.cos((n * Math.PI) / 2)]
}
function whale(c, s, u, dt, ev) {
  if (c.stage === 'in' && c.t > 0.8) c.stage = 'on'
  const w = u + LEAD
  c.segs.length = 0
  if (c.stage !== 'out' || c.out < 1.4) for (let i = 0; i < 9; i++) { const d = LEAD + 8 - i * 2.1, [x, y] = whaleAt(c, u + d); c.segs.push([x, c.stage === 'out' && c.ok ? y + Math.sin(Math.min(1, c.out) * 3) * 4 : y, s.z - d]) }
  const head = whaleAt(c, w + 8)[1], under = head < 1
  if (c.under !== undefined && under !== c.under && c.stage !== 'out' && u < c.rings[3].u) { const [x] = whaleAt(c, w + 8); ev.push({ t: 'breach', up: !under, p: { x, y: 1.5, z: s.z - LEAD - 8 } }) }
  c.under = under
  for (const r of c.rings) {
    if (!r.up && w > r.u) { r.up = true; r.z = -(c.from + r.u) }
    if (!r.done && r.up && u > r.u) {
      r.done = true; r.ok = Math.hypot(s.x - r.x, s.y - r.y) < r.r + 0.9
      if (r.ok) { c.fill += 1 / 3; s.stars += 3; s.v += 4; s.vy = Math.max(s.vy, 5) }
      ev.push({ t: 'spray', ok: r.ok, r })
    }
  }
  if (c.stage === 'on' && c.rings.every((r) => r.done)) end(c, s, c.fill > 0.99, ev)
  if (c.stage === 'out' && (c.out += dt) > 2) { c.stage = 'done'; c.segs = [] }
}

/** Places in the flock, as offsets from the empty one: two long arms behind a leader. */
export const FLOCK = (() => { const out = [[8.4, 1.6, -13]]; for (let i = 1; i < 9; i++) for (const q of [-1, 1]) { const x = 8.4 + q * i * 2.8; if (Math.abs(x) < 0.5) continue; out.push([x, 1.6 - i * 0.5, -13 + i * 4.3]) } return out })()
function cranes(c, s, u, dt, ev) {
  if (c.stage === 'in' && c.t > 2.4) c.stage = 'on'
  const [x, y] = c.line(u), come = 1 - smooth(c.t / 2.6), go = c.stage === 'out' ? c.out * c.out : 0
  c.slot = [x, y]
  c.segs.length = 0
  FLOCK.forEach(([ox, oy, oz], i) => { const side = i % 2 ? -1 : 1; c.segs.push([x + ox * (1 + come * 1.6) + side * come * 30, y + oy + come * 16 + Math.sin(c.t * 1.7 + i) * 0.5 + go * (2 + (i % 4)), s.z + oz + come * 26 - go * 6]) })
  if (c.stage === 'on') {
    const off = Math.hypot(s.x - x, s.y - y), was = c.wake
    c.wake = off < (c.wake ? 6.4 : 5)
    if (c.wake && !was) ev.push({ t: 'wake', c })
    c.fill = clamp(c.fill + (c.wake ? dt / 5.2 : -dt / 16), 0, 1)
    if (c.wake) { s.x += (x - s.x) * 0.9 * dt; s.y += (y - s.y) * 0.9 * dt }
    if (c.fill >= 1) end(c, s, true, ev)
    else if (u > CHASE_SPAN) end(c, s, false, ev)
  } else if (c.stage === 'out' && (c.out += dt) > 3) { c.stage = 'done'; c.segs = [] }
}
