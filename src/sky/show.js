/** Turns a run into pictures: camera, plane, creatures, paper scraps, trails. */
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, GLSL3, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import { archRadius, wingmatePosition } from './flight.js'
import { FOLDS } from './folds.js'
import { PLACE_NAMES } from './course.js'
import { FISH, JELLY, SIGN, lin } from './stage.js'
import { REST, TIP } from './launchpad.js'

const ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const PAPER = [0xfdf4e3, 0xd9694a, 0x4e8f9c, 0xf0b429, 0x8aa565, 0xe58fa0].map(lin)
const MINT = lin(0xc9f7cf)
const WET = [0xffffff, 0xbfe6f2, 0x86cbe0].map(lin)
const DUST = { city: [0xe8d3aa, 0xb4c27c], harbor: [0xf6e6bd, 0xa6c67f], storm: [0xb9a5c8, 0x8069a0], sunset: [0xf0a24a, 0xc9502f], aurora: [0xffffff, 0xdcedf7], midnight: [0xb892e0, 0x66639c], dawn: [0xffffff, 0xfbd0d6], reef: [0xf6e6bf, 0xd9b48e], desk: [0xf5e8cb, 0xb87a48] }
for (const k in DUST) DUST[k] = DUST[k].map(lin)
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
    return board(c, 20, 5)
  }
  const board = (c, w, h) => {
    const map = new CanvasTexture(c); map.anisotropy = 4
    const mat = new ShaderMaterial({
      glslVersion: GLSL3, side: DoubleSide, uniforms: { uMap: { value: map }, uBend: kit.U.uBend, uCam: kit.U.uCam },
      vertexShader: 'uniform vec4 uBend; uniform vec3 uCam; out vec2 vT; void main(){ vT=uv; vec4 w=modelMatrix*vec4(position,1.0); float q=max(uCam.z-w.z,0.0); w.y-=q*q*uBend.y; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'precision mediump float; uniform sampler2D uMap; in vec2 vT; layout(location=0) out vec4 o; void main(){ vec4 c=texture(uMap,vT); if(c.a<0.5) discard; o=vec4(c.rgb,1.0); }',
    })
    return new Mesh(new PlaneGeometry(w, h), mat)
  }

  // a paper banner across the valley where a flight ended: your best, or a friend's
  let line = null, lineText = ''
  show.finishLine = (text, at = 0, color = '#c0563a') => {
    if (line) { line.position.z = -at; if (text === lineText) return; scene.remove(line); line.material.uniforms.uMap.value.dispose(); line.material.dispose(); line.geometry.dispose(); line = null }
    lineText = text
    if (!text) return
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128
    const g = c.getContext('2d'), sag = (x) => 12 + Math.sin((x / 1024) * Math.PI) * 22
    g.strokeStyle = '#6d5148'; g.lineWidth = 5; g.beginPath(); for (let x = 0; x <= 1024; x += 16) g.lineTo(x, sag(x)); g.stroke()
    const cols = [color, '#fdf4e3', '#4e8f9c', '#f0b429']
    for (let i = 0; i < 20; i++) { const x = 12 + i * 50.6, y = sag(x + 21); g.fillStyle = cols[i % 4]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 42, y); g.lineTo(x + 21, y + 48); g.fill() }
    g.font = '800 46px Georgia, "Times New Roman", serif'; const w = Math.min(620, g.measureText(text).width + 56)
    g.fillStyle = color; g.beginPath(); g.roundRect(512 - w / 2, 30, w, 84, 16); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(512 - w / 2 + 7, 37, w - 14, 70, 11); g.fill()
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 74, w - 34)
    line = board(c, 46, 5.75); line.frustumCulled = false; line.visible = false; line.position.set(0, 0, -at); scene.add(line)
  }

  // a friend's name, floating over their plane
  let tag = null, tagName = ''
  show.nameTag = (name) => {
    if (name === tagName) return
    tagName = name
    if (tag) { scene.remove(tag); tag.material.uniforms.uMap.value.dispose(); tag.material.dispose(); tag.geometry.dispose(); tag = null }
    if (!name) return
    const c = document.createElement('canvas'); c.width = 256; c.height = 64
    const g = c.getContext('2d'); g.font = '800 34px Nunito, system-ui, sans-serif'
    const w = Math.min(240, g.measureText(name).width + 34)
    g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(128 - w / 2, 6, w, 52, 14); g.fill(); g.fillStyle = '#2b2430'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 128, 33, 212)
    const map = new CanvasTexture(c)
    tag = new Mesh(new PlaneGeometry(1, 0.25), new ShaderMaterial({ glslVersion: GLSL3, depthTest: false, transparent: true, uniforms: { uMap: { value: map }, uBend: kit.U.uBend, uCam: kit.U.uCam },
      vertexShader: 'uniform vec4 uBend; uniform vec3 uCam; out vec2 vT; void main(){ vT=uv; vec4 w=modelMatrix*vec4(0.0,0.0,0.0,1.0); float q=max(uCam.z-w.z,0.0); w.y-=q*q*uBend.y; vec4 v=viewMatrix*w; float k=clamp(-v.z*0.13,1.5,14.0); v.xy+=position.xy*k; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'precision mediump float; uniform sampler2D uMap; in vec2 vT; layout(location=0) out vec4 o; void main(){ vec4 c=texture(uMap,vT); if(c.a<0.3) discard; o=vec4(c.rgb,0.94); }' }))
    tag.renderOrder = 9; tag.frustumCulled = false; tag.visible = false; scene.add(tag)
  }
  show.tag = (at) => { if (!tag) return; tag.visible = !!at; if (at) tag.position.set(at.x, at.y + 2.4, at.z) }

  // two ribbons off the wingtips
  const N = 16, geo = new BufferGeometry(), pos = new Float32Array(N * 12 * 3)
  geo.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage))
  geo.setAttribute('normal', new BufferAttribute(new Int8Array(N * 12 * 4).map((_, i) => (i % 4 === 1 ? 127 : 0)), 4, true))
  const col = new BufferAttribute(new Uint8Array(N * 12 * 4).fill(255), 4, true); geo.setAttribute('aCol', col)
  geo.setAttribute('aUv', new BufferAttribute(new Float32Array(N * 12 * 4), 4)); geo.setAttribute('aFx', new BufferAttribute(new Uint8Array(N * 12 * 4).map((_, i) => (i % 4 === 1 ? 200 : 0)), 4))
  const wake = new Mesh(geo, kit.veil); wake.frustumCulled = false; scene.add(wake)
  const tips = [[], []], tip = new Vector3()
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

  /** Rings on the water, and anything else that spreads and fades. */
  const ripples = []
  show.ripple = (x, y, z, size = 3, life = 0.9) => { if (ripples.length < 38) ripples.push({ x, y, z, size, life, t: 0 }) }
  /** A quick squeeze of the lens: flares, close calls, great beasts going by. */
  show.punch = (k) => { cam.punch = Math.max(cam.punch ?? 0, stage.reduced ? 0 : k) }
  show.splash = (x, y, z, k = 1) => { show.burst(x, y, z, Math.round(26 * k), { up: 9 * k, speed: 7 * k, life: 1.1, colors: WET }); show.ripple(x, y + 0.08, z, 5 * k, 1.1); show.ripple(x, y + 0.1, z, 9 * k, 1.5) }

  show.reset = (s) => { Object.assign(cam, { x: s.x, y: s.y + 3, z: s.z + 11, lx: s.x, ly: s.y, shake: 0, roll: 0, boostPull: 0, punch: 0 }); ripples.length = 0; stage.flash = 0; stage.ball.visible = false; stage.dragon.lay([]); stage.whale.lay([]); scraps.length = 0; tips[0].length = tips[1].length = 0; show.crash = 0; show.pull = 0; show.aim = 0; show.strain = 0; show.shot = undefined; show.path = null; show.good = false; show.load = 0; show.vyWas = undefined; stage.plane.visible = true }

  show.camera = (run, dt, mode, aspect) => {
    const s = run.s
    const inOpening = mode === 'fly' && run.gates.some(g => {
      const dz = s.z - g.z
      if (dz < -13 || dz > 6 || g.name.startsWith('to:')) return false
      const across = g.c * (s.x - g.x) - (g.s ?? 0) * dz
      return Math.abs(across) < g.hw - 0.65 && Math.abs(s.y - g.y) < g.hh - 0.65
    })
    kit.U.uPilot.value.set(s.x, s.y, s.z, inOpening ? 0.15 : 0)
    const portrait = aspect < 0.8, high = portrait ? 4.4 : 3.1
    const framing = s.fx.wingmates ? clamp(6.6 / aspect, 12.5, 16) : 12.5
    const back = portrait ? framing : 9.6
    const fast = Math.max(0, Math.min(1, (s.v - 26) / 34))
    if (mode === 'ready') {
      // behind the band, drawn back with it, leaning toward wherever it is aimed
      const p = show.pull ?? 0, a = show.aim ?? 0
      cam.x = ease(cam.x, a * p * 1.5, 7, dt); cam.y = ease(cam.y, REST.y + (portrait ? 4 : 3.1) + p * 0.7, 7, dt); cam.z = ease(cam.z, back + 2.6 + p * 6.4, 7, dt); cam.lx = ease(cam.lx, -a * p * 5, 7, dt); cam.ly = ease(cam.ly, REST.y + (portrait ? 1.4 : 1.9) - p * 2.1, 7, dt); cam.fov = ease(cam.fov, (portrait ? 76 : 63) - p * 7, 6, dt); cam.roll = ease(cam.roll, a * p * 0.05, 6, dt)
      if (show.strain > 0) cam.shake = Math.max(cam.shake, 0.16 + show.strain * 0.2)
    } else if (mode === 'fall') {
      cam.x = ease(cam.x, s.x + 3, 1.8, dt); let up = 4.2; while (up < 26 && show.solid?.(cam.x, s.y + up, s.z + 9.5)) up += 1.5; cam.y = ease(cam.y, s.y + up, up > 4.2 ? 5 : 2.2, dt); cam.z = ease(cam.z, s.z + 9.5, 3.4, dt); cam.fov = ease(cam.fov, portrait ? 66 : 54, 1.6, dt); cam.roll = ease(cam.roll, 0, 4, dt); cam.lx = ease(cam.lx, s.x, 5, dt); cam.ly = ease(cam.ly, s.y, 5, dt)
    } else if (mode === 'home' && show.home > 0.6) {
      // under the ribbon with it, then let the plane go on ahead and watch it climb away
      cam.x = ease(cam.x, s.x * 0.7, 2, dt); cam.y = ease(cam.y, s.y + 1.5, 1.6, dt); cam.z = Math.min(cam.z, ease(cam.z, s.z + 24, 1.5, dt)); cam.lx = ease(cam.lx, s.x, 5, dt); cam.ly = ease(cam.ly, s.y + 1, 4, dt); cam.roll = ease(cam.roll, 0, 3, dt); cam.fov = ease(cam.fov, 58, 1.6, dt)
    } else {
      const follow = portrait ? 0.99 : 0.88
      cam.x = ease(cam.x, s.x * follow - s.vx * 0.02, 9, dt)
      // Keep the wings in frame on narrow phones, even during a fast roll.
      if (portrait) {
        const margin = Math.max(0.75, back * aspect * 0.35)
        cam.x = clamp(cam.x, s.x - margin, s.x + margin)
      }
      cam.y = ease(cam.y, mode === 'home' ? Math.min(18, s.y + high) : s.y + high - s.vy * 0.045, 7, dt)
      // straight after a launch the plane leaps away and the camera has to catch it
      let whip = 0; if (show.shot !== undefined && show.shot < 2.2) { const q = show.shot; whip = (q < 0.2 ? q / 0.2 : Math.exp(-(q - 0.2) * 2.9)) * (stage.reduced ? 0 : 9) * (0.4 + 0.6 * show.shotPower) }
      // Smooth the chase distance independently of forward speed.
      cam.boostPull = ease(cam.boostPull ?? 0, s.boost > 0 && !stage.reduced ? 1.4 : 0, 8, dt)
      const want = s.z + back + fast * 2.2 + cam.boostPull + whip
      cam.z = show.shot < 0.5 ? Math.min(cam.z, ease(cam.z, want, 26, dt)) : want
      cam.lx = ease(cam.lx, s.x * 0.96 + s.vx * 0.13, 8, dt); cam.ly = ease(cam.ly, s.y + 1.1 + s.vy * 0.12, 8, dt)
      if (portrait) cam.lx = clamp(cam.lx, s.x - 2, s.x + 2)
      cam.punch = Math.max(0, (cam.punch ?? 0) - dt * 2.6)
      cam.fov = ease(cam.fov, (portrait ? 78 : 64) + (stage.reduced ? 0 : fast * 15 + cam.boostPull * 5 + cam.punch * 9 - s.tuck * 3), 5, dt)
      cam.roll = ease(cam.roll, stage.reduced ? 0 : -s.bank * 0.17, 6, dt)
    }
    const floor = show.floor?.(cam.x, cam.z) ?? 0
    camera.position.set(cam.x, Math.max(cam.y, floor + 1.4), cam.z)
    const rough = stage.sky.weather === 'thunder' ? 0.3 : stage.sky.weather === 'wind' ? 0.2 : 0
    if (rough && !stage.reduced && mode === 'fly') { const k = stage.time; camera.position.x += (Math.sin(k * 1.7) + Math.sin(k * 3.1)) * rough * 0.5; camera.position.y += Math.sin(k * 2.3) * rough * 0.4 }
    if (stage.reduced) cam.shake = 0
    if (cam.shake > 0) { cam.shake = Math.max(0, cam.shake - dt * 2.4); const k = cam.shake * cam.shake * 0.7; camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k }
    camera.up.set(0, 1, 0)
    camera.lookAt(cam.lx, cam.ly, s.z - (mode === 'fall' ? 3 : 20))
    camera.rotateZ(cam.roll)
    if (Math.abs(camera.fov - cam.fov) > 0.02) { camera.fov = cam.fov; camera.updateProjectionMatrix() }
  }

  show.plane = (s, dt, mode, t) => {
    const p = stage.plane, size = 0.92 + (s.fx.planeScale ?? 1.2) * 0.28
    let rx = s.pitch * 0.85, ry = -s.vx * 0.012, rz = -s.bank - s.roll
    if (s.loopT > 0) rx += (1 - s.loopT / 1.25) * Math.PI * 2
    if (s.wobble > 0 && !stage.reduced) { rz += Math.sin(t * 34) * s.wobble * 0.5; rx += Math.sin(t * 27) * s.wobble * 0.25 }
    const p0 = show.pull ?? 0, a0 = show.aim ?? 0, tense = clamp((p0 - 0.8) / 0.2, 0, 1) * (stage.reduced ? 0 : 1)
    if (mode === 'ready') { rx = 0.06 + Math.sin(t * 1.4) * 0.02 * (1 - p0) + p0 * 0.24; ry = a0 * p0 * 0.5; rz = Math.sin(t * 0.9) * 0.04 * (1 - p0) - a0 * p0 * 0.22 + Math.sin(t * 71) * tense * 0.03 }
    if (mode === 'home') { rz = Math.sin(Math.min(1, show.home * 1.1) * Math.PI) * -0.3 + (show.home > 0.6 ? Math.min(1, (show.home - 0.6) / 0.75) * Math.PI * 2 : 0) }
    p.position.set(s.x + (mode === 'ready' ? Math.sin(t * 83) * tense * 0.045 : 0), s.y + (mode === 'ready' ? Math.sin(t * 1.4) * 0.06 * (1 - p0) + Math.sin(t * 77) * tense * 0.04 : 0), s.z)
    p.rotation.set(rx, ry, rz, 'YXZ')
    // the wings take the load: they lift in a climb or a flare, flatten in a dive, and shiver with speed
    const load = clamp((s.vy - (show.vyWas ?? s.vy)) / Math.max(dt, 0.004) / 60, -1, 1); show.vyWas = s.vy
    show.load = ease(show.load ?? 0, load + (s.flareGlow > 0 ? 1 : 0) + (s.inDraft ? 0.35 : 0) + Math.abs(s.bank) * 0.25, 7, dt)
    stage.kit.fold.uniforms.uFlex.value.set(0.012 + show.load * 0.05, stage.reduced ? 0 : 0.004 + clamp((s.v - 22) / 40, 0, 1) * 0.014 + (s.wobble > 0 ? 0.05 : 0), 14 + s.v * 0.35, clamp(-s.bank * 0.12, -0.12, 0.12))
    const flex = 1, k = 1
    const dead = mode === 'fall'
    p.visible = !dead; stage.ball.visible = dead
    if (dead) { stage.ball.position.set(s.x, s.y, s.z); stage.ball.rotation.set(show.spin?.[0] ?? 0, 0, show.spin?.[1] ?? 0); stage.ball.scale.setScalar(size * (0.62 + 0.3 * Math.max(0, 1 - show.crash * 5))) }
    p.scale.set(size * (1 - 0.5 * s.tuck) * k, size * (1 + 0.55 * s.tuck) * flex * k, size * (1 + 0.12 * s.tuck) * k)
    // Keep a continuous silhouette while protection fades after a knock.
    kit.fold.uniforms.uRecovery.value = mode === 'fly' ? clamp(s.safe / 0.75, 0, 1) : 0
    if (s.shield > 0) {
      const spin = stage.reduced ? 0 : t * 1.35
      stage.halo.add(s.x, s.y, s.z, 0.3, 0, spin, 2.18)
      stage.halo.add(s.x, s.y, s.z, -1.12, 0.32, -spin, 2.08)
    }
    const mates = s.fx.wingmates ?? 0
    stage.mates.forEach((m, i) => {
      m.visible = i < mates && mode !== 'fall'
      if (!m.visible) return
      wingmatePosition(s, i, m.position)
      m.rotation.set(rx * 0.7, ry, rz * 0.8, 'YXZ')
      m.scale.setScalar(size * 0.46)
    })

    // wingtip ribbons
    // Sample by distance so a slow frame cannot stretch a ribbon across the valley.
    const on = (mode === 'fly' || mode === 'home') && s.v > 20 && !stage.reduced
    for (const [i, q] of [[0, -1], [1, 1]]) {
      const fold = FOLDS[show.skin.silhouette] ?? FOLDS.classic
      const list = tips[i]
      if (on) {
        // Match the FLEX vertex shader before applying the plane's tuck and rotation.
        const bend = kit.fold.uniforms.uFlex.value
        const x = q * fold.span, z = fold.tip
        const y = fold.lift + x*x * (bend.x + Math.sin(stage.time * bend.z + q * 0.9 - z * 1.7) * bend.y)
          + x * bend.w * Math.max(z, 0) * 0.5
        const point = tip.set(x, y, z).multiply(p.scale).applyQuaternion(p.quaternion).add(p.position).toArray()
        if (list.length > 1 && list[1][2] - point[2] < 0.65) list[0] = point
        else list.unshift(point)
      } else if (stage.reduced) list.length = 0
      else list.pop()
      if (list.length > N + 1) list.length = N + 1
    }
    let o = 0
    const glide = Math.min(1, s.glide * 4)
    const flare = Math.max(s.flareGlow / 0.7, glide)
    const reach = 8 + Math.min(3, Math.abs(s.bank) * 3) + 5 * glide + 3 * flare + (s.boost > 0 ? 3 : 0)
    const wide = (0.024 + 0.095 * flare + (s.inDraft ? 0.035 : 0) + 0.05 * Math.min(1, Math.max(0, (s.v - 24) / 30)) + (show.trail ?? 0) * 0.035) * (s.boost > 0 ? 2 : 1)
    for (const list of tips) for (let i = 0; i < N; i++) {
      const a = list[i], b = list[i + 1]
      if (!a || !b) { for (let j = 0; j < 18; j++) pos[o++] = 0; continue }
      const wa = wide * Math.max(0, 1 - (a[2] - list[0][2]) / reach)
      const wb = wide * Math.max(0, 1 - (b[2] - list[0][2]) / reach)
      for (const [e, k] of [[a, -wa], [a, wa], [b, wb], [a, -wa], [b, wb], [b, -wb]]) { // Sweep the wake out and down as the wings open.
        const tail = glide * ((e[2] - list[0][2]) / reach) ** 2
        pos[o++] = e[0] + k + (list === tips[0] ? -1 : 1) * tail * 2
        pos[o++] = e[1] + k * 0.4 - tail; pos[o++] = e[2] }
    }
    geo.attributes.position.needsUpdate = true
    wake.visible = tips[0].length > 1
  }

  const bolt = (run, f, p, t) => {
    const y = run.world.ground(p.x, f.z)
    if (f.stage === 2) { stage.bolts.add(p.x, y, f.z, 0, 0, 0, [1.1, 1, 1]); if (Math.random() < 0.3) show.burst(p.x, y + 1, f.z, 2, { up: 8, colors: [[1, 1, 0.9], [0.75, 0.7, 1]] }) } else if (!f.stage || f.stage === 1) {
      const w = f.stage ? 1.5 + Math.sin(t * 26) * 0.5 : 0.45 + Math.sin(t * 5 + f.seed) * 0.15
      stage.boltWarnings.add(p.x, y, f.z, 0, t * 0.6, 0, [w, 1, w]); stage.rings.add(p.x, y + 0.4, f.z, Math.PI / 2, 0, t, 2.2 + w)
    }
  }
  /** Spray off the water, dust and petals off the land. */
  let skimT = 0
  const skim = (run, dt) => {
    const s = run.s; if (!s.alive || stage.reduced) return
    const g = run.world.ground(s.x, s.z), low = s.y - g
    if (low > 4.2 || s.v < 16) return
    const wet = run.world.water(s.x, s.z), near = 1 - clamp((low - 1) / 3.2, 0, 1)
    if (wet && near > 0) {
      const yaw = -Math.atan2(s.vx, s.v)
      stage.wakeFoam.add(s.x, g + 0.09, s.z, 0, yaw, 0, [0.65 + near * 0.5, near, near * Math.min(1.3, s.v / 24)])
    }
    if ((skimT -= dt) > 0) return
    skimT = 0.045
    if (wet) { for (const q of [-1, 1]) show.burst(s.x + q * 1.1, g + 0.2, s.z + 2.4, near > 0.4 ? 2 : 1, { speed: 2.2, vx: q * 3.5, up: 3 + near * 4, life: 0.55, size: 0.55, colors: WET }); if (Math.random() < 0.5) show.ripple(s.x, g + 0.08, s.z + 2, 2 + near * 2, 0.8) } else show.burst(s.x + (Math.random() - 0.5) * 3, g + 0.3, s.z + 2.5, near > 0.4 ? 2 : 1, { speed: 3, up: 3 + near * 3, life: 0.8, size: 0.6, colors: DUST[stage.place] })
  }
  /** Angles that point a model's nose from b to a. */
  const face = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], l = Math.hypot(x, y, z) || 1; return [Math.asin(y / l), Math.atan2(-x, -z)] }
  const chase = (run, t) => {
    const c = run.chase, s = run.s, kind = c?.kind
    if (kind === 'dragon' && c.segs.length > 3) {
      const g = c.segs, n = g.length
      if (n >= 24) stage.dragon.lay(g); else stage.dragon.lay([])
      if (show.lit !== stage.night > 0.5) { show.lit = stage.night > 0.5; stage.dragon.setGlow(show.lit ? 105 : 0) }
      const [hx, hy] = face(g[0], g[1]); stage.dragonHeads.add(g[0][0], g[0][1], g[0][2], hx, hy, 0, 1.9)
      for (let i = 2; i < n - 2; i++) { const [rx, ry] = face(g[i], g[i + 1]), k = Math.min(1, (25 - i) / 13); stage.dragonFins.add(g[i][0], g[i][1], g[i][2], rx, ry, 0, k * 1.55); if (i === 5 || i === 13) stage.dragonLegs.add(g[i][0], g[i][1], g[i][2], rx, ry, Math.sin(t * 3 + i) * 0.12, k * 1.55) }
      const [rx, ry] = face(g[n - 2], g[n - 1]), e = g[n - 1]; stage.dragonTails.add(e[0], e[1], e[2], rx, ry, Math.sin(t * 4) * 0.4, 0.95)
      if (!c.ok) stage.pearls.add(e[0], e[1], e[2] + 4.2, 0, t * 2, 0, 0.62 + Math.sin(t * 6) * 0.05)
      if (Math.random() < 0.25) show.burst(e[0], e[1], e[2] + 2, 1, { gold: true, speed: 3, life: 1.3, size: 0.8 })
      if (c.wake) for (let i = 0; i < 7; i++) { const u = (i / 7 + t * 0.9) % 1, a = i * 2.4 + t * 2, d = s.z - 2 - u * c.gap, [x, y] = c.line(-d - c.from); stage.curls.add(x, y, d, Math.PI / 2, 0, a, [2.6 - u, 1, 2.6 - u]) }
    } else stage.dragon.lay([])
    if (kind === 'whale' && c.segs.length > 8) {
      const g = c.segs; stage.whale.lay(g)
      const [ax, ay] = face(g[0], g[2]); stage.whaleFaces.add(...g[1], ax, ay, 0, 1.12)
      const [bx, by] = face(g[2], g[4]); stage.whaleFins.add(...g[3], bx, by, Math.sin(t * 2.4) * 0.12, 1.1)
      const [dx, dy] = face(g[7], g[8]); stage.whaleFlukes.add(...g[8], dx + Math.sin(t * 5) * 0.35, dy, 0, 1.25)
    } else stage.whale.lay([])
    if (c?.kind === 'whale') for (const r of c.rings) if (r.up && !r.done) { stage.sprays.add(r.x, r.y, r.z, 0, 0, t * 0.8, r.r + Math.sin(t * 5) * 0.12); if (Math.random() < 0.4) { const a = Math.random() * 6.28; show.burst(r.x + Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, r.z, 1, { speed: 1.5, up: 0, life: 0.9, colors: WET }) } }
    if (kind === 'octopus') octopus(c, s, t)
    if (kind === 'cat') cat(c, s, t); else stage.catArm.lay([])
    if (kind === 'cranes') {
      c.segs.forEach((p, i) => { const q = i === 0 ? 0.64 : 0.46, beat = Math.sin(t * 5.2 - i * 0.5) * 0.55 + 0.1, tint = i === 0 ? [1, 0.82, 0.5] : i % 4 === 2 ? [0.98, 0.7, 0.68] : null; stage.craneBodies.add(p[0], p[1] - beat * 0.25, p[2], 0, 0, 0, q, tint); stage.craneLeft.add(p[0], p[1], p[2], 0, 0, -beat, q, tint); stage.craneRight.add(p[0], p[1], p[2], 0, 0, beat, q, tint) })
      if (c.stage === 'on') stage.rings.add(c.slot[0], c.slot[1], s.z - 5, 0, 0, t, (c.wake ? 4.4 : 5) + Math.sin(t * 5) * 0.15)
    }
  }

  /** Eight long arms, trailing and curling; the one that has just thrown is still held out. */
  const octopus = (c, s, t) => {
    if (!c.at) return
    const [x, y, z] = c.at, k = 1.35, puff = 1 + Math.sin(t * 2.6) * 0.04, reach = c.pearls.at(-1)
    stage.octoHeads.add(x, y, z, 0.12, Math.sin(t * 0.7) * 0.15, Math.sin(t * 0.9) * 0.08, [k / puff, k * puff, k / puff])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832 + 0.39, up = reach && reach.arm === i ? Math.max(0, 1 - reach.t * 2.2) : 0
      let p = [x + Math.cos(a) * 2.6, y - 0.4, z + Math.sin(a) * 2.6], out = 1.1 + Math.sin(t * 1.7 + i) * 0.2, turn = a
      for (let j = 0; j < 9; j++) {
        // hangs, spreads, then curls at the tip
        const down = up > 0 ? -0.5 * up + 0.4 * (1 - up) : -0.95 + j * 0.2 + Math.sin(t * 2 - j * 0.6 + i * 1.3) * 0.32, L = 2.1 - j * 0.12
        turn += Math.sin(t * 1.3 + i * 2 - j * 0.5) * 0.12
        const h = Math.cos(down) * out, q = [p[0] + Math.cos(turn) * h * L * 0.9, p[1] + (up > 0 ? up * 1.5 : Math.sin(down) * 1.5) * L * 0.6, p[2] + (up > 0 ? 1.2 * up * L : Math.sin(turn) * h * L * 0.9)]
        const [rx, ry] = face(q, p), r = 1.3 * (1 - j / 10.5)
        stage.octoArms.add(p[0], p[1], p[2], rx, ry, 0, [r, r, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])]); p = q
      }
    }
    for (const p of c.pearls) { stage.pearls.add(p.x, p.y, p.z, t * 3, t * 2, 0, 1.05); if (p === c.pearls[0]) stage.rings.add(p.to[0], p.to[1], s.z - 9, 0, 0, t, 2.7 + (1 - p.t) * 1.2); if (Math.random() < 0.5) show.burst(p.x, p.y, p.z, 1, { gold: true, speed: 1.5, up: 1, life: 0.6, size: 0.6 }) }
  }
  const cat = (c, s, t) => {
    if (!c.at) { stage.catArm.lay([]); return }
    const [x, y, z] = c.at, look = clamp((s.x - x) * 0.012, -0.4, 0.4)
    stage.catHeads.add(x, y + 15, z, Math.sin(t * 0.8) * 0.04, look, Math.sin(t * 0.6) * 0.07, 1.25)
    const p = c.paw
    if (!p || (p.met && p.k < 0.2)) { stage.catArm.lay([]); return } // drawn back before it can fill the lens
    // held up at the side first, and then right across
    const k = p.k, tx = p.q * 40 * (1 - k) + (p.x - p.q * 3) * k, ty = (p.y + 9 + Math.sin(t * 16) * 0.5) * (1 - k) + p.y * k - Math.sin(k * Math.PI) * 1.5, pts = []
    for (let i = 0; i < 8; i++) pts.push([tx + p.q * i * 7.5, ty + i * i * 0.42 + i * 0.4, p.z - i * 1.1])
    stage.catArm.lay(pts); stage.catPaws.add(tx - p.q * 1.4, ty, p.z + 0.6, 0, 0, p.q * (1.35 - k * 0.1), 1.05)
    if (!p.locked) { const r = 4.6 + Math.sin(t * 18) * 0.4; stage.rings.add(p.x, p.y, p.z, 0, 0, t * 3, r); stage.rings.add(p.x, p.y, p.z, 0, 0, -t * 3, r * 0.7) }
  }

  /** The band: held, let go, and left ringing. */
  show.release = (power, sweet) => { show.shot = 0; show.shotPower = power; show.from = show.held ? [...show.held] : null; show.punch(1 + power * 0.6); cam.shake = Math.max(cam.shake, 0.55 + power * 0.35); show.sweet = sweet }
  const rest = [0, TIP.y - 1.5, TIP.z + 0.35]
  const sling = (run, dt, t) => {
    const s = run.s, B = stage.sling
    if (!B.pad) return
    if (show.shot === undefined) {
      const c = show.pull ?? 0
      show.held = [s.x, s.y - 0.42, s.z + 1.05]
      B.lay(show.held, c, clamp((c - 0.62) / 0.38, 0, 1) ** 2, (1 - c) * 0.25, t)
      if (show.path) show.path.forEach(([x, y, z], i) => stage.dots.add(x, y, z, t * 2, i + t * 2, 0, (0.8 + i * 0.11) * (0.85 + 0.15 * Math.sin(t * 9 - i)), show.good ? GOLD[0] : null))
      return
    }
    show.shot += dt
    if (s.z < -70) { B.drop(); return }
    const q = show.shot, f = show.from ?? rest, snap = Math.min(1, q / 0.07), ring = Math.exp(-q * 3.4)
    const z = f[2] + (rest[2] - f[2]) * snap - (snap >= 1 ? Math.sin((q - 0.07) * 34) * 3.1 * ring : 0)
    B.lay([f[0] + (rest[0] - f[0]) * snap, f[1] + (rest[1] - f[1]) * snap + (snap >= 1 ? Math.sin((q - 0.07) * 23) * 0.7 * ring : 0), z], 0.25, ring * 2.4, 0.3 * (1 - ring), t)
  }

  show.world = (run, dt, t) => {
    const s = run.s
    stage.drawMovers(t)
    if (line) {
      // Clear the flight path before the banner can pass between pilot and camera.
      const ahead = s.z - line.position.z
      line.visible = ahead > 0 && ahead < 300
      if (line.visible) {
        const approach = clamp(ahead / 36, 0, 1)
        line.scale.setScalar(approach * (2 - approach))
        line.position.y = Math.max(31, s.y + 6) + (1 - approach) * 5 + Math.sin(t * 0.8) * 0.25
        line.rotation.x = Math.sin(t * 1.3) * 0.05
      }
    }
    const seen = (z, a = 330, b = 14) => z > s.z - a && z < s.z + b
    // Taper missed pickups behind the wings before they fill the chase camera.
    const pickupScale = z => clamp(1 - (z - s.z) / 6, 0, 1)
    for (const p of run.stars) if (seen(p.z, 260, 6)) {
      const y = p.y + (p.pulled || stage.reduced ? 0 : Math.sin(t * 2.4 + p.z) * 0.18)
      const size = (p.gold ? 1.7 : 1.02) * pickupScale(p.z)
      if (p.gold && size > 0) {
        const orbit = stage.reduced ? 0.8 : t * 1.65 + p.z * 0.03
        for (let i = 0; i < 3; i++) {
          const a = orbit + i * 2.0944
          stage.glints.add(p.x + Math.cos(a) * size * 1.36, y + Math.sin(a) * size * 1.18,
            p.z + Math.sin(a * 2) * size * 0.54, 0, 0, 0.2, size * (0.25 + 0.09 * Math.cos(a * 2)))
        }
      }
      const pool = p.gold ? stage.gold : stage.stars
      // Keep the folded face readable instead of spinning edge-on.
      const phase = stage.reduced ? 0 : t * 2.2 + p.z * 0.2
      pool.add(p.x, y, p.z, 0, Math.sin(phase) * 0.85, Math.sin(phase * 0.5) * 0.15, size)
    }
    for (const p of run.gifts) if (seen(p.z, 330, 6)) {
      const scale = 1.15 * pickupScale(p.z)
      const y = p.y + (stage.reduced ? 0 : Math.sin(t * 2 + p.z) * 0.3)
      const yaw = stage.reduced ? 0 : Math.sin(t * 1.4) * 0.5
      stage[`gift_${p.kind}`].add(p.x, y, p.z, 0, yaw, 0, scale)
      stage.halo.add(p.x, y, p.z, 0, yaw, stage.reduced ? 0 : t + p.z, 1.88 * scale)
    }
    for (const p of run.letters) if (seen(p.z, 330, 6)) {
      const scale = pickupScale(p.z)
      stage.letters.add(p.x, p.y + (stage.reduced ? 0 : Math.sin(t * 2) * 0.35), p.z, 0, stage.reduced ? 0 : Math.sin(t * 1.6) * 0.8, 0.08, 1.7 * scale)
      stage.halo.add(p.x, p.y, p.z, 0, 0, stage.reduced ? 0 : t, 3.8 * scale)
    }
    for (const p of run.rings) if (!p.done && seen(p.z, 300, 0)) stage.rings.add(p.x, p.y, p.z, 0, 0, t * 0.4, p.r)
    if (!run.calm) for (const gate of run.gates) {
      if (gate.done || !seen(gate.z, 155, gate.hw)) continue
      if (gate.name.startsWith('to:')) {
        const ahead = s.z - gate.z
        // Frame the opening without obscuring it on approach.
        if (ahead > 8) for (const side of [-1, 1]) {
          const size = 2.3 * clamp((ahead - 8) / 15, 0, 1)
          stage.archGuides.add(gate.x + side * 7.5, gate.y, gate.z + 2, 0, 0, side * Math.PI / 2, size)
        }
        continue
      }
      const yaw = Math.atan2(gate.s, gate.c), radius = archRadius(gate)
      const angle = stage.reduced ? 0 : Math.sin(t * 1.6 + gate.z) * 0.12
      stage.archMarkers.add(gate.x, gate.y, gate.z, 0, yaw, angle, radius)
      // Paired folded pointers sit forward of the target and clear on approach.
      const ahead = s.z - gate.z
      if (ahead > 12 && ahead < 100) {
        const pulse = stage.reduced ? 0 : 0.12 * Math.cos(t * 4)
        const size = radius * 0.44 * Math.min(1, (ahead - 12) / 9, (100 - ahead) / 16)
        for (const side of [-1, 1]) {
          const x = side * radius * (1.82 + pulse)
          stage.archGuides.add(gate.x + gate.c * x + gate.s * 3, gate.y,
            gate.z - gate.s * x + gate.c * 3, 0, yaw, side * Math.PI / 2, size)
        }
      }
    }
    for (const d of run.drafts) if (seen(d.z, 360, 26)) {
      const clock = stage.reduced ? 0 : t
      const height = d.top - d.y
      for (let i = 0; i < 11; i++) {
        const u = (i / 11 + clock * 0.28 + d.seed) % 1
        const fade = Math.min(1, u * 7, (1 - u) * 7)
        const radius = d.r * (0.76 + 0.13 * Math.sin(u * Math.PI)) * (0.75 + fade * 0.25)
        stage.curls.add(d.x, d.y + u * height, d.z, 0, clock * 1.9 + i * 2.4, 0,
          [radius, fade * (1.7 + Math.sin(u * Math.PI) * 0.7), radius * 1.4])
      }
      // One orbit per column, independent of the number of ribbon segments.
      for (let j = 0; j < 7; j++) {
        const v = (j / 7 + clock * 0.34 + d.seed) % 1, a = j * 2.4 + clock * 1.2
        const q = d.r * 0.55, y = d.y + v * height
        stage.scraps.add(d.x + Math.cos(a) * q, y, d.z + Math.sin(a) * q * 1.4,
          clock * 3 + j, a, 0, 1.1 * Math.sin(v * Math.PI), MINT)
        if (stage.place === 'reef') stage.bubbles.add(d.x + Math.cos(a * 1.7) * q * 1.3, y,
          d.z + Math.sin(a * 1.7) * q * 1.6, 0, 0, 0, 0.35 + (j % 3) * 0.25)
      }
    }
    for (const w of run.gusts) if (seen(w.z, 200, w.len + 6)) {
      const clock = stage.reduced ? 0 : t
      const yaw = w.dir > 0 ? 0 : Math.PI
      for (let i = 0; i < 26; i++) {
        const u = (i * 0.381 + clock * (w.push / 32)) % 1
        const x = w.dir * (u * 96 - 48), z = w.z - (i * 13.7) % w.len
        const y = 5 + (i * 7.3) % 34
        if (i % 4 === 0) {
          const scale = Math.min(1, u * 8, (1 - u) * 8) * clamp((s.z - z) / 10, 0, 1)
          if (scale > 0) stage.windRibbons.add(x, y, z, 0.3 * Math.sin(clock * 3 + i), yaw, 0, scale)
        } else stage.streaks.add(x, y, z, 0, yaw, 0, [2.4, 2.6, 1])
      }
    }
    // speed you can see: strips of air, more of them the faster you go
    const rush = stage.reduced ? 0 : (show.shot < 1.1 ? Math.round((1.1 - show.shot) * 14 * show.shotPower) : 0) + Math.round(clamp((s.v - 31) / 20, 0, 1) * 13) + (s.boost > 0 ? 5 : 0)
    for (let i = 0; i < rush; i++) { const u = (i * 0.618 + t * 2.4) % 1, a = i * 2.4; stage.streaks.add(s.x + Math.cos(a) * (7 + (i % 5) * 2), s.y + Math.sin(a) * (5 + (i % 4) * 2), s.z - 46 + u * 60, 0, Math.PI / 2, 0, [2.2, 1, 1]) }

    sling(run, dt, t)
    chase(run, t)
    skim(run, dt)
    for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; r.t += dt; if (r.t > r.life) { ripples.splice(i, 1); continue } const k = r.t / r.life; stage.ripples.add(r.x, r.y, r.z, 0, r.x, 0, [r.size * (0.2 + k * 0.8), 1, r.size * (0.2 + k * 0.8)]) }

    for (const f of run.foes) {
      if (f.done || !seen(f.pz ?? f.z, 320, 34)) continue
      for (const p of f.parts) {
        if (!p.alive) continue
        if (f.kind === 'bolt') { bolt(run, f, p, t); continue }
        // whatever has gone past folds away before it can fill the lens
        const near = clamp((Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) - (f.kind === 'flock' ? 1.5 : 4)) / 4, 0, 1)
        if (!near) continue
        if (stage.place === 'reef' && f.kind === 'flock') { stage.addFish(p.x, p.y, p.z, f.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 1.25 * near, FISH[Math.floor(f.seed) % 4], t * 12 + p.ph); continue }
        if (stage.place === 'reef' && f.kind === 'balloon') { const w = Math.sin(t * 2 + f.seed) * 0.09 + bounce(f, p); stage.jellies.add(p.x, p.y, p.z, 0, t * 0.3, 0, [1.5 * (1 + w), 1.5 * (1 - w), 1.5 * (1 + w)], JELLY[Math.floor(f.seed) % 4]); continue }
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
      stage.scraps.add(c.x, c.y, c.z, c.r + c.t * 7, c.r * 2 + c.t * 5, c.t * 4, c.s * Math.min(1, (c.life - c.t) * 4) * clamp((cam.z - c.z - 2) / 6, 0, 1), c.c) // small near the lens, so nothing covers the view
    }
  }
  return show
}
const bounce = (f, p) => { const u = f.t - (p.bounced ?? -9); return u < 0.8 ? Math.sin(u * 14) * 0.18 * (1 - u / 0.8) : 0 }
