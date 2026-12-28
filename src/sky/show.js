/** Turns a run into pictures: camera, plane, creatures, paper scraps, trails. */
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, GLSL3, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { PLACE_NAMES } from './course.js'
import { SIGN, lin } from './stage.js'

const ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const PAPER = [0xfdf4e3, 0xd9694a, 0x4e8f9c, 0xf0b429, 0x8aa565, 0xe58fa0].map(lin)
const MINT = lin(0xc9f7cf)
const GOLD = [0xffd25a, 0xfff1c0, 0xf0a23a].map(lin)

export function createShow(stage) {
  const { scene, camera, kit } = stage
  const cam = { x: 0, y: 20, z: 11, lx: 0, ly: 18, fov: 64, shake: 0, roll: 0 }
  const scraps = []
  const show = { cam, scraps, crash: 0, skin: { trail: 0 } }

  // name boards over the crossroads arches
  stage.makeSign = (zone) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128
    const g = c.getContext('2d'), col = `#${SIGN[zone].toString(16).padStart(6, '0')}`
    g.fillStyle = col; g.beginPath(); g.roundRect(4, 4, 504, 120, 26); g.fill()
    g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(14, 14, 484, 100, 18); g.fill()
    g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 54px Georgia, "Times New Roman", serif'
    while (g.measureText(PLACE_NAMES[zone]).width > 450) g.font = g.font.replace(/(\d+)px/, (_, n) => `${n - 4}px`)
    g.fillText(PLACE_NAMES[zone], 256, 68)
    const map = new CanvasTexture(c); map.anisotropy = 4
    const mat = new ShaderMaterial({
      glslVersion: GLSL3, side: DoubleSide, uniforms: { uMap: { value: map }, uBend: kit.U.uBend, uCam: kit.U.uCam },
      vertexShader: 'uniform vec4 uBend; uniform vec3 uCam; out vec2 vT; void main(){ vT=uv; vec4 w=modelMatrix*vec4(position,1.0); float q=max(uCam.z-w.z,0.0); w.y-=q*q*uBend.y; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'precision mediump float; uniform sampler2D uMap; in vec2 vT; layout(location=0) out vec4 o; void main(){ vec4 c=texture(uMap,vT); if(c.a<0.5) discard; o=vec4(c.rgb,1.0); }',
    })
    return new Mesh(new PlaneGeometry(20, 5), mat)
  }

  // two ribbons off the wingtips
  const N = 8, geo = new BufferGeometry(), pos = new Float32Array(N * 12 * 3)
  geo.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage))
  geo.setAttribute('normal', new BufferAttribute(new Int8Array(N * 12 * 4).map((_, i) => (i % 4 === 1 ? 127 : 0)), 4, true))
  const col = new BufferAttribute(new Uint8Array(N * 12 * 4).fill(255), 4, true); geo.setAttribute('aCol', col)
  geo.setAttribute('aUv', new BufferAttribute(new Float32Array(N * 12 * 4), 4)); geo.setAttribute('aFx', new BufferAttribute(new Uint8Array(N * 12 * 4).map((_, i) => (i % 4 === 1 ? 200 : 0)), 4))
  const wake = new Mesh(geo, kit.veil); wake.frustumCulled = false; scene.add(wake)
  const tips = [[], []]
  const paintWake = (hexes) => { const a = col.array; for (let i = 0; i < a.length; i += 4) { const h = hexes[Math.floor(i / 4 / 6) % hexes.length]; a[i] = (h >> 16) & 255; a[i + 1] = (h >> 8) & 255; a[i + 2] = h & 255 } col.needsUpdate = true }
  show.setTrail = (level, gold, accent) => { show.trail = level; paintWake(gold ? [0xffd25a, 0xfff1c0] : level > 1 ? [accent, 0xffffff] : [0xffffff]) }
  show.setTrail(0, false, 0xffffff)

  show.burst = (x, y, z, n, o = {}) => {
    if (stage.reduced) n = Math.ceil(n * 0.4)
    const pal = o.gold ? GOLD : o.colors ?? PAPER
    for (let i = 0; i < n && scraps.length < stage.Q.scraps; i++) {
      const a = Math.random() * 6.28, b = Math.random() * 2 - 1, v = (o.speed ?? 9) * (0.4 + Math.random())
      scraps.push({ x, y, z, vx: Math.cos(a) * v + (o.vx ?? 0), vy: b * v * 0.8 + (o.up ?? 3), vz: Math.sin(a) * v * 0.7 + (o.vz ?? 0), t: 0, life: (o.life ?? 1.1) * (0.6 + Math.random() * 0.8), c: pal[(Math.random() * pal.length) | 0], s: (o.size ?? 1) * (0.5 + Math.random()), r: Math.random() * 6 })
    }
  }

  show.reset = (s) => { Object.assign(cam, { x: s.x, y: s.y + 3, z: s.z + 11, lx: s.x, ly: s.y, shake: 0, roll: 0 }); scraps.length = 0; tips[0].length = tips[1].length = 0; show.crash = 0; show.pull = 0; stage.plane.visible = true }

  show.camera = (s, dt, mode, aspect) => {
    const portrait = aspect < 0.8, back = portrait ? 12.5 : 9.6, high = portrait ? 4.4 : 3.1
    const fast = Math.max(0, Math.min(1, (s.v - 26) / 34))
    if (mode === 'ready') {
      const p = show.pull ?? 0
      cam.x = ease(cam.x, s.x + 0.0, 6, dt); cam.y = ease(cam.y, s.y + 2.5 + p * 0.5, 6, dt); cam.z = ease(cam.z, s.z + back + 1.2 + p * 2.2, 6, dt); cam.lx = ease(cam.lx, s.x, 6, dt); cam.ly = ease(cam.ly, s.y + (portrait ? 1.2 : 1.6), 6, dt); cam.fov = ease(cam.fov, (portrait ? 74 : 62) - p * 6, 5, dt); cam.roll = 0
    } else if (mode === 'fall') {
      cam.x = ease(cam.x, s.x + 5, 1.6, dt); cam.y = ease(cam.y, s.y + 5, 1.6, dt); cam.z = ease(cam.z, s.z + 11, 2, dt); cam.lx = ease(cam.lx, s.x, 5, dt); cam.ly = ease(cam.ly, s.y, 5, dt)
    } else {
      const follow = portrait ? 0.96 : 0.88
      cam.x = ease(cam.x, s.x * follow - s.vx * 0.02, 9, dt)
      cam.y = ease(cam.y, s.y + high - s.vy * 0.045, 7, dt)
      cam.z = s.z + back + fast * 2.2 + (s.boost > 0 ? 1.4 : 0)
      cam.lx = ease(cam.lx, s.x * 0.96 + s.vx * 0.13, 8, dt); cam.ly = ease(cam.ly, s.y + 1.1 + s.vy * 0.12, 8, dt)
      cam.fov = ease(cam.fov, (portrait ? 78 : 64) + fast * 13 + (s.boost > 0 ? 7 : 0), 4, dt)
      cam.roll = ease(cam.roll, stage.reduced ? 0 : -s.bank * 0.13, 6, dt)
    }
    const floor = show.floor?.(cam.x, cam.z) ?? 0
    camera.position.set(cam.x, Math.max(cam.y, floor + 1.4), cam.z)
    if (cam.shake > 0 && !stage.reduced) { cam.shake = Math.max(0, cam.shake - dt * 2.4); const k = cam.shake * cam.shake * 0.7; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k }
    camera.up.set(0, 1, 0)
    camera.lookAt(cam.lx, cam.ly, s.z - 20)
    camera.rotateZ(cam.roll)
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix() }
  }

  show.plane = (s, dt, mode, t) => {
    const p = stage.plane, size = 0.92 + (s.fx.planeScale ?? 1.2) * 0.28
    let rx = s.pitch * 0.85, ry = -s.vx * 0.012, rz = -s.bank - s.roll
    if (s.loopT > 0) rx += (1 - s.loopT / 1.25) * Math.PI * 2
    if (s.wobble > 0) { rz += Math.sin(t * 34) * s.wobble * 0.5; rx += Math.sin(t * 27) * s.wobble * 0.25 }
    if (mode === 'ready') { rx = 0.08 + Math.sin(t * 1.4) * 0.03 + (show.pull ?? 0) * 0.2; rz = Math.sin(t * 0.9) * 0.05 }
    if (mode === 'fall') { rx = show.crash * 3.1; rz = show.crash * 4.3 }
    p.position.set(s.x, s.y + (mode === 'ready' ? Math.sin(t * 1.4) * 0.14 : 0), s.z + (mode === 'ready' ? (show.pull ?? 0) * 1.6 : 0))
    p.rotation.set(rx, ry, rz, 'YXZ')
    const flex = mode === 'fly' ? 1 + Math.sin(t * 9) * 0.02 : 1, k = mode === 'fall' ? Math.max(0.45, 1 - show.crash * 0.5) : 1
    p.scale.set(size * (1 - 0.5 * s.tuck) * k, size * (1 + 0.55 * s.tuck) * flex * k, size * (1 + 0.12 * s.tuck) * k)
    stage.planeMesh.visible = !(s.safe > 0 && s.alive && mode === 'fly' && Math.floor(t * 14) % 2 === 0)
    // the bubble
    if (s.shield > 0) stage.rings.add(s.x, s.y, s.z, 0, t * 2, 0, 2.6 + Math.sin(t * 6) * 0.1); if (s.shield > 0) stage.rings.add(s.x, s.y, s.z, Math.PI / 2, 0, t * 2, 2.6)
    const mates = s.fx.wingmates ?? 0
    stage.mates.forEach((m, i) => { m.visible = i < mates && mode !== 'fall'; if (!m.visible) return; const q = i ? 1 : -1; m.position.set(ease(m.position.x || s.x, s.x + q * (4.4 + Math.sin(t * 1.3 + i)), 6, dt), ease(m.position.y || s.y, s.y - 0.4 + Math.sin(t * 1.9 + i * 2) * 0.5, 6, dt), s.z + 2.6); m.rotation.set(rx * 0.7, ry, rz * 0.8, 'YXZ'); m.scale.setScalar(size * 0.46) })

    // wingtip ribbons
    const on = mode === 'fly' && s.v > 20 && !stage.reduced
    for (const [i, q] of [[0, -1], [1, 1]]) {
      const c = Math.cos(rz), sn = Math.sin(rz), w = 1.62 * size * (1 - 0.5 * s.tuck)
      const list = tips[i]
      if (on) list.unshift([s.x + q * w * c, s.y + q * w * sn + 0.3, s.z + 1.3]); else list.pop()
      if (list.length > N + 1) list.length = N + 1
    }
    let o = 0
    const wide = (0.05 + 0.05 * Math.min(1, Math.max(0, (s.v - 24) / 30)) + (show.trail ?? 0) * 0.035) * (s.boost > 0 ? 2 : 1)
    for (const list of tips) for (let i = 0; i < N; i++) {
      const a = list[i], b = list[i + 1]
      if (!a || !b) { for (let j = 0; j < 18; j++) pos[o++] = 0; continue }
      const wa = wide * (1 - i / N), wb = wide * (1 - (i + 1) / N)
      for (const [e, k] of [[a, -wa], [a, wa], [b, wb], [a, -wa], [b, wb], [b, -wb]]) { pos[o++] = e[0] + k; pos[o++] = e[1] + k * 0.4; pos[o++] = e[2] }
    }
    geo.attributes.position.needsUpdate = true
    wake.visible = tips[0].length > 1
  }

  show.world = (run, dt, t) => {
    const s = run.s
    stage.drawMovers(t)
    const seen = (z, a = 330, b = 14) => z > s.z - a && z < s.z + b
    for (const p of run.stars) if (seen(p.z, 260)) (p.gold ? stage.gold : stage.stars).add(p.x, p.y + (p.pulled ? 0 : Math.sin(t * 2.4 + p.z) * 0.18), p.z, 0, t * 2.2 + p.z * 0.2, 0, p.gold ? 1.7 : 1.02)
    for (const p of run.gifts) if (seen(p.z)) stage[`gift_${p.kind}`].add(p.x, p.y + Math.sin(t * 2 + p.z) * 0.3, p.z, 0, Math.sin(t * 1.4) * 0.5, 0, 1.15)
    for (const p of run.letters) if (seen(p.z)) { stage.letters.add(p.x, p.y + Math.sin(t * 2) * 0.35, p.z, 0, t * 1.6, 0.08, 1.7); stage.rings.add(p.x, p.y, p.z, 0, 0, t, 2.6) }
    for (const p of run.rings) if (seen(p.z, 300, 6)) stage.rings.add(p.x, p.y, p.z, 0, 0, t * 0.4, p.r)
    for (const d of run.drafts) if (seen(d.z, 360, 26)) {
      const n = 11
      for (let i = 0; i < n; i++) { const u = (i / n + t * 0.16 + d.seed) % 1, y = d.y + u * (d.top - d.y), r = d.r * (0.62 + 0.3 * Math.sin(u * 7 + i)), k = Math.sin(u * Math.PI); stage.curls.add(d.x, y, d.z, 0, t * 1.9 + i * 2.4, 0, [r, 1.5 + k * 0.9, r * 1.4])
        for (let j = 0; j < 7; j++) { const v = (j / 7 + t * 0.34 + d.seed) % 1, a = j * 2.4 + t * 1.2, q = d.r * 0.55; stage.scraps.add(d.x + Math.cos(a) * q, d.y + v * (d.top - d.y), d.z + Math.sin(a) * q * 1.4, t * 3 + j, a, 0, 1.1 * Math.sin(v * Math.PI), MINT) } }
    }
    for (const w of run.gusts) if (seen(w.z, 200, 60)) for (let i = 0; i < 26; i++) { const u = ((i * 0.381 + t * 0.9) % 1), x = w.dir * (u * 96 - 48); stage.streaks.add(x, 5 + ((i * 7.3) % 34), w.z - ((i * 13.7) % w.len), 0, w.dir > 0 ? 0 : Math.PI, 0, [2.4, 2.6, 1]) }
    if (s.boost > 0 || s.v > 48) for (let i = 0; i < 16; i++) { const u = (i * 0.618 + t * 2.4) % 1, a = i * 2.4; stage.streaks.add(s.x + Math.cos(a) * (7 + (i % 5) * 2), s.y + Math.sin(a) * (5 + (i % 4) * 2), s.z - 46 + u * 60, 0, Math.PI / 2, 0, [2.2, 1, 1]) }

    for (const f of run.foes) {
      if (f.done || !seen(f.pz ?? f.z, 320, 34)) continue
      for (const p of f.parts) {
        if (!p.alive) continue
        // whatever has gone past folds away before it can fill the lens
        const near = clamp((Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) - (f.kind === 'flock' ? 1.5 : 4)) / 4, 0, 1)
        if (!near) continue
        if (f.kind === 'flock' || f.kind === 'hawk') {
          const big = f.kind === 'hawk', body = big ? stage.hawks : stage.birds, wing = big ? stage.hawkWings : stage.wings, wing2 = big ? stage.hawkWings2 : stage.wings2, k = (big ? 2.1 : 1.15) * near
          const stoop = big && f.stage === 2, ry = big ? (f.stage ? Math.PI : f.t) : f.dir * -Math.PI / 2 + Math.PI * 0
          const fl = stoop ? 1.1 : Math.sin(t * (big ? 5 : 11) + p.ph) * 0.7 + 0.15, rx = stoop ? -0.9 : 0
          const face = big ? 0 : f.dir > 0 ? -Math.PI / 2 : Math.PI / 2
          const yaw = big ? (f.stage ? 0 : ry) : face
          body.add(p.x, p.y, p.z, rx, yaw, 0, k)
          wing.add(p.x, p.y, p.z, rx, yaw, fl, k); wing2.add(p.x, p.y, p.z, rx, yaw, -fl, k)
        } else if (f.kind === 'kite') stage.kites.add(p.x, p.y, p.z, 0.25, Math.sin(t + f.seed) * 0.4, Math.cos(f.t * 1.1 + f.seed) * 0.5, 1.15 * near)
        else if (f.kind === 'balloon') stage[`balloon${Math.floor(f.seed) % 3}`].add(p.x, p.y, p.z, 0, t * 0.1, 0, [1 + bounce(f, p), 1 - bounce(f, p), 1 + bounce(f, p)])
        else if (f.kind === 'plane') { stage.biplanes.add(p.x, p.y, p.z, 0, Math.PI, Math.sin(f.t * 0.8 + f.seed) * 0.35, 0.95 * near); stage.props.add(p.x, p.y, p.z + 2.05, 0, 0, t * 31, 0.95 * near) }
        else if (f.kind === 'scissors') { const a = 0.28 + 0.26 * Math.sin(f.t * 6), ry = Math.sin(f.t * 0.6) * 0.3; stage.blades.add(p.x, p.y, p.z, 0, ry, a, 1.15 * near); stage.blades2.add(p.x, p.y, p.z, 0, ry, -a, 1.15 * near) }
      }
    }
    for (const d of run.darts) stage.darts.add(d.x, d.y, d.z, Math.asin(d.dir?.[1] ?? 0), Math.atan2(-(d.dir?.[0] ?? 0), -(d.dir?.[2] ?? -1)), 0, 1.3)

    if ((show.trail ?? 0) > 0 && Math.random() < 0.12 * show.trail && s.alive) show.burst(s.x + (Math.random() - 0.5) * 2, s.y, s.z + 1.6, 1, { speed: 1, up: 0, life: 0.9, size: 0.5, gold: true })
    for (let i = scraps.length - 1; i >= 0; i--) {
      const c = scraps[i]; c.t += dt
      if (c.t > c.life) { scraps[i] = scraps[scraps.length - 1]; scraps.pop(); continue }
      c.vx *= 1 - 1.6 * dt; c.vz *= 1 - 1.6 * dt; c.vy = lerp(c.vy, -2.6, 1.7 * dt); c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt
      stage.scraps.add(c.x, c.y, c.z, c.r + c.t * 7, c.r * 2 + c.t * 5, c.t * 4, c.s * Math.min(1, (c.life - c.t) * 4), c.c)
    }
  }
  return show
}
const bounce = (f, p) => { const u = f.t - (p.bounced ?? -9); return u < 0.8 ? Math.sin(u * 14) * 0.18 * (1 - u / 0.8) : 0 }
