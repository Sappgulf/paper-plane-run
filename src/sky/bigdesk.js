/** Everything left out on the giant's desk. */
import { PAT, bar, blob, hexa, limb, shade, turned } from './geo.js'

const TAU = Math.PI * 2, pick = (r, list) => list[Math.floor(r() * list.length)], lerp = (a, b, t) => a + (b - a) * t
export const COVER = [0xb8483c, 0x2f6f7c, 0xd99a3a, 0x5b6f3c, 0x7a4668, 0x35507c, 0xc8704a, 0x3f7f68]
const PAGE = 0xf5e8cb, GILT = 0xe9c36a
const circle = (r, n = 16, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r])
/** Boxes laid round a ring, close enough to feel fair. */
function ringSolid(k, x, y, r, t, n = 12, kind = 'wall') { for (let j = 0; j < n; j++) { const a = ((j + 0.5) / n) * TAU, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), l = (TAU * r) / n; k.solid(x + Math.cos(a) * r, y + Math.sin(a) * r - (c * l + s * t) / 2, 0, c * t + s * l, c * l + s * t, t, kind) } }

/** A closed book lying flat, spine toward +z. */
export function flatBook(k, w, t, d, c) {
  const g = k.g
  g.box(0, 0, 0, w, 0.3, d, c, { floor: true, plain: true }); g.box(0, 0.3, 0, w - 0.7, t - 0.6, d - 0.6, PAGE, { pat: PAT.planks, lid: false }); g.box(0, t - 0.3, 0, w, 0.3, d, c, { floor: true, top: shade(c, 0.08) })
  g.box(0, 0.2, d / 2 - 0.14, w, t - 0.4, 0.3, shade(c, -0.05), { lid: false }); for (const x of [-0.36, 0.36]) g.box(x * w, 0.2, d / 2 + 0.04, 0.34, t - 0.4, 0.1, GILT, { lid: false }); g.box(0, t * 0.3, d / 2 + 0.05, w * 0.4, t * 0.4, 0.08, shade(c, 0.45), { lid: false, pat: PAT.print })
}
export function pile(k, h = 12, w = 13) {
  let y = 0, W = w
  while (y < h) { const t = lerp(1.7, 3.1, k.r()), c = pick(k.r, COVER), s = lerp(0.84, 1, k.r()); k.at((k.r() - 0.5) * 0.9, y, (k.r() - 0.5) * 0.6, (k.r() - 0.5) * 0.36 + (k.r() < 0.25 ? Math.PI : 0), 1, () => flatBook(k, W * s, t, W * 0.7 * s, c)); y += t; W *= 0.97 }
  k.solid(0, 0, 0, w * 0.96, y, w * 0.7, 'wall')
  return y
}
/** A book standing on its foot at x, leaning over by `a`, spine toward +z. */
function standing(g, x, a, t, h, d, c) {
  const C = Math.cos(a), S = Math.sin(a), P = (u, v, z) => [x + u * C + v * S, v * C - u * S + Math.max(0, S * t), z]
  const slab = (u0, u1, v0, v1, z0, z1, col, o) => hexa(g, [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], col, o)
  const e = d / 2
  slab(0, 0.3, 0, h, -e, e, c, { plain: true }); slab(t - 0.3, t, 0, h, -e, e, c, { plain: true }); slab(0.3, t - 0.3, 0.3, h - 0.4, -e + 0.4, e - 0.3, PAGE, { pat: PAT.planks }); slab(0, t, 0, h, e - 0.3, e, shade(c, -0.04), { plain: true })
  for (const v of [0.1, 0.16, 0.86]) slab(0.05, t - 0.05, h * v, h * v + 0.45, e, e + 0.08, GILT, { plain: true }); slab(t * 0.22, t * 0.78, h * 0.4, h * 0.74, e, e + 0.07, shade(c, 0.45), { pat: PAT.print, plain: true })
}
/** A row of books, the last one fallen against the rest. */
export function bookRow(k, n = 4, lean = true) {
  const g = k.g, d = 10; let x = 0
  for (let i = 0; i < n; i++) { const t = lerp(2.4, 3.8, k.r()), h = i === n - 1 && lean ? 21 : lerp(15, 25, k.r()), c = COVER[(i * 3 + Math.floor(k.r() * 3)) % COVER.length]; standing(g, x, 0, t, h, d, c); k.solid(x + t / 2, 0, 0, t, h, d, 'wall'); x += t + 0.08 }
  if (!lean) return x
  const h = 23, a = -0.61, t = 2.8, foot = x + 13.6
  standing(g, foot, a, t, h, d, 0xc8704a)
  for (let i = 0; i < 8; i++) { const v = ((i + 0.5) / 8) * h; k.solid(foot + Math.sin(a) * v + t * 0.5, Math.max(0, Math.cos(a) * v - 1), 0, 3.4, 3.2, d, 'wall') }
  k.gate(x + 4.8, 5, 0, 3.6, 3.9, 'leaning book', 6)
  return foot + t
}
/** A mug big enough to fly through the handle of. */
export function mug(k, c = 0x3f8fae) {
  const g = k.g, R = 8.4, H = 17.5
  turned(g, [[R * 0.9, 0], [R, 1.4], [R, H - 1], [R + 0.35, H], [R - 0.7, H], [R - 0.8, H - 2.2]], 20, (i, j) => (i === 1 ? (j % 4 < 2 ? c : shade(c, 0.1)) : i > 2 ? shade(c, 0.35) : c)); g.drum(0, H - 2.4, 0, R - 0.7, R - 0.7, 0.2, 20, 0x6b4030, { top: 0x7d4c38 }); g.drum(0.6, H - 2.18, 0.4, R - 3, R - 3, 0.06, 16, 0x9a6448)
  for (let i = 0; i < 20; i += 1) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU, q = (t, y) => [Math.cos(t) * (R + 0.06), y, Math.sin(t) * (R + 0.06)]; g.quad(q(b, 5), q(a, 5), q(a, 6.6), q(b, 6.6), 0xfdf1d8, { plain: true }); g.quad(q(b, 7.2), q(a, 7.2), q(a, 7.7), q(b, 7.7), 0xfdf1d8, { plain: true }) }
  const M = 11, at = (i) => { const a = Math.PI / 2 - (i / M) * Math.PI; return [R - 0.6 + Math.cos(a) * 11.2, 9 + Math.sin(a) * 7.2, 0] }
  for (let i = 0; i < M; i++) { limb(g, at(i), at(i + 1), 1.2, 1.2, 8, i % 2 ? c : shade(c, 0.05), { cap: false }); const p = at(i + 0.5); k.solid(p[0], p[1] - 1.3, 0, 2.6, 2.6, 2.4, 'wall') }
  k.post(0, 0, 0, R, H, 'tower'); k.gate(R + 4.5, 9, 0, 3.7, 4.6, 'mug handle', 6)
  for (let i = 0; i < 3; i++) k.mover('steam', (i - 1) * 2.4, H + 1, (i % 2) * 1.8, { i })
}
/** Reading glasses, standing open on the desk: two ways through. */
export function glasses(k, c = 0x7a3f34) {
  const g = k.g, R = 10.6, N = 22, X = 13.2, Y = 12
  for (const q of [-1, 1]) {
    for (let i = 0; i < N; i++) { const p = (j) => [q * X + Math.cos((j / N) * TAU) * R, Y + Math.sin((j / N) * TAU) * R * 0.98, 0]; limb(g, p(i), p(i + 1), 1.05, 1.05, 7, i % 3 ? c : shade(c, 0.16), { cap: false }) }
    // a slip of cellophane catches the light
    for (const [a, b, w] of [[2.1, 2.7, 1], [1.7, 1.95, 1]]) for (let i = 0; i < 3; i++) { const t = (j) => a + ((b - a) * j) / 3, P = (u, r) => [q * X + Math.cos(u) * r, Y + Math.sin(u) * r, 0.1]; g.quad(P(t(i), R - 2.4), P(t(i + 1), R - 2.4), P(t(i + 1), R - 3.4 * w), P(t(i), R - 3.4 * w), 0xffffff, { plain: true, glow: 0.5 }); g.quad(P(t(i + 1), R - 2.4), P(t(i), R - 2.4), P(t(i), R - 3.4), P(t(i + 1), R - 3.4), 0xffffff, { plain: true, glow: 0.5 }) }
    ringSolid(k, q * X, Y, R, 2.1); k.gate(q * X, Y, 0, R * 0.82, R * 0.82, 'reading glasses', 5)
    const E = q * (X + R + 0.4); limb(g, [E - q * 0.8, 15, 0.4], [E + q * 0.4, 15, -1.4], 1.3, 1, 7, GILT); limb(g, [E + q * 0.2, 15, -1], [E, 14, -27], 0.95, 0.85, 7, c); limb(g, [E, 14, -27], [E - q * 0.8, 7, -35], 0.95, 0.7, 7, shade(c, 0.08)); k.solid(E, 13.4, -14, 2, 2.4, 27, 'wall'); k.solid(E, 6, -31, 2, 9, 7, 'wall')
  }
  for (let i = 0; i < 5; i++) { const p = (t) => [lerp(-3.4, 3.4, t), 14.4 + Math.sin(t * Math.PI) * 2.2, 0]; limb(g, p(i / 5), p((i + 1) / 5), 0.9, 0.9, 7, GILT, { cap: false }) }
  k.solid(0, 14, 0, 5.4, 3.4, 2, 'wall')
}
/** An anglepoise lamp leaning right over the way. */
export function lamp(k, c = 0xd8573f) {
  const g = k.g, J = [[-25, 1.5], [-29, 20], [-9, 37], [0, 33.4]]
  g.drum(-25, 0, 0, 6.4, 6, 1.3, 18, shade(c, -0.12), { top: c }); g.drum(-25, 1.3, 0, 1.6, 1.4, 1, 10, GILT)
  for (const z of [-0.9, 0.9]) { bar(g, [...J[0], z], [...J[1], z], 0.8, 0.5, 0x6b5a56); bar(g, [...J[1], z], [...J[2], z], 0.8, 0.5, 0x6b5a56) }
  for (const [x, y] of J.slice(1, 3)) g.at(x, y, 0, 0, 1, () => g.card(circle(1.5, 12), 0, 2.8, GILT, { center: [0, 0] }))
  // the shade: a cone looking down and a little toward you
  limb(g, [J[2][0], J[2][1], 0], [J[3][0] - 3, J[3][1] + 2.4, 0], 1.1, 2.6, 14, shade(c, -0.05), { cap: false }); limb(g, [-3, 35.8, 0], [1.6, 29.6, 0], 2.6, 8, 18, c, { stripe: shade(c, 0.07), top: 0xfff0bd, cap: true })
  g.at(1.3, 27.6, 0, 0, 1, () => turned(g, [[0, 0], [1.6, 0.6], [2.1, 2], [1.3, 3.6]], 10, () => 0xfff6d0, { glow: 1, plain: true })); k.light(1.4, 28.4, 0, 16, 0xffe6a0)
  g.slab(blob(k.r, 13, 11, 18, 0.04, 6, 0), 0.14, 0.05, 0xffe2a0, 0xffe2a0, { glow: 0.28, plainSide: true })
  k.post(-25, 0, 0, 6, 2.4, 'wall'); for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; k.solid(lerp(-25, -29, t), 1.5 + t * 18.5 - 2.4, 0, 2.2, 5, 2.4, 'wall'); k.solid(lerp(-29, -9, t), 20 + t * 17 - 2.4, 0, 5.4, 4.6, 2.4, 'wall') } k.solid(0, 28, 0, 15, 6, 14, 'wall')
  k.gate(0, 13.5, 0, 14, 12, 'desk lamp', 3)
}
/** A house of cards. */
export function cards(k, tiers = 3) {
  const g = k.g, L = 14.6, a = 0.46, hw = L * Math.sin(a), h = L * Math.cos(a), D = 9
  const card = (x0, y0, x1, y1, suit) => {
    const u = [x1 - x0, y1 - y0], l = Math.hypot(...u), n = [-u[1] / l, u[0] / l], T = 0.16, P = (t, s, z) => [x0 + u[0] * t + n[0] * s, y0 + u[1] * t + n[1] * s, z]
    hexa(g, [P(0, -T, -D / 2), P(1, -T, -D / 2), P(1, T, -D / 2), P(0, T, -D / 2), P(0, -T, D / 2), P(1, -T, D / 2), P(1, T, D / 2), P(0, T, D / 2)], 0xfffaf0, { plain: true })
    const red = suit % 2 ? 0xd2473c : 0x2f3550
    for (const s of [-T - 0.03, T + 0.03]) for (const [t, z] of [[0.24, -1.9], [0.24, 1.9], [0.5, 0], [0.76, -1.9], [0.76, 1.9]]) { const q = [[0.055, 0], [0, 0.62], [-0.055, 0], [0, -0.62]].map(([dt, dz]) => P(t + dt, s, z + dz)); g.quad(q[0], q[1], q[2], q[3], red, { plain: true }); g.quad(q[3], q[2], q[1], q[0], red, { plain: true }) }
  }
  for (let r = 0; r < tiers; r++) {
    const n = tiers - r, y = r * (h + 0.4)
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * hw * 2; card(x - hw, y, x, y + h, i + r); card(x + hw, y, x, y + h, i + r + 1)
      for (const q of [-1, 1]) for (let j = 0; j < 5; j++) { const t = (j + 0.5) / 5; k.solid(x + q * hw * (1 - t), y + t * h - h / 10, 0, 1.7, h / 5 + 0.3, D, 'wall') }
      k.gate(x, y + 5, 0, 3.6, 4, 'house of cards', 6)
      if (i < n - 1) { g.box(x + hw, y + h, 0, hw * 2, 0.32, D, 0xb8483c, { pat: PAT.checks, top: 0xc8574a, floor: true }); k.solid(x + hw, y + h, 0, hw * 2, 0.5, D, 'wall') }
    }
  }
}
export function domino(k, a = 5, b = 3) {
  const g = k.g, c = 0xfbf3e2
  g.box(0, 0, 0, 5.4, 10.8, 1.5, c, { side: shade(c, -0.12) }); g.box(0, 5.25, 0.78, 4.4, 0.24, 0.08, 0x3a3340, { lid: false })
  const PIP = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1.2], [1, 1.2], [-1, 0], [1, 0], [-1, -1.2], [1, -1.2]] }
  for (const [n, y] of [[a, 8], [b, 2.7]]) for (const [x, v] of PIP[n]) g.card(circle(0.52, 8, x * 1.35, y + v * 1.35), 0.8, 0.06, 0x3a3340)
  k.solid(0, 0, 0, 5.4, 10.8, 1.8, 'wall')
}
export function die(k, s = 5) { const g = k.g; g.box(0, 0, 0, s, s, s, 0xd2473c, { side: 0xbd3b32, top: 0xe2655a }); for (const [x, y] of [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]]) g.card(circle(s * 0.085, 8, x * s * 0.27, s / 2 + y * s * 0.27), s / 2 + 0.05, 0.06, 0xfffaf0); k.solid(0, 0, 0, s, s, s, 'wall') }
export function alarmClock(k, c = 0x2f7f86) {
  const g = k.g, R = 8, Y = 10.4
  g.card(circle(R, 24, 0, Y), 0, 5, c, { center: [0, Y], edge: shade(c, 0.12) }); g.card(circle(R * 0.86, 24, 0, Y), 2.6, 0.3, 0xfff8e6, { center: [0, Y], edge: GILT })
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = R * 0.72; g.at(0, 0, 2.82, 0, 1, () => g.card(circle(i % 3 ? 0.24 : 0.5, 6, Math.sin(a) * r, Y + Math.cos(a) * r), 0, 0.05, 0x3a3340)) }
  bar(g, [0, Y, 3], [2.6, Y + 2.6, 3], 0.6, 0.12, 0x3a3340); bar(g, [0, Y, 3.1], [-1.2, Y + 5, 3.1], 0.44, 0.12, 0x3a3340); g.at(0, 0, 3.2, 0, 1, () => g.card(circle(0.6, 10, 0, Y), 0, 0.2, 0xd2473c))
  for (const q of [-1, 1]) { limb(g, [q * 4.6, Y - 6, 0], [q * 6.6, 0, 0.4], 0.8, 0.5, 7, GILT); limb(g, [q * 3.6, Y + 7, 0], [q * 4.8, Y + 9, 0], 0.4, 0.4, 6, GILT); limb(g, [q * 4.4, Y + 8.2, 0], [q * 5.6, Y + 10.4, 0], 3, 1.6, 12, GILT, { top: shade(GILT, 0.2) }) }
  k.solid(0, 1, 0, R * 1.7, R * 2.2, 5, 'wall')
}
export function globe(k, sea = 0x5aa3b4) {
  const g = k.g, R = 8.4, land = [0xb9c06a, 0xd8b45e, 0x8fae62]
  g.drum(0, 0, 0, 5.4, 4.6, 1.2, 14, 0x8a5238); g.drum(0, 1.2, 0, 1, 0.8, 3.6, 8, GILT)
  k.at(0, 4.6, 0, k.r() * 6, 1, () => { const p = []; for (let i = 0; i <= 10; i++) { const b = (i / 10) * Math.PI; p.push([i === 0 || i === 10 ? 0 : Math.sin(b) * R, R - Math.cos(b) * R]) } turned(g, p, 18, (i, j) => { const v = Math.sin(j * 0.9 + i * 0.7) + Math.sin(j * 0.45 - i * 1.1) + (i === 0 || i === 9 ? 3 : 0); return v > 2.4 ? 0xf4f1e2 : v > 0.55 ? land[(i + j) % 3] : shade(sea, (i % 2) * 0.05) }, { plain: true }) })
  for (let i = 0; i < 12; i++) { const p = (j) => { const a = -Math.PI / 2 + (j / 12) * Math.PI; return [Math.cos(a) * (R + 1.1), 4.6 + R + Math.sin(a) * (R + 1.1), 0] }; limb(g, p(i), p(i + 1), 0.42, 0.42, 6, GILT, { cap: false }) }
  k.post(0, 0, 0, R * 0.94, 4.6 + R * 2, 'tower')
}
/** Pencils, a brush and a ruler, ready in their pot. */
export function penPot(k) {
  const g = k.g, c = pick(k.r, [0x3f7f68, 0x35507c, 0xb8483c])
  g.drum(0, 0, 0, 4.6, 5.2, 11, 14, c, { stripe: shade(c, 0.08), top: 0x3a2f3a }); g.drum(0, 8.6, 0, 5.14, 5.2, 0.8, 14, GILT, { lid: false })
  for (let i = 0; i < 5; i++) { const a = i * 1.35 + k.r(), l = 20 + k.r() * 6, d = 1.4 + k.r() * 1.2, col = [0xe5b13d, 0xd2604e, 0x4f8fa8, 0x7fa05c, 0xb07bd0][i], A = [Math.cos(a) * d * 0.4, 8, Math.sin(a) * d * 0.4], B = [Math.cos(a) * d * 2.6, l, Math.sin(a) * d * 2.6], m = (t) => A.map((v, j) => v + (B[j] - v) * t); limb(g, A, m(0.8), 0.9, 0.9, 6, col, { stripe: shade(col, -0.1), cap: false }); limb(g, m(0.8), m(0.94), 0.9, 0.24, 6, 0xf0d3a4, { cap: false }); limb(g, m(0.94), B, 0.24, 0, 6, col) }
  k.post(0, 0, 0, 5, 11, 'tower'); k.post(0, 11, 0, 5.4, 11, 'tower')
}
export function cactus(k) {
  const g = k.g, c = 0x5f9a68, col = (y0, y1, x, r) => { for (let i = 0; i < 4; i++) { const y = lerp(y0, y1, i / 4), r0 = r * Math.sin(0.5 + i * 0.55), r1 = i === 3 ? r * 0.2 : r * Math.sin(1.05 + i * 0.55); g.drum(x, y, 0, r0, r1, (y1 - y0) / 4, 10, i % 2 ? c : shade(c, 0.05), { stripe: shade(c, 0.2), lid: i === 3 }) } }
  g.drum(0, 0, 0, 3.6, 4.8, 6, 12, 0xc8704a, { top: 0x6b4a3c }); g.drum(0, 5, 0, 5.1, 5.1, 1.3, 12, 0xd9845c, { top: 0x6b4a3c }); col(6, 19, 0, 3.4)
  limb(g, [2, 11, 0], [6, 12, 0], 1.3, 1.4, 8, c, { stripe: shade(c, 0.2) }); limb(g, [6, 11.4, 0], [6.4, 17, 0], 1.5, 0.9, 8, c, { stripe: shade(c, 0.2) }); limb(g, [-2, 9.6, 0], [-5.4, 10, 0], 1.1, 1.2, 8, c, { stripe: shade(c, 0.2) }); limb(g, [-5.4, 9.6, 0], [-5.8, 13.4, 0], 1.3, 0.8, 8, c, { stripe: shade(c, 0.2) })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, P = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; g.tri(P(a - 0.3, 0.4, 18.8), P(a, 2, 20.6), P(a + 0.3, 0.4, 18.8), 0xf08fb0); g.tri(P(a + 0.3, 0.4, 18.8), P(a, 2, 20.6), P(a - 0.3, 0.4, 18.8), 0xf7b9cc) }
  k.post(0, 0, 0, 4.8, 6.4, 'tower'); k.post(0, 6, 0, 3.4, 13, 'tower')
}
export function inkPot(k) {
  const g = k.g; g.box(0, 0, 0, 7, 5, 7, 0x35507c, { top: 0x46649a }); g.drum(0, 5, 0, 2.2, 2.2, 1.6, 10, 0x2c4166, { top: 0x1c2740 }); g.at(0, 0, 3.55, 0, 1, () => g.card([[-2.4, 1], [2.4, 1], [2.4, 3.8], [-2.4, 3.8]], 0, 0.06, 0xf5e8cb, { pat: PAT.print }))
  limb(g, [0.4, 5.4, 0], [5, 20, -1], 0.24, 0.16, 5, 0xf5e8cb); for (let i = 0; i < 9; i++) { const t = 0.3 + i * 0.078, x = lerp(0.4, 5, t), y = lerp(5.4, 20, t), w = 1.6 + Math.sin(i * 0.36) * 1.5; for (const q of [-1, 1]) for (const s of [1, -1]) { const p = [[x, y, -t], [x + 0.5, y + 1.6, -t], [x + q * w, y + 2.4 + (q < 0 ? 1.4 : 0), -t]]; g.tri(...(s > 0 ? p : [p[1], p[0], p[2]]), i % 2 ? 0xe8705f : 0xf28e78, { swayTop: 0.12 }) } }
  k.solid(0, 0, 0, 7, 6.6, 7, 'wall')
}
/* the small stuff */
export const eraser = (k) => { k.g.box(0, 0, 0, 6, 2.2, 3, 0xf08fa0, { top: 0xf7aebb }); k.g.box(-0.6, -0.02, 0, 3.6, 2.3, 3.1, 0x35507c, { top: 0x46649a }) }
export function paperclip(k, c = 0x7f98a8) { const g = k.g, p = [[-2.6, -0.8], [2, -0.8], [2.9, 0], [2, 0.8], [-2, 0.8], [-2.7, 0.1], [-2, -0.4], [1.4, -0.4], [1.9, 0.05], [1.3, 0.45], [-1, 0.45]]; for (let i = 0; i < p.length - 1; i++) limb(g, [p[i][0] * 1.4, 0.24, p[i][1] * 1.6], [p[i + 1][0] * 1.4, 0.24, p[i + 1][1] * 1.6], 0.17, 0.17, 5, c, { cap: false }) }
export function pushPin(k, c = 0xd2473c) { const g = k.g; g.drum(0, 0, 0, 0.1, 0.1, 1.2, 5, 0xb9c6cc); g.drum(0, 1.2, 0, 1.2, 1, 0.4, 9, c); g.drum(0, 1.6, 0, 0.6, 0.6, 1.3, 9, shade(c, 0.1)); g.drum(0, 2.9, 0, 1, 1.2, 0.5, 9, c, { floor: true, top: shade(c, 0.25) }) }
export function notes(k, c = 0xf6dc6a) { const g = k.g; for (let i = 0; i < 4; i++) k.at(0, i * 0.34, 0, (k.r() - 0.5) * 0.2, 1, () => g.box(0, 0, 0, 5, 0.34, 5, i % 2 ? c : shade(c, 0.2), { top: shade(c, 0.1), topPat: i === 3 ? PAT.ruled : 0 })); g.quad([-2.4, 1.4, 2.4], [2.4, 1.4, 2.4], [2.4, 2.3, 3.3], [-2.4, 2.3, 3.3], shade(c, 0.25)); g.quad([2.4, 1.4, 2.4], [-2.4, 1.4, 2.4], [-2.4, 2.3, 3.3], [2.4, 2.3, 3.3], shade(c, -0.1)) }
export function marble(k, c = 0x4f8fa8) { k.g.at(0, 0, 0, k.r() * 6, 1, (g) => turned(g, [[0, 0], [0.9, 0.3], [1.4, 1.2], [1.2, 2.1], [0, 2.8]], 9, (i, j) => (j % 3 ? c : shade(c, 0.5)))) }
/** A sheet of writing paper, one corner lifted, with a plane half folded from it now and then. */
export function paperSheet(k, w = 11, d = 15) { const g = k.g, a = w / 2, b = d / 2; g.slab([[-a, b], [a - 2.6, b], [a, b - 2.6], [a, -b], [-a, -b]], 0.12, 0.08, 0xfffaf0, 0xe8dcc4, { pat: PAT.ruled }); g.tri([a - 2.6, 0.2, b], [a, 0.2, b - 2.6], [a - 2.9, 1.5, b - 2.9], 0xf0e2c8); g.tri([a, 0.2, b - 2.6], [a - 2.6, 0.2, b], [a - 2.9, 1.5, b - 2.9], 0xffffff) }
export function parkedPlane(k, c = 0xfdf4e3) { const g = k.g; for (const q of [-1, 1]) { const f = (a, b, d, col) => { g.tri([a[0] * q, a[1], a[2]], [b[0] * q, b[1], b[2]], [d[0] * q, d[1], d[2]], col); g.tri([b[0] * q, b[1], b[2]], [a[0] * q, a[1], a[2]], [d[0] * q, d[1], d[2]], shade(col, -0.1)) }; f([0.1, 1.2, -3], [0.2, 1.2, 2.4], [2.6, 1.5, 2.2], c); f([0, 0, 1.8], [0.1, 1.2, -3], [0.2, 1.2, 2.4], shade(c, -0.08)) } }
export function pictureFrame(k) {
  const g = k.g, c = 0x8a5238
  g.box(0, 0, 0, 13, 16, 1, c, { top: shade(c, 0.2) }); g.at(0, 0, 0.55, 0, 1, () => { g.card([[-5.4, 1.4], [5.4, 1.4], [5.4, 14.6], [-5.4, 14.6]], 0, 0.05, 0xfff6e2); g.card([[-4.4, 2.6], [4.4, 2.6], [4.4, 13.4], [-4.4, 13.4]], 0.05, 0.05, 0x9ccbd6); g.card([[-4.4, 2.6], [4.4, 2.6], [4.4, 6], [1, 7.6], [-2, 5.6], [-4.4, 6.8]], 0.1, 0.05, 0x8fae62); g.card(circle(1.1, 12, 2.2, 11), 0.1, 0.05, 0xffd98a, { glow: 0.3 }); g.card([[-2.6, 8.6], [1, 10.2], [-0.8, 8.4]], 0.14, 0.05, 0xfffaf0) })
  k.solid(0, 0, 0, 13, 16, 1.6, 'wall')
}
