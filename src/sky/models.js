/** Everything small enough to hold: the plane, the creatures, the things you collect. Built once, drawn many times. */
import { FOLDS } from './folds.js'
import { Geo, PAT, shade, turned } from './geo.js'

const cut = (fn, cap = 512) => { const g = new Geo(cap); fn(g); return g.arrays() }
const both = (g, a, b, c, col, o) => { g.tri(a, b, c, col, o); g.tri(b, a, c, shade(col, -0.1), o) }

/** A properly folded paper plane: two wings, a pinched body, the fold-over flap in the skin's second colour. */
export function planeModel(silhouette, body, accent) {
  const f = FOLDS[silhouette] ?? FOLDS.classic
  return cut((g) => {
    const N = [0, 0, f.nose], K = [0, -f.keel, f.tail * 0.86], KF = [0, -f.keel * 0.72, f.nose * 0.2]
    for (const s of [-1, 1]) {
      const root = [s * f.root, 0.03, f.tail], tip = [s * f.span, f.lift, f.tip]
      const T = (a, b, c, col, o = {}) => (s > 0 ? g.sheet(a, b, c, col, o, 6) : g.sheet(b, a, c, col, o, 6)) // upper face
      const U = (a, b, c, col, o = {}) => (s > 0 ? g.sheet(b, a, c, col, o, 6) : g.sheet(a, b, c, col, o, 6)) // lower face
      const lead = f.square ? [s * f.span, f.lift, f.tip - f.square] : null
      const flex = { pat: PAT.ruled }
      if (lead) { T(root, tip, N, body, flex); T(tip, lead, N, shade(body, 0.05), flex); U(root, tip, N, shade(body, -0.14)); U(tip, lead, N, shade(body, -0.14)) }
      else { T(root, tip, N, body, flex); U(root, tip, N, shade(body, -0.14)) }
      // flap: the sheet folded back over the leading edge
      const e = lead ?? tip, q = f.flap
      const a = [N[0] + (e[0] - N[0]) * 0.99, N[1] + (e[1] - N[1]) * 0.99 + 0.035, N[2] + (e[2] - N[2]) * 0.99]
      const b = [s * f.root * 0.8, 0.075, f.nose + (f.tail - f.nose) * q]
      T(b, a, [0, 0.035, f.nose + 0.03], accent)
      // the first fold, tucked under the second: a paler, narrower strip along the leading edge
      const lerp3 = (p, r, t) => p.map((v, i) => v + (r[i] - v) * t), a2 = lerp3(N, a, 0.62), b2 = lerp3(b, a, 0.3)
      T([b2[0], b2[1] + 0.03, b2[2]], [a2[0], a2[1] + 0.03, a2[2]], [0, 0.07, f.nose + 0.1], shade(accent, 0.24))
      // where a wing was opened and pressed flat again there is a line, and the trailing edge is turned up a little
      const back = (t) => lerp3(root, tip, t), up = (p, dz, dy) => [p[0], p[1] + dy, p[2] + dz]
      T(lerp3(root, tip, 0.52), lerp3(root, tip, 0.535), up(lerp3(N, root, 0.24), 0, 0.02), shade(body, -0.2), { plain: true })
      { const p = back(0.16), q = back(0.5), P = [p, q, up(q, 0.2, 0.09), up(p, 0.2, 0.09)], R = s > 0 ? P : [P[1], P[0], P[3], P[2]]; g.quad(R[1], R[0], R[3], R[2], shade(accent, 0.1)); g.quad(...R, shade(accent, -0.12)) }
      // a pencil-thin crease line where the wing turns
      T([s * (f.root + 0.05), 0.062, f.tail - 0.02], [s * (f.root + 0.13), 0.072, f.tail - 0.02], [0, 0.03, f.nose * 0.5], shade(body, -0.32), { plain: true })
      // pinched body
      const inner = [s * 0.05, 0.02, f.tail]
      if (s > 0) { g.tri(K, inner, N, shade(body, -0.06)); g.tri(N, KF, K, shade(body, -0.06)) } else { g.tri(inner, K, N, shade(body, -0.06)); g.tri(KF, N, K, shade(body, -0.06)) }
      if (s > 0) g.tri(inner, K, N, shade(body, -0.2)); else g.tri(K, inner, N, shade(body, -0.2))
      if (f.fin) { const m = [s * f.span, f.lift, f.tip], n = [s * f.span, f.lift, f.tip - 0.4], t = [s * (f.span + 0.05), f.lift + f.fin, f.tip + 0.12]; g.tri(m, n, t, accent); g.tri(n, m, t, accent) }
    }
  })
}

// Broken gold foil around an open centre, with four pointed folds.
export const archMarker = () => cut((g) => {
  const point = (i, r, z) => [Math.cos(i * Math.PI / 16) * r, Math.sin(i * Math.PI / 16) * r, z]
  for (let i = 0; i < 32; i++) {
    if (i % 8 === 3 || i % 8 === 4) continue
    const outer = j => point(j, j % 8 === 0 ? 1.26 : 1.05, 0)
    const inner = j => point(j, 0.88, 0.08)
    const bevel = j => point(j, j % 8 === 0 ? 1.36 : 1.13, -0.06)
    g.tri(outer(i), bevel(i), bevel(i + 1), 0x9a411e, { plain: true })
    g.tri(outer(i), bevel(i + 1), outer(i + 1), 0xb4521e, { plain: true })
    const face = { plain: true, glow: 0.5 }
    g.tri(inner(i), outer(i), outer(i + 1), i % 8 < 4 ? 0xffc239 : 0xffed96, face)
    g.tri(inner(i), outer(i + 1), inner(i + 1), 0xfff5bf, face)
  }
})

export const starModel = (c = 0xffd25a, d = 0xf0a23a) => cut((g) => { // a folded lucky star
  const P = [], n = 5
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 0.92; P.push([Math.cos(a) * r, Math.sin(a) * r, 0]) }
  const rim = P.map(([x, y]) => [x * 1.12, y * 1.12, -0.04])
  for (let i = 0; i < n * 2; i++) {
    const j = (i + 1) % (n * 2), p = P[i], q = P[j]
    g.quad(p, rim[i], rim[j], q, i % 2 ? 0xa84b18 : 0xd27a1a, { plain: true })
    g.tri(p, q, [0, 0, 0.34], i % 2 ? c : shade(c, 0.28), { plain: true, glow: 0.22 })
    g.tri(q, p, [0, 0, -0.34], i % 2 ? d : c, { plain: true, glow: 0.22 })
  }
})
// Creased four-point glint with a warm shadow on the lower facets.
export const glintModel = () => cut(g => {
  const tip = [0, 0, 0.3], opts = { plain: true, glow: 0.9 }
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const notch = [x * 0.2, y * 0.2, 0]
    both(g, [x * 0.82, 0, 0], notch, tip, 0xffdf7b, opts)
    both(g, [0, y * 1.2, 0], notch, tip, y > 0 ? 0xfffdea : 0xffb536, opts)
  }
})
const birdWing = (wing, q) => cut((g) => { both(g, [0, 0.12, 0.45], [0, 0.12, -0.5], [1.5 * q, 0.2, 0.2], wing); both(g, [0.7 * q, 0.16, -0.25], [1.5 * q, 0.2, 0.2], [1.75 * q, 0.12, 0.62], shade(wing, 0.15)) })
export const birdModel = (c, wing, beak = 0xe89a3c) => ({
  body: cut((g) => { both(g, [0.26, 0, 0], [0, 0.3, 0], [0, 0.05, -1], c); both(g, [0, 0.3, 0], [-0.26, 0, 0], [0, 0.05, -1], c); both(g, [0, 0.3, 0], [0.26, 0, 0], [0, 0.1, 1.15], c); both(g, [-0.26, 0, 0], [0, 0.3, 0], [0, 0.1, 1.15], c); g.tri([0.09, 0.08, -0.8], [-0.09, 0.08, -0.8], [0, 0.02, -1.3], beak); g.tri([-0.09, 0.08, -0.8], [0.09, 0.08, -0.8], [0, 0.02, -1.3], beak); both(g, [-0.3, 0.12, 1.5], [0.3, 0.12, 1.5], [0, 0.1, 0.6], wing) }),
  wing: birdWing(wing, 1), wing2: birdWing(wing, -1),
})
export const kiteModel = () => cut((g) => { const c = 0xe25f4b, d = 0xf6d06a; const T = [0, 2.2, 0], R = [1.5, 0.5, 0], B = [0, -2.2, 0], L = [-1.5, 0.5, 0], O = [0, 0.5, 0.35]; g.tri(R, T, O, c); g.tri(T, L, O, d); g.tri(L, B, O, c); g.tri(B, R, O, d); g.tri(T, R, O, shade(c, -0.2)); g.tri(L, T, O, shade(d, -0.2)); g.tri(B, L, O, shade(c, -0.2)); g.tri(R, B, O, shade(d, -0.2))
  for (let i = 0; i < 6; i++) { const y = -2.6 - i * 0.7, x = Math.sin(i * 1.4) * 0.5, k = i % 2 ? c : d; g.tri([x - 0.42, y + 0.2, 0], [x - 0.42, y - 0.2, 0], [x, y, 0], k, { sway: 0.2 }); g.tri([x - 0.42, y - 0.2, 0], [x - 0.42, y + 0.2, 0], [x, y, 0], k, { sway: 0.2 }); g.tri([x + 0.42, y - 0.2, 0], [x + 0.42, y + 0.2, 0], [x, y, 0], k, { sway: 0.2 }); g.tri([x + 0.42, y + 0.2, 0], [x + 0.42, y - 0.2, 0], [x, y, 0], k, { sway: 0.2 }) } })
export const balloonModel = (a, b) => cut((g) => {
  const pr = [[0.5, -2.2], [1.3, -1.5], [2.3, -0.3], [2.7, 1], [2.3, 2.3], [1.3, 3.1], [0, 3.4]]
  for (let i = 0; i < pr.length - 1; i++) g.drum(0, pr[i][1], 0, pr[i][0], pr[i + 1][0], pr[i + 1][1] - pr[i][1], 12, a, { stripe: b, lid: false, ao: i < 2 ? 0.7 : 1 })
  for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) g.box(x, -3.7, z, 0.06, 1.6, 0.06, 0x7b5340)
  g.box(0, -4.5, 0, 1.2, 0.9, 1.2, 0xc08a56, { pat: PAT.planks, top: 0x6b4a34 })
})
export const biplaneModel = () => cut((g) => {
  const c = 0xd1493d, w = 0xf7ead2
  g.drum(0, 0, 0, 0, 0, 0.01, 3, c)
  g.box(0, -0.45, -0.3, 0.9, 0.9, 3, c, { top: shade(c, 0.12), floor: true }); g.box(0, -0.35, 1.8, 0.55, 0.6, 1.4, shade(c, -0.06), { floor: true })
  for (const y of [-0.55, 0.95]) g.box(0, y, -0.7, 5.6, 0.12, 1.2, w, { top: w, floor: true, pat: 0, topPat: PAT.rays })
  for (const x of [-2.1, 2.1]) for (const z of [-1.1, -0.3]) g.box(x, -0.5, z, 0.08, 1.5, 0.08, 0x7b5340)
  g.box(0, -0.2, 2.35, 2.1, 0.1, 0.7, w, { floor: true }); g.box(0, -0.1, 2.4, 0.12, 1.1, 0.7, c)
  g.box(0, 0.45, -0.1, 0.5, 0.5, 0.5, 0xf2c79a, { top: 0x6b4a34 }); g.box(0, -0.25, -1.95, 0.5, 0.5, 0.35, 0x4a4252)
  for (const x of [-0.8, 0.8]) g.box(x, -1.35, -0.9, 0.22, 0.6, 0.6, 0x3f3846)
})
export const propModel = () => cut((g) => { g.box(0, -1.15, 0, 0.2, 2.3, 0.06, 0x7b5340); g.box(0, -0.12, 0, 2.3, 0.2, 0.06, 0x7b5340) })
export const scissorModel = (flip) => cut((g) => { const c = 0xcfd6de, h = 0xd2553f, s = flip ? -1 : 1
  const V = [[0, 0.32], [0.16 * s, 3.4], [-0.34 * s, 0.3], [-0.24 * s, -0.4]]; const p = s > 0 ? V : [...V].reverse(); g.card(p, 0.08 * s, 0.12, c, { center: [-0.08 * s, 0.9], edge: 0xffffff })
  const N = 10; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, b = ((i + 1) / N) * 6.283, x = 0.62 * s, y = -1.5, P = (t, r, z) => [x + Math.cos(t) * r * 0.75, y + Math.sin(t) * r, z]; g.quad(P(a, 0.6, 0.16), P(a, 1.05, 0.16), P(b, 1.05, 0.16), P(b, 0.6, 0.16), h, { plain: true }); g.quad(P(b, 0.6, -0.16), P(b, 1.05, -0.16), P(a, 1.05, -0.16), P(a, 0.6, -0.16), shade(h, -0.2), { plain: true }) } })
const badge = (c, draw) => cut((g) => { // a folded parcel tag that turns to face you
  const p = []; for (let i = 0; i < 18; i++) p.push([Math.cos((i / 18) * 6.283) * 1.5, Math.sin((i / 18) * 6.283) * 1.5]); g.card(p, 0, 0.3, 0xfffaf0, { center: [0, 0], glow: 0.12, edge: 0xffffff }); g.card(p.map(([a, b]) => [a * 0.82, b * 0.82]), 0, 0.44, c, { center: [0, 0], glow: 0.2, edge: shade(c, 0.3) })
  for (const s of [1, -1]) g.at(0, 0, 0, s > 0 ? 0 : Math.PI, 1, () => draw(g)) })
export const GIFTS = {
  shield: () => badge(0x4e8fc0, (g) => g.card([[0, -0.85], [0.6, -0.25], [0.6, 0.6], [0, 0.8], [-0.6, 0.6], [-0.6, -0.25]], 0.34, 0.16, 0xfffaf0, { glow: 0.2 })),
  boost: () => badge(0xe2703c, (g) => { g.card([[-0.5, -0.8], [0, -0.35], [0.5, -0.8], [0.5, -0.1], [0, 0.4], [-0.5, -0.1]], 0.34, 0.16, 0xfffaf0, { glow: 0.2, center: [0, -0.1] }); g.card([[-0.5, 0], [0, 0.45], [0.5, 0], [0, 0.95]], 0.38, 0.16, 0xffe08a, { glow: 0.3 }) }),
  magnet: () => badge(0x7a5bb0, (g) => { g.card([[-0.7, -0.7], [-0.3, -0.7], [-0.3, 0.1], [-0.7, 0.1]], 0.34, 0.16, 0xfffaf0, { glow: 0.2 }); g.card([[0.3, -0.7], [0.7, -0.7], [0.7, 0.1], [0.3, 0.1]], 0.34, 0.16, 0xfffaf0, { glow: 0.2 }); g.card([[-0.7, 0.1], [0.7, 0.1], [0.5, 0.65], [0, 0.85], [-0.5, 0.65]], 0.34, 0.16, 0xe25f4b, { glow: 0.2 }) }),
  tape: () => badge(0x5c9a72, (g) => { g.card([[-0.22, -0.8], [0.22, -0.8], [0.22, 0.8], [-0.22, 0.8]], 0.34, 0.16, 0xfffaf0, { glow: 0.2 }); g.card([[-0.8, -0.22], [0.8, -0.22], [0.8, 0.22], [-0.8, 0.22]], 0.34, 0.16, 0xfffaf0, { glow: 0.2 }) }),
}
export const letterModel = () => cut(g => {
  const lit = { plain: true, glow: 0.26 }
  g.card([[-1.1,-0.75],[1.1,-0.75],[1.1,0.75],[-1.1,0.75]], 0, 0.14, 0xffedc9, lit)
  for (const side of [-1, 1]) {
    const x = side * 1.1
    both(g, [x,0.75,0.08], [x,-0.75,0.08], [0,0,0.13], 0xe7bd86, lit)
    both(g, [x,0.75,0.1], [0,0.75,0.12], [0,-0.12,0.23], side > 0 ? 0xfff5df : 0xffdfa0, lit)
    for (let i = 0; i < 3; i++) {
      const y = 0.36 - i * 0.27
      both(g, [x,y,0], [side * (1.98 - 0.21 * i),y + 0.5,-0.3], [x,y - 0.36,0.06], i === 1 ? 0x78bbd2 : 0xfff9ea, lit)
    }
  }
  const seal = Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5) * 0.26, Math.sin(i * Math.PI / 5) * 0.26])
  g.card(seal, 0.26, 0.09, 0xc83e33, lit)
  g.card([[0,0.18],[-0.12,0],[0,-0.18],[0.12,0]], 0.32, 0.02, 0xffda70, lit)
})
export const lanternModel = () => cut((g) => { g.drum(0, -1, 0, 0.62, 0.95, 0.8, 8, 0xffffff, { glow: 0.95, floor: true, lid: false }); g.drum(0, -0.2, 0, 0.95, 0.7, 1.3, 8, 0xffffff, { glow: 0.95 }) })
export const sailsModel = () => cut((g) => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), P = (x, y, z) => [x * c - y * s, x * s + y * c, z]; g.quad(P(-0.12, 0, 0.1), P(0.12, 0, 0.1), P(0.12, 7, 0.1), P(-0.12, 7, 0.1), 0x7b5340, { plain: true }); for (let j = 0; j < 4; j++) { const y = 1.4 + j * 1.4; g.quad(P(0.12, y, 0.05), P(1.6, y, 0.25), P(1.6, y + 1.3, 0.25), P(0.12, y + 1.3, 0.05), j % 2 ? 0xfdf4e3 : 0xe9b98c); g.quad(P(1.6, y, 0.2), P(0.12, y, 0), P(0.12, y + 1.3, 0), P(1.6, y + 1.3, 0.2), 0xe6d2b4) } } g.drum(0, 0, 0, 0.01, 0.01, 0.01, 3, 0x7b5340) })
export const trainModel = () => cut((g) => { for (let i = 0; i < 6; i++) { const x = i * 7.4; g.box(x, 0.4, 0, 6.8, i ? 2.7 : 2.3, 2.5, i ? 0xc9463c : 0x3a4c74, { pat: i ? PAT.windows : 0, top: i ? 0xf2e4cc : 0x2c3a5c }); if (!i) { g.drum(-1.8, 2.6, 0, 0.45, 0.6, 1.4, 7, 0x2c3a5c); g.box(1.8, 2.6, 0, 2.6, 1.2, 2.5, 0xc9463c, { top: 0xf2e4cc }) } } })
export const beamModel = () => cut((g) => { const R = 46; g.tri([0, 0, 0], [R, -3, 5], [R, 3, 5], 0xffe9b0, { plain: true, glow: 0.9 }); g.tri([0, 0, 0], [R, 3, -5], [R, -3, -5], 0xffe9b0, { plain: true, glow: 0.9 }); g.tri([0, 0, 0], [R, 3, 5], [R, 3, -5], 0xffe9b0, { plain: true, glow: 0.9 }) })
export const hookModel = () => cut((g) => { g.box(0, -11, 0, 0.12, 11, 0.12, 0x4d4452); g.box(0, -14.6, 0, 6, 2.8, 2.8, 0x4a87a0, { pat: PAT.planks, floor: true }); g.box(0, -11.8, 0, 3, 0.2, 0.2, 0x4d4452) })
// Two facets per side make the lift marker read as folded paper from below.
export const liftMarkerModel = () => cut((g) => {
  for (const side of [-1, 1]) {
    const peak = [0, 0.72, 0], fold = [0, 0.08, 0.32], tip = [side, -0.12, 0]
    const opts = { plain: true, glow: 0.45 }
    both(g, peak, tip, fold, side < 0 ? 0xffed99 : 0xffb630, opts)
    both(g, fold, tip, [side * 0.86, -0.52, -0.15], 0xb76819, opts)
  }
})
export const ribbonModel = () => cut((g) => { // one curl of rising air, a thin streamer that narrows at both ends
  const N = 16; for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 1.1, u = ((i + 1) / N) * Math.PI * 1.1, w = (k) => 0.42 * Math.sin((k / N) * Math.PI), P = (a, k, d) => [Math.cos(a), k * 0.13 + d, Math.sin(a)]; g.quad(P(t, i, -w(i) * 0.5), P(u, i + 1, -w(i + 1) * 0.5), P(u, i + 1, w(i + 1) * 0.5), P(t, i, w(i) * 0.5), i > N - 5 ? 0xf4fff2 : 0xa9eebc, { plain: true, glow: 0.7 }) } })
export const scrapModel = () => cut((g) => { g.tri([-0.3, -0.2, 0], [0.3, -0.25, 0.05], [0.05, 0.35, 0], 0xffffff, { plain: true }); g.tri([0.3, -0.25, 0.05], [-0.3, -0.2, 0], [0.05, 0.35, 0], 0xe8e0d4, { plain: true }) })
export const dartModel = () => cut((g) => { both(g, [0.18, 0, 0.7], [-0.18, 0, 0.7], [0, 0, -0.9], 0x3a4c74, { glow: 0.3 }) })
// Two folded crests trail the wingtips, tapering to points behind the plane.
export const wakeModel = () => cut(g => {
  const foam = { plain: true, glow: 0.48 }
  for (const side of [-1, 1]) {
    const section = i => {
      const t = i / 8, x = 0.85 + 3 * t, z = 1 + 7 * t
      const w = Math.sin(Math.PI * t) * 0.28
      return [[side * (x - w), 0, z], [side * x, w * 0.85, z], [side * (x + w), 0, z]]
    }
    let a = section(0)
    for (let i = 1; i <= 8; i++) {
      const b = section(i)
      g.quad(a[0], b[0], b[1], a[1], 0x8ce3ef, foam)
      g.quad(a[1], b[1], b[2], a[2], 0xfffdf3, foam)
      a = b
    }
  }
})
// Four tapered paper ribbons with a raised fold down each spine.
export const haloModel = () => cut((g) => {
  const point = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z]
  const opts = { plain: true, glow: 0.75 }
  for (let i = 0; i < 4; i++) {
    const edge = j => {
      const a = i * Math.PI / 2 + j * 0.15, w = 0.012 + j * 0.007
      return [point(a, 1 - w, 0), point(a, 1, w), point(a, 1 + w, 0)]
    }
    let prev = edge(0)
    for (let j = 1; j <= 8; j++) {
      const next = edge(j)
      g.quad(prev[0], prev[1], next[1], next[0], 0x60d6ff, opts)
      g.quad(prev[1], prev[2], next[2], next[1], 0xfffcdf, opts)
      prev = next
    }
  }
})
export const ringModel = (c) => cut((g) => { const N = 28; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, P = (t, r, z) => [Math.cos(t) * r, Math.sin(t) * r, z], col = i % 2 ? c : 0xfffaf0; g.quad(P(a, 1, 0.05), P(a, 1.14, 0.05), P(b, 1.14, 0.05), P(b, 1, 0.05), col, { plain: true, glow: 0.4 }); g.quad(P(b, 1, -0.05), P(b, 1.14, -0.05), P(a, 1.14, -0.05), P(a, 1, -0.05), col, { plain: true, glow: 0.4 }) } })
// A folded arrowhead and two creased tails, pointing downwind along +X.
export const windRibbon = () => cut(g => {
  const opts = { plain: true, glow: 0.45 }
  for (const side of [-1, 1]) {
    const wing = [-0.05, side * 0.54, 0], fold = [0.24, 0, 0.28]
    both(g, [1.35, 0, 0], wing, fold, side > 0 ? 0xfff8de : 0x65cfc8, opts)
    both(g, fold, wing, [-0.48, side * 0.19, 0.06], 0x29758b, opts)
    both(g, [-0.48, side * 0.19, 0.06], fold, [-2.65, side * 0.31, -0.22], 0xdffff4, opts)
  }
})
export const gustModel = () => cut((g) => both(g, [-1.6, 0.05, 0], [-1.6, -0.05, 0], [2.4, 0, 0], 0xffffff, { plain: true, glow: 0.6 }))
/** One bead of the dotted line a launch will follow. */
/** A bell of layered paper with ribbons trailing under it. */
export const jellyModel = () => cut((g) => { turned(g, [[2.1, -0.5], [2.35, 0], [2.1, 1], [1.3, 1.8], [0, 2.1]], 10, (i, j) => (i ? (j % 2 ? 0xffffff : 0xe9dcf4) : 0xffffff), { glow: 0.5 }); g.drum(0, -0.3, 0, 1.7, 1.2, 0.8, 8, 0xd9c2ea, { glow: 0.6, floor: true }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, r = i % 2 ? 1.6 : 0.8, l = i % 2 ? 3.4 : 5; for (let j = 0; j < 3; j++) { const p = (k) => [Math.cos(a + k * 0.16) * r * (1 - k * 0.1), -0.4 - (k * l) / 3, Math.sin(a + k * 0.16) * r * (1 - k * 0.1)], A = p(j), B = p(j + 1), w = 0.2 * (1 - j / 4), o = { plain: true, glow: 0.5, sway: 0.25 + j * 0.25, swayTop: 0.5 + j * 0.25 }, c = i % 2 ? 0xffffff : 0xe2c8f0; g.quad([A[0] - w, A[1], A[2]], [A[0] + w, A[1], A[2]], [B[0] + w, B[1], B[2]], [B[0] - w, B[1], B[2]], c, o); g.quad([A[0] + w, A[1], A[2]], [A[0] - w, A[1], A[2]], [B[0] - w, B[1], B[2]], [B[0] + w, B[1], B[2]], c, o) } } })
/** A folded fish: the tail swings by itself. Nose toward -z. */
export const fishModel = () => ({
  body: cut((g) => { for (const q of [-1, 1]) { both(g, [0, 0.1, -1.5], [q * 0.42, 0, -0.2], [0, 0.85, -0.1], 0xffffff); both(g, [0, 0.1, -1.5], [q * 0.42, 0, -0.2], [0, -0.7, -0.1], 0xf3ead6); both(g, [q * 0.42, 0, -0.2], [0, 0.85, -0.1], [0, 0.05, 1.1], 0xf6eedc); both(g, [q * 0.42, 0, -0.2], [0, -0.7, -0.1], [0, 0.05, 1.1], 0xe6dcc6); both(g, [q * 0.2, 0.22, -0.95], [q * 0.27, 0.36, -0.75], [q * 0.29, 0.14, -0.72], 0x2a2036); both(g, [q * 0.35, -0.1, -0.2], [q * 0.35, -0.2, 0.2], [q * 1, -0.45, 0.6], 0xffffff) } both(g, [0, 0.8, -0.3], [0, 0.55, 0.5], [0, 1.4, 0.6], 0xffffff) }),
  tail: cut((g) => { both(g, [0, 0.05, 0], [0, 0.9, 1.2], [0, 0.1, 0.8], 0xffffff); both(g, [0, 0.05, 0], [0, 0.1, 0.8], [0, -0.75, 1.2], 0xf3ead6) }),
})
export const bubbleModel = () => cut((g) => { turned(g, [[0, -1], [0.8, -0.6], [1, 0], [0.8, 0.6], [0, 1]], 8, () => 0xffffff, { plain: true, glow: 0.7 }) })
export const dotModel = () => cut((g) => { const P = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]].map((p) => p.map((v) => v * 0.2)); for (const [a, b, c] of [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]]) g.tri(P[a], P[b], P[c], 0xffffff, { plain: true, glow: 0.7 }) })
