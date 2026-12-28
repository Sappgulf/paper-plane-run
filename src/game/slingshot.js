/**
 * Pulling the plane back and letting go. One gesture sets everything: how far
 * back is how hard, and to which side is which way. It owns one pointer at a
 * time; a cancelled pull never starts a run. The band itself hangs in the
 * world, see src/sky/launchpad.js.
 */
export const SWEET = Object.freeze([0.84, 0.97])
export const isSweet = (charge) => charge >= SWEET[0] && charge <= SWEET[1]
const LEAST = 0.16
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }
/** Holding a key draws the band back, then it breathes at full stretch, so the good moment comes round again. */
export const heldCharge = (t) => (t < 0.9 ? smooth(t / 0.9) : 0.86 + 0.14 * Math.cos((t - 0.9) * 3.4))
/** A drag in pixels to a pull: only backwards counts, sideways turns it. */
export function pullFrom(dx, dy, reach) {
  const far = Math.hypot(Math.max(0, dy), dx * 0.55) / reach, back = dy > 4 ? far : 0
  return { charge: clamp(back, 0, 1), x: clamp(dx / reach, -1, 1), over: Math.max(0, back - 1) }
}

export function createSlingshot({ onRelease, onStretch = () => {}, reducedMotion = () => false }) {
  const panel = document.createElement('section')
  panel.id = 'slingshot'
  panel.className = 'slingshot hidden'
  panel.dataset.stretch = ''
  panel.setAttribute('aria-label', 'Launch your plane')
  panel.innerHTML = `<div class="launch-place"><strong></strong><span></span></div><div class="slingshot-track"><button id="slingshot-plane" type="button" aria-label="Pull the plane back and let go to launch" aria-describedby="slingshot-help"></button></div><div class="launch-dock"><p id="slingshot-status" role="status">Pull back, then let go</p><div class="launch-meter" aria-hidden="true"><i></i><span></span></div><p id="slingshot-help"></p></div>`
  document.getElementById('app')?.append(panel)
  if (!panel.isConnected) document.body.append(panel)
  const track = panel.querySelector('.slingshot-track'), button = panel.querySelector('button')
  const status = panel.querySelector('#slingshot-status'), meter = panel.querySelector('.launch-meter span'), help = panel.querySelector('#slingshot-help')
  const [place, line] = panel.querySelector('.launch-place').children
  let ready = false, stopped = false, mode = null, id = null, ox = 0, oy = 0, held = 0, idle = 0, notch = 0, carried = false
  let charge = 0, x = 0, over = 0, spaceDown = false
  const steer = { left: false, right: false }

  const say = (text) => { if (status.textContent !== text) status.textContent = text }
  function set(next, side, extra = 0) {
    charge = clamp(next, 0, 1); x = clamp(side, -1, 1); over = extra
    meter.style.transform = `scaleX(${charge.toFixed(3)})`
    const good = mode && isSweet(charge)
    panel.dataset.stretch = !mode || charge < LEAST ? '' : good ? 'sweet' : charge > SWEET[1] ? 'full' : 'on'
    say(!mode || charge < LEAST ? 'Pull back, then let go' : good ? 'Now!' : 'Let go to fly')
    const at = Math.floor(charge * 9)
    if (mode && at !== notch) onStretch(charge, at > notch, good)
    notch = at
  }
  function cancel() { mode = null; id = null; held = 0; idle = 0; steer.left = steer.right = false; set(0, 0) }
  function release() {
    if (!ready || charge < LEAST) { cancel(); return }
    const shot = { power: charge, aim: -x, sweet: isSweet(charge) }
    ready = false; panel.classList.add('hidden'); cancel()
    onRelease(shot)
  }
  const live = () => ready && !stopped
  const reach = () => clamp(innerHeight * 0.27, 90, 210)
  const begin = (kind, key, px, py) => { carried = false; mode = kind; id = key; ox = px; oy = py; held = 0; set(0, 0) }
  const drag = (px, py) => { const p = pullFrom(px - ox, py - oy, reach()); set(p.charge, p.x * Math.min(1, p.charge * 1.6), p.over) }

  track.addEventListener('pointerdown', (e) => {
    if (!live() || mode || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault(); begin('pointer', e.pointerId, e.clientX, e.clientY)
    try { track.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
  })
  track.addEventListener('pointermove', (e) => { if (mode === 'pointer' && e.pointerId === id) { e.preventDefault(); drag(e.clientX, e.clientY) } })
  track.addEventListener('pointerup', (e) => { if (mode === 'pointer' && e.pointerId === id) { e.preventDefault(); release() } })
  track.addEventListener('pointercancel', (e) => { if (mode === 'pointer' && e.pointerId === id) cancel() })
  // WebKit can hand a drag to its touch recognizer after pointer capture, so once
  // a finger is down its own touch events take over and the release is never lost.
  const mine = (e) => [...e.changedTouches].find((t) => t.identifier === id)
  track.addEventListener('touchstart', (e) => { if (!live() || mode === 'touch') return; const t = e.changedTouches[0]; e.preventDefault(); begin('touch', t.identifier, t.clientX, t.clientY) }, { passive: false })
  track.addEventListener('touchmove', (e) => { const t = mode === 'touch' && mine(e); if (t) { e.preventDefault(); drag(t.clientX, t.clientY) } }, { passive: false })
  track.addEventListener('touchend', (e) => { if (mode === 'touch' && mine(e)) { e.preventDefault(); release() } }, { passive: false })
  track.addEventListener('touchcancel', () => { if (mode === 'touch') cancel() })
  track.addEventListener('dragstart', (e) => e.preventDefault())
  track.addEventListener('contextmenu', (e) => e.preventDefault())

  const GO = ['Space', 'Enter', 'ArrowDown', 'KeyS'], SIDE = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') spaceDown = true
    if (!live() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target !== button && e.target?.closest?.('button, a, input, select, textarea, [role="dialog"]'))) return
    if (SIDE[e.code]) { e.preventDefault(); steer[SIDE[e.code]] = true; return }
    if (!GO.includes(e.code) || mode) return
    e.preventDefault(); e.stopPropagation(); begin('key', e.code, 0, 0)
  }, true)
  addEventListener('keyup', (e) => {
    if (e.code === 'Space') spaceDown = false
    if (SIDE[e.code]) steer[SIDE[e.code]] = false
    if (mode !== 'key' || e.code !== id) return
    e.preventDefault(); e.stopPropagation()
    if (held >= 0.22) release(); else if (carried) cancel(); else { mode = 'auto'; id = null; held = 0 } // a tap does the whole pull for you
  }, true)
  // Assistive technology and switch controls press the button without a pointer.
  button.addEventListener('click', (e) => { if (live() && !mode && e.detail === 0) { mode = 'auto'; held = 0 } })
  addEventListener('blur', () => { spaceDown = false; if (mode) cancel() })

  return {
    prepare({ title = '', text = '', touch = false } = {}) {
      ready = true; stopped = false; cancel()
      place.textContent = title; line.textContent = text
      help.textContent = touch ? 'Drag down anywhere. Drag sideways to aim.' : 'Drag anywhere, or hold Space. Aim with the arrows.'
      panel.classList.remove('hidden'); button.focus({ preventScroll: true })
      if (spaceDown) { begin('key', 'Space', 0, 0); carried = true } // still holding from the last screen: the next pull has already begun
    },
    hide() { ready = false; cancel(); panel.classList.add('hidden') },
    cancel,
    /** Once a frame while the plane waits. */
    tick(dt) {
      if (!live()) return
      if (mode === 'key' || mode === 'pad') {
        held += dt
        const want = (steer.left ? -1 : 0) + (steer.right ? 1 : 0)
        // the keys point where you want to go, so the plane is drawn to the other side
        set(heldCharge(held), mode === 'pad' ? x : x + (-want - x) * Math.min(1, dt * 5))
      } else if (mode === 'auto') { held += dt; const t = held / 0.34; set(0.78 * smooth(t), x * (1 - dt)) /* a fair launch; the sweet one is for whoever times it */; if (t >= 1) release() } else if (!mode && !reducedMotion()) {
        // nobody has touched it yet: show what it does
        idle += dt
        const k = (idle - 1.4) % 2.6, pull = k > 0 && idle > 1.4 ? 0.3 * Math.sin(Math.min(1, k / 1.5) * Math.PI) ** 2 : 0
        charge = pull; meter.style.transform = `scaleX(${pull.toFixed(3)})`
      }
    },
    gamepad(down, side = 0) {
      if (down === null) { if (mode === 'pad') cancel(); return }
      if (!live()) return
      if (down && !mode) begin('pad', 'pad', 0, 0)
      if (mode === 'pad') { x = clamp(-side, -1, 1); if (!down) { if (held < 0.22) { mode = 'auto'; held = 0 } else release() } }
    },
    setPaused(v) { stopped = v; cancel(); if (ready) { panel.classList.toggle('hidden', v); if (!v) button.focus({ preventScroll: true }) } },
    get pending() { return ready },
    get pulling() { return !!mode },
    get charge() { return charge }, get x() { return x }, get over() { return over },
  }
}
