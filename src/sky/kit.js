/**
 * The cutting table: every building, tree and landmark, each with the shapes
 * the plane can hit. A piece is cut in its own space (y up, facing +z) and
 * placed by the chunk that wants it.
 */
import { Geo, PAT, blob, mixHex, shade } from './geo.js'

const pick = (r, list) => list[Math.floor(r() * list.length)]
const lerp = (a, b, t) => a + (b - a) * t

/** Collects geometry and hit shapes together so the two can never drift apart. */
export class Cut {
  constructor(rng, geo = new Geo(8192)) {
    this.g = geo
    this.r = rng
    this.hits = []
    this.gates = []
    this.movers = []
    this.lights = []
  }
  at(x, y, z, ry, s, fn) { this.g.at(x, y, z, ry, s, () => fn(this)); return this }
  /** Solid box centred on x,z standing on y. */
  solid(x, y, z, w, h, d, kind = 'wall') {
    const p = this.g.point(x, y, z), m = this.g.m, k = m[5]
    this.hits.push({ t: 0, x: p[0], z: p[2], y0: p[1], y1: p[1] + h * k, a: (w / 2) * k, b: (d / 2) * k, c: m[0], s: m[1], kind })
    return this
  }
  /** Solid upright drum, optionally oval. */
  post(x, y, z, r, h, kind = 'wall', rz = r) {
    const p = this.g.point(x, y, z), m = this.g.m, k = m[5]
    this.hits.push({ t: 1, x: p[0], z: p[2], y0: p[1], y1: p[1] + h * k, a: r * k, b: rz * k, c: m[0], s: m[1], kind })
    return this
  }
  /** An opening worth flying through. */
  gate(x, y, z, hw, hh, name, pay = 3) {
    const p = this.g.point(x, y, z), m = this.g.m
    this.gates.push({ x: p[0], y: p[1], z: p[2], hw: hw * m[5], hh: hh * m[5], c: m[0], s: m[1], name, pay, done: false })
    return this
  }
  /** A moving part, built once and shared: see MOVERS in actors.js */
  mover(kind, x, y, z, o = {}) {
    const p = this.g.point(x, y, z), m = this.g.m
    this.movers.push({ kind, x: p[0], y: p[1], z: p[2], ry: Math.atan2(m[1], m[0]) + (o.ry ?? 0), s: (o.s ?? 1) * m[5], o })
    return this
  }
  light(x, y, z, size, color) {
    const p = this.g.point(x, y, z)
    this.lights.push([p[0], p[1], p[2], size * this.g.m[5], color])
    return this
  }
  stamp(t) {
    this.g.stamp(t.g)
    const m = this.g.m
    for (const h of t.hits) {
      const p = this.g.point(h.x, h.y0, h.z)
      this.hits.push({ ...h, x: p[0], z: p[2], y0: p[1], y1: p[1] + (h.y1 - h.y0) * m[5], a: h.a * m[5], b: h.b * m[5], c: m[0] * h.c - m[1] * h.s, s: m[1] * h.c + m[0] * h.s })
    }
    for (const q of t.gates) { const p = this.g.point(q.x, q.y, q.z); this.gates.push({ ...q, x: p[0], y: p[1], z: p[2], hw: q.hw * m[5], hh: q.hh * m[5], c: m[0] * q.c - m[1] * q.s, s: m[1] * q.c + m[0] * q.s }) }
    for (const v of t.movers) { const p = this.g.point(v.x, v.y, v.z); this.movers.push({ ...v, x: p[0], y: p[1], z: p[2], ry: v.ry + Math.atan2(m[1], m[0]), s: v.s * m[5] }) }
    for (const l of t.lights) { const p = this.g.point(l[0], l[1], l[2]); this.lights.push([p[0], p[1], p[2], l[3] * m[5], l[4]]) }
    return this
  }
}

/* ---------- growing things ---------- */
export function roundTree(k, x, y, z, s, a = 0x7f9b5e, b = 0xa6bb72) {
  k.at(x, y, z, k.r() * 6, s, () => {
    const g = k.g
    g.drum(0, 0, 0, 0.28, 0.2, 2.2, 5, 0x8a6248, { lid: false })
    g.drum(0, 1.5, 0, 1.2, 1.75, 0.9, 8, shade(a, -0.12), { lid: false, floor: true, sway: 0.1, swayTop: 0.2, ao: 0.6 })
    g.drum(0, 2.4, 0, 1.75, 1.5, 1.0, 8, a, { lid: false, sway: 0.2, swayTop: 0.32 })
    g.drum(0, 3.4, 0, 1.5, 0.5, 0.95, 8, b, { sway: 0.32, swayTop: 0.42, spin: 0.3 })
  })
  k.post(x, y, z, 1.25 * s, 4 * s, 'leaf')
}
export function cypress(k, x, y, z, s, a = 0x4f7560) {
  k.at(x, y, z, k.r() * 6, s, () => {
    k.g.drum(0, 0, 0, 0.2, 0.2, 1, 5, 0x7a5a45, { lid: false })
    k.g.drum(0, 0.8, 0, 0.75, 0.95, 1.6, 7, shade(a, -0.1), { lid: false, floor: true, stripe: shade(a, 0.06) })
    k.g.drum(0, 2.4, 0, 0.95, 0, 5.4, 7, a, { stripe: shade(a, 0.12), sway: 0, swayTop: 0.5 })
  })
  k.post(x, y, z, 0.75 * s, 7 * s, 'leaf')
}
export function pine(k, x, y, z, s, a = 0x2f6470, snow = 0xeaf6fb) {
  k.at(x, y, z, k.r() * 6, s, () => {
    const g = k.g
    g.drum(0, 0, 0, 0.3, 0.25, 1.3, 5, 0x6b4f49, { lid: false })
    for (let i = 0; i < 4; i++) {
      const r = 2.3 - i * 0.48, h = 1.1 + i * 1.45
      g.drum(0, h, 0, r, 0, 2.5, 7, i % 2 ? shade(a, 0.08) : a, { floor: true, spin: i * 0.4, sway: i * 0.06, swayTop: 0.1 + i * 0.09, ao: 0.65 })
      if (snow) g.drum(0, h + 1.2, 0, r * 0.54, 0, 1.36, 7, snow, { spin: i * 0.4, sway: 0.05 + i * 0.07, swayTop: 0.1 + i * 0.09, ao: 0.95 })
    }
  })
  k.post(x, y, z, 1.35 * s, 7.4 * s, 'leaf')
}
export function bush(k, x, y, z, s, a = 0x8aa565) {
  k.g.at(x, y, z, k.r() * 6, s, (g) => { g.drum(0, 0, 0, 1, 1.1, 0.5, 7, shade(a, -0.1), { lid: false }); g.drum(0, 0.5, 0, 1.1, 0.4, 0.6, 7, a) })
}

/** Stacked sheets, like a contour map: the world's hills, islands and rocks. */
export function stack(k, x, y, z, rx, rz, levels, h, colors, o = {}) {
  const n = o.n ?? 11
  const pts = blob(k.r, 1, 1, n, o.wobble ?? 0.26)
  let px = 0, pz = 0
  for (let i = 0; i < levels; i++) {
    const t = i / levels, sh = 1 - Math.pow(t, o.curve ?? 1.15) * (o.taper ?? 0.8)
    if (i) { px += (k.r() - 0.5) * rx * 0.08; pz += (k.r() - 0.5) * rz * 0.08 }
    const ring = pts.map(([a, b]) => { const j = 1 + (k.r() - 0.5) * 0.08; return [px + a * rx * sh * j, pz + b * rz * sh * j] })
    const c = colors[Math.min(colors.length - 1, Math.floor((i / Math.max(1, levels - 1)) * (colors.length - 0.01)))]
    k.g.at(x, y + i * h, z, 0, 1, (g) => g.slab(ring, 0, h, i === levels - 1 ? (o.cap ?? shade(c, 0.12)) : shade(c, 0.08), shade(c, -0.08), { pat: o.topPat ?? 0, ao: 0.6 }))
    if (o.solid !== false && (i % 2 === 0 || h > 1.6)) k.post(x + px, y + i * h, z + pz, rx * sh * 0.95, h * (h > 1.6 ? 1 : 2), 'rock', rz * sh * 0.95)
  }
  return { x: x + px, z: z + pz, y: y + levels * h, rx: rx * (1 - Math.pow((levels - 1) / levels, 1.15) * 0.8), rz: rz * 0.3 }
}

export function cloud(k, x, y, z, s, a = 0xffffff, b = 0xe9ddd6) {
  k.g.at(x, y, z, 0, s, (g) => {
    const n = 3
    for (let i = 0; i < n; i++) {
      const w = 5.4 - i * 1.3, pts = [[-w, 0], [w, 0]], m = 5 - i
      for (let j = 0; j <= m * 3; j++) {
        const t = j / (m * 3), ang = t * Math.PI
        const lump = 1 + 0.24 * Math.abs(Math.sin(t * Math.PI * m + i))
        pts.push([Math.cos(ang) * w * (0.92 + 0.08 * lump), 0.2 + Math.sin(ang) * (2.7 - i * 0.55) * lump])
      }
      g.card(pts, i * 0.5, 0.12, i === n - 1 ? a : mixHex(b, a, i / n), { center: [0, 0.8], aoIn: 0.97 })
    }
  })
}

/* ---------- Paper City ---------- */
const WALLS = [0xf4e4c8, 0xf0d2ae, 0xe9b998, 0xf7ecd8, 0xdfc7a6, 0xe8a98c, 0xd9d2bf, 0xf2c9a0]
const ROOFS = [0xc75f3c, 0xb94f35, 0xd67a4a, 0xa84a3a, 0xcf6a43]
export function house(k, o = {}) {
  const r = k.r, g = k.g
  const w = o.w ?? lerp(4.6, 7, r()), d = o.d ?? lerp(4.6, 7, r()), h = o.h ?? lerp(4.5, 9, r())
  const wall = o.wall ?? pick(r, WALLS), roof = o.roof ?? pick(r, ROOFS), rh = lerp(1.7, 2.6, r())
  g.seed = (r() * 255) | 0
  g.box(0, 0, 0, w, h, d, wall, { pat: PAT.windows, side: shade(wall, -0.06), lid: false })
  g.box(0, 0, 0, w + 0.24, 0.7, d + 0.24, shade(wall, -0.25), { top: shade(wall, -0.1) })
  const turn = r() < 0.5
  g.gable(0, h, 0, turn ? d : w, rh, turn ? w : d, roof, { turn, end: wall, over: 0.45 })
  g.box((r() - 0.5) * w * 0.5, h + rh * 0.35, (r() - 0.5) * d * 0.4, 0.7, 1.7, 0.7, shade(wall, -0.18), { top: 0x6d4b41 })
  if (r() < 0.55) { // awning
    const c = pick(r, [0xd9694a, 0x4e8294, 0xe2b04f, 0x7c9a62])
    for (let i = 0; i < 4; i++) { const u = -w * 0.38 + i * w * 0.19; g.quad([u, 2.1, d / 2 + 1.3], [u + w * 0.19, 2.1, d / 2 + 1.3], [u + w * 0.19, 2.8, d / 2], [u, 2.8, d / 2], i % 2 ? 0xfaf0dd : c, { plain: true }) }
  }
  k.solid(0, 0, 0, w, h + rh * 0.55, d, 'house')
}
export function belltower(k, h = 24) {
  const g = k.g, c = 0xf3dfbe
  g.box(0, 0, 0, 5.4, 1, 5.4, shade(c, -0.2))
  g.box(0, 1, 0, 4.6, h - 8, 4.6, c, { pat: PAT.brick, side: shade(c, -0.07), lid: false })
  g.box(0, h - 7, 0, 5.3, 0.6, 5.3, shade(c, 0.25))
  for (const [a, b] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) g.box(a, h - 6.4, b, 0.8, 4.2, 0.8, c)
  g.drum(0, h - 5, 0, 0.85, 0.4, 1.4, 8, 0xd9a441, { floor: true, glow: 0.1 })
  g.box(0, h - 2.2, 0, 5.5, 0.6, 5.5, shade(c, 0.25))
  g.drum(0, h - 1.6, 0, 3.5, 0, 5.4, 4, 0xbb5638, { spin: Math.PI / 4, pat: PAT.tiles })
  g.drum(0, h + 3.6, 0, 0.12, 0.08, 1.9, 4, 0xe4b85a)
  g.at(0, h - 11, 2.34, 0, 1, () => { const p = []; for (let i = 0; i < 14; i++) p.push([Math.cos((i / 14) * 6.283) * 1.5, Math.sin((i / 14) * 6.283) * 1.5]); g.card(p, 0.05, 0.16, 0xfffaf0, { center: [0, 0], edge: 0x7a4b38 }); g.quad([-0.09, 0, 0.2], [0.09, 0, 0.2], [0.05, 1.15, 0.2], [-0.05, 1.15, 0.2], 0x3a3340); g.quad([0, -0.08, 0.2], [0.8, -0.05, 0.2], [0.8, 0.05, 0.2], [0, 0.08, 0.2], 0x3a3340) })
  k.solid(0, 0, 0, 4.7, h + 1, 4.7, 'tower')
}
export function dome(k) {
  const g = k.g, c = 0xf7ead2, r = 0x6fa3a0
  g.box(0, 0, 0, 13, 9, 11, c, { pat: PAT.windows, side: shade(c, -0.07) })
  g.gable(0, 9, 5.2, 13, 3, 1.4, 0xc4603e, { end: c })
  g.drum(0, 9, -1, 4.6, 4.6, 3, 12, shade(c, -0.03), { pat: PAT.windows, lid: false })
  const pr = [[4.9, 0], [4.5, 1.8], [3.6, 3.3], [2.2, 4.4], [0.7, 5]]
  for (let i = 0; i < pr.length - 1; i++) g.drum(0, 12 + pr[i][1], -1, pr[i][0], pr[i + 1][0], pr[i + 1][1] - pr[i][1], 12, r, { stripe: shade(r, 0.14), lid: false, ao: 0.95 })
  g.drum(0, 17, -1, 0.7, 0.5, 1.6, 6, 0xf2d999); g.drum(0, 18.6, -1, 0.6, 0, 1.3, 6, 0xd9a441)
  k.solid(0, 0, 0, 13, 10, 11, 'house'); k.post(0, 9, -1, 4.6, 7.5, 'house')
}
/** A many-arched wall right across the valley. Openings are generous; the middle one pays most. */
export function aqueduct(k, { span = 12, h = 25, open = 17, count = 7, color = 0xecd3aa, name = 'aqueduct', pat = PAT.brick, thick = 3.6, water = true } = {}) {
  const g = k.g, iw = span - 3
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * span
    g.arch(x, 0, 0, span + 0.02, h - 3, thick, iw, open, color, { pat, inner: shade(color, -0.34) })
    k.solid(x - span / 2, 0, 0, 3, open - iw / 2 + 1, thick, 'wall')
    k.gate(x, open * 0.5, 0, iw / 2, open / 2, name, i === (count - 1) / 2 ? 4 : 3)
    // spandrels: two stepped blocks follow the curve closely enough to feel fair
    k.solid(x - iw / 2 + 0.7, open - iw / 2 + 1, 0, 1.6, h - open + iw / 2 - 1, thick); k.solid(x + iw / 2 - 0.7, open - iw / 2 + 1, 0, 1.6, h - open + iw / 2 - 1, thick)
  }
  const W = count * span
  k.solid(W / 2, 0, 0, 3, h, thick); k.solid(0, open + 0.4, 0, W, h - open - 0.4, thick)
  g.box(0, h - 3, 0, W + 1, 0.8, thick + 1, shade(color, 0.25))
  g.box(0, h - 2.2, thick / 2, W + 1, 2, 0.6, color, { pat }); g.box(0, h - 2.2, -thick / 2, W + 1, 2, 0.6, color, { pat })
  if (water) g.quad([-W / 2, h - 1, thick / 2], [W / 2, h - 1, thick / 2], [W / 2, h - 1, -thick / 2], [-W / 2, h - 1, -thick / 2], 0x5eaebc, { plain: true })
}
export function bridge(k, w = 26, y = 8, color = 0xe4c49b) {
  const g = k.g
  g.arch(0, 0, 0, w, y, 5, w - 9, y - 1.6, color, { pat: PAT.brick, inner: shade(color, -0.35), seg: 10 })
  g.box(0, y, 2.4, w + 2, 1, 0.5, shade(color, 0.2)); g.box(0, y, -2.4, w + 2, 1, 0.5, shade(color, 0.2))
  for (let i = -2; i <= 2; i++) { g.drum(i * w * 0.22, y + 1, 2.4, 0.1, 0.1, 1.8, 4, 0x55454d); g.drum(i * w * 0.22, y + 2.7, 2.4, 0.34, 0.2, 0.6, 5, 0xffd78c, { glow: 0.35, floor: true }) }
  k.solid(0, y - 1.4, 0, w, 2.6, 5.2); k.solid(-w / 2 + 2, 0, 0, 5, y, 5); k.solid(w / 2 - 2, 0, 0, 5, y, 5)
  k.gate(0, (y - 1.6) / 2, 0, (w - 9) / 2, (y - 1.6) / 2, 'low bridge', 5)
}
export function bunting(k, x0, y0, z0, x1, y1, z1, n = 12, sag = 2.2) {
  const g = k.g, cols = [0xd9694a, 0xf6e3b4, 0x4e8f9c, 0xe7a53f, 0x8aa565]
  let p = null
  for (let i = 0; i <= n; i++) {
    const t = i / n, q = [lerp(x0, x1, t), lerp(y0, y1, t) - Math.sin(t * Math.PI) * sag, lerp(z0, z1, t)]
    if (p) {
      g.quad([p[0], p[1] - 0.05, p[2]], [q[0], q[1] - 0.05, q[2]], [q[0], q[1] + 0.05, q[2]], [p[0], p[1] + 0.05, p[2]], 0x6d5148, { plain: true })
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 1.3, (p[2] + q[2]) / 2]
      g.tri([p[0], p[1], p[2]], m, [q[0], q[1], q[2]], cols[i % 5], { sway: 0.05, swayTop: 0 }); g.tri([q[0], q[1], q[2]], m, [p[0], p[1], p[2]], cols[i % 5], { sway: 0.05, swayTop: 0 })
    }
    p = q
  }
}
export function rowboat(k, c = 0x9c5a40) {
  const g = k.g, P = [[-0.9, 1.8], [0.9, 1.8], [1, -0.6], [0, -2.6], [-1, -0.6]].reverse()
  g.slab(P, 0, 0.75, shade(c, -0.35), c, {}); g.box(0, 0.6, 0.4, 1.7, 0.18, 0.4, 0xe9cfa5)
}

/* ---------- Cloud Harbor ---------- */
export function lighthouse(k, h = 26) {
  const g = k.g
  for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6; g.drum(0, a * h * 0.78, 0, lerp(3, 2, a), lerp(3, 2, b), h * 0.13, 10, i % 2 ? 0xfaf3e6 : 0xd2553f, { lid: false, ao: 0.95 }) }
  g.drum(0, h * 0.78, 0, 2.9, 2.9, 0.5, 10, 0xfaf3e6); g.drum(0, h * 0.78 + 0.5, 0, 1.5, 1.5, 2.4, 8, 0xffe9a8, { glow: 0.9 })
  g.drum(0, h * 0.78 + 2.9, 0, 2.2, 0, 2.4, 10, 0xb8452f, { floor: true })
  g.box(3.6, 0, 1.4, 4, 3, 3.6, 0xf7efdf, { pat: PAT.windows, lid: false }); g.gable(3.6, 3, 1.4, 4, 1.6, 3.6, 0x4a87a0)
  k.post(0, 0, 0, 2.7, h, 'tower'); k.solid(3.6, 0, 1.4, 4, 4, 3.6, 'house'); k.light(0, h * 0.78 + 1.7, 0, 9, 0xffe3a0)
  k.mover('beam', 0, h * 0.78 + 1.7, 0, {})
}
export function seaArch(k, o = {}) {
  const g = k.g, c = o.color ?? 0xd8b48c, w = o.w ?? 34, h = o.h ?? 28, iw = o.iw ?? 17, ih = o.ih ?? 19, N = 18
  // Points round the opening and round the outside, foot to foot.
  const hole = (t, grow) => { const r = iw / 2 + grow, sp = ih - iw / 2; if (t < 0.2) return [-r, -1 + (sp + 1) * (t / 0.2)]; if (t > 0.8) return [r, -1 + (sp + 1) * ((1 - t) / 0.2)]; const a = ((t - 0.2) / 0.6) * Math.PI; return [-Math.cos(a) * r, sp + Math.sin(a) * r] }
  const bumps = Array.from({ length: N + 1 }, () => k.r())
  const L = 5
  for (let i = 0; i < L; i++) { // sheets laid one behind the other, the middle ones tallest
    const z0 = -6 + (i * 12) / L, d = 12 / L - 0.15, mid = 1 - Math.abs(i - 2) / 2, cc = shade(c, [-0.02, 0.06, -0.06, 0.04, 0.14][i])
    const out = (j) => { const t = j / N, a = t * Math.PI, sq = Math.pow(Math.abs(Math.cos(a)), 0.55) * Math.sign(Math.cos(a)), hh = h - 3 + mid * 3 + bumps[(j + i * 3) % (N + 1)] * 2.4; return [-sq * (w / 2 + mid * 1.4 + bumps[(j * 2 + i) % (N + 1)] * 1.2) * (j === 0 || j === N ? 1.08 : 1), j === 0 || j === N ? -1 : -1 + Math.pow(Math.sin(a), 0.5) * (hh + 1)] }
    for (let j = 0; j < N; j++) {
      const p = hole(j / N, i === 4 ? 0.8 : i * 0.12), q = hole((j + 1) / N, i === 4 ? 0.8 : i * 0.12), a = out(j), b = out(j + 1), f = z0 + d, e = { plain: true, pat: o.pat }
      g.quad([...p, f], [...q, f], [...b, f], [...a, f], cc, e); g.quad([...q, z0], [...p, z0], [...a, z0], [...b, z0], shade(cc, -0.1), e)
      g.quad([...q, f], [...p, f], [...p, z0], [...q, z0], shade(cc, -0.3), { strip: true })
      g.quad([...a, f], [...b, f], [...b, z0], [...a, z0], j > 3 && j < N - 4 && o.green !== false ? (o.leaf ?? 0x8fb573) : shade(cc, 0.1), { strip: true })
    }
  }
  const leg = (w - iw) / 2
  for (const s of [-1, 1]) { k.solid((s * (iw + leg)) / 2, -1, 0, leg, h - 4, 12, 'rock'); k.solid(s * (iw / 2 - 1), ih - iw * 0.3, 0, 2.4, iw * 0.3, 12, 'rock') }
  k.solid(0, ih, 0, w * 0.8, h - ih, 12, 'rock')
  k.gate(0, ih * 0.48, 0, iw / 2, ih * 0.5, o.name ?? 'sea arch', o.pay ?? 4)
  if (o.green !== false) for (let i = 0; i < 4; i++) bush(k, -w * 0.22 + i * w * 0.15, h - 0.6, (k.r() - 0.5) * 4, 1.2 + k.r(), o.leaf ?? 0x7aa268)
}
export function galleon(k) {
  const g = k.g, hull = 0x9a5b3e
  const prof = (y, w, l) => [[-w, l * 0.62], [w, l * 0.62], [w, -l * 0.35], [0, -l], [-w, -l * 0.35]].reverse().map(([a, b]) => [a, b, y])
  const a = prof(0, 3, 13), b = prof(3, 4.2, 15), c = prof(5, 4.4, 15.6)
  for (const [p, q, col] of [[a, b, hull], [b, c, 0xe9c98f]]) for (let i = 0; i < 5; i++) { const m = p[i], n = p[(i + 1) % 5], o = q[(i + 1) % 5], t = q[i]; g.quad([m[0], m[2], m[1]], [n[0], n[2], n[1]], [o[0], o[2], o[1]], [t[0], t[2], t[1]], col, { pat: PAT.planks }) }
  g.slab(c.map((p) => [p[0] * 0.98, p[1] * 0.98]), 4, 0.3, 0xc99663, hull, { pat: PAT.planks })
  g.box(0, 4, 7.6, 7.4, 3.6, 4.4, hull, { pat: PAT.windows, top: 0xd8a873 })
  for (const [z, h] of [[4.5, 23], [-5, 25]]) {
    g.drum(0, 4, z, 0.35, 0.22, h, 6, 0x7b5340); g.drum(0, 4 + h, z, 1, 0.8, 0.9, 6, 0x9a5b3e, { floor: true })
    for (let i = 0; i < 3; i++) {
      const w = 6.4 - i * 1.5, y = 8 + i * 6.3, H = 5.4 - i * 0.6
      g.box(0, y + H, z, w * 2 + 1, 0.3, 0.3, 0x7b5340)
      const N = 6; for (let j = 0; j < N; j++) { const u0 = j / N, u1 = (j + 1) / N, bow = (u) => z - 0.4 - Math.sin(u * Math.PI) * 1.9; const L = (u) => (u - 0.5) * 2 * w; const st = (j + i) % 2 ? 0xfdf3df : 0xf2dcb8
        g.quad([L(u0), y, bow(u0)], [L(u1), y, bow(u1)], [L(u1) * 0.92, y + H, z - 0.2], [L(u0) * 0.92, y + H, z - 0.2], st, { sway: 0.06 }); g.quad([L(u1), y, bow(u1)], [L(u0), y, bow(u0)], [L(u0) * 0.92, y + H, z - 0.2], [L(u1) * 0.92, y + H, z - 0.2], shade(st, -0.08), { sway: 0.06 }) }
    }
    k.solid(0, 8, z - 0.8, 12, 5.6, 2.4, 'sail'); k.solid(0, 14, z - 0.8, 9.4, 5.4, 2.4, 'sail'); k.solid(0, 20, z - 0.8, 6.4, 5, 2.4, 'sail')
  }
  k.solid(0, 0, 0, 8, 5, 26, 'boat'); k.solid(0, 4, 7.6, 7.4, 3.6, 4.4, 'boat')
  
}
export function crane(k, h = 26, c = 0xe08a3c) {
  const g = k.g
  for (const x of [-8, 8]) for (const z of [-3, 3]) g.box(x, 0, z, 1.1, h, 1.1, c, { pat: PAT.checks })
  for (const z of [-3, 3]) { g.box(0, h * 0.62, z, 16, 0.8, 0.8, shade(c, -0.1)); g.box(0, h, z, 40, 1.3, 1, c) }
  for (let i = -4; i <= 4; i++) g.box(i * 4.6, h, 0, 0.6, 0.6, 6, shade(c, -0.15))
  g.box(5, h + 1.3, 0, 4, 3, 5, 0xf5ead4, { pat: PAT.windows, top: 0x4a87a0 })
  k.solid(-8, 0, 0, 1.4, h, 7); k.solid(8, 0, 0, 1.4, h, 7); k.solid(0, h, 0, 40, 1.6, 7); k.solid(0, h * 0.62, 0, 16, 0.8, 7)
  k.gate(0, h * 0.3, 0, 7, h * 0.3, 'cargo crane', 4)
  k.mover('hook', -14, h, 0, { len: 11 })
}
export function pier(k, len = 26) {
  const g = k.g
  for (let i = 0; i < len / 2.4; i++) g.box(0, 1.3, -i * 2.4, 5, 0.3, 2.2, i % 2 ? 0xd2a878 : 0xc39867)
  for (let i = 0; i < len / 6; i++) for (const x of [-2.3, 2.3]) g.drum(x, -1, -i * 6, 0.28, 0.28, 3.4, 6, 0x7b5340)
  k.solid(0, 0, -len / 2, 5, 1.7, len)
}
export function sailboatT(k, c = 0xf8f0df, h = 0x3f7f98) {
  const g = k.g
  rowboat(k, h); g.drum(0, 0.6, 0, 0.1, 0.07, 6.4, 5, 0x7b5340)
  g.tri([0.12, 1.3, -0.1], [0.12, 1.3, 2.8], [0.12, 6.8, 0], c, { sway: 0.03 }); g.tri([0.12, 1.3, 2.8], [0.12, 1.3, -0.1], [0.12, 6.8, 0], c)
  g.tri([-0.1, 1.2, -2.3], [-0.1, 1.2, -0.3], [-0.1, 5.6, -0.2], 0xe58a5a); g.tri([-0.1, 1.2, -0.3], [-0.1, 1.2, -2.3], [-0.1, 5.6, -0.2], 0xe58a5a)
}

/* ---------- Storm Scrapyard ---------- */
const SCRAP = [0xa2688f, 0xd98a6c, 0x5f86b0, 0xe0b566, 0xb8536a, 0x4f7f8c, 0x7b62a8]
export function ream(k, h = 14) {
  let y = 0
  const w = lerp(6.4, 8.6, k.r()), d = w * 0.76
  while (y < h) { // fat old books, spines every which way
    const t = lerp(1.3, 2.7, k.r()), c = pick(k.r, SCRAP), a = (k.r() - 0.5) * 0.5 + (k.r() < 0.5 ? Math.PI : 0), u = (k.r() - 0.5) * 1.1, sc = lerp(0.8, 1, k.r())
    k.at(u, y, 0, a, 1, () => {
      const g = k.g, W = w * sc, D = d * sc
      g.box(0, 0, 0, W, 0.24, D, c, { floor: true, topPat: 0 }); g.box(0, 0.24, 0, W - 0.5, t - 0.48, D - 0.5, 0xf3e6cf, { pat: PAT.planks, lid: false }); g.box(0, t - 0.24, 0, W, 0.24, D, c, { floor: true, top: shade(c, 0.1) })
      g.box(0, 0.24, D / 2 - 0.12, W, t - 0.48, 0.24, shade(c, -0.06), { lid: false }); for (const x of [-0.3, 0.3]) g.box(x * W, 0.2, D / 2 + 0.02, 0.3, t - 0.4, 0.1, 0xe5c274, { lid: false })
    })
    y += t
  }
  k.solid(0, 0, 0, w, y, w * 0.8, 'scrap')
  return y
}
export function pencil(k, h = 24, c = 0xe5b13d) {
  const g = k.g
  g.drum(0, 0, 0, 1.6, 1.6, h - 5, 6, c, { stripe: shade(c, -0.1), lid: false, ao: 0.8 })
  g.drum(0, h - 5, 0, 1.6, 0.42, 3.8, 6, 0xf0d3a4, { lid: false, ao: 1 }); g.drum(0, h - 1.2, 0, 0.42, 0, 1.2, 6, 0x33304a)
  k.post(0, 0, 0, 1.6, h - 1, 'tower')
}
/** A roll of tape standing on edge: the best hole in the scrapyard. */
export function tapeRoll(k, R = 12, ir = 7.4, d = 6, c = 0xd9a45c) {
  const g = k.g, N = 20
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832
    const p = (ang, r, z) => [Math.cos(ang) * r, R + Math.sin(ang) * r, z]
    const f = d / 2, m = (R + ir) / 2 - 0.8
    g.quad(p(a, R, f), p(a, R, -f), p(b, R, -f), p(b, R, f), c, { plain: true, pat: PAT.rays })
    g.quad(p(a, ir, -f), p(a, ir, f), p(b, ir, f), p(b, ir, -f), 0x8a6652, { plain: true })
    g.quad(p(a, m, f), p(a, R, f), p(b, R, f), p(b, m, f), shade(c, 0.18), { plain: true }); g.quad(p(b, m, -f), p(b, R, -f), p(a, R, -f), p(a, m, -f), shade(c, 0.1), { plain: true })
    g.quad(p(a, ir, f), p(a, m, f), p(b, m, f), p(b, ir, f), 0xf0e2cb, { plain: true }); g.quad(p(b, ir, -f), p(b, m, -f), p(a, m, -f), p(a, ir, -f), 0xe2d0b4, { plain: true })
  }
  const w = R - ir
  k.solid(-R + w / 2, R - ir * 0.7, 0, w, ir * 1.4, d); k.solid(R - w / 2, R - ir * 0.7, 0, w, ir * 1.4, d)
  k.solid(0, 0, 0, R * 1.3, w + 0.2, d); k.solid(0, R + ir - 0.2, 0, R * 1.3, w, d)
  for (const s of [-1, 1]) { k.solid(s * R * 0.62, w * 0.6, 0, w * 1.1, w, d); k.solid(s * R * 0.62, R + ir * 0.62, 0, w * 1.1, w, d) }
  k.gate(0, R, 0, ir * 0.86, ir * 0.86, 'tape roll', 6)
}
export function gearT(k, R = 8, c = 0xb9785f) {
  const g = k.g, N = 12, pts = []
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, w = 6.2832 / N; for (const [f, r] of [[0, R], [0.32, R], [0.42, R * 0.83], [0.9, R * 0.83]]) pts.push([Math.cos(a + w * f) * r, Math.sin(a + w * f) * r]) }
  g.card(pts, 0, 1.4, c, { center: [0, 0], edge: shade(c, 0.2) })
  const ring = (r, z, col) => { const p = []; for (let i = 0; i < 16; i++) p.push([Math.cos((i / 16) * 6.2832) * r, Math.sin((i / 16) * 6.2832) * r]); g.card(p, z, 0.5, col, { center: [0, 0] }) }
  ring(R * 0.6, 0.9, shade(c, -0.14)); ring(R * 0.22, 1.2, 0xe9cf9c)
}
export function scrapHeap(k, s = 1) {
  for (let i = 0; i < 7; i++) {
    const a = k.r() * 6.28, d = k.r() * 4 * s, c = pick(k.r, SCRAP)
    k.at(Math.cos(a) * d, (1 - d / (4 * s + 0.1)) * 1.6 * s, Math.sin(a) * d, k.r() * 6, s, () => k.g.box(0, 0, 0, lerp(1.6, 4, k.r()), lerp(1, 2.6, k.r()), lerp(1.6, 3, k.r()), c, { pat: pick(k.r, [PAT.print, PAT.checks, PAT.rays, 0]), top: shade(c, 0.15) }))
  }
  k.post(0, 0, 0, 3.6 * s, 3 * s, 'scrap')
}
export function rulerBridge(k, w = 70, y = 15) {
  const g = k.g
  k.g.box(0, y, 0, w, 1, 5, 0xf0cf74, { pat: PAT.rays, top: 0xf6de98, floor: true })
  for (const x of [-w / 2 + 6, 0, w / 2 - 6]) { k.at(x, 0, 0, 0, 1, () => ream(k, y - 0.4)) }
  void g
  k.solid(0, y, 0, w, 1, 5); k.gate(-w / 4, y * 0.5, 0, w / 4 - 6, y * 0.45, 'ruler bridge', 4); k.gate(w / 4, y * 0.5, 0, w / 4 - 6, y * 0.45, 'ruler bridge', 4)
}

/* ---------- Golden Fold ---------- */
const MESA = [0xa84f3f, 0xc2634a, 0xd67d52, 0xe7a067, 0xf2c283]
export const mesa = (k, x, z, rx, rz, h) => stack(k, x, 0, z, rx, rz, Math.max(3, Math.round(h / 3.2)), 3.2, MESA, { taper: 0.34, curve: 1.6, n: 12, cap: 0xf6d39a, topPat: PAT.grass, wobble: 0.22 })
export function windmill(k) {
  const g = k.g
  g.drum(0, 0, 0, 3.4, 2.2, 13, 8, 0xf4e2c2, { pat: PAT.windows, lid: false }); g.drum(0, 13, 0, 2.7, 0, 3.6, 8, 0xb4533c, { floor: true, pat: PAT.tiles })
  g.box(0, 12, 2.2, 0.9, 0.9, 2, 0x7b5340)
  k.post(0, 0, 0, 2.9, 15, 'tower'); k.mover('sails', 0, 12.5, 3.6, {})
}
export function wheat(k, x, y, z, w, d) {
  const n = Math.max(2, Math.round(d / 2))
  for (let i = 0; i < n; i++) { const c = i % 2 ? 0xe9b451 : 0xf3cb70, zz = z - d / 2 + (i + 0.5) * (d / n); k.g.quad([x - w / 2, y, zz + 0.6], [x + w / 2, y, zz + 0.6], [x + w / 2, y + 1.25, zz - 0.2], [x - w / 2, y + 1.25, zz - 0.2], c, { pat: PAT.rays, sway: 0, swayTop: 0.35, plain: true }) }
}
export function craneBird(k, c = 0xfdf4e3, a = 0xd9573d) { // an origami crane, folded large
  const g = k.g, two = (p, q, r, col) => { g.tri(p, q, r, col); g.tri(q, p, r, shade(col, -0.12)) }
  two([0, 0, 3], [0, 2.4, 0.4], [1.4, 1.4, 0], c); two([0, 2.4, 0.4], [0, 0, 3], [-1.4, 1.4, 0], c)
  two([0, 0, -3], [1.4, 1.4, 0], [0, 2.4, -0.4], shade(c, -0.06)); two([0, 2.4, -0.4], [-1.4, 1.4, 0], [0, 0, -3], shade(c, -0.06))
  two([1, 1.6, -1.2], [1, 1.6, 1.2], [8, 6.4, 0.6], c); two([-1, 1.6, 1.2], [-1, 1.6, -1.2], [-8, 6.4, 0.6], c)
  two([-0.5, 1.2, -2], [0.5, 1.2, -2], [0, 6.6, -5.4], c); two([-0.12, 6.7, -5.3], [0.12, 6.3, -5.3], [0, 5.4, -7.3], a)
  two([0.5, 1, 2], [-0.5, 1, 2], [0, 5, 6.6], c)
}

/* ---------- Aurora Washi ---------- */
export function cabin(k) {
  const g = k.g
  g.box(0, 0, 0, 6, 3.4, 5, 0x8c5e4c, { pat: PAT.planks, lid: false }); g.box(0, 0.9, 2.52, 1.6, 1.5, 0.1, 0xffcf7a, { glow: 0.95 }); g.box(3.02, 1, 0, 0.1, 1.4, 1.6, 0xffcf7a, { glow: 0.95 })
  g.gable(0, 3.4, 0, 6, 3, 5, 0xf2f9fd, { pat: 0, end: 0x8c5e4c, over: 0.7 }); g.box(1.6, 4.6, -1, 0.8, 2.6, 0.8, 0x6d5560, { top: 0xf2f9fd })
  k.solid(0, 0, 0, 6.4, 5.4, 5.4, 'house'); k.light(0, 1.6, 3.4, 6, 0xffb45c)
}
export function iceSpire(k, h = 16, c = 0x8fd0e6) {
  const g = k.g
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + k.r(), d = i ? 1.6 + k.r() : 0, hh = h * (i ? lerp(0.35, 0.7, k.r()) : 1); g.drum(Math.cos(a) * d, 0, Math.sin(a) * d, lerp(0.9, 1.6, hh / h), 0, hh, 5, c, { stripe: shade(c, 0.35), glow: 0.12, spin: k.r() * 3 }) }
  k.post(0, 0, 0, 1.9, h * 0.55, 'ice'); k.post(0, h * 0.5, 0, 0.9, h * 0.4, 'ice')
}

/* ---------- Midnight Origami ---------- */
export function pagoda(k, tiers = 4) {
  const g = k.g
  let y = 0
  g.box(0, 0, 0, 11, 1, 11, 0x5a4b80)
  y = 1
  for (let i = 0; i < tiers; i++) {
    const w = 7.6 - i * 1.25
    g.box(0, y, 0, w, 3.4, w, 0xb34a4f, { pat: PAT.windows, lid: false }); y += 3.4
    const e = w * 0.5 + 1.9, m = w * 0.5 - 0.4, H = 1.5
    for (let s = 0; s < 4; s++) g.at(0, y, 0, (s * Math.PI) / 2, 1, () => {
      g.quad([-e * 0.72, -0.1, e], [e * 0.72, -0.1, e], [m, H, m], [-m, H, m], 0x3b3372, { pat: PAT.tiles, plain: true })
      g.tri([e * 0.72, -0.1, e], [e * 1.05, 0.7, e * 1.05], [m, H, m], 0x4a4088); g.tri([-e * 1.05, 0.7, e * 1.05], [-e * 0.72, -0.1, e], [-m, H, m], 0x4a4088)
      g.quad([e * 0.72, -0.12, e], [-e * 0.72, -0.12, e], [-m, 0, m], [m, 0, m], 0x7d3f5c, { plain: true })
      k.light(e * 0.98, 0, e * 0.98, 1.7, 0xff9a5c); g.drum(e, -1, e, 0.3, 0.3, 0.8, 6, 0xffa964, { glow: 0.95, floor: true })
    })
    y += H - 0.1
  }
  g.drum(0, y, 0, 0.35, 0.05, 4, 6, 0xf0c46a, { glow: 0.3 })
  k.solid(0, 0, 0, 9.5, y * 0.55, 9.5, 'tower'); k.solid(0, y * 0.5, 0, 7, y * 0.5, 7, 'tower')
}
/** A round moon gate set in a garden wall. */
export function moonGate(k, R = 9.5, c = 0xd8cdea, name = 'moon gate') {
  const g = k.g, N = 24, W = 21, H = R * 2 + 5, cy = R + 1.6, d = 1.4
  const box = (a) => { const dx = Math.cos(a), dy = Math.sin(a); const t = Math.min(Math.abs(W / (dx || 1e-6)), dy > 0 ? (H - cy) / dy : cy / (-dy || 1e-6)); return [dx * t, cy + dy * t] }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.28318 + 0.001, b = ((i + 1) / N) * 6.28318 + 0.001
    const ia = [Math.cos(a) * R, cy + Math.sin(a) * R], ib = [Math.cos(b) * R, cy + Math.sin(b) * R], oa = box(a), ob = box(b)
    g.quad([...ia, d], [...oa, d], [...ob, d], [...ib, d], c, { plain: true }); g.quad([...ib, -d], [...ob, -d], [...oa, -d], [...ia, -d], shade(c, -0.1), { plain: true })
    const r2 = R + 1.1, ra = [Math.cos(a) * r2, cy + Math.sin(a) * r2], rb = [Math.cos(b) * r2, cy + Math.sin(b) * r2]
    g.quad([...ia, d + 0.35], [...ra, d + 0.35], [...rb, d + 0.35], [...ib, d + 0.35], 0xf0b45c, { plain: true, glow: 0.5 })
    g.quad([...ia, -d], [...ia, d + 0.35], [...ib, d + 0.35], [...ib, -d], shade(c, -0.35), { plain: true })
  }
  g.at(0, H, 0, 0, 1, () => { for (const s of [1, -1]) g.quad([-W - 1, -0.4, s * 2.6], [W + 1, -0.4, s * 2.6], [W + 1, 1.7, 0], [-W - 1, 1.7, 0], 0x3b3372, { pat: PAT.tiles }); g.quad([W + 1, -0.4, -2.6], [-W - 1, -0.4, -2.6], [-W - 1, 1.7, 0], [W + 1, 1.7, 0], 0x3b3372, { pat: PAT.tiles }) })
  g.quad([W, 0, d], [W, 0, -d], [W, H, -d], [W, H, d], c); g.quad([-W, 0, -d], [-W, 0, d], [-W, H, d], [-W, H, -d], c)
  const sidew = W - R
  for (const s of [-1, 1]) { k.solid(s * (R + sidew / 2), 0, 0, sidew, H + 1, 3); k.solid(s * R * 0.82, 0, 0, R * 0.42, cy - R * 0.5, 3); k.solid(s * R * 0.82, cy + R * 0.5, 0, R * 0.42, H - cy - R * 0.4, 3) }
  k.solid(0, 0, 0, R * 1.3, cy - R * 0.86, 3); k.solid(0, cy + R * 0.86, 0, R * 1.4, H - cy - R * 0.8, 3)
  k.gate(0, cy, 0, R * 0.85, R * 0.85, name, 5)
}
export function lanternString(k, x0, y0, z0, x1, y1, z1, n = 9, sag = 2.5) {
  const cols = [0xff9a5c, 0xffc46b, 0xff7a6b, 0xf9e0a0]
  let p = null
  for (let i = 0; i <= n; i++) {
    const t = i / n, q = [lerp(x0, x1, t), lerp(y0, y1, t) - Math.sin(t * Math.PI) * sag, lerp(z0, z1, t)]
    if (p) k.g.quad([p[0], p[1] - 0.05, p[2]], [q[0], q[1] - 0.05, q[2]], [q[0], q[1] + 0.05, q[2]], [p[0], p[1] + 0.05, p[2]], 0x4a3f6b, { plain: true })
    if (i && i < n) { const c = cols[i % 4]; k.g.drum(q[0], q[1] - 1.7, q[2], 0.42, 0.62, 0.7, 7, c, { glow: 0.95, floor: true, lid: false }); k.g.drum(q[0], q[1] - 1, q[2], 0.62, 0.35, 0.6, 7, shade(c, 0.2), { glow: 0.95 }); k.light(q[0], q[1] - 1, q[2], 2.8, c) }
    p = q
  }
}
export function lotus(k, x, y, z, s) {
  k.g.at(x, y, z, k.r() * 6, s, (g) => {
    const pts = blob(k.r, 2.2, 2.2, 10, 0.08); g.slab(pts, 0, 0.12, 0x4d8a7a, 0x36665f)
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = a + 0.5, m = a + 0.25; g.tri([Math.cos(a) * 0.35, 0.15, Math.sin(a) * 0.35], [Math.cos(m) * 1.35, 0.9, Math.sin(m) * 1.35], [Math.cos(b) * 0.35, 0.15, Math.sin(b) * 0.35], i % 2 ? 0xf7a8c0 : 0xfcd0dc, { glow: 0.3 }); g.tri([Math.cos(b) * 0.35, 0.15, Math.sin(b) * 0.35], [Math.cos(m) * 1.35, 0.9, Math.sin(m) * 1.35], [Math.cos(a) * 0.35, 0.15, Math.sin(a) * 0.35], 0xf7a8c0, { glow: 0.3 }) }
  })
}
export function bamboo(k, x, z, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = x + (k.r() - 0.5) * 3, b = z + (k.r() - 0.5) * 3, h = lerp(8, 14, k.r()), c = pick(k.r, [0x4f8f80, 0x5fa08a, 0x3f7a74])
    k.g.drum(a, 0, b, 0.2, 0.15, h, 5, c, { swayTop: 0.4, lid: false })
    for (let j = 0; j < 4; j++) { const y = h * (0.45 + j * 0.15), q = k.r() * 6.28; k.g.tri([a, y, b], [a + Math.cos(q) * 1.9, y + 0.3, b + Math.sin(q) * 1.9], [a + Math.cos(q + 0.5) * 1.1, y - 0.7, b + Math.sin(q + 0.5) * 1.1], shade(c, 0.15), { sway: 0.3, swayTop: 0.5 }); k.g.tri([a + Math.cos(q + 0.5) * 1.1, y - 0.7, b + Math.sin(q + 0.5) * 1.1], [a + Math.cos(q) * 1.9, y + 0.3, b + Math.sin(q) * 1.9], [a, y, b], c, { sway: 0.3, swayTop: 0.5 }) }
  }
  k.post(x, 0, z, 1.6, 9, 'leaf')
}

/* ---------- First Light ---------- */
export function floatIsland(k, x, y, z, s, o = {}) {
  k.at(x, y, z, k.r() * 6, s, () => {
    const under = [0xd9a9b4, 0xc592ac, 0xa97fa6, 0x8c70a0]
    const pts = blob(k.r, 1, 1, 10, 0.2)
    for (let i = 0; i < 4; i++) { const r = 7 * (1 - i * 0.22), h = 1.5; k.g.at(0, -(i + 1) * h, 0, 0, 1, (g) => g.slab(pts.map(([a, b]) => [a * r, b * r]), 0, h, under[i], under[i], { ao: 0.8 })); k.g.at(0, -(i + 1) * h, 0, 0, 1, (g) => { const q = pts.map(([a, b]) => [a * r, b * r]); for (let j = 1; j < q.length - 1; j++) g.tri([q[0][0], 0, q[0][1]], [q[j + 1][0], 0, q[j + 1][1]], [q[j][0], 0, q[j][1]], shade(under[i], -0.12), { plain: true }) }) }
    k.g.slab(pts.map(([a, b]) => [a * 7.3, b * 7.3]), 0, 0.6, 0xb8d6a0, 0x9cc08c, { pat: 0 })
    k.post(0, -5, 0, 6, 5.6, 'rock')
    if (o.top) o.top(k)
  })
}
export function rainbow(k, R = 17, name = 'rainbow') {
  const g = k.g, cols = [0xe8705f, 0xf2a35e, 0xf6d777, 0x8fc48b, 0x6fb0cf, 0x9a86c9], N = 20
  for (let i = 0; i < 6; i++) {
    const r1 = R + 6 - i, r0 = r1 - 1.02, z = i * 0.32
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI, b = ((j + 1) / N) * Math.PI, P = (t, r, zz) => [Math.cos(t) * r, Math.sin(t) * r, zz]
      g.quad(P(a, r0, z + 0.5), P(a, r1, z + 0.5), P(b, r1, z + 0.5), P(b, r0, z + 0.5), cols[i], { plain: true, glow: 0.08 }); g.quad(P(b, r0, -z - 0.5), P(b, r1, -z - 0.5), P(a, r1, -z - 0.5), P(a, r0, -z - 0.5), cols[i], { plain: true, glow: 0.08 })
      g.quad(P(a, r1, z + 0.5), P(a, r1, -z - 0.5), P(b, r1, -z - 0.5), P(b, r1, z + 0.5), shade(cols[i], 0.2), { plain: true })
      if (i === 5) g.quad(P(a, r0, -z - 0.5), P(a, r0, z + 0.5), P(b, r0, z + 0.5), P(b, r0, -z - 0.5), shade(cols[i], -0.15), { plain: true })
    }
  }
  const T = 9
  for (let j = 0; j < T; j++) { const t = ((j + 0.5) / T) * Math.PI, m = R + 3, w = (m * Math.PI) / T; k.solid(Math.cos(t) * m, Math.sin(t) * m - (Math.abs(Math.cos(t)) * w) / 2 - 1.5, 0, 6 * Math.abs(Math.cos(t)) + w * Math.abs(Math.sin(t)), Math.abs(Math.cos(t)) * w + 5 * Math.abs(Math.sin(t)), 3.4) }
  k.gate(0, R * 0.45, 0, R * 0.8, R * 0.45, name, 4)
}
export function castle(k) {
  const g = k.g, c = 0xfff4ec
  const tower = (x, z, r, h, roof) => { g.drum(x, 0, z, r, r * 0.92, h, 9, c, { pat: PAT.windows, lid: false }); g.drum(x, h, z, r * 1.25, 0, r * 2.4, 9, roof, { floor: true }); g.tri([x, h + r * 2.4, z], [x + 2, h + r * 2.4 + 1, z], [x, h + r * 2.4 + 1.8, z], 0xe8705f, { sway: 0.1, swayTop: 0.2 }); g.tri([x + 2, h + r * 2.4 + 1, z], [x, h + r * 2.4, z], [x, h + r * 2.4 + 1.8, z], 0xe8705f, { sway: 0.1, swayTop: 0.2 }); k.post(x, 0, z, r, h + r * 1.4, 'tower') }
  g.box(0, 0, 0, 12, 7, 8, c, { pat: PAT.windows, top: 0xf6ddd8 }); k.solid(0, 0, 0, 12, 7, 8, 'house')
  tower(-6, 3, 2.1, 12, 0x7fa9cf); tower(6, 3, 2.1, 10, 0xe59aa6); tower(0, -3, 2.6, 17, 0x9a86c9); tower(-6, -4, 1.6, 8, 0xf2b980)
}

/** Pre-cut a piece `n` times so chunks can stamp copies. */
export function templates(seedRng, n, fn) {
  const out = []
  for (let i = 0; i < n; i++) { const k = new Cut(seedRng, new Geo(512)); fn(k, i); out.push({ g: k.g.arrays(), hits: k.hits, gates: k.gates, movers: k.movers, lights: k.lights }) }
  return out
}
