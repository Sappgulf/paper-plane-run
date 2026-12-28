/** What grows, floats and gets left lying about: trees, boats, walls, steps and gardens. */
import { PAT, blob, shade } from './geo.js'

const TAU = Math.PI * 2
const pick = (r, list) => list[Math.floor(r() * list.length)]
const lerp = (a, b, t) => a + (b - a) * t
/** One sheet, both sides. */
const leaf = (g, a, b, c, col, o) => { g.tri(a, b, c, col, o); g.tri(b, a, c, shade(col, -0.08), o) }
function trunk(g, h, r0, r1, c = 0x8a6248) {
  g.drum(0, 0, 0, r0, r1, h, 6, c, { lid: false, stripe: shade(c, 0.1) })
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, x = Math.cos(a), z = Math.sin(a); leaf(g, [x * r0 * 0.6, 0.5, z * r0 * 0.6], [x * r0 * 2.3, 0, z * r0 * 2.3], [x * r0 * 0.4, 0, z * r0 * 0.4], shade(c, -0.1), { plain: true }) }
}
/** A tissue-ball tree: scalloped sheets fanned round a trunk. prof(t) is the half width from the bottom to the top. */
export function fanTree(k, a, b, o = {}) {
  const g = k.g, n = o.fins ?? 7, y0 = o.y ?? 1.5, H = o.h ?? 3.4, R = o.r ?? 1.75, m = o.steps ?? 6, prof = o.prof ?? ((t) => Math.sqrt(Math.max(0, 1 - (2 * t - 0.92) ** 2)))
  trunk(g, y0 + H * 0.45, 0.26, 0.12, o.bark)
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU, c = Math.cos(t), s = Math.sin(t), col = i % 2 ? a : b, at = (q, w) => [c * w, y0 + H * q, s * w]
    let p = at(0, 0.05)
    for (let j = 1; j <= m * 2; j++) { // out and back at every scallop
      const q = j / (m * 2), w = R * prof(q) * (j % 2 ? 1.09 : 0.87), e = at(q, Math.max(0.03, w)), mid = at(0.5, 0)
      leaf(g, p, e, mid, shade(col, (q - 0.5) * 0.24), { plain: true, sway: 0.1 + q * 0.26, swayTop: 0.24, ao: 0.78 + q * 0.22, aoTop: 0.72 }); p = e
    }
  }
  k.post(0, 0, 0, R * 0.72, y0 + H, 'leaf')
}
/** A tree stacked like a contour map, each sheet cut to a cloud. */
export function layerTree(k, a, b, o = {}) {
  const g = k.g, n = o.layers ?? 6, y0 = o.y ?? 1.6, R = o.r ?? 1.85, H = o.h ?? 0.52
  trunk(g, y0 + 0.5, 0.27, 0.18, o.bark)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), w = R * (0.72 + 0.42 * Math.sin(Math.min(1, t * 1.25 + 0.2) * Math.PI) - t * 0.38), m = 6, ph = k.r() * 6, pts = []
    for (let j = 0; j < m * 2; j++) { const q = -(j / (m * 2)) * TAU + ph, e = w * (j % 2 ? 1.08 : 0.86); pts.push([Math.cos(q) * e, Math.sin(q) * e]) }
    const c = shade(i % 2 ? a : b, (t - 0.5) * 0.24), y = y0 + i * H
    for (let j = 0; j < pts.length; j++) { const p = pts[j], q = pts[(j + 1) % pts.length], s = { plain: true, sway: 0.08 + t * 0.24 }; g.quad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + H * 0.7, q[1]], [p[0], y + H * 0.7, p[1]], shade(c, -0.06), { ...s, ao: 0.7 }); g.tri([p[0], y + H * 0.7, p[1]], [q[0], y + H * 0.7, q[1]], [0, y + H * 0.86, 0], shade(c, 0.1), s); if (i < 2) g.tri([q[0], y, q[1]], [p[0], y, p[1]], [0, y, 0], shade(c, -0.3), s) }
  }
  k.post(0, 0, 0, R * 0.74, y0 + n * H, 'leaf')
}
export const poplar = (k, a, b) => fanTree(k, a, b, { fins: 6, y: 0.9, h: 6.6, r: 0.98, steps: 8, prof: (t) => Math.sin(Math.min(1, t * 1.04) * Math.PI) ** 0.6 * (1.1 - t * 0.55) })
/** Pines are skirts of folded stars. */
export function starPine(k, a = 0x2f6470, snow = 0xeaf6fb, n = 7) {
  const g = k.g
  g.drum(0, 0, 0, 0.32, 0.26, 1.4, 6, 0x6b4f49, { lid: false })
  for (let i = 0; i < 5; i++) {
    const R = 2.45 - i * 0.44, y = 0.95 + i * 1.2, T = y + 2.1, c = i % 2 ? shade(a, 0.09) : a, sp = i * 0.37, s = { sway: i * 0.05, swayTop: 0.08 + i * 0.08 }
    for (let j = 0; j < n * 2; j++) {
      const P = (q, d = 1) => { const t = -(q / (n * 2)) * TAU + sp, w = R * (q % 2 ? 0.66 : 1.02) * d; return [Math.cos(t) * w, lerp(y + (q % 2 ? 0.28 : 0), T, 1 - d), Math.sin(t) * w] }
      const p = P(j), q = P(j + 1), col = shade(c, j % 2 ? 0.05 : -0.05)
      g.tri(p, q, [0, T, 0], col, { ...s, ao: 0.62, plain: true }); if (n > 5) g.tri(q, p, [0, y + 0.5, 0], shade(a, -0.32), { ...s, plain: true })
      if (snow) { const u = P(j, j % 2 ? 0.62 : 0.5), v = P(j + 1, j % 2 ? 0.5 : 0.62); u[1] += 0.05; v[1] += 0.05; g.tri(u, v, [0, T + 0.09, 0], j % 2 ? snow : shade(snow, -0.06), { ...s, plain: true }) }
    }
  }
  k.post(0, 0, 0, 1.35, 7.6, 'leaf')
}
export function palm(k, a = 0x5f9a5e) {
  const g = k.g; let x = 0, y = 0
  const lean = 0.16 + k.r() * 0.2
  for (let i = 0; i < 6; i++) { const w = 0.3 - i * 0.026; g.at(x, y, 0, 0, 1, () => g.drum(0, 0, 0, w * 0.82, w * 1.12, 0.95, 6, i % 2 ? 0xa57a55 : 0xb88c62, { lid: false })); x += lean * (i * 0.32); y += 0.92 }
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * TAU + (i % 2) * 0.12, c = Math.cos(t), s = Math.sin(t), L = 2.5 + (i % 3) * 0.3, col = i % 2 ? a : shade(a, 0.14)
    const spine = (q) => [x + c * L * q, y + 0.75 * Math.sin(q * 2.5) - q * q * 1.15, s * L * q], side = (q, w, e) => { const p = spine(q); return [p[0] - s * w * e, p[1] - 0.22 * Math.abs(w), p[2] + c * w * e] }
    for (const e of [-1, 1]) for (let j = 0; j < 4; j++) { const u = j / 4, v = (j + 1) / 4; leaf(g, spine(u), spine(v), side(u + 0.17, 0.62 * (1 - u * 0.7), e), col, { plain: true, sway: 0.1 + u * 0.3, swayTop: 0.2 + u * 0.3 }) }
  }
  for (let i = 0; i < 3; i++) g.drum(x + Math.cos(i * 2.1) * 0.26, y - 0.35, Math.sin(i * 2.1) * 0.26, 0.1, 0.19, 0.3, 6, 0x7a4b34)
  k.post(0, 0, 0, 0.5, 5.4, 'leaf'); k.post(x, 4.6, 0, 1.7, 1.8, 'leaf')
}

/* ---------- boats ---------- */
/** A clinker hull: outline swept up through three widths. */
function hull(g, L, W, H, c, band, o = {}) {
  const N = 6, half = (z) => { const t = (z + L * 0.56) / (L * 1.06); return Math.pow(Math.max(0, Math.sin(Math.min(1, t * 0.86 + 0.02) * Math.PI)), 0.55) * W }
  const zs = Array.from({ length: N + 1 }, (_, i) => -L * 0.56 + (i / N) * L * 1.06), rim = (z) => H + 0.42 * Math.pow(Math.abs(z / (L * 0.56)), 2) * H
  const P = (s, i, q) => { const z = zs[i], w = half(z) * [0.62, 0.9, 1][q]; return [s * w, [-0.3, rim(z) * 0.55, rim(z)][q], z * [0.9, 0.97, 1][q]] }
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    for (let q = 0; q < 2; q++) { const a = P(s, i, q), b = P(s, i + 1, q), d = P(s, i, q + 1), e = P(s, i + 1, q + 1); g.quad(...(s > 0 ? [b, a, d, e] : [a, b, e, d]), q ? band : c, { strip: true, ao: q ? 1 : 0.7 }) }
    const a = P(s, i, 2), b = P(s, i + 1, 2), y = H * 0.72; g.quad(...(s > 0 ? [[0, y, a[2]], [0, y, b[2]], [b[0] * 0.9, y, b[2]], [a[0] * 0.9, y, a[2]]] : [[0, y, b[2]], [0, y, a[2]], [a[0] * 0.9, y, a[2]], [b[0] * 0.9, y, b[2]]]), o.deck ?? 0xd6a873, { plain: true, pat: PAT.planks })
    g.quad(...(s > 0 ? [a, b, [b[0] * 0.88, y, b[2]], [a[0] * 0.88, y, a[2]]] : [b, a, [a[0] * 0.88, y, a[2]], [b[0] * 0.88, y, b[2]]]), shade(c, 0.22), { plain: true })
  }
  const e = zs[N], w = half(e); if (w > 0.05) g.quad([-w * 0.62, -0.3, e * 0.9], [w * 0.62, -0.3, e * 0.9], [w, rim(e), e], [-w, rim(e), e], shade(c, -0.1))
}
export function rowboat(k, c = 0x9c5a40) {
  const g = k.g
  hull(g, 4.6, 1.02, 0.72, c, shade(c, 0.3))
  for (const z of [-0.7, 0.8]) g.box(0, 0.6, z, 1.7, 0.14, 0.42, 0xe9cfa5)
  for (const s of [-1, 1]) { const o = [s * 0.7, 0.98, 0.1], e = [s * 2.7, 0.12, 0.9]; leaf(g, [o[0], o[1], o[2] - 0.06], [o[0], o[1], o[2] + 0.06], e, 0xd9b88a, { plain: true }); leaf(g, [e[0] * 0.8, 0.36, 0.72], [e[0] * 1.05, 0.02, 0.66], [e[0] * 1.05, 0.02, 1.2], 0xf0dcb8) }
}
/** A sail that fills: strips from the mast to the leech, bellied to leeward. */
function cloth(g, z0, z1, y0, y1, belly, c, d, n = 5, peak = 0.06) {
  const P = (i, e) => { const t = i / n, foot = lerp(z0, z1, e), head = lerp(z0, z0 + (z1 - z0) * peak, e); return [Math.sin(e * Math.PI) * belly * (1 - t * 0.7), lerp(y0, y1, t), lerp(foot, head, t)] }
  for (let i = 0; i < n; i++) for (let e = 0; e < 2; e++) { const a = P(i, e / 2), b = P(i, (e + 1) / 2), q = P(i + 1, (e + 1) / 2), p = P(i + 1, e / 2), col = i % 2 ? c : d; const s = { plain: true, sway: 0.03 }; g.quad(a, b, q, p, col, s); g.quad(b, a, p, q, shade(col, -0.07), s) }
}
const pennant = (g, x, y, z, c) => leaf(g, [x, y, z], [x, y - 0.5, z], [x, y - 0.2, z + 1.3], c, { plain: true, sway: 0.05, swayTop: 0.2 })
export function sailboat(k, c = 0xfdf4e3, h = 0x3f7f98, o = {}) {
  const g = k.g, two = o.masts === 2, stripe = o.stripe ?? 0xe58a5a
  hull(g, two ? 7.4 : 5.6, two ? 1.5 : 1.22, 0.86, h, 0xfaf0dc)
  g.box(0, 0.6, two ? 1.5 : 1.1, 1.3, 0.72, 1.4, 0xf4e6cc, { top: shade(h, 0.1) }); for (const s of [-1, 1]) g.box(s * 0.66, 0.84, two ? 1.5 : 1.1, 0.03, 0.24, 0.9, 0x4b6c80, { lid: false })
  for (const [z, H] of two ? [[-1.4, 7.6], [1.9, 5.4]] : [[-0.4, 6.9]]) { g.drum(0, 0.5, z, 0.1, 0.06, H, 6, 0x7b5340); g.box(0, 1.34, z + H * 0.2, 0.09, 0.09, H * 0.4, 0x7b5340); cloth(g, z + 0.1, z + H * 0.42, 1.5, H + 0.2, 0.5, c, stripe); pennant(g, 0, H + 0.6, z, 0xd9553f) }
  cloth(g, (two ? -1.4 : -0.4) - 0.12, two ? -4 : -2.95, 1.3, 5.6, 0.42, c, shade(c, -0.05), 4, 0.05)
}
export function trawler(k, h = 0xb8503a) {
  const g = k.g
  hull(g, 6.8, 1.6, 1.1, h, 0xfaf0dc); g.box(0, 0.8, 0.9, 2, 1.7, 2.2, 0xfbf3e2, { pat: PAT.windows, top: shade(h, 0.1) }); g.box(0, 2.5, 0.9, 2.5, 0.16, 2.7, h); g.drum(0.5, 2.6, 1.5, 0.26, 0.22, 1, 8, 0x3f4a5c, { stripe: 0x55627a })
  g.drum(0, 0.8, -1.2, 0.1, 0.07, 4.4, 6, 0x7b5340); g.quad([-0.04, 1.6, -1.2], [0.04, 1.6, -1.2], [0.04, 4.4, -3.6], [-0.04, 4.4, -3.6], 0x7b5340, { plain: true }); g.quad([0.04, 1.6, -1.2], [-0.04, 1.6, -1.2], [-0.04, 4.4, -3.6], [0.04, 4.4, -3.6], 0x7b5340, { plain: true }); pennant(g, 0, 5.3, -1.2, 0xf0b429)
  for (const s of [-1, 1]) for (const z of [-0.6, 0.6, 1.8]) g.drum(s * 1.56, 0.35, z, 0.22, 0.22, 0.44, 7, 0xe8843c)
}

/* ---------- between the houses ---------- */
export function steps(k, h, w = 2.4, c = 0xe9d8b6) { // climbs toward +z
  const n = Math.max(2, Math.round(h / 0.55)); for (let i = 0; i < n; i++) k.g.box(0, 0, -0.35 + i * 0.7, w, ((i + 1) * h) / n, 0.7, i % 2 ? c : shade(c, 0.12), { top: shade(c, 0.3), lid: true })
}
export function fence(k, n, c = 0xf4e6cc) {
  const g = k.g; for (let i = 0; i <= n; i++) { g.box(i * 1.5, 0, 0, 0.18, 1.15, 0.18, c, { lid: false }); g.tri([i * 1.5 - 0.14, 1.15, 0.1], [i * 1.5 + 0.14, 1.15, 0.1], [i * 1.5, 1.42, 0], c, { plain: true }) } for (const y of [0.42, 0.85]) g.box((n * 1.5) / 2, y, 0, n * 1.5, 0.14, 0.08, shade(c, -0.08))
}
export function wall(k, n, c = 0xd9c39c) { for (let i = 0; i < n; i++) k.g.box(i * 1.8, 0, 0, 1.76, 0.8 + (i % 2) * 0.16, 0.6, shade(c, ((i * 7) % 5) * 0.04 - 0.08), { pat: PAT.brick, top: shade(c, 0.3) }) }
export function hedge(k, n, c = 0x6f9455) { for (let i = 0; i < n; i++) { k.g.drum(i * 1.1, 0, 0, 0.62, 0.72, 0.62, 7, shade(c, -0.1), { lid: false }); k.g.drum(i * 1.1, 0.62, 0, 0.72, 0.34, 0.36, 7, i % 2 ? c : shade(c, 0.1)) } }
export function flowerbed(k, r, cols) {
  const g = k.g, pts = blob(k.r, r, r * 0.7, 9, 0.24); g.slab(pts, 0, 0.1, shade(cols[0], -0.12), 0x7d9a58, { ao: 0.9 })
  for (let i = 0; i < 9; i++) { const a = k.r() * 6.28, d = Math.sqrt(k.r()) * r * 0.62, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7, h = 0.35 + k.r() * 0.4, c = pick(k.r, cols); for (let j = 0; j < 3; j++) { const t = j * 1.05; leaf(g, [x - Math.cos(t) * 0.24, 0.08 + h, z - Math.sin(t) * 0.24], [x + Math.cos(t) * 0.24, 0.08 + h, z + Math.sin(t) * 0.24], [x, 0.1, z], c, { plain: true, sway: 0.1, swayTop: 0 }) } }
}
/** A plot in rows: cabbages, vines or furrows. */
export function plot(k, w, d, kind, a, b) {
  const g = k.g, n = Math.max(3, Math.round(w / 1.5))
  g.slab([[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]], 0, 0.14, 0xb98a5e, 0x8f6644, { ao: 0.9 })
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n), c = i % 2 ? a : b
    if (kind === 'rows') { g.quad([x + 0.42, 0.14, d / 2 - 0.3], [x + 0.42, 0.14, -d / 2 + 0.3], [x, 0.72, -d / 2 + 0.3], [x, 0.72, d / 2 - 0.3], c, { pat: PAT.rays, swayTop: 0.06 }); g.quad([x - 0.42, 0.14, -d / 2 + 0.3], [x - 0.42, 0.14, d / 2 - 0.3], [x, 0.72, d / 2 - 0.3], [x, 0.72, -d / 2 + 0.3], shade(c, -0.12), { pat: PAT.rays, swayTop: 0.06 }) } else for (let j = 0; j < 4; j++) { const z = -d / 2 + (j + 0.5) * (d / 4); g.drum(x, 0.14, z, 0.18, 0.52, 0.36, 6, c, { lid: false }); g.drum(x, 0.5, z, 0.52, 0, 0.2, 6, shade(c, 0.2), { plain: true }) }
  }
}
export function rocks(k, c = 0xcdb391) { for (let i = 0; i < 4; i++) { const a = k.r() * 6.28, d = i ? 0.7 + k.r() * 0.9 : 0, s = i ? 0.35 + k.r() * 0.45 : 0.95; k.at(Math.cos(a) * d, 0, Math.sin(a) * d, a, s, () => { const p = blob(k.r, 1, 0.8, 7, 0.4), q = shade(c, k.r() * 0.16 - 0.08); k.g.slab(p, -0.2, 0.75, shade(q, 0.12), shade(q, -0.1)); k.g.slab(p.map(([x, z]) => [x * 0.62 + 0.1, z * 0.62]), 0.55, 0.42, shade(q, 0.24), q) }) } }
export function reeds(k, c = 0x7f9b5e) { const g = k.g; for (let i = 0; i < 8; i++) { const a = k.r() * 6.28, d = k.r() * 1.1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 1.2 + k.r() * 1.2, q = i % 2 ? c : shade(c, 0.16); leaf(g, [x - 0.1, -0.1, z], [x + 0.1, -0.1, z], [x + (k.r() - 0.5) * 0.6, h, z + 0.1], q, { plain: true, swayTop: 0.24 }); if (i % 3 === 0) g.drum(x, h * 0.74, z, 0.1, 0.1, 0.5, 5, 0x8c5a3c, { sway: 0.16 }) } }
export function haystack(k, c = 0xecbf5e) { const g = k.g; g.drum(0, 0, 0, 1.35, 1.5, 0.9, 9, shade(c, -0.08), { lid: false, stripe: c }); g.drum(0, 0.9, 0, 1.5, 0.9, 0.9, 9, c, { lid: false, stripe: shade(c, 0.12) }); g.drum(0, 1.8, 0, 0.9, 0, 0.8, 9, shade(c, 0.1), { stripe: c }); k.post(0, 0, 0, 1.3, 2.4, 'leaf') }
export function lamp(k, c = 0x4a4252, light = 0xffd78c) { const g = k.g; g.drum(0, 0, 0, 0.26, 0.12, 0.4, 7, c); g.drum(0, 0.4, 0, 0.09, 0.07, 3, 6, c, { lid: false }); g.drum(0, 3.3, 0, 0.18, 0.34, 0.62, 6, light, { glow: 0.45, floor: true, lid: false }); g.drum(0, 3.92, 0, 0.46, 0, 0.42, 6, c, { floor: true }) }
export function snowman(k) { const g = k.g; g.drum(0, 0, 0, 0.85, 0.7, 0.9, 9, 0xf6fbfe); g.drum(0, 0.85, 0, 0.62, 0.46, 0.7, 9, 0xffffff); g.drum(0, 1.5, 0, 0.42, 0.28, 0.52, 9, 0xffffff); g.drum(0, 1.36, 0, 0.56, 0.5, 0.2, 9, 0xd9553f); g.drum(0, 2, 0, 0.5, 0.5, 0.07, 9, 0x3a3340); g.drum(0, 2.05, 0, 0.3, 0.3, 0.44, 9, 0x3a3340); leaf(g, [0, 1.84, 0.34], [0, 1.72, 0.34], [0, 1.76, 0.85], 0xe8843c, { plain: true }) }
