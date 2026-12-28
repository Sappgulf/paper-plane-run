/** Where every flight begins: a forked post on a little deck, a rubber band, and a scrap of card to hold the plane. */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from 'three'
import { Geo, PAT, blob, shade } from './geo.js'
import { mulberry32 } from '../rng.js'
import * as K from './kit.js'
import { toGeometry } from './material.js'

/** The plane's resting place, and the tips the band is tied to. */
export const REST = Object.freeze({ x: 0, y: 17, z: 0 })
export const TIP = Object.freeze({ x: 3.35, y: 19.3, z: -2.6 })
/** Where a pull puts the plane. */
export const pulledTo = (charge, x) => [REST.x + x * charge * 2.7, REST.y - charge * 1.5, REST.z + charge * 5.8]

/** A round-ish limb between two points. */
function limb(g, a, b, ra, rb, n, color, o = {}) {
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
/** String wound round a limb where two pieces meet. */
const lashing = (g, a, b, r, color) => { for (let i = 0; i < 5; i++) { const m = (t) => [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * t); limb(g, m(i / 5 + 0.02), m((i + 1) / 5 - 0.02), r, r, 7, i % 2 ? color : shade(color, 0.22), { cap: true }) } }

const LOOK = {
  city: { deck: [0xe8d3aa, 0xc9a67c, 0xb4c27c], wood: 0xb9794f, string: 0xf6e3b4, band: 0xd0503a },
  harbor: { deck: [0xf6e6bd, 0xe0c08a, 0xa6c67f], wood: 0xe9dcc2, string: 0x3f86a3, band: 0xd0503a },
  storm: { deck: [0x947fa6, 0x6a5986, 0x8069a0], wood: 0xe5b13d, string: 0xe0b566, band: 0xe07a4a },
  sunset: { deck: [0xf3bd6c, 0xc26a47, 0xeda85c], wood: 0x9c5a3c, string: 0xf6e3b4, band: 0x7c3a52 },
  aurora: { deck: [0xe9f5fa, 0x8dbcd6, 0xdcedf7], wood: 0x8c5e4c, string: 0xd9553f, band: 0xd0503a },
  midnight: { deck: [0x66639c, 0x443f74, 0x5b5792], wood: 0x5fa08a, string: 0xf0c46a, band: 0xe8705f },
  dawn: { deck: [0xffffff, 0xf2b9b4, 0xfbd0d6], wood: 0xf7d6dc, string: 0xe58fa0, band: 0x9a86c9 },
}

export function cutLaunchpad(zone, ground = 0) {
  const L = LOOK[zone] ?? LOOK.city, r = mulberry32(77 + zone.length), k = new K.Cut(r, new Geo(6000)), g = k.g, top = 14.2
  // the deck, on sheets that step in all the way down
  const edge = blob(r, 1, 1, 13, 0.12), ring = (s, z = 0) => edge.map(([a, b]) => [a * s, b * s * 0.86 + z])
  g.slab(ring(5.4, 1.5), top - 0.35, 0.35, L.deck[0], shade(L.deck[1], 0.12), { rim: false })
  g.slab(ring(5.9, 1.5), top - 1.2, 0.85, shade(L.deck[2], 0.1), L.deck[1])
  for (let i = 0, y = top - 2.6, s = 5; y > ground - 2; i++, y -= 1.4, s *= 0.955) g.slab(ring(s, 1.5), y, 1.4, L.deck[2], shade(L.deck[1], i % 2 ? -0.05 : -0.14))
  if (zone !== 'aurora' && zone !== 'dawn') for (let i = -3; i <= 3; i++) g.box(i * 1.12, top - 0.02, 1.4, 1.02, 0.14, 6.6 - Math.abs(i) * 0.7, shade(L.wood, 0.2 + (i % 2) * 0.09), { pat: PAT.planks })

  const foot = [0, top, TIP.z], split = [0, top + 1.5, TIP.z]
  for (const q of [-1, 1]) {
    const elbow = [q * 2.35, top + 2.55, TIP.z], tip = [q * TIP.x, TIP.y + 0.55, TIP.z]
    if (zone === 'storm') { // two pencils, planted
      const f = [q * 2.7, top - 0.2, TIP.z], a = [q * 3.1, TIP.y - 0.5, TIP.z]
      limb(g, f, a, 0.44, 0.44, 6, [0xe5b13d, 0x4f8fa8][(q + 1) / 2], { stripe: [0xd49a28, 0x417b94][(q + 1) / 2] }); limb(g, a, [q * 3.3, TIP.y + 1, TIP.z], 0.44, 0.13, 6, 0xf0d3a4); limb(g, [q * 3.3, TIP.y + 1, TIP.z], [q * 3.37, TIP.y + 1.5, TIP.z], 0.13, 0, 6, 0x33304a)
    } else if (zone === 'midnight' || zone === 'dawn') { // bamboo, or a paper straw
      const cane = zone === 'midnight', f = [q * 2.2, top, TIP.z]
      for (let i = 0; i < 6; i++) { const m = (t) => [0, 1, 2].map((j) => f[j] + (tip[j] - f[j]) * t); limb(g, m(i / 6), m((i + 1) / 6), 0.3, 0.27, 8, cane ? shade(L.wood, i % 2 ? 0.08 : 0) : i % 2 ? 0xffffff : 0xf08fa9, {}); if (cane) limb(g, m((i + 1) / 6 - 0.012), m((i + 1) / 6 + 0.012), 0.36, 0.36, 8, shade(L.wood, 0.3)) }
      if (cane) { g.drum(q * 3.9, TIP.y - 2.6, TIP.z, 0.34, 0.5, 0.5, 8, 0xff9a5c, { glow: 0.95, floor: true, lid: false }); g.drum(q * 3.9, TIP.y - 2.1, TIP.z, 0.5, 0.3, 0.45, 8, 0xffc46b, { glow: 0.95 }) }
    } else {
      limb(g, split, elbow, 0.46, 0.4, 7, L.wood, { pat: PAT.planks }); limb(g, elbow, tip, 0.4, 0.3, 7, shade(L.wood, 0.06), { pat: PAT.planks })
      if (zone === 'aurora') limb(g, [tip[0], tip[1] - 0.05, tip[2]], [tip[0], tip[1] + 0.4, tip[2]], 0.42, 0.12, 7, 0xf2f9fd)
      if (zone === 'harbor') { limb(g, tip, [q * 3.75, TIP.y + 2.1, TIP.z], 0.12, 0.12, 5, 0x7b5340); const c = q > 0 ? 0xd9553f : 0x3f86a3; for (const s of [1, -1]) { const p = [[q * 3.72, TIP.y + 2.05, TIP.z], [q * 5.1, TIP.y + 1.7, TIP.z], [q * 3.66, TIP.y + 1.25, TIP.z]]; g.tri(...(s > 0 ? p : [p[1], p[0], p[2]]), c, { sway: 0.12, swayTop: 0.05 }) } }
      if (zone === 'sunset') for (let i = 0; i < 4; i++) { const y = TIP.y + 0.2 + i * 0.28, z = TIP.z + (i % 2 ? 0.3 : -0.3); for (const s of [1, -1]) { const p = [[q * 3.3, y, z], [q * (4.1 + i * 0.12), y + 0.55, z + 0.2], [q * 3.9, y - 0.12, z]]; g.tri(...(s > 0 ? p : [p[1], p[0], p[2]]), i % 2 ? 0xe0a045 : 0xc9573c, { sway: 0.08, swayTop: 0.12 }) } }
    }
    lashing(g, [q * (TIP.x - 0.04), TIP.y - 0.32, TIP.z], [q * (TIP.x + 0.02), TIP.y + 0.3, TIP.z], 0.42, L.string)
  }
  if (!['storm', 'midnight', 'dawn'].includes(zone)) { limb(g, foot, split, 0.62, 0.5, 8, shade(L.wood, -0.08), { pat: PAT.planks }); lashing(g, [0, top + 1, TIP.z], [0, top + 1.75, TIP.z], 0.66, L.string) }

  // a few things left lying about
  const at = (x, z, s, fn) => k.at(x, top, z, 0.5, s, fn)
  if (zone === 'city') { for (const [x, z] of [[-4.1, -1.2], [4.2, -0.6]]) at(x, z, 0.62, () => { g.drum(0, 0, 0, 0.7, 0.95, 1.1, 8, 0xc75f3c); K.bush(k, 0, 1, 0, 1.05, x < 0 ? 0xe58fa0 : 0xf0b429) }) }
  if (zone === 'harbor') { at(-4, -0.8, 0.5, () => { for (let i = 0; i < 3; i++) g.drum(0, i * 0.42, 0, 1.3 - i * 0.12, 1.3 - i * 0.12, 0.38, 10, i % 2 ? 0xe9cfa5 : 0xd9b98a) }); at(4, -0.9, 0.55, () => { g.drum(0, 0, 0, 1, 1.15, 0.8, 9, 0xd9553f, { stripe: 0xfaf3e6 }); g.drum(0, 0.8, 0, 1.15, 0.5, 0.9, 9, 0xfaf3e6, { stripe: 0xd9553f }) }) }
  if (zone === 'storm') { at(-4.2, 0, 0.8, () => g.box(0, 0, 0, 2.2, 0.8, 1.2, 0xe58fa0, { top: 0xf0b0bc })); at(4.1, 0.4, 0.7, () => { g.box(0, 0, 0, 2.6, 0.5, 1.9, 0x5f86b0); g.box(0.1, 0.5, 0, 2.2, 0.45, 1.6, 0xd98a6c) }) }
  if (zone === 'sunset') { K.wheat(k, -4, top, -0.6, 1.9, 2.6); at(4.1, -0.6, 0.6, () => { g.drum(0, 0, 0, 0.8, 1.2, 0.7, 9, 0xe07a3a, { stripe: 0xc9602c }); g.drum(0, 0.7, 0, 1.2, 0.5, 0.7, 9, 0xe07a3a, { stripe: 0xc9602c }); g.box(0, 1.3, 0, 0.2, 0.5, 0.2, 0x6b7a3c) }) }
  if (zone === 'aurora') { K.pine(k, -4.2, top, -0.8, 0.5); at(4.1, -0.8, 0.8, () => { g.drum(0, 0, 0, 1, 0.75, 0.9, 9, 0xf6fbfe); g.drum(0, 0.85, 0, 0.7, 0.5, 0.75, 9, 0xffffff); g.drum(0, 1.55, 0, 0.42, 0.3, 0.55, 9, 0xffffff); g.tri([0, 1.85, 0.36], [0.02, 1.78, 0.36], [0.03, 1.8, 0.85], 0xe08a3c); g.drum(0, 1.35, 0, 0.6, 0.56, 0.22, 9, 0xd9553f) }) }
  if (zone === 'midnight') { K.bamboo(k, -4.4, -0.8, 0); at(-4, 0, 0.55, () => K.roundTree(k, 0, 0, 0, 0.7, 0x6f5a9c, 0xb07ab8)); at(4.1, 0.2, 0.7, () => { g.drum(0, 0, 0, 0.7, 1, 0.8, 8, 0xffa964, { glow: 0.95, floor: true, lid: false }); g.drum(0, 0.8, 0, 1, 0.6, 0.7, 8, 0xffc98a, { glow: 0.95 }) }) }
  if (zone === 'dawn') for (const q of [-1, 1]) at(q * 4.1, -0.4, 0.5, () => K.roundTree(k, 0, 0, 0, 0.8, 0xf0a7b8, 0xfbd0d6))
  return k.g.arrays()
}

/** The band and the scrap of card, laid out again every frame. */
export function createBand3(stage) {
  const N = 10, verts = 2 * N * 24 + 24, pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Uint8Array(verts * 4).fill(255)
  const geo = new BufferGeometry(), P = new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage), M = new BufferAttribute(nor, 3).setUsage(DynamicDrawUsage), C = new BufferAttribute(col, 4, true)
  geo.setAttribute('position', P); geo.setAttribute('normal', M); geo.setAttribute('aCol', C); geo.setAttribute('aUv', new BufferAttribute(new Float32Array(verts * 4), 4)); geo.setAttribute('aFx', new BufferAttribute(new Uint8Array(verts * 4), 4))
  const mesh = new Mesh(geo, stage.kit.body2); mesh.frustumCulled = false; mesh.visible = false; mesh.userData.cast = true; stage.scene.add(mesh)
  let pad = null
  const FACES = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  return {
    mesh, get pad() { return pad },
    build(zone, ground) {
      this.drop(); pad = new Mesh(toGeometry(cutLaunchpad(zone, ground)), stage.kit.paper); pad.frustumCulled = false; pad.userData.cast = true; stage.scene.add(pad)
      const c = (LOOK[zone] ?? LOOK.city).band
      for (let i = 0; i < verts; i++) { const h = i < verts - 24 ? shade(c, Math.floor(i / 6) % 4 === 0 ? 0.25 : 0) : 0x7a4b34; col.set([(h >> 16) & 255, (h >> 8) & 255, h & 255, 255], i * 4) }
      C.needsUpdate = true
    },
    drop() { if (pad) { stage.scene.remove(pad); pad.geometry.dispose(); pad = null } mesh.visible = false },
    /** hold: where the card is. stretch 0..1 thins the band, wave shakes it sideways, slack lets it droop. */
    lay(hold, stretch, wave = 0, slack = 0, t = 0) {
      mesh.visible = !!pad; if (!pad) return
      const fat = 0.17 * (1 - 0.42 * stretch); let v = 0
      const strip = (a, b, w) => { // a flat-sided strand from a to b
        for (const f of FACES) {
          const u = f[1] ? [0, 0, 1] : [0, 1, 0], off = f.map((q) => q * w), A = [a[0] + off[0], a[1] + off[1], a[2] + off[2]], B = [b[0] + off[0], b[1] + off[1], b[2] + off[2]]
          const p = [[A, -1], [B, -1], [B, 1], [A, -1], [B, 1], [A, 1]]
          for (const [c, q] of p) { pos[v * 3] = c[0] + u[0] * w * q; pos[v * 3 + 1] = c[1] + u[1] * w * q; pos[v * 3 + 2] = c[2] + u[2] * w * q; nor[v * 3] = f[0]; nor[v * 3 + 1] = f[1]; nor[v * 3 + 2] = f[2]; v++ }
        }
      }
      for (const q of [-1, 1]) {
        const at = (k) => { const m = Math.sin(k * Math.PI); return [q * TIP.x + (hold[0] + q * 0.42 - q * TIP.x) * k, TIP.y + (hold[1] - TIP.y) * k - slack * m * 1.1 + Math.sin(t * 74 + q) * wave * m * 0.16, TIP.z + (hold[2] - TIP.z) * k + Math.cos(t * 61 + k * 5) * wave * m * 0.12] }
        for (let i = 0; i < N; i++) strip(at(i / N), at((i + 1) / N), fat)
      }
      const h = hold; strip([h[0] - 0.46, h[1], h[2]], [h[0] + 0.46, h[1], h[2]], 0.2)
      P.needsUpdate = true; M.needsUpdate = true
    },
  }
}
