/** The giants: long bodies folded fresh every frame along a line, plus the heads, fins and tails that ride on them. */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3 } from 'three'
import { Geo, shade } from './geo.js'

const cut = (fn, cap = 1200) => { const g = new Geo(cap); fn(g); return g.arrays() }
const both = (g, a, b, c, col, o) => { g.tri(a, b, c, col, o); g.tri(b, a, c, shade(col, -0.12), o) }
const mirror = (fn) => { fn(1); fn(-1) }

/** A tube of flat paper facets. `ring(i)` gives its half-width and half-height, `paint(i, j)` its colours. */
export function createWorm(stage, { rings, sides, ring, paint, glow = 0 }) {
  const n = (rings - 1) * sides * 6, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), geo = new BufferGeometry()
  const col = new Uint8Array(n * 4), fx = new Uint8Array(n * 4)
  let v = 0
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) { const c = paint(i, j); for (let k = 0; k < 6; k++, v++) { col.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], v * 4); fx.set([0, glow, 0, (i * 37) & 255], v * 4) } }
  const P = new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage), N = new BufferAttribute(nor, 3).setUsage(DynamicDrawUsage), F = new BufferAttribute(fx, 4)
  geo.setAttribute('position', P); geo.setAttribute('normal', N); geo.setAttribute('aCol', new BufferAttribute(col, 4, true)); geo.setAttribute('aUv', new BufferAttribute(new Float32Array(n * 4), 4)); geo.setAttribute('aFx', F)
  const mesh = new Mesh(geo, stage.kit.body); mesh.frustumCulled = false; mesh.visible = false; mesh.userData.cast = true; stage.scene.add(mesh)
  const R = Array.from({ length: rings * sides }, () => new Vector3()), a = new Vector3(), b = new Vector3(), d = new Vector3(), side = new Vector3(), up = new Vector3()
  const corner = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]
  return {
    mesh,
    setGlow(g) { for (let i = 1; i < fx.length; i += 4) fx[i] = g; F.needsUpdate = true },
    /** pts: [x, y, z] from the head back. */
    lay(pts, k = 1) {
      mesh.visible = pts.length >= rings && k > 0
      if (!mesh.visible) return
      for (let i = 0; i < rings; i++) {
        const p = pts[i], q = pts[Math.max(0, i - 1)], r = pts[Math.min(rings - 1, i + 1)]
        d.set(q[0] - r[0], q[1] - r[1], q[2] - r[2]).normalize(); side.set(-d.z, 0, d.x).normalize(); up.crossVectors(side, d)
        const [w, h] = ring(i)
        for (let j = 0; j < sides; j++) { const t = ((j + 0.5) / sides) * Math.PI * 2 - Math.PI / 2, x = Math.cos(t) * w * k, y = Math.sin(t) * h * k; R[i * sides + j].set(p[0] + side.x * x + up.x * y, p[1] + side.y * x + up.y * y, p[2] + side.z * x + up.z * y) }
      }
      let o = 0
      for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
        const at = (u, w) => R[(i + u) * sides + ((j + w) % sides)]
        const p0 = at(0, 0), p1 = at(1, 0), p2 = at(1, 1), p3 = at(0, 1)
        a.subVectors(p2, p0); b.subVectors(p3, p1); a.cross(b).normalize()
        const cx = p0.x + p1.x + p2.x + p3.x, cy = p0.y + p1.y + p2.y + p3.y, m0 = pts[i], m1 = pts[i + 1]
        const out = a.x * (cx / 4 - (m0[0] + m1[0]) / 2) + a.y * (cy / 4 - (m0[1] + m1[1]) / 2) + a.z * ((p0.z + p1.z + p2.z + p3.z) / 4 - (m0[2] + m1[2]) / 2) >= 0
        if (!out) a.negate()
        for (let q = 0; q < 6; q++) { const [u, w] = corner[out ? q : [0, 2, 1, 3, 5, 4][q]], p = at(u, w); pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; nor[o] = a.x; nor[o + 1] = a.y; nor[o + 2] = a.z; o += 3 }
      }
      P.needsUpdate = true; N.needsUpdate = true
    },
  }
}

/** Dragon head, nose toward -z. */
export const dragonHead = (skin, trim, horn = 0xfdf0d4) => cut((g) => {
  const S = (k) => shade(skin, k), T = (k) => shade(trim, k)
  mirror((q) => {
    const f = (a, b, c, col, o) => both(g, [a[0] * q, a[1], a[2]], [b[0] * q, b[1], b[2]], [c[0] * q, c[1], c[2]], col, o)
    const brow = [0.95, 1.05, -0.5], cheek = [1.35, 0.05, 0.4], nose = [0.62, 0.62, -3.5], lip = [0.95, -0.05, -3.2], back = [1.25, 0.85, 1.1], top = [0, 1.35, 0.5], bridge = [0, 0.85, -2.9], tip = [0, 0.35, -4], jaw = [0.7, -0.6, -2.6], hinge = [1.1, -0.65, 0.5], chin = [0, -0.85, -2.7]
    f(top, brow, bridge, S(0.12)); f(brow, nose, bridge, S(0.04)); f(top, back, brow, S(0.06)); f(brow, cheek, nose, S(-0.04)); f(nose, cheek, lip, S(-0.1)); f(brow, back, cheek, S(-0.02)); f(bridge, nose, tip, S(0.2)); f(nose, lip, tip, S(0))
    f(lip, cheek, [0, -0.1, -0.4], 0x8c2f3c); f(lip, [0, -0.1, -0.4], tip, 0x8c2f3c); f(hinge, jaw, [0, -0.75, 0], T(-0.05)); f(jaw, chin, [0, -0.75, 0], T(0.1)); f(hinge, cheek, [0.8, -0.3, -0.2], S(-0.16))
    f([0.8, -0.08, -3], [0.62, -0.08, -2.6], [0.72, -0.62, -2.8], 0xffffff); f([0.95, -0.05, -2.2], [0.9, -0.05, -1.8], [0.88, -0.45, -2], 0xffffff)
    f([0.98, 0.72, -1.15], [0.96, 0.98, -0.5], [1.14, 0.5, -0.45], 0xfffbe8, { glow: 0.5 }); f([1.04, 0.74, -0.85], [1.03, 0.86, -0.6], [1.13, 0.6, -0.58], 0x1f1a2a)
    f([0.6, 1.15, 0.2], [0.9, 1.05, 0.4], [1.25, 2.9, 2.3], horn); f([0.75, 1.1, 0.7], [0.6, 1.15, 0.2], [1.25, 2.9, 2.3], shade(horn, -0.12)); f([0.95, 1.95, 1.2], [1.05, 1.75, 1.5], [1.9, 2.5, 1.5], horn)
    for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.44, c = Math.cos(a), s = Math.sin(a); f([c * 0.9, s * 0.9 + 0.1, 0.7], [Math.cos(a + 0.4) * 0.95, Math.sin(a + 0.4) * 0.95 + 0.1, 0.8], [c * 2.7, s * 2.5 + 0.2, 2.7 + (i % 2) * 0.8], i % 2 ? T(0.05) : T(0.3)) }
    for (let i = 0; i < 4; i++) { const p = (k) => [0.9 + k * 0.75, 0.4 + Math.sin(k * 1.5) * 0.6, -3.3 + k * 1.5]; const a = p(i), b = p(i + 1); f(a, b, [b[0], b[1] + 0.16 * (1 - i / 4), b[2]], T(0.2), { sway: 0.5 }) }
  })
})
/** One crest of the spine: a fin above, a gold scale at each flank. */
export const dragonFin = (trim) => cut((g) => {
  both(g, [0, 1.05, -0.9], [0, 1, 0.7], [0, 2.5, 1.2], trim); both(g, [0.06, 1.05, -0.5], [0.06, 1, 0.6], [0.06, 1.95, 0.9], shade(trim, 0.35))
  mirror((q) => { both(g, [q * 1.12, 0.35, -0.7], [q * 1.12, -0.25, -0.5], [q * 1.75, -0.1, 0.9], shade(trim, 0.18)) })
}, 200)
export const dragonLeg = (skin, trim) => cut((g) => { mirror((q) => { both(g, [q * 0.9, -0.4, -0.4], [q * 0.9, -0.5, 0.5], [q * 2.1, -1.5, 0.3], skin); both(g, [q * 2.1, -1.5, 0.3], [q * 1.8, -1.2, 0.2], [q * 2, -2.3, -0.9], shade(skin, 0.1)); for (let i = -1; i < 2; i++) both(g, [q * 2 + i * 0.12, -2.2, -0.8], [q * 2 + i * 0.3, -2.3, -0.7], [q * 2 + i * 0.5, -2.7, -1.7], trim) }) }, 300)
export const dragonTail = (trim) => cut((g) => { for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, p = [Math.sin(a) * 2.6, Math.cos(a) * 0.9 * (i % 2 ? 1 : 0.6), 3.8 - Math.abs(a) * 0.9]; both(g, [Math.sin(a - 0.25) * 0.4, 0, 0], [Math.sin(a + 0.25) * 0.4, 0.1, 0], p, i % 2 ? trim : shade(trim, 0.35)) } }, 200)
/** What you are reeling in. */
export const pearl = () => cut((g) => { const N = 9, M = 6, P = (i, j) => { const a = (i / N) * 6.2832, b = (j / M) * Math.PI; return [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)] }; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const c = (i + j) % 2 ? 0xfff6d8 : 0xffe39a; g.tri(P(i, j), P(i + 1, j + 1), P(i, j + 1), c, { plain: true, glow: 0.8 }); g.tri(P(i, j), P(i + 1, j), P(i + 1, j + 1), c, { plain: true, glow: 0.8 }) } }, 900)

export const whaleFace = () => cut((g) => { mirror((q) => { const f = (a, b, c, col, o) => both(g, [a[0] * q, a[1], a[2]], [b[0] * q, b[1], b[2]], [c[0] * q, c[1], c[2]], col, o); f([1.62, 0.25, 0.1], [1.72, 0.62, 0.5], [1.86, 0.12, 0.7], 0xfffbe8); f([1.76, 0.3, 0.35], [1.8, 0.44, 0.52], [1.85, 0.22, 0.6], 0x1f1a2a); f([0.9, -0.42, -1.5], [1.8, -0.3, 1.2], [1.7, -0.5, 1.2], 0x24476b) }) }, 200)
export const whaleFin = () => cut((g) => { mirror((q) => { both(g, [q * 2, -0.8, -0.9], [q * 2.1, -1, 0.9], [q * 5.6, -1.9, 2.8], 0x3b6e94); both(g, [q * 2.1, -1, 0.9], [q * 4, -1.6, 2.9], [q * 5.6, -1.9, 2.8], 0x5f93b4) }) }, 200)
export const whaleFluke = () => cut((g) => { mirror((q) => { both(g, [q * 0.2, 0, -0.6], [0, 0, 1.1], [q * 3.7, 0.35, 2.4], 0x3b6e94); both(g, [0, 0, 1.1], [q * 1.7, 0.2, 2.2], [q * 3.7, 0.35, 2.4], 0x5f93b4) }) }, 200)
/** A crown of spray: strips of blue and white paper curling outward round a ring. */
export const sprayRing = () => cut((g) => { const N = 26; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = a + 0.2, P = (t, r, z) => [Math.cos(t) * r, Math.sin(t) * r, z], c = [0xffffff, 0xbfe6f2, 0x7cc4dc][i % 3], k = 1.22 + (i % 4) * 0.09; both(g, P(a, 1, 0), P(b, 1, 0.02), P(a + 0.16, k, 0.12), c, { plain: true, glow: 0.35 }); both(g, P(a, 1, 0.05), P(a, 1.07, 0.05), P(b, 1.03, 0.05), 0xffffff, { plain: true, glow: 0.4 }) } }, 900)
/** Lightning, torn from one bright sheet, standing from the ground to the clouds. */
export const boltModel = () => cut((g) => { let x = 0, y = 48; for (let i = 0; i < 9; i++) { const nx = (i % 2 ? -1 : 1) * (1.2 + ((i * 7) % 5) * 0.45), ny = 48 - (i + 1) * 5.35, w = 0.75 + (i % 3) * 0.15; for (const s of [1, -1]) { const A = [x - w, y, 0], B = [x + w, y, 0], C = [nx + w * 0.8, ny, 0], D = [nx - w * 0.8, ny, 0]; if (s > 0) g.quad(D, C, B, A, 0xfffbe0, { plain: true, glow: 1 }); else g.quad(C, D, A, B, 0xfffbe0, { plain: true, glow: 1 }) } if (i === 3 || i === 5) both(g, [nx, ny, 0], [nx + 0.5, ny + 1, 0], [nx + (i === 3 ? 6 : -6), ny - 7, 0], 0xe9e0ff, { plain: true, glow: 0.9 }); x = nx; y = ny } }, 400)
export const warnModel = () => cut((g) => { for (const a of [0, 1.57]) { const c = Math.cos(a), s = Math.sin(a); both(g, [-c, 0, -s], [c, 0, s], [0, 48, 0], 0xe9dcff, { plain: true, glow: 0.9 }) } }, 60)
/** What is left of a plane that met a wall: a tidy ball of paper. */
export const ballModel = (body, accent) => cut((g) => { let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), N = 9, M = 6, V = []; for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const k = j === 0 || j === M ? 0.85 : 0.72 + rnd() * 0.5, a = (i / N) * 6.2832 + j * 0.4, b = (j / M) * Math.PI; V.push([Math.cos(a) * Math.sin(b) * k, Math.cos(b) * k, Math.sin(a) * Math.sin(b) * k]) } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = V[j * N + i], q = V[j * N + ((i + 1) % N)], u = V[(j + 1) * N + i], w = V[(j + 1) * N + ((i + 1) % N)], c = rnd() < 0.2 ? accent : shade(body, rnd() * 0.3 - 0.2); g.tri(p, q, w, c, {}); g.tri(p, w, u, shade(c, -0.08), {}) } }, 700)
/** A thin ring for anything that lands on water. */
export const rippleModel = () => cut((g) => { const N = 22; for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, P = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r]; g.quad(P(b, 0.88), P(b, 1), P(a, 1), P(a, 0.88), 0xffffff, { plain: true, glow: 0.5 }) } }, 200)
/** An origami crane whose wings can beat. */
export const craneParts = (c = 0xfdf4e3, a = 0xd9573d) => {
  const wing = (q) => cut((g) => { both(g, [q * 0.6, 0.2, -1.2], [q * 0.6, 0.2, 1.3], [q * 7.4, 0.9, 0.9], c); both(g, [q * 0.6, 0.24, -1.2], [q * 7.4, 0.9, 0.9], [q * 3, 0.55, -0.6], shade(c, 0.3)) }, 40)
  return {
    body: cut((g) => { for (const q of [-1, 1]) { both(g, [0, -1.5, 3], [0, 0.9, 0.4], [q * 1.2, 0, 0], c); both(g, [0, -1.5, -3], [q * 1.2, 0, 0], [0, 0.9, -0.4], shade(c, -0.06)) } both(g, [-0.45, -0.2, -2], [0.45, -0.2, -2], [0, 3.6, -5], c); both(g, [-0.14, 3.7, -4.9], [0.14, 3.3, -4.9], [0, 2.9, -6.9], a); both(g, [0.45, -0.4, 2], [-0.45, -0.4, 2], [0, 3, 6.2], c) }, 80),
    left: wing(-1), right: wing(1),
  }
}
