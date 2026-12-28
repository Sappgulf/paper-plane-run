/**
 * Cut-paper geometry builder.
 *
 * Everything in the world is folded from the same few cuts: quads, prisms,
 * slabs and cards. Each vertex carries what the paper shader needs to draw a
 * believable sheet: flat normal, colour with baked shade, the face's own size
 * in metres (so cut edges stay the same width on a hut and a tower) and a small
 * block of effects (pattern, glow, sway, seed).
 */
export const PAT = Object.freeze({
  none: 0, windows: 1, tiles: 2, planks: 3, print: 4, brick: 5, water: 6, grass: 7, cobble: 8, dots: 9, checks: 10, snow: 11, rays: 12, card: 13, ruled: 14, strata: 15, sand: 16, wood: 17,
})

const hexCache = new Map()
export function rgb(hex) {
  let c = hexCache.get(hex)
  if (!c) {
    c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
    hexCache.set(hex, c)
  }
  return c
}
export function mixHex(a, b, t) {
  const x = rgb(a), y = rgb(b)
  return (Math.round(x[0] + (y[0] - x[0]) * t) << 16) | (Math.round(x[1] + (y[1] - x[1]) * t) << 8) | Math.round(x[2] + (y[2] - x[2]) * t)
}
export const shade = (hex, k) => (k >= 0 ? mixHex(hex, 0xffffff, k) : mixHex(hex, 0x1b1420, -k))

export class Geo {
  constructor(capacity = 4096) {
    this.n = 0
    this._alloc(capacity)
    this.stack = []
    this.m = [1, 0, 0, 0, 0, 1] // cos, sin, tx, ty, tz, scale
    this.seed = 0
  }

  _alloc(cap) {
    const old = this.cap ? this : null
    const next = {
      pos: new Float32Array(cap * 3), nor: new Int8Array(cap * 4), col: new Uint8Array(cap * 4),
      uv: new Float32Array(cap * 4), fx: new Uint8Array(cap * 4),
    }
    if (old) for (const k of Object.keys(next)) next[k].set(this[k])
    Object.assign(this, next)
    this.cap = cap
  }

  reset() { this.n = 0; this.stack.length = 0; this.m = [1, 0, 0, 0, 0, 1]; return this }

  /** Run `fn` with everything it cuts moved, turned about Y and scaled. */
  at(x, y, z, ry, s, fn) {
    const [c, sn, tx, ty, tz, sc] = this.m
    const C = Math.cos(ry), S = Math.sin(ry)
    this.stack.push(this.m)
    this.m = [c * C - sn * S, sn * C + c * S, tx + sc * (c * x + sn * z), ty + sc * y, tz + sc * (-sn * x + c * z), sc * s]
    fn(this)
    this.m = this.stack.pop()
    return this
  }

  point(x, y, z) {
    const [c, s, tx, ty, tz, k] = this.m
    return [tx + k * (c * x + s * z), ty + k * y, tz + k * (-s * x + c * z)]
  }

  _v(p, n, color, ao, u, v, du, dv, pat, glow, sway) {
    if (this.n >= this.cap) this._alloc(this.cap * 2)
    const i = this.n++
    const c = rgb(color)
    this.pos[i * 3] = p[0]; this.pos[i * 3 + 1] = p[1]; this.pos[i * 3 + 2] = p[2]
    const j = i * 4
    this.nor[j] = n[0] * 127; this.nor[j + 1] = n[1] * 127; this.nor[j + 2] = n[2] * 127
    this.col[j] = c[0]; this.col[j + 1] = c[1]; this.col[j + 2] = c[2]; this.col[j + 3] = ao * 255
    this.uv[j] = u; this.uv[j + 1] = v; this.uv[j + 2] = du; this.uv[j + 3] = dv
    this.fx[j] = pat; this.fx[j + 1] = glow * 255; this.fx[j + 2] = sway * 255; this.fx[j + 3] = this.seed & 255
  }

  /** Four corners, counter-clockwise from outside. o: pat, glow, ao (bottom), aoTop, sway, swayTop, plain */
  quad(a, b, c, d, color, o = {}) {
    const A = this.point(...a), B = this.point(...b), C = this.point(...c), D = this.point(...d)
    const n = normal(A, B, D.every((v, i) => v === A[i]) ? C : D)
    const du = dist(A, B), dv = dist(A, D)
    const du2 = o.plain ? 0 : Math.max(du, dist(D, C)), dv2 = o.plain ? 0 : dv
    const top = dist(D, C), off = (du - top) / 2
    const ao = o.ao ?? 1, at = o.aoTop ?? 1, p = o.pat ?? 0, g = o.glow ?? 0, s = o.sway ?? 0, st = o.swayTop ?? s
    // o.strip: one length of a longer sheet, so only its long edges are cut
    const S = o.strip ? 500 : 0
    const V = (P, q, u, v, sw) => this._v(P, n, color, q, u + S, v, du2 + S * 2, dv2, p, g, sw)
    if (o.face) { // one wall made of many pieces: the pattern runs straight across all of them
      V(A, ao, a[0] + 200, a[1], s); V(B, ao, b[0] + 200, b[1], s); V(C, at, c[0] + 200, c[1], st)
      V(A, ao, a[0] + 200, a[1], s); V(C, at, c[0] + 200, c[1], st); V(D, at, d[0] + 200, d[1], st)
      return this
    }
    V(A, ao, 0, 0, s); V(B, ao, du, 0, s); V(C, at, du - off, dv, st)
    V(A, ao, 0, 0, s); V(C, at, du - off, dv, st); V(D, at, off, dv, st)
    return this
  }

  tri(a, b, c, color, o = {}) {
    const A = this.point(...a), B = this.point(...b), C = this.point(...c)
    const n = normal(A, B, C)
    const du = dist(A, B)
    const ao = o.ao ?? 1, at = o.aoTop ?? 1, p = o.pat ?? 0, g = o.glow ?? 0, s = o.sway ?? 0, st = o.swayTop ?? s
    const ab = sub(B, A), ac = sub(C, A)
    const L = Math.hypot(...ab) || 1
    const u = (ac[0] * ab[0] + ac[1] * ab[1] + ac[2] * ab[2]) / L
    const v = Math.sqrt(Math.max(0, dot(ac, ac) - u * u))
    // A triangle marks itself with a negative height so the shader can find its cut edge.
    const dv = o.plain ? 0 : -v
    this._v(A, n, color, ao, 0, 0, du, dv, p, g, s)
    this._v(B, n, color, ao, du, 0, du, dv, p, g, s)
    this._v(C, n, color, at, u, v, du, dv, p, g, st)
    return this
  }

  /** One flat sheet cut into n slips from a to b, so it can bend; the pattern and the cut edge still run right across. */
  sheet(a, b, c, color, o = {}, n = 4) {
    const A = this.point(...a), B = this.point(...b), C = this.point(...c), N = normal(A, B, C), ab = sub(B, A), ac = sub(C, A), L = Math.hypot(...ab) || 1
    const u = dot(ac, ab) / L, v = Math.sqrt(Math.max(0, dot(ac, ac) - u * u)), dv = o.plain ? 0 : -v, m = (t, w) => [0, 1, 2].map((i) => A[i] + ab[i] * t * w + ac[i] * (1 - w))
    const V = (t, w) => this._v(m(t, w), N, color, 1, L * t * w + u * (1 - w), v * (1 - w), L, dv, o.pat ?? 0, o.glow ?? 0, 0) // w: 1 on ab, 0 at c
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const t0 = i / n, t1 = (i + 1) / n, w0 = 1 - j * 0.5, w1 = 0.5 - j * 0.5; V(t0, w0); V(t1, w0); V(t1, w1); if (!j) { V(t0, w0); V(t1, w1); V(t0, w1) } }
    return this
  }

  /** Box standing on y. o.top colours the lid. */
  box(x, y, z, w, h, d, color, o = {}) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h
    const s = { pat: o.pat, glow: o.glow, ao: o.ao ?? 0.72, aoTop: 1, sway: o.sway, swayTop: o.swayTop }
    this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], color, s)
    this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], color, s)
    this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], o.side ?? color, s)
    this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], o.side ?? color, s)
    if (o.lid !== false) this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], o.top ?? color, { pat: o.topPat, glow: o.glow, sway: o.swayTop })
    if (o.floor) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], o.floorColor ?? shade(color, -0.25))
    return this
  }

  /** Ridge roof running along z (or x with o.turn). */
  gable(x, y, z, w, h, d, color, o = {}) {
    const ov = o.over ?? 0.3
    const go = () => {
      const a = -w / 2 - ov, b = w / 2 + ov, c = -d / 2 - ov, e = d / 2 + ov
      const r = { pat: o.pat ?? PAT.tiles }
      this.quad([a, 0, c], [a, 0, e], [0, h, e], [0, h, c], color, r)
      this.quad([b, 0, e], [b, 0, c], [0, h, c], [0, h, e], shade(color, -0.08), r)
      const f = o.end ?? 0xf6ead6
      this.tri([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [0, h * 0.94, d / 2], f)
      this.tri([w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], [0, h * 0.94, -d / 2], f)
      this.quad([a, 0, c], [b, 0, c], [b, 0, e], [a, 0, e], shade(color, -0.4), { plain: true })
    }
    return this.at(x, y, z, o.turn ? Math.PI / 2 : 0, 1, go)
  }

  /** n-sided tapered drum. r1 = 0 makes a cone. */
  drum(x, y, z, r0, r1, h, n, color, o = {}) {
    const t = y + h, off = o.spin ?? 0
    for (let i = 0; i < n; i++) {
      const p = (i / n) * Math.PI * 2 + off, q = ((i + 1) / n) * Math.PI * 2 + off
      const A = [x + Math.cos(q) * r0, y, z + Math.sin(q) * r0], B = [x + Math.cos(p) * r0, y, z + Math.sin(p) * r0]
      const col = o.stripe && i % 2 ? o.stripe : color
      const e = { pat: o.pat, glow: o.glow, ao: o.ao ?? 0.75, sway: o.sway, swayTop: o.swayTop }
      if (r1 <= 0.001) this.tri(A, B, [x, t, z], col, e)
      else {
        this.quad(A, B, [x + Math.cos(p) * r1, t, z + Math.sin(p) * r1], [x + Math.cos(q) * r1, t, z + Math.sin(q) * r1], col, e)
        if (o.lid !== false) this.tri([x + Math.cos(q) * r1, t, z + Math.sin(q) * r1], [x + Math.cos(p) * r1, t, z + Math.sin(p) * r1], [x, t, z], o.top ?? color, { plain: true, glow: o.glow })
      }
      if (o.floor) this.tri(B, A, [x, y, z], shade(color, -0.3), { plain: true })
    }
    return this
  }

  /** A flat sheet cut to `pts` ([x,z] pairs, star-shaped, counter-clockwise from above), laid at y with thickness h. */
  slab(pts, y, h, top, side, o = {}) {
    const n = pts.length, t = y + h
    let cx = 0, cz = 0
    for (const p of pts) { cx += p[0] / n; cz += p[1] / n }
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n]
      this.quad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], t, q[1]], [p[0], t, p[1]], side, { ao: o.ao ?? 0.7, plain: o.plainSide, strip: true, pat: o.sidePat })
      this.tri([p[0], t, p[1]], [q[0], t, q[1]], [cx, t, cz], top, { pat: o.pat, glow: o.glow, plain: !o.rim, })
    }
    return this
  }

  /** An upright card cut to `pts` ([x,y] pairs, star-shaped, counter-clockwise from the front). */
  card(pts, z, thick, front, o = {}) {
    const n = pts.length, h = thick / 2
    let cx = 0, cy = 0, top = -1e9, bot = 1e9
    for (const p of pts) { cx += p[0] / n; cy += p[1] / n; top = Math.max(top, p[1]); bot = Math.min(bot, p[1]) }
    if (o.center) [cx, cy] = o.center
    const sw = (y) => (o.sway ?? 0) * (y - bot) / Math.max(0.01, top - bot)
    const back = o.back ?? front, edge = o.edge ?? shade(front, 0.35)
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n]
      const s0 = { plain: !o.rim, pat: o.pat, glow: o.glow, sway: sw(p[1]), swayTop: sw(cy), ao: 1, aoTop: o.aoIn ?? 0.92 }
      this.tri([p[0], p[1], z + h], [q[0], q[1], z + h], [cx, cy, z + h], front, s0)
      this.tri([q[0], q[1], z - h], [p[0], p[1], z - h], [cx, cy, z - h], back, s0)
      if (thick > 0.01) this.quad([q[0], q[1], z + h], [p[0], p[1], z + h], [p[0], p[1], z - h], [q[0], q[1], z - h], edge, { plain: true, sway: sw(p[1]), glow: o.glow })
    }
    return this
  }

  /** A wall in the xy plane with a round-topped opening. Opening is centred on x. */
  arch(x, y, z, w, h, d, iw, ih, color, o = {}) {
    const N = o.seg ?? 8, r = iw / 2, spring = y + ih - r, top = y + h, f = z + d / 2, b = z - d / 2
    const side = o.side ?? shade(color, -0.12), inner = o.inner ?? shade(color, -0.28), p = { pat: o.pat, ao: 0.8, plain: true, face: true }
    const L = x - w / 2, R = x + w / 2, l = x - r, rr = x + r
    this.quad([L, y, f], [l, y, f], [l, spring, f], [L, spring, f], color, p)
    this.quad([rr, y, f], [R, y, f], [R, spring, f], [rr, spring, f], color, p)
    this.quad([l, y, b], [L, y, b], [L, spring, b], [l, spring, b], color, p)
    this.quad([R, y, b], [rr, y, b], [rr, spring, b], [R, spring, b], color, p)
    this.quad([l, y, f], [l, y, b], [l, spring, b], [l, spring, f], inner, { plain: true })
    this.quad([rr, y, b], [rr, y, f], [rr, spring, f], [rr, spring, b], inner, { plain: true })
    const px = (i) => x - Math.cos((i / N) * Math.PI) * r, py = (i) => spring + Math.sin((i / N) * Math.PI) * r
    const ox = (i) => L + (i / N) * w
    for (let i = 0; i < N; i++) {
      const y0 = i === 0 ? spring : top, y1 = i === N - 1 ? spring : top
      const a = [px(i), py(i)], c = [px(i + 1), py(i + 1)]
      this.quad([a[0], a[1], f], [c[0], c[1], f], [ox(i + 1), top, f], [ox(i), top, f], color, { plain: true, pat: o.pat, face: true })
      this.quad([c[0], c[1], b], [a[0], a[1], b], [ox(i), top, b], [ox(i + 1), top, b], color, { plain: true, pat: o.pat, face: true })
      this.quad([c[0], c[1], f], [a[0], a[1], f], [a[0], a[1], b], [c[0], c[1], b], inner, { plain: true })
      if (i === 0) {
        this.tri([L, spring, f], [a[0], a[1], f], [L, top, f], color, { plain: true, pat: o.pat })
        this.tri([a[0], a[1], b], [L, spring, b], [L, top, b], color, { plain: true, pat: o.pat })
      }
      if (i === N - 1) {
        this.tri([c[0], c[1], f], [R, spring, f], [R, top, f], color, { plain: true, pat: o.pat })
        this.tri([R, spring, b], [c[0], c[1], b], [R, top, b], color, { plain: true, pat: o.pat })
      }
      void y0; void y1
    }
    this.quad([R, y, f], [R, y, b], [R, top, b], [R, top, f], side, { ao: 0.75 })
    this.quad([L, y, b], [L, y, f], [L, top, f], [L, top, b], side, { ao: 0.75 })
    this.quad([L, top, f], [R, top, f], [R, top, b], [L, top, b], o.top ?? shade(color, 0.2))
    return this
  }

  /** Copy a finished template through the current transform. Much cheaper than cutting it again. */
  stamp(t) {
    const need = this.n + t.n
    if (need > this.cap) this._alloc(Math.max(need, this.cap * 2))
    const [c, s, tx, ty, tz, k] = this.m
    let o = this.n
    for (let i = 0; i < t.n; i++, o++) {
      const i3 = i * 3, i4 = i * 4, o3 = o * 3, o4 = o * 4
      const x = t.pos[i3], y = t.pos[i3 + 1], z = t.pos[i3 + 2]
      this.pos[o3] = tx + k * (c * x + s * z); this.pos[o3 + 1] = ty + k * y; this.pos[o3 + 2] = tz + k * (-s * x + c * z)
      const nx = t.nor[i4], nz = t.nor[i4 + 2]
      this.nor[o4] = c * nx + s * nz; this.nor[o4 + 1] = t.nor[i4 + 1]; this.nor[o4 + 2] = -s * nx + c * nz
      this.uv[o4] = t.uv[i4] * k; this.uv[o4 + 1] = t.uv[i4 + 1] * k; this.uv[o4 + 2] = t.uv[i4 + 2] * k; this.uv[o4 + 3] = t.uv[i4 + 3] * k
      this.fx[o4 + 3] = (t.fx[i4 + 3] + this.seed) & 255
      for (let e = 0; e < 4; e++) { this.col[o4 + e] = t.col[i4 + e]; if (e < 3) this.fx[o4 + e] = t.fx[i4 + e] }
    }
    this.n = o
    return this
  }

  arrays() {
    const n = this.n
    return { n, pos: this.pos.slice(0, n * 3), nor: this.nor.slice(0, n * 4), col: this.col.slice(0, n * 4), uv: this.uv.slice(0, n * 4), fx: this.fx.slice(0, n * 4) }
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
function normal(a, b, c) {
  const u = sub(b, a), v = sub(c, a)
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const l = Math.hypot(...n) || 1
  return [n[0] / l, n[1] / l, n[2] / l]
}

/** A round-ish hand-cut outline, counter-clockwise seen from above (+y). */
export function blob(rng, rx, rz, n = 11, wobble = 0.16, cx = 0, cz = 0) {
  const pts = []
  const ph = rng() * 6.28
  for (let i = 0; i < n; i++) {
    const a = -(i / n) * Math.PI * 2 + ph
    const k = 1 - wobble / 2 + rng() * wobble
    pts.push([cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k])
  }
  return pts
}

/** A round-ish limb between two points. */
export function limb(g, a, b, ra, rb, n, color, o = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = d.map((v) => v / l)
  const s = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], norm = (p) => { const k = Math.hypot(...p) || 1; return p.map((v) => v / k) }
  const e = norm(cross(u, s)), f = cross(u, e)
  const P = (c, r, t) => [0, 1, 2].map((i) => c[i] + (e[i] * Math.cos(t) + f[i] * Math.sin(t)) * r)
  for (let i = 0; i < n; i++) {
    const q = (i / n) * 6.2832, p = ((i + 1) / n) * 6.2832, col = o.stripe && i % 2 ? o.stripe : color
    if (rb < 0.01) g.tri(P(a, ra, q), P(a, ra, p), b, col, { pat: o.pat })
    else g.quad(P(a, ra, q), P(a, ra, p), P(b, rb, p), P(b, rb, q), col, { pat: o.pat, glow: o.glow })
    if (o.cap !== false && rb >= 0.01) g.tri(P(b, rb, q), P(b, rb, p), b, o.top ?? shade(color, 0.3), { plain: true, glow: o.glow })
  }
}

/** A box from any eight corners: four round one end, then the four facing them. Faces turn outward by themselves. */
export function hexa(g, P, color, o = {}) {
  const mid = [0, 1, 2].map((i) => P.reduce((t, p) => t + p[i], 0) / 8)
  for (const [n, f] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]].entries()) {
    const q = f.map((i) => P[i]), m = normal(q[0], q[1], q[2]), c = [0, 1, 2].map((i) => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4 - mid[i])
    if (dot(m, c) < 0) q.reverse()
    g.quad(...q, o.faces?.[n] ?? (m[1] * Math.sign(dot(m, c)) > 0.7 ? o.top ?? color : color), { pat: o.pat, glow: o.glow, plain: o.plain })
  }
}
/** A square-cut stick from a to b, w across and t deep. */
export function bar(g, a, b, w, t, color, o = {}) {
  const d = sub(b, a), l = Math.hypot(...d) || 1, u = d.map((v) => v / l), s = Math.abs(u[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1]
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], e = cross(u, s), k = Math.hypot(...e) || 1, f = e.map((v) => v / k), h = cross(f, u)
  const at = (c, i, j) => [0, 1, 2].map((q) => c[q] + (f[q] * i * w) / 2 + (h[q] * j * t) / 2)
  hexa(g, [a, b].flatMap((c) => [at(c, -1, -1), at(c, 1, -1), at(c, 1, 1), at(c, -1, 1)]), color, o)
}
/** A round thing turned on a lathe: rings of [radius, height], painted by ring and side. */
export function turned(g, prof, n, paint, o = {}) {
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = (j / n) * 6.2832, b = ((j + 1) / n) * 6.2832, P = (t, q) => [Math.cos(t) * q[0], q[1], Math.sin(t) * q[0]], p = prof[i], q = prof[i + 1], c = paint(i, j)
    if (q[0] < 0.01) g.tri(P(b, p), P(a, p), P(a, q), c, o); else if (p[0] < 0.01) g.tri(P(a, p), P(a, q), P(b, q), c, o); else g.quad(P(b, p), P(a, p), P(a, q), P(b, q), c, o)
  }
}
