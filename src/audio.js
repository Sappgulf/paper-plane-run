/**
 * Web Audio SFX + soft generative music bed.
 */
import { safeGetItem, safeSetItem } from './game/safe-storage.js'
// Per-zone motifs for the generative bed — same gentle pentatonic engine,
// different mood so a zone transition is reinforced musically too.
const ZONE_SCALES = {
  city: [196, 220, 261.63, 293.66, 329.63, 392], // G major pentatonic — bright, default
  harbor: [220, 246.94, 293.66, 329.63, 392, 440], // A major pentatonic — airy, open
  storm: [220, 246.94, 261.63, 329.63, 349.23, 440], // A minor-ish — tense, overcast
  sunset: [207.65, 233.08, 277.18, 311.13, 349.23, 415.3], // Ab major pentatonic — warm, golden
  aurora: [220, 246.94, 277.18, 329.63, 369.99, 440], // wider spacing — shimmering, exotic
  midnight: [196, 233.08, 261.63, 311.13, 349.23, 392], // G minor-ish — violet night
  dawn: [293.66, 329.63, 369.99, 440, 493.88, 554.37], // D major pentatonic — first light, brightest of the lap
}

export class GameAudio {
  constructor() {
    this.ctx = null
    this.muted = safeGetItem('paper-plane-run-muted') === '1'
    this.master = null
    this.sfx = null
    this.music = null
    this.windGain = null
    this.paperNoise = null
    this.started = false
    this.musicOn = safeGetItem('paper-plane-run-music', '1') !== '0'
    this._musicNodes = []
    this._musicTimer = null
    /** 0 (calm) – 1 (intense): driven by combo/speed, brightens & quickens the music bed */
    this.intensity = 0
    /** Current zone's musical scale — swapped so each zone has its own motif */
    this.scale = ZONE_SCALES.city
    /** Endless altitude tier (0–8). Extra voices layer in as the run climbs. */
    this.altitudeTier = 0
  }

  /** Swap the generative bed's scale for the zone we just entered. Takes
   *  effect on the next note, no need to restart the music loop. */
  setMusicZone(zoneId) {
    this.scale = ZONE_SCALES[zoneId] || ZONE_SCALES.city
  }

  /** Endless altitude tiers add bass, then a pulse, without restarting the bed. */
  setAltitudeTier(tier = 0) {
    const next = Math.max(0, Math.min(8, Math.floor(Number(tier) || 0)))
    this.altitudeTier = next
  }

  /** Live-adjust the generative music bed's tempo/brightness/volume. */
  setIntensity(level) {
    this.intensity = Math.max(0, Math.min(1, level))
    if (this.music && this.musicOn && !this.muted) {
      const t = this._now()
      this.music.gain.cancelScheduledValues(t)
      this.music.gain.linearRampToValueAtTime(0.12 + this.intensity * 0.07, t + 0.4)
    }
  }

  async unlock() {
    if (this.started) return
    try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    this.ctx = new Ctx()
    this.master = this.ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.4

    this.masterFilter = this.ctx.createBiquadFilter()
    this.masterFilter.type = 'lowpass'
    this.masterFilter.frequency.value = 20000
    this.master.connect(this.masterFilter)
    this.masterFilter.connect(this.ctx.destination)

    this.sfx = this.ctx.createGain()
    this.sfx.gain.value = 0.9
    this.sfx.connect(this.master)

    this.music = this.ctx.createGain()
    this.music.gain.value = this.musicOn ? 0.12 : 0
    this.music.connect(this.master)

    // Soft wind bed
    this.windGain = this.ctx.createGain()
    this.windGain.gain.value = 0
    this.windGain.connect(this.sfx)
    const bufferSize = 2 * this.ctx.sampleRate
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1
    this.paperNoise = noiseBuffer
    const noise = this.ctx.createBufferSource()
    noise.buffer = noiseBuffer
    noise.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 400
    filter.Q.value = 0.6
    noise.connect(filter)
    filter.connect(this.windGain)
    noise.start()

    this.started = true
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    } catch {}
  }

  setMuted(m) {
    this.muted = m
    safeSetItem('paper-plane-run-muted', m ? '1' : '0')
    if (this.master) this.master.gain.value = m ? 0 : 0.4
    // One source of truth for every mute path (HUD, keyboard, gamepad,
    // pause menu, shell) so assistive state never disagrees with the icon.
    try {
      window?.dispatchEvent?.(new CustomEvent('paperplane:mute-changed', { detail: { muted: this.muted } }))
    } catch {}
  }

  toggleMute() {
    this.setMuted(!this.muted)
    return this.muted
  }

  setPaused(paused) {
    if (!this.ctx || !this.masterFilter) return
    const t = this._now()
    this.masterFilter.frequency.cancelScheduledValues(t)
    this.masterFilter.frequency.exponentialRampToValueAtTime(paused ? 420 : 20000, t + 0.25)
  }

  setMusic(on) {
    this.musicOn = on
    safeSetItem('paper-plane-run-music', on ? '1' : '0')
    if (this.music) {
      const t = this._now()
      this.music.gain.cancelScheduledValues(t)
      this.music.gain.linearRampToValueAtTime(on && !this.muted ? 0.12 : 0, t + 0.3)
    }
  }

  toggleMusic() {
    this.setMusic(!this.musicOn)
    if (this.musicOn) this.startMusic()
    else this.stopMusic()
    return this.musicOn
  }

  _now() {
    return this.ctx?.currentTime ?? 0
  }

  _tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slideTo != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g)
    g.connect(this.sfx || this.master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  /** Reuse the wind's noise buffer for short, filtered paper rustles. */
  paperRustle(duration = 0.09, volume = 0.04) {
    if (!this.ctx || this.muted || !this.paperNoise) return
    const t = this._now()
    const source = this.ctx.createBufferSource()
    source.buffer = this.paperNoise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1400, t)
    filter.frequency.exponentialRampToValueAtTime(700, t + duration)
    filter.Q.value = 0.7
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(this.sfx || this.master)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
    source.start(t)
    source.stop(t + duration + 0.01)
  }

  /** Air tearing past the wings: rolls and loops. */
  whoosh(size = 1) {
    this.paperRustle(0.34 * size, 0.11)
    this._tone(210, 0.3 * size, 'sine', 0.06, 520)
  }

  /** A springy canvas bounce. */
  boing() {
    this._tone(150, 0.16, 'triangle', 0.16, 420)
    this._tone(420, 0.22, 'sine', 0.08, 260)
  }

  /** Paper folding the wrong way: a knock that costs a fold. */
  crumple() {
    this.paperRustle(0.3, 0.2)
    this._tone(190, 0.2, 'triangle', 0.14, 70)
    if (this.ctx && !this.muted) setTimeout(() => this.paperRustle(0.14, 0.12), 70)
  }

  uiClick() {
    this.paperRustle()
    this._tone(330, 0.06, 'triangle', 0.07)
    this._tone(660, 0.08, 'sine', 0.04)
  }

  startFlight() {
    this.intensity = 0
    this.altitudeTier = 0
    this.paperRustle(0.24, 0.06)
    this._tone(392, 0.12, 'triangle', 0.15)
    this._tone(523, 0.14, 'triangle', 0.12)
    this._tone(659, 0.2, 'sine', 0.1)
    this.setWind(0.04)
    this.startMusic()
  }

  /** Time Attack countdown tick — sharper and higher as the clock runs out. */
  timeTick(secondsLeft) {
    const urgent = secondsLeft <= 3
    this._tone(urgent ? 1040 : 760, urgent ? 0.09 : 0.06, urgent ? 'square' : 'triangle', urgent ? 0.14 : 0.09)
  }

  shoot() {
    this._tone(760, 0.05, 'square', 0.08, 380)
  }

  popTarget() {
    this._tone(300, 0.05, 'square', 0.09)
    this._tone(620, 0.08, 'triangle', 0.1)
    this._tone(940, 0.1, 'sine', 0.07)
  }

  /** Each star in a trail rings one step higher, so a clean line plays a tune. */
  collectStar(streak = 1) {
    const steps = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
    const f = 659.25 * 2 ** (steps[Math.max(0, streak - 1) % steps.length] / 12)
    this._tone(f, 0.1, 'sine', 0.13)
    this._tone(f * 2, 0.16, 'triangle', 0.05)
  }

  /** Ethereal 4-note ascending sparkle for golden stars. */
  goldenStar() {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const notes = [880, 1108.73, 1318.51, 1760]
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = i % 2 === 0 ? 'sine' : 'triangle'
      osc.frequency.value = f
      const start = t + i * 0.04
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(0.12, start + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      osc.connect(g)
      g.connect(this.sfx || this.master)
      osc.start(start)
      osc.stop(start + 0.2)
    })
  }

  /** Aerodynamic slicing swoosh + crisp chime for threading a gap between buildings. */
  threadGap() {
    this._tone(440, 0.14, 'sine', 0.12, 880)
    this._tone(1320, 0.1, 'triangle', 0.09)
    this._tone(1760, 0.15, 'sine', 0.06)
  }

  /** Triumphant 3-note mini-fanfare for surviving a mini-gauntlet corridor. */
  gauntletClear() {
    this._tone(523.25, 0.09, 'square', 0.08)
    this._tone(659.25, 0.12, 'triangle', 0.11)
    this._tone(1046.5, 0.2, 'sine', 0.12)
  }

  /** Ascending resonant paper lift when releasing a charged tuck into a flare. */
  flare(charge = 1) {
    const intensity = Math.min(1, Math.max(0.3, charge))
    this.paperRustle(0.16, 0.04 * intensity)
    this._tone(220, 0.18 * intensity, 'sine', 0.1 * intensity, 580)
    this._tone(440, 0.15 * intensity, 'triangle', 0.08 * intensity, 880)
  }

  /** Celebratory 4-note major fanfare when breaking the personal best record. */
  newRecord() {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const notes = [587.33, 739.99, 880, 1174.66]
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = f
      const start = t + i * 0.07
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(0.15, start + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.28)
      osc.connect(g)
      g.connect(this.sfx || this.master)
      osc.start(start)
      osc.stop(start + 0.3)
    })
  }

  nearMiss(combo = 1, kind = null) {
    const f = 500 + combo * 80
    // Per-flyer timbre flavor layered on top of the shared combo-pitch riser,
    // so a near-miss with a biplane reads differently from grazing a kite.
    switch (kind) {
      case 'butterfly':
        this._tone(f * 1.3, 0.1, 'sine', 0.07)
        this._tone(f * 1.9, 0.14, 'sine', 0.05)
        return
      case 'balloon':
        this._tone(f * 0.55, 0.14, 'sine', 0.1)
        this._tone(f * 0.8, 0.1, 'triangle', 0.06)
        return
      case 'kite':
        this._tone(f, 0.05, 'triangle', 0.09)
        this._tone(f * 1.4, 0.05, 'triangle', 0.07, f * 0.9)
        return
      case 'biplane':
        this._tone(f * 0.7, 0.09, 'sawtooth', 0.08)
        this._tone(f * 1.05, 0.08, 'square', 0.05)
        return
      case 'dragonfly':
        this._tone(f * 1.6, 0.05, 'sine', 0.08, f * 2.4)
        return
      case 'swarm':
        this._tone(f * 0.9, 0.06, 'sawtooth', 0.06)
        this._tone(f * 1.2, 0.06, 'triangle', 0.05)
        this._tone(f * 1.6, 0.06, 'sine', 0.04)
        return
      case 'scissors':
        this._tone(f * 1.1, 0.05, 'square', 0.09)
        this._tone(f * 2.1, 0.06, 'sine', 0.06)
        return
      case 'wasp':
        this._tone(f * 0.5, 0.08, 'sawtooth', 0.09, f * 0.4)
        this._tone(f * 1.15, 0.04, 'square', 0.06)
        return
      default:
        this._tone(f, 0.07, 'triangle', 0.1)
        this._tone(f * 1.5, 0.1, 'sine', 0.08)
    }
  }

  powerUp(kind) {
    const base = { shield: 300, slow: 220, magnet: 480, boost: 550, phase: 260 }[kind] || 400
    this._tone(base, 0.1, 'square', 0.08)
    this._tone(base * 1.5, 0.18, 'triangle', 0.12)
    this._tone(base * 2, 0.22, 'sine', 0.1)
  }

  /** Short rising cue when the Journey route opens a shortcut fork. */
  shortcutGate() {
    this._tone(330, 0.08, 'triangle', 0.08)
    this._tone(495, 0.1, 'triangle', 0.1)
    this._tone(742, 0.16, 'sine', 0.08)
  }

  /** Crisp paper snap for clearing a boss or shortcut portal. */
  gateClear() {
    this._tone(392, 0.07, 'square', 0.08)
    this._tone(587, 0.09, 'triangle', 0.11)
    this._tone(880, 0.18, 'sine', 0.1)
  }

  /** Two-note warning that sits above the existing incoming telegraph. */
  bossWarning() {
    this._tone(180, 0.16, 'sawtooth', 0.07, 120)
    this._tone(540, 0.2, 'square', 0.06, 760)
  }

  /** Soft major lift for crossing into a new paper zone. */
  zoneTransition() {
    this._tone(523, 0.1, 'triangle', 0.08)
    this._tone(659, 0.12, 'triangle', 0.09)
    this._tone(784, 0.18, 'sine', 0.08)
  }

  windGust() {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(90, t)
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.8)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.05)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 600
    osc.connect(f)
    f.connect(g)
    g.connect(this.sfx || this.master)
    osc.start(t)
    osc.stop(t + 1)
  }

  boostRoar() {
    this._tone(180, 0.22, 'sawtooth', 0.1, 90)
    this._tone(420, 0.18, 'triangle', 0.08, 260)
  }

  hoopWhoosh() {
    this._tone(240, 0.12, 'sine', 0.1, 520)
    this._tone(680, 0.16, 'triangle', 0.08)
  }

  paperPush() {
    this._tone(210, 0.1, 'square', 0.09, 140)
    this._tone(480, 0.12, 'triangle', 0.07)
  }

  crash() {
    if (!this.ctx || this.muted) return
    this.setWind(0)
    this.stopMusic()
    const t = this._now()
    const len = this.ctx.sampleRate * 0.35
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    const g = this.ctx.createGain()
    g.gain.value = 0.25
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(1200, t)
    f.frequency.exponentialRampToValueAtTime(80, t + 0.3)
    src.connect(f)
    f.connect(g)
    g.connect(this.sfx || this.master)
    src.start(t)
    this._tone(120, 0.4, 'sawtooth', 0.12, 40)
  }

  starStreak(tier = 1) {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const base = 660 + tier * 40
    ;[base, base * 1.26, base * 1.5].forEach((f, i) => {
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = f
      const start = t + i * 0.055
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(0.14, start + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      osc.connect(g)
      g.connect(this.sfx || this.master)
      osc.start(start)
      osc.stop(start + 0.2)
    })
  }

  /** Bigger ascending fanfare for hitting a Combo Fever streak. */
  fever() {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const notes = [523, 659, 784, 1047, 1319] // C-E-G-C-E, bright major arpeggio
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = f
      const start = t + i * 0.06
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(0.16, start + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.24)
      osc.connect(g)
      g.connect(this.sfx || this.master)
      osc.start(start)
      osc.stop(start + 0.26)
    })
  }

  incoming() {
    if (!this.ctx || this.muted) return
    const t = this._now()
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(340, t)
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.14)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
    osc.connect(g)
    g.connect(this.sfx || this.master)
    osc.start(t)
    osc.stop(t + 0.2)
  }

  shieldHit() {
    this._tone(200, 0.15, 'triangle', 0.15, 80)
    this._tone(400, 0.1, 'sine', 0.1)
  }

  missionComplete() {
    this._tone(523, 0.1, 'triangle', 0.12)
    this._tone(659, 0.12, 'triangle', 0.12)
    this._tone(784, 0.2, 'sine', 0.14)
  }

  setWind(level) {
    if (!this.windGain) return
    const t = this._now()
    this.windGain.gain.cancelScheduledValues(t)
    this.windGain.gain.linearRampToValueAtTime(level, t + 0.3)
  }

  setFlightWind(level) {
    this.setWind(0.02 + level * 0.06)
  }

  /** Soft generative pentatonic bed */
  startMusic() {
    if (!this.ctx || !this.musicOn || this.muted) return
    this.stopMusic(false)
    let step = 0
    const tick = () => {
      if (!this.ctx || !this.musicOn || this.muted) return
      const it = this.intensity
      const scale = this.scale
      const t = this._now()
      const freq = scale[step % scale.length]
      step += (Math.random() < 0.3 + it * 0.3 ? 2 : 1)
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.045 + it * 0.02, t + 0.05)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
      const f = this.ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 1200 + it * 900
      osc.connect(f)
      f.connect(g)
      g.connect(this.music)
      osc.start(t)
      osc.stop(t + 1.3)
      this._musicNodes.push(osc)
      // A brighter harmony note layers in as intensity climbs.
      if (it > 0.45 && Math.random() < it * 0.5) {
        const osc2 = this.ctx.createOscillator()
        const g2 = this.ctx.createGain()
        osc2.type = 'triangle'
        osc2.frequency.value = scale[(step + 2) % scale.length] * 2
        g2.gain.setValueAtTime(0.0001, t)
        g2.gain.exponentialRampToValueAtTime(0.02 + it * 0.02, t + 0.04)
        g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
        osc2.connect(g2)
        g2.connect(this.music)
        osc2.start(t)
        osc2.stop(t + 0.55)
        this._musicNodes.push(osc2)
      }
      // Altitude tiers: a low fifth from tier 2, then a pulse from tier 5.
      const tier = this.altitudeTier || 0
      if (tier >= 2) {
        const bass = this.ctx.createOscillator()
        const bassGain = this.ctx.createGain()
        bass.type = 'sine'
        bass.frequency.value = scale[0] / 2
        bassGain.gain.setValueAtTime(0.0001, t)
        bassGain.gain.exponentialRampToValueAtTime(0.018 + Math.min(4, tier) * 0.004, t + 0.08)
        bassGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
        bass.connect(bassGain)
        bassGain.connect(this.music)
        bass.start(t)
        bass.stop(t + 1.5)
        this._musicNodes.push(bass)
      }
      if (tier >= 5 && Math.random() < 0.45) {
        const pulse = this.ctx.createOscillator()
        const pulseGain = this.ctx.createGain()
        pulse.type = 'triangle'
        pulse.frequency.value = scale[step % scale.length] * 3
        pulseGain.gain.setValueAtTime(0.0001, t)
        pulseGain.gain.exponentialRampToValueAtTime(0.016, t + 0.02)
        pulseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
        pulse.connect(pulseGain)
        pulseGain.connect(this.music)
        pulse.start(t)
        pulse.stop(t + 0.24)
        this._musicNodes.push(pulse)
      }
      const interval = (480 + Math.random() * 220) * (1 - it * 0.35) * (1 - Math.min(0.18, tier * 0.02))
      this._musicTimer = setTimeout(tick, interval)
    }
    tick()
  }

  stopMusic(fade = true) {
    if (this._musicTimer) {
      clearTimeout(this._musicTimer)
      this._musicTimer = null
    }
    this._musicNodes = []
    if (this.music && fade) {
      const t = this._now()
      this.music.gain.cancelScheduledValues(t)
      this.music.gain.linearRampToValueAtTime(0, t + 0.4)
      if (this.musicOn && !this.muted) {
        setTimeout(() => {
          if (this.music && this.musicOn) this.music.gain.value = 0.12
        }, 500)
      }
    }
  }
}
