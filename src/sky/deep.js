/** What grows, sinks and drifts on the paper reef. */
import { PAT, blob, limb, shade, turned } from './geo.js'

const pick = (r, list) => list[Math.floor(r() * list.length)]
export const CORAL = [0xf07a66, 0xf4a552, 0xe7688f, 0xb07bd0, 0xf2cd5e, 0x58bfae]
const TAU = Math.PI * 2
const two = (g, a, b, c, col, o) => { g.tri(a, b, c, col, o); g.tri(b, a, c, shade(col, -0.1), o) }
/** A flat strip of paper from a to b, standing in the xy plane, seen from both sides. */
const strip = (g, a, b, w0, w1, col, o = {}) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, z0 = a[2] ?? 0, z1 = b[2] ?? 0
  const P = [[a[0] - nx * w0, a[1] - ny * w0, z0], [a[0] + nx * w0, a[1] + ny * w0, z0], [b[0] + nx * w1, b[1] + ny * w1, z1], [b[0] - nx * w1, b[1] - ny * w1, z1]]
  g.quad(P[1], P[0], P[3], P[2], col, o); g.quad(P[0], P[1], P[2], P[3], shade(col, -0.12), o)
}

/** Sea fan: one flat branching sheet, with a second behind it. */
export function seaFan(k, c, deep = 4) {
  const g = k.g
  const grow = (x, y, a, len, w, n, z) => {
    const b = [x + Math.sin(a) * len, y + Math.cos(a) * len, z]
    strip(g, [x, y, z], b, w, w * 0.72, shade(c, (deep - n) * 0.07), { sway: 0.05 * (deep - n), swayTop: 0.05 * (deep - n + 1) })
    if (!n) return
    const m = n === deep ? 3 : 2
    for (let i = 0; i < m; i++) grow(b[0], b[1], a + (i - (m - 1) / 2) * (0.62 + k.r() * 0.2) + (k.r() - 0.5) * 0.2, len * (0.72 + k.r() * 0.14), w * 0.7, n - 1, z + (k.r() - 0.5) * 0.3)
  }
  grow(0, 0, (k.r() - 0.5) * 0.2, 1.7, 0.34, deep, 0)
  if (deep > 3) g.at(0.3, 0, -0.8, 0.5, 0.8, () => { c = shade(c, -0.16); grow(0, 0, 0.2, 1.7, 0.34, deep - 1, 0) })
}
/** Tube sponges: open pipes leaning out of one foot. */
export function tubes(k, c, n = 6) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + k.r(), d = i ? 0.9 : 0, h = 2.6 + k.r() * 3.6, r = 0.55 + k.r() * 0.35, A = [Math.cos(a) * d, 0, Math.sin(a) * d], B = [Math.cos(a) * (d + h * 0.16), h, Math.sin(a) * (d + h * 0.16)], C = [B[0], h + 0.4, B[2]]
    limb(k.g, A, B, r * 0.7, r, 7, shade(c, k.r() * 0.2 - 0.08), { stripe: shade(c, -0.08), cap: false }); limb(k.g, B, C, r * 1.24, r * 1.32, 7, shade(c, 0.3), { top: shade(c, -0.55) })
  }
}
/** Brain coral, a dome of ribs. */
export function brain(k, c, s = 1) {
  const p = [[2.7, 0], [2.9, 0.9], [2.4, 1.9], [1.5, 2.6], [0, 2.95]].map(([a, b]) => [a * s, b * s])
  turned(k.g, p, 14, (i, j) => shade(c, (j % 2 ? 0.16 : -0.06) + i * 0.04))
}
/** Table coral: wider and wider sheets on one stalk. */
export function table(k, c, tiers = 3) {
  limb(k.g, [0, 0, 0], [0, tiers * 1.7, 0], 0.7, 0.4, 7, shade(c, -0.25), { cap: false })
  for (let i = 0; i < tiers; i++) { const w = 1.7 + i * 0.95; k.g.slab(blob(k.r, w, w * 0.86, 11, 0.24, (k.r() - 0.5) * 0.7, (k.r() - 0.5) * 0.7), 1.2 + i * 1.7, 0.34, shade(c, 0.06 + i * 0.07), shade(c, -0.12)); k.g.slab(blob(k.r, w * 0.6, w * 0.5, 9, 0.2), 1.54 + i * 1.7, 0.16, shade(c, 0.24 + i * 0.05), c) }
}
/** Kelp: ribbons that never stop moving. */
export function kelp(k, h = 18, n = 4, c = 0x6f9f4e) {
  for (let i = 0; i < n; i++) {
    const x = (k.r() - 0.5) * 3.2, z = (k.r() - 0.5) * 3.2, H = h * (0.7 + k.r() * 0.45), M = Math.max(5, Math.round(H / 2.6)), col = shade(c, k.r() * 0.3 - 0.12), ph = k.r() * 6
    k.g.at(x, 0, z, k.r() * 6, 1, (g) => {
      const at = (j) => [Math.sin(j * 0.8 + ph) * 0.5 * Math.min(1, j / 2), (j / M) * H]
      for (let j = 0; j < M; j++) {
        const s0 = Math.min(1, (j / M) * 1.15), s1 = Math.min(1, ((j + 1) / M) * 1.15), A = at(j), B = at(j + 1)
        strip(g, A, B, 0.3, j === M - 1 ? 0.04 : 0.3, shade(col, (j / M) * 0.22), { sway: s0, swayTop: s1 })
        if (j) { const q = j % 2 ? 1 : -1; two(g, [A[0], A[1] - 0.25, 0], [A[0], A[1] + 0.3, 0], [A[0] + q * 2.1, A[1] + 1.5, 0.5], shade(col, 0.16 + (j / M) * 0.2), { sway: s0, swayTop: s1 }) }
      }
    })
  }
  k.post(0, 0, 0, 0.9, h * 0.6, 'leaf')
}
export function anemone(k, c = 0xe7688f) {
  const g = k.g; g.drum(0, 0, 0, 0.9, 1.1, 0.8, 8, shade(c, -0.2), { top: shade(c, 0.2) })
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, d = i % 2 ? 0.9 : 0.5, l = 1.3 + (i % 3) * 0.35, A = [Math.cos(a) * d, 0.75, Math.sin(a) * d], B = [Math.cos(a) * (d + l * 0.6), 0.75 + l, Math.sin(a) * (d + l * 0.6)], t = [-Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16]; g.tri([A[0] - t[0], A[1], A[2] - t[2]], [A[0] + t[0], A[1], A[2] + t[2]], B, i % 2 ? c : shade(c, 0.35), { sway: 0.1, swayTop: 0.5, glow: 0.12 }); g.tri([A[0] + t[0], A[1], A[2] + t[2]], [A[0] - t[0], A[1], A[2] - t[2]], B, shade(c, 0.12), { sway: 0.1, swayTop: 0.5, glow: 0.12 }) }
}
export function starfish(k, c = 0xf08a4e) { const p = []; for (let i = 0; i < 10; i++) { const a = -(i / 10) * TAU, r = i % 2 ? 0.55 : 1.4; p.push([Math.cos(a) * r, Math.sin(a) * r]) } k.g.slab(p, 0.02, 0.26, c, shade(c, -0.2)); k.g.slab(p.map(([a, b]) => [a * 0.55, b * 0.55]), 0.28, 0.12, shade(c, 0.35), shade(c, 0.2)) }
export function urchin(k, c = 0x5a3f7e) { const g = k.g; for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 0.25 + (i % 5) * 0.2, r = 1.5 - (i % 5) * 0.12, w = 0.16; two(g, [Math.cos(a + w) * 0.4, y, Math.sin(a + w) * 0.4], [Math.cos(a - w) * 0.4, y, Math.sin(a - w) * 0.4], [Math.cos(a) * r, y + 0.5 + (i % 5) * 0.22, Math.sin(a) * r], i % 2 ? c : shade(c, 0.22)) } }
/** Half a scallop, standing in the sand. */
export function scallop(k, c = 0xf6cdb4, s = 1) {
  const g = k.g, N = 9
  for (let i = 0; i < N; i++) { const a = -1.15 + (i / N) * 2.3, b = a + 2.3 / N, m = (a + b) / 2, R = 2.6 * s, P = (t, r, z) => [Math.sin(t) * r, Math.cos(t) * r, z]; for (const q of [1, -1]) { const A = P(a, R, 0), B = P(b, R, 0), M = P(m, R * 1.06, 0.42 * q), O = [0, 0, 0]; const f = (u, v, w, col) => (q > 0 ? g.tri(u, v, w, col) : g.tri(v, u, w, col)); f(M, A, O, i % 2 ? c : shade(c, 0.3)); f(B, M, O, i % 2 ? shade(c, -0.12) : shade(c, 0.14)) } }
}
/** A chest somebody lost. */
export function chest(k) {
  const g = k.g, c = 0x9a5b3e
  g.box(0, 0, 0, 4.4, 2, 2.8, c, { pat: PAT.planks, lid: false }); g.box(0, 1.5, 0, 4, 0.6, 2.4, 0xffd25a, { glow: 0.45, top: 0xffe28a })
  g.quad([-2.2, 2, -1.4], [2.2, 2, -1.4], [2.2, 4.4, -2.4], [-2.2, 4.4, -2.4], shade(c, 0.1), { pat: PAT.planks }); g.quad([2.2, 2, -1.5], [-2.2, 2, -1.5], [-2.2, 4.4, -2.5], [2.2, 4.4, -2.5], shade(c, -0.2), { pat: PAT.planks })
  for (let i = 0; i < 7; i++) g.drum(-1.5 + k.r() * 3, 2, -0.8 + k.r() * 1.6, 0.42, 0.42, 0.16 + k.r() * 0.5, 7, i % 2 ? 0xffd25a : 0xf5b13c, { glow: 0.4 })
  for (const x of [-1.6, 1.6]) g.box(x, 0, 1.42, 0.4, 2, 0.12, 0xe2b45a)
  k.solid(0, 0, 0, 4.4, 2.6, 2.8, 'wall')
}
export function anchor(k, c = 0x5d7480) {
  const g = k.g; limb(g, [-1.6, 0, 0], [1.4, 8, -0.6], 0.42, 0.34, 6, c); limb(g, [-0.9, 6.6, 0.4], [3.4, 5.4, -1.5], 0.3, 0.3, 6, shade(c, 0.1))
  for (let i = 0; i < 6; i++) { const p = (t) => { const a = 0.5 + t * 2.3; return [-1.6 + Math.cos(a) * 3.9 - 0.3, 3.4 - Math.sin(a) * 3.9 + 0.4, 0.2] }; limb(g, p(i / 6), p((i + 1) / 6), 0.36, 0.36, 6, c, { cap: i === 5 }) }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = ((i + 1) / 8) * TAU; limb(g, [1.5 + Math.cos(a) * 0.9, 8.9 + Math.sin(a) * 0.9, -0.6], [1.5 + Math.cos(b) * 0.9, 8.9 + Math.sin(b) * 0.9, -0.6], 0.2, 0.2, 5, shade(c, 0.2), { cap: false }) }
  k.post(0, 0, 0, 1.6, 8.6, 'wall')
}

/* ---------- things worth flying through ---------- */
/** The giant clam: hinged at one side, wide open at the other. */
export function clam(k) {
  const g = k.g, N = 12, V = 6, R = 24, H = -11, Y = 2.4, a0 = -1.32, span = 2.64, W = 0.84
  const lip = (i, v) => (i % 2 ? 1.5 : -0.6) * v * v
  const low = (i, v) => { const a = a0 + (i / N) * span; return [H + Math.cos(a) * R * v, Y - 2 * Math.sin(v * Math.PI * 0.62) + lip(i, v) + v * v * 1.2, Math.sin(a) * R * v * W] }
  const high = (i, v) => { const p = low(i, v), up = (p[0] - H) * 0.72; return [H + (p[0] - H) * 0.93, Y + up + 3.4 * Math.sin(v * Math.PI * 0.62) + lip(i, v), p[2]] }
  const skin = [0x9c86c6, 0x8d78bb], rim = 0xf2cfe0
  for (const [f, top] of [[low, false], [high, true]]) for (let i = 0; i < N; i++) for (let j = 0; j < V; j++) {
    const P = [f(i, j / V), f(i + 1, j / V), f(i + 1, (j + 1) / V), f(i, (j + 1) / V)], inner = shade(j > 3 ? 0xf2a7c3 : 0xfbe3ea, i % 2 ? 0.1 : -0.03), outer = j === V - 1 ? rim : shade(skin[i % 2], j * 0.05)
    g.quad(P[0], P[1], P[2], P[3], top ? inner : outer, { glow: top ? 0.05 : 0 }); g.quad(P[3], P[2], P[1], P[0], top ? outer : inner)
  }
  for (let x = -9; x <= 11; x += 4) { const u = (x - H) / R, d = 2 * R * W * Math.sqrt(Math.max(0.03, 1 - u * u)) * 0.86, y = Y + (x - H) * 0.775 + 3.2 * Math.sin(u * Math.PI * 0.62); k.solid(x, y - 0.6, 0, 4, 2.6, d, 'wall'); k.solid(x, 0, 0, 4, 1.4, d, 'wall') }
  k.solid(H, 0, 0, 2.4, 6, 12, 'wall')
  g.at(-5.4, 1.2, 0, 0, 1, () => ball(g, 2.5, (i, j) => ((i + j) % 2 ? 0xfff6e2 : 0xffe7c9), { glow: 0.55, plain: true })); k.post(-5.4, 0, 0, 2.3, 5.6, 'wall'); k.light(-5.4, 3.6, 0, 7, 0xfff0d0)
  k.gate(4.4, 8.4, 0, 5.8, 5.4, 'giant clam', 6)
}
export function ball(g, r, paint, o = {}, n = 10, m = 7) { const p = []; for (let i = 0; i <= m; i++) { const b = (i / m) * Math.PI; p.push([i === 0 || i === m ? 0 : Math.sin(b) * r, r - Math.cos(b) * r]) } turned(g, p, n, paint, o) }

/** Whale bones: a tunnel of ribs under one long spine. */
export function bones(k, ribs = 8) {
  const g = k.g, c = 0xf6ecd4, RIB = [[1.2, 23.6], [6.4, 22.6], [11, 19], [13.4, 13.4], [13.2, 7.4], [11.2, 2.4], [9, -1]]
  for (let i = 0; i < ribs; i++) {
    const z = -6 - i * 8, s = 1 - Math.max(0, i - 4) * 0.06, lost = i === 2 ? 1 : i === 5 ? -1 : 0
    for (const q of [-1, 1]) {
      const m = q === lost ? 3 : RIB.length - 1 // two have snapped off short
      for (let j = 0; j < m; j++) { const a = RIB[j], b = RIB[j + 1], u = 1 - j * 0.1; limb(g, [q * a[0] * s, a[1], z - j * 0.35], [q * b[0] * s, b[1], z - (j + 1) * 0.35], 0.95 * u, 0.95 * u - 0.09, 6, shade(c, j % 2 ? 0 : -0.06), { cap: j === m - 1 }) }
      if (q === lost) { k.solid(q * 8.4 * s, 18.4, z, 7, 4, 2, 'rock'); continue }
      k.solid(q * 13 * s, -1, z - 1.4, 2.4, 17, 2.2, 'rock'); k.solid(q * 9.2 * s, 16.6, z - 0.6, 6, 5, 2, 'rock')
    }
    if (i < ribs) for (let j = 0; j < 2; j++) { const y = 23.4, Z = z + 1.6 - j * 4; g.drum(0, y - 0.4, Z, 1.5, 1.7, 1.9, 8, shade(c, j ? -0.05 : 0.03), { floor: true }); two(g, [0, y + 1.4, Z + 0.9], [0, y + 1.4, Z - 1.2], [0, y + 4.1, Z - 1.3], shade(c, 0.05)); two(g, [1.4, y + 0.6, Z + 0.5], [1.4, y + 0.6, Z - 0.7], [3.6, y + 0.9, Z - 0.8], c); two(g, [-1.4, y + 0.6, Z + 0.5], [-1.4, y + 0.6, Z - 0.7], [-3.6, y + 0.9, Z - 0.8], c) }
  }
  const L = ribs * 8; k.solid(0, 22.8, -2 - L / 2, 3.4, 3.4, L, 'rock')
  // the skull looks down over the way in
  const T = (q) => { const f = (a, b, d, col) => two(g, [a[0] * q, a[1], a[2]], [b[0] * q, b[1], b[2]], [d[0] * q, d[1], d[2]], col); const tip = [0, 17.4, 17], side = [6, 22, 2.4], crown = [0, 28, 0], back = [4.6, 24, -5], brow = [3, 25.4, 5], chin = [3.4, 19.6, 7]
    f(crown, brow, side, shade(c, 0.05)); f(crown, back, side, shade(c, -0.05)); f(crown, brow, tip, shade(c, 0.1)); f(brow, side, chin, c); f(brow, chin, tip, shade(c, -0.03)); f(side, back, [0, 20.6, -3], shade(c, -0.12)); f(chin, side, [0, 20, 2], shade(c, -0.18)); f(chin, tip, [0, 20, 2], shade(c, -0.18))
    for (let i = 0; i < 7; i++) { const t = (i / 7) * TAU, u = ((i + 1) / 7) * TAU, P = (w) => [4.72 + Math.cos(w) * 0.5, 22.7 + Math.sin(w) * 1.05, 3.9 + Math.cos(w) * -1.05]; f([4.72, 22.7, 3.95], P(t), P(u), 0x3d3550) }
    limb(g, [q * 7, 0.4, 0], [q * 6.4, 1.2, 9], 1, 0.8, 6, shade(c, -0.06)); limb(g, [q * 6.4, 1.2, 9], [q * 2.6, 0.6, 17], 0.8, 0.4, 6, c) }
  T(1); T(-1)
  k.solid(0, 21, 2, 10, 7, 9, 'rock'); k.solid(0, 17.6, 11, 4.4, 5, 10, 'rock')
  k.gate(0, 9.4, -30, 10, 8.6, 'whale bones', 5)
}
/** Two rows of columns and what is left of the roof. */
export function temple(k) {
  const g = k.g, c = 0xe9e2cf
  const column = (x, z, h, whole = true) => { g.box(x, 0, z, 3.6, 0.8, 3.6, shade(c, -0.1)); g.drum(x, 0.8, z, 1.35, 1.15, h, 10, c, { stripe: shade(c, -0.12), lid: !whole, top: shade(c, -0.2) }); if (whole) { g.drum(x, 0.8 + h, z, 1.2, 1.9, 0.8, 10, shade(c, 0.1), { floor: true }); g.box(x, 1.6 + h, z, 4, 0.7, 4, shade(c, 0.06), { floor: true }) } k.post(x, 0, z, 1.5, h + 1.4, 'wall') }
  for (const x of [-9.6, 9.6]) { column(x, 9, 16); column(x, 0, 16); column(x, -9, 16) }
  column(-19, 7, 9, false); column(19.5, 2, 6, false); column(-18.4, -6, 5, false)
  for (const z of [9, 0, -9]) { g.box(0, 18.3, z, 25, 1.7, 3.2, shade(c, z ? 0.04 : -0.02), { floor: true }); k.solid(0, 18.3, z, 25, 1.8, 3.2, 'wall') }
  const P = [[-13.4, 20], [13.4, 20], [0, 26.4]], z0 = 7.6, z1 = 10.4
  g.tri([...P[0], z1], [...P[1], z1], [...P[2], z1], shade(c, 0.06)); g.tri([...P[1], z0], [...P[0], z0], [...P[2], z0], shade(c, -0.1)); g.quad([...P[1], z1], [...P[1], z0], [...P[2], z0], [...P[2], z1], shade(c, 0.16)); g.quad([...P[0], z0], [...P[0], z1], [...P[2], z1], [...P[2], z0], shade(c, 0.16))
  g.at(0, 21.2, z1 + 0.1, 0, 0.8, () => scallop(k, 0xf2a88f, 1)); k.solid(0, 20, 9, 16, 4, 3, 'wall')
  for (let i = 0; i < 4; i++) { const x = (i % 2 ? 1 : -1) * (7 + i * 3.4), z = -14 + i * 7; k.at(x, 0, z, i, 1, () => g.box(0, 0, 0, 3.4, 1.6, 2.2, shade(c, -0.08))) }
  k.gate(0, 9, 0, 7.4, 8, 'sunken temple', 5)
}
/** A tin submarine, minding its own business. */
export function submarine(k, c = 0xe2574a) {
  const g = k.g, prof = [[0.5, 13], [2.6, 11.6], [4, 8], [4.6, 3], [4.6, -4], [3.7, -9], [2, -13], [0.9, -15.4]], trim = 0xfdf0d6
  for (let i = 0; i < prof.length - 1; i++) { const [a, z0] = prof[i], [b, z1] = prof[i + 1]; limb(g, [0, 0, z0], [0, 0, z1], a, b, 14, i === 3 ? shade(c, 0.05) : c, { stripe: i === 3 ? undefined : shade(c, 0.1), cap: i === prof.length - 2, top: shade(c, -0.2) }) }
  limb(g, [0, 0, 13], [0, 0, 13.05], 0.5, 0.01, 14, trim); for (const z of [3.1, -4.1]) limb(g, [0, 0, z + 0.3], [0, 0, z - 0.3], 4.78, 4.78, 14, trim, { cap: false })
  for (const q of [-1, 1]) for (const z of [1, -2.4, 6.2]) { const r = z > 5 ? 4.35 : 4.62; g.at(q * r, 0.6, z, (q * Math.PI) / 2, 1, () => { const o = (R) => Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * R, Math.sin((i / 12) * TAU) * R]); g.card(o(1.25), 0, 0.2, trim, { center: [0, 0] }); g.card(o(0.88), 0.14, 0.12, 0xffd98a, { center: [0, 0], glow: 0.7 }) }) }
  g.drum(0, 4, 0.6, 2.1, 1.8, 3, 10, shade(c, 0.04), { stripe: c }); g.drum(0, 7, 0.6, 2.2, 2.2, 0.5, 10, trim, { floor: true }); limb(g, [0.6, 7.4, 0.2], [0.6, 11.4, 0.2], 0.28, 0.28, 6, 0xc9a24e); limb(g, [0.6, 11.4, 0.2], [0.6, 11.6, 2], 0.36, 0.5, 6, 0xc9a24e, { top: 0x9be0e8 })
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.5, P = (r, t, z) => [Math.cos(t) * r, Math.sin(t) * r, z]; two(g, P(0.6, a, -15.6), P(0.6, a + 0.9, -16), P(3.2, a + 0.35, -15.8), 0xe8b84e) }
  for (const s of [-1, 1]) { two(g, [s * 1.8, 0, -12], [s * 1.2, 0, -14.6], [s * 6, 0, -15], trim); two(g, [0, s * 1.8, -12], [0, s * 1.2, -14.6], [0, s * 5, -15], trim) }
  k.solid(0, -4.4, -1, 8.6, 8.8, 23, 'wall'); k.solid(0, 4, 0.6, 4, 3.6, 4, 'wall')
}
export const reefRock = (k, x, z, r, h, stack) => stack(k, x, -0.4, z, r, r * 0.9, Math.max(3, Math.round(h / 3)), 3, [0x6d6c9c, 0x8d7fae, 0xb98fb4, 0xe0a7a8], { taper: 0.5, curve: 1.3, n: 12, cap: 0xf0c4a6, wobble: 0.3 })
export const reefPick = (k) => pick(k.r, CORAL)
