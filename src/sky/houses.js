/** Houses. No two on a street should look folded from the same template. */
import { PAT, shade } from './geo.js'

const pick = (r, list) => list[Math.floor(r() * list.length)]
const lerp = (a, b, t) => a + (b - a) * t

export const TOWN = {
  city: { walls: [0xf4e4c8, 0xf0d2ae, 0xe9b998, 0xf7ecd8, 0xdfc7a6, 0xe8a98c, 0xd9d2bf, 0xf2c9a0, 0xc9d2bf, 0xefc27e], roofs: [0xc75f3c, 0xb94f35, 0xd67a4a, 0xa84a3a, 0xcf6a43, 0x8a5a4c], trim: [0x4f7f82, 0x6d8a5c, 0xa84a3a, 0x7a5a78, 0x3f6a86], tops: ['ridge', 'ridge', 'front', 'step', 'hip', 'mansard', 'flat', 'wing'] },
  harbor: { walls: [0xfbf5e8, 0xd8e6e6, 0xf6dcc0, 0xf3c9b6, 0xcfe0c8, 0xf4e3a8], roofs: [0x4a87a0, 0xc4603e, 0x5f7f8c, 0xd67a4a], trim: [0x2f7391, 0xd2553f, 0x3f8f86, 0xe0a03c], tops: ['front', 'ridge', 'wing', 'step', 'flat'] },
  farm: { walls: [0xb5533d, 0xe7c08a, 0xf2dcb4, 0xc97a4c, 0xe2a868], roofs: [0x7c4238, 0x9c4f3a, 0x6b4a48, 0xb8643f], trim: [0xfaeed2, 0xfaeed2, 0x7a4a3a], tops: ['barn', 'wing', 'ridge', 'barn'] },
  dawn: { walls: [0xfff2ec, 0xfbdcd8, 0xf3e4f2, 0xfdeccb], roofs: [0xe58fa0, 0x9a86c9, 0x7fa9cf, 0xf2a884], trim: [0x9a86c9, 0xe58fa0, 0x7fb0a8], tops: ['front', 'step', 'hip', 'wing'] },
}
const CLOTH = [0xd9694a, 0x4e8294, 0xe2b04f, 0x7c9a62, 0xb7607a]
const PETALS = [0xe25f6b, 0xf6c445, 0xf08fb0, 0xfff3e0]

/** Where the wall pattern puts its windows, so shutters and sills land on them. */
function panes(w, h) {
  const nx = Math.max(1, Math.floor(w / 2.1)), ny = Math.max(1, Math.floor(h / 2.7)), cx = w / nx, cy = h / ny, out = []
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ i, j, x: -w / 2 + (i + 0.5) * cx, y: (j + 0.53) * cy, hw: 0.31 * cx, hh: 0.34 * cy })
  return out
}
const ledge = (g, x, y, z, w, d, c) => { g.quad([x - w / 2, y, z + d], [x + w / 2, y, z + d], [x + w / 2, y + 0.16, z + d], [x - w / 2, y + 0.16, z + d], c, { plain: true }); g.quad([x - w / 2, y + 0.16, z + d], [x + w / 2, y + 0.16, z + d], [x + w / 2, y + 0.16, z], [x - w / 2, y + 0.16, z], shade(c, 0.2), { plain: true }); g.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y, z + d], [x - w / 2, y, z + d], shade(c, -0.35), { plain: true }) }
function flowers(g, r, x, y, z, w) {
  g.box(x, y, z, w, 0.34, 0.36, 0x9c5a40, { top: 0x6f8f52 })
  for (let i = 0; i < 4; i++) { const a = x - w / 2 + (i + 0.5) * w / 4, c = pick(r, PETALS), t = y + 0.62 + r() * 0.16; g.tri([a - 0.17, y + 0.3, z + 0.2], [a + 0.17, y + 0.3, z + 0.2], [a, t, z + 0.05], c, { plain: true }); g.tri([a + 0.17, y + 0.3, z - 0.02], [a - 0.17, y + 0.3, z - 0.02], [a, t, z + 0.05], shade(c, -0.1), { plain: true }) }
}
/** A front, facing +z at depth z: door, shutters that stand open, sills, a balcony. */
function front(k, w, h, z, look, wall, o = {}) {
  const g = k.g, r = k.r, trim = pick(r, look.trim), list = panes(w, h), top = Math.max(...list.map((p) => p.j))
  const shop = o.shop ?? (!o.plain && r() < 0.34 && h > 5), balcony = top > 0 && r() < 0.4 ? pick(r, list.filter((p) => p.j === Math.min(top, 1))) : null
  const leaf = r() < 0.72
  if (shop) { // the ground floor is one wide window under a striped awning
    const H = Math.min(2.5, h * 0.42), c = pick(r, CLOTH), n = 6, u = (w - 0.3) / n
    g.box(0, 0, z + 0.06, w - 0.1, H, 0.24, trim, { lid: true })
    g.quad([-w * 0.42, 0.55, z + 0.2], [w * 0.1, 0.55, z + 0.2], [w * 0.1, H - 0.4, z + 0.2], [-w * 0.42, H - 0.4, z + 0.2], 0xffdf9a, { glow: 0.28 })
    g.quad([w * 0.18, 0.05, z + 0.2], [w * 0.4, 0.05, z + 0.2], [w * 0.4, H - 0.4, z + 0.2], [w * 0.18, H - 0.4, z + 0.2], shade(trim, -0.4))
    for (let i = 0; i < n; i++) { const a = -w / 2 + 0.15 + i * u, q = i % 2 ? 0xfaf0dd : c; g.quad([a, H - 0.25, z + 1.5], [a + u, H - 0.25, z + 1.5], [a + u, H + 0.5, z + 0.1], [a, H + 0.5, z + 0.1], q, { plain: true }); g.tri([a + u, H - 0.25, z + 1.5], [a, H - 0.25, z + 1.5], [a + u / 2, H - 0.62, z + 1.5], q, { plain: true }); g.tri([a, H - 0.25, z + 1.5], [a + u, H - 0.25, z + 1.5], [a + u / 2, H - 0.62, z + 1.5], q, { plain: true }) }
  } else {
    const p = pick(r, list.filter((q) => q.j === 0)), dw = Math.min(0.72, p.hw + 0.12), dh = Math.min(2.3, p.y + p.hh + 0.12), N = 5, pts = [[-dw, 0], [dw, 0]]
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; pts.push([Math.cos(a) * dw, dh - dw * 0.55 + Math.sin(a) * dw * 0.55]) }
    g.at(p.x, 0, z + 0.06, 0, 1, () => { g.card(pts.map(([a, b]) => [a * 1.22, b * 1.07]), 0, 0.14, shade(wall, 0.4), { center: [0, dh / 2] }); g.card(pts, 0.1, 0.1, trim, { center: [0, dh / 2] }); ledge(g, 0, 0, 0, dw * 3, 0.7, shade(wall, -0.2)) })
    p.door = true
  }
  if (o.plain) return
  for (const p of list) {
    if (p.door || (shop && p.y - p.hh < 2.9)) continue
    if (leaf) for (const s of [-1, 1]) { const a = p.x + s * (p.hw + 0.02), b = p.x + s * (p.hw + p.hw * 0.72), y0 = p.y - p.hh + 0.05, y1 = p.y + p.hh - 0.05, q = [[a, y0, z + 0.06], [b, y0, z + 0.3], [b, y1, z + 0.3], [a, y1, z + 0.06]]; g.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), trim, { pat: PAT.planks }) }
    if (p === balcony) {
      const W = p.hw * 2 + 1.5, y = p.y - p.hh - 0.16
      ledge(g, p.x, y, z, W, 1.15, shade(wall, -0.1))
      for (let i = 0; i <= 6; i++) g.box(p.x - W / 2 + 0.06 + (i * (W - 0.12)) / 6, y + 0.16, z + 1.06, 0.07, 0.8, 0.07, 0x4a4252, { lid: false })
      g.box(p.x, y + 0.92, z + 1.06, W, 0.09, 0.12, 0x4a4252); flowers(g, r, p.x, y + 0.3, z + 1.22, W * 0.7)
    } else if (r() < 0.26) flowers(g, r, p.x, p.y - p.hh - 0.3, z + 0.2, p.hw * 2.1)
    else ledge(g, p.x, p.y - p.hh - 0.14, z, p.hw * 2.3, 0.24, shade(wall, 0.35))
  }
}
const chimney = (g, x, y, z, c) => { g.box(x, y, z, 0.72, 1.9, 0.72, c, { pat: PAT.brick }); g.box(x, y + 1.9, z, 0.95, 0.2, 0.95, shade(c, -0.25)); g.box(x, y + 2.1, z, 0.4, 0.42, 0.4, 0xb9603f, { top: 0x4a3338 }) }
/** A little window let into a roof that slopes down toward +z. */
function dormer(g, x, y, z, wall, roof) {
  g.box(x, y, z, 1.35, 1.35, 1.7, wall, { lid: false }); g.quad([x - 0.4, y + 0.28, z + 0.89], [x + 0.4, y + 0.28, z + 0.89], [x + 0.4, y + 1.12, z + 0.89], [x - 0.4, y + 1.12, z + 0.89], 0x4b6c80, { glow: 0.06 })
  g.gable(x, y + 1.35, z, 1.35, 0.8, 1.7, roof, { end: wall, over: 0.2 })
}
const lid4 = (g, a, b, c, d, y, H, col) => { // a roof with four slopes; c,d is the half size of the ridge
  const P = [[-a, y, b], [a, y, b], [a, y, -b], [-a, y, -b]], Q = [[-c, y + H, d], [c, y + H, d], [c, y + H, -d], [-c, y + H, -d]]
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (Q[i][0] === Q[j][0] && Q[i][2] === Q[j][2]) g.tri(P[i], P[j], Q[i], i % 2 ? shade(col, -0.08) : col, { pat: PAT.tiles }); else g.quad(P[i], P[j], Q[j], Q[i], i % 2 ? shade(col, -0.08) : col, { pat: PAT.tiles }) }
  g.quad(P[3], P[2], P[1], P[0], shade(col, -0.4), { plain: true })
}
function laundry(g, r, x0, x1, y, z) {
  g.quad([x0, y, z], [x1, y, z], [x1, y + 0.06, z], [x0, y + 0.06, z], 0x6d5148, { plain: true }); const n = 4, u = (x1 - x0) / n
  for (let i = 0; i < n; i++) { const a = x0 + (i + 0.14) * u, b = a + u * 0.7, c = pick(r, [0xfffaf0, 0x8fb7c9, 0xe9a08c, 0xf2d08a]), q = [[a, y - 1.05, z], [b, y - 1.05, z], [b, y, z], [a, y, z]]; g.quad(...q, c, { plain: true, sway: 0.16, swayTop: 0 }); g.quad(q[1], q[0], q[3], q[2], c, { plain: true, sway: 0.16, swayTop: 0 }) }
}

export function house(k, o = {}) {
  const r = k.r, g = k.g, look = TOWN[o.town ?? 'city'], kind = o.kind ?? pick(r, look.tops), winged = kind === 'wing'
  const w = o.w ?? (winged ? 4.4 : lerp(4.6, 6.8, r())), d = o.d ?? lerp(4.6, 6.6, r()), h = o.h ?? (kind === 'barn' ? lerp(4, 5.2, r()) : lerp(4.5, 9, r()))
  const wall = o.wall ?? pick(r, look.walls), roof = o.roof ?? pick(r, look.roofs), rh = lerp(1.8, 2.8, r()), x = winged ? -1.3 : 0
  const pale = shade(wall, 0.35), dark = shade(wall, -0.25)
  let tall = h + rh * 0.55
  g.seed = (r() * 255) | 0
  g.at(x, 0, 0, 0, 1, () => {
    g.box(0, 0, 0, w, h, d, wall, { pat: kind === 'barn' ? PAT.planks : PAT.windows, side: shade(wall, -0.06), lid: false })
    g.box(0, 0, 0, w + 0.24, 0.6, d + 0.24, dark, { pat: PAT.brick, top: shade(wall, -0.1) })
    if (kind === 'barn') {
      g.quad([-1.3, 0, d / 2 + 0.06], [1.3, 0, d / 2 + 0.06], [1.3, 2.9, d / 2 + 0.06], [-1.3, 2.9, d / 2 + 0.06], shade(wall, -0.35), { pat: PAT.planks })
      for (const s of [-1, 1]) { const q = [[s * 1.35, 0, d / 2 + 0.08], [s * 2.5, 0, d / 2 + 0.7], [s * 2.5, 2.9, d / 2 + 0.7], [s * 1.35, 2.9, d / 2 + 0.08]]; g.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), look.trim[0], { pat: PAT.planks }); g.quad(...(s > 0 ? [q[1], q[0], q[3], q[2]] : q), shade(look.trim[0], -0.2)) }
      // a gambrel: steep below, shallow above
      const e = w / 2 + 0.5, f = d / 2 + 0.5, m = w * 0.32, y1 = h + 1.9, y2 = h + 3
      for (const s of [-1, 1]) { const a = [[s * e, h - 0.2, s * f], [s * e, h - 0.2, -s * f], [s * m, y1, -s * f], [s * m, y1, s * f]], b = [[s * m, y1, s * f], [s * m, y1, -s * f], [0, y2, -s * f], [0, y2, s * f]]; g.quad(...a, roof, { pat: PAT.tiles }); g.quad(...b, shade(roof, 0.1), { pat: PAT.tiles }) }
      for (const s of [1, -1]) { const z = (s * d) / 2, p = [[-w / 2, h, z], [w / 2, h, z], [m, y1 - 0.1, z], [0, y2 - 0.12, z], [-m, y1 - 0.1, z]]; for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) g.tri(...(s > 0 ? [p[a], p[b], p[c]] : [p[b], p[a], p[c]]), wall, { plain: true }) }
      g.box(0, h + 0.4, d / 2, 1.1, 1.2, 0.16, look.trim[0]); tall = h + 2.4
      return
    }
    if (r() < 0.6) g.box(0, Math.min(h - 1.2, h * 0.5 - 0.1) , 0, w + 0.16, 0.18, d + 0.16, pale)
    front(k, w, h, d / 2, look, wall, o)
    if (kind === 'ridge' || winged) {
      g.box(0, h - 0.24, 0, w + 0.4, 0.24, d + 0.4, pale)
      g.gable(0, h, 0, d, rh, w, roof, { turn: true, end: wall, over: 0.45 }); chimney(g, w * 0.28, h + rh * 0.3, -d * 0.16, dark)
      const n = w > 5.6 ? 2 : 1; if (r() < 0.6) for (let i = 0; i < n; i++) dormer(g, n === 1 ? -w * 0.1 : (i - 0.5) * w * 0.5, h + 0.28, d * 0.25, wall, roof)
    } else if (kind === 'front') {
      g.gable(0, h, 0, w, rh + 0.6, d, roof, { end: wall, over: 0.5 }); chimney(g, w * 0.26, h + rh * 0.3, -d * 0.2, dark)
      const p = []; for (let i = 0; i < 9; i++) p.push([Math.cos((i / 9) * 6.283) * 0.5, h + rh * 0.42 + Math.sin((i / 9) * 6.283) * 0.5]); g.card(p, d / 2 + 0.05, 0.12, 0x4b6c80, { center: [0, h + rh * 0.42], edge: pale })
      tall += 0.4
    } else if (kind === 'step') { // the gable climbs in steps
      g.gable(0, h, -0.1, w - 0.3, rh, d - 0.5, roof, { end: wall, over: 0.05 })
      const n = 4, e = w / 2 + 0.12, sx = (e - 0.55) / n, sy = (rh + 0.9) / n, half = []
      for (let i = 0; i < n; i++) half.push([e - i * sx, h + i * sy], [e - i * sx, h + (i + 1) * sy])
      half.push([0.55, h + n * sy], [0.55, h + n * sy + 0.5])
      const pts = [[-e, h - 0.4], [e, h - 0.4], ...half, ...half.map(([a, b]) => [-a, b]).reverse()]
      for (const s of [1, -1]) g.card(pts, s * (d / 2 - 0.02), 0.36, shade(wall, 0.12), { center: [0, h + 0.2], edge: pale, aoIn: 1 })
      g.box(0, h + rh * 0.28, d / 2 + 0.2, 0.8, 1, 0.08, 0x4b6c80); tall = h + rh * 0.8
    } else if (kind === 'hip') {
      g.box(0, h - 0.24, 0, w + 0.5, 0.24, d + 0.5, pale); const m = Math.min(w, d) / 2
      lid4(g, w / 2 + 0.6, d / 2 + 0.6, Math.max(0.35, w / 2 - m + 0.35), Math.max(0.35, d / 2 - m + 0.35), h, rh, roof); g.box(0, h + rh, 0, 0.7, 0.16, 0.7, shade(roof, 0.2)); chimney(g, -w * 0.3, h + rh * 0.2, -d * 0.2, dark)
    } else if (kind === 'mansard') {
      g.box(0, h - 0.26, 0, w + 0.5, 0.26, d + 0.5, pale); lid4(g, w / 2 + 0.3, d / 2 + 0.3, w / 2 - 0.55, d / 2 - 0.55, h, 2.3, shade(roof, -0.1))
      g.box(0, h + 2.3, 0, w - 0.8, 0.22, d - 0.8, pale, { top: shade(roof, 0.12) }); const n = w > 5.4 ? 2 : 1
      for (let i = 0; i < n; i++) dormer(g, n === 1 ? 0 : (i - 0.5) * w * 0.48, h + 0.25, d / 2 - 0.6, wall, roof)
      chimney(g, w * 0.3, h + 1.6, -d * 0.2, dark); tall = h + 2.3
    } else { // a flat roof somebody lives on
      const t = 0.3, H = 0.8, c = pale
      g.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], shade(roof, 0.3), { pat: PAT.checks })
      g.box(0, h - 0.1, d / 2, w + 0.3, H, t, c); g.box(0, h - 0.1, -d / 2, w + 0.3, H, t, c); g.box(w / 2, h - 0.1, 0, t, H, d, c); g.box(-w / 2, h - 0.1, 0, t, H, d, c)
      g.box(-w * 0.24, h, -d * 0.22, w * 0.42, 2.2, d * 0.42, wall, { top: shade(roof, 0.05) })
      g.box(w * 0.04, h, d * 0.1, 0.1, 2.1, 0.1, 0x7b5340); g.box(w * 0.42, h, d * 0.1, 0.1, 2.1, 0.1, 0x7b5340); laundry(g, r, w * 0.04, w * 0.42, h + 1.9, d * 0.1)
      flowers(g, r, -w * 0.2, h, d * 0.3, 1.5); tall = h + 1.4
    }
  })
  if (winged) { // a lower room built on beside it
    const W = 2.8, H = h * 0.58, D = d * 0.78, X = x + w / 2 + W / 2
    g.box(X, 0, -0.3, W, H, D, shade(wall, 0.12), { pat: PAT.windows, lid: false }); g.box(X, 0, -0.3, W + 0.2, 0.5, D + 0.2, dark, { pat: PAT.brick })
    g.quad([X - W / 2 - 0.05, H, D / 2 - 0.3 + 0.4], [X + W / 2 + 0.4, H - 0.2, D / 2 - 0.3 + 0.4], [X + W / 2 + 0.4, H - 0.2, -D / 2 - 0.7], [X - W / 2 - 0.05, H, -D / 2 - 0.7], shade(roof, -0.4), { plain: true })
    const a = [X - W / 2, H + 1.5], b = [X + W / 2 + 0.45, H - 0.15], z0 = D / 2 + 0.1, z1 = -D / 2 - 0.7
    g.quad([b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [a[0], a[1], z0], roof, { pat: PAT.tiles })
    for (const s of [1, -1]) { const z = s > 0 ? D / 2 - 0.3 : -D / 2 - 0.3, t = [[X - W / 2, H, z], [X + W / 2, H, z], [X - W / 2, H + 1.4, z]]; g.tri(...(s > 0 ? t : [t[1], t[0], t[2]]), shade(wall, 0.12)) }
    k.solid(0.1, 0, 0, w + W, H + 0.8, d, 'house'); k.solid(x, 0, 0, w, tall, d, 'house')
  } else k.solid(0, 0, 0, w, tall, d, 'house')
}
