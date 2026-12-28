/**
 * Web Audio SFX + soft generative music bed.
 */
import { createBand } from './music.js'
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
  reef: [164.81, 185, 207.65, 233.08, 277.18, 329.63], // E lydian-ish: slow and wide, under the water
  desk: [174.61, 196, 220, 261.63, 293.66, 349.23], // F major pentatonic: a clock-tick waltz of a room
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
    this.band = null
    this._musicFade = null
    this.weather = 'clear'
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
    this.band?.place(zoneId)
  }

  /** Endless altitude tiers add bass, then a pulse, without restarting the bed. */
  setAltitudeTier(tier = 0) {
    const next = Math.max(0, Math.min(8, Math.floor(Number(tier) || 0)))
    this.altitudeTier = next
    if (this.band) this.band.height = next
  }

  /** Live-adjust the generative music bed's tempo/brightness/volume. */
  setIntensity(level) {
    this.intensity = Math.max(0, Math.min(1, level))
    if (this.band) this.band.heat = this.intensity
    if (this.music && this.musicOn && !this.muted && !this._musicFade) {
      const t = this._now()
      this.music.gain.cancelScheduledValues(t)
      this.music.gain.setTargetAtTime(0.2 + this.intensity * 0.07, t, 0.15)
    }
  }

  async unlock() {
    if (this.started) return this.wake()
    try {
    // the Ring/Silent switch and other apps' music are respected, as a game should
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch {}
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    this.ctx = new Ctx()
    this.master = this.ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.4

    this.masterFilter = this.ctx.createBiquadFilter()
    this.masterFilter.type = 'lowpass'
    this.masterFilter.frequency.value = 20000
    this.master.connect(this.masterFilter)
    // a gentle limiter, so a crash in a thunderstorm is loud but never harsh
    const limit = this.ctx.createDynamicsCompressor?.()
    if (limit) { limit.threshold.value = -14; limit.knee.value = 10; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.18; this.masterFilter.connect(limit); limit.connect(this.ctx.destination) } else this.masterFilter.connect(this.ctx.destination)

    this.sfx = this.ctx.createGain()
    this.sfx.gain.value = 0.9
    this.sfx.connect(this.master)

    this.music = this.ctx.createGain()
    this.music.gain.value = this.musicOn ? 0.2 : 0
    this.musicDuck = this.ctx.createGain()
    this.music.connect(this.musicDuck)
    this.musicDuck.connect(this.master)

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
    this.windFilter = filter
    const bed = (type, hz, q) => { const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; noise.connect(f); f.connect(g); g.connect(this.sfx); return [f, g] }
    ;[this.rainFilter, this.rainGain] = bed('bandpass', 3400, 0.35)
    ;[, this.skimGain] = bed('bandpass', 2300, 0.8)
    this.band = createBand(this.ctx, this.music, noiseBuffer)
    this.setWeather(this.weather)

    this.started = true
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    } catch {}
  }

  /** Put the sound to rest while nobody can hear it, and bring it back after a call, a lock or another app. */
  sleep() { this.resting = true; void this.ctx?.suspend?.()?.catch?.(() => {}) }
  async wake() {
    this.resting = false
    if (!this.ctx || this.ctx.state === 'running' || this.ctx.state === 'closed') return
    try { await this.ctx.resume(); if (this.resting) await this.ctx.suspend() } catch {}
  }

  setMuted(m) {
    this.muted = m
    if (!m && this.wantsMusic) this.startMusic()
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
      this.music.gain.linearRampToValueAtTime(on && !this.muted ? 0.2 : 0, t + 0.3)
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
    // from the scale the band is playing, so the trail joins in
    const k = Math.max(0, streak - 1) % 10, n = this.scale.length, f = this.scale[k % n] * (k < n ? 2 : 4)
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
    this.setSkim(0)
    this.setChase(false)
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
    this.setWind(0.018 + level * level * 0.085)
    // faster air is higher air
    this.windFilter?.frequency.setTargetAtTime(320 + level * 900, this._now(), 0.15)
  }

  /** The band plays for as long as the flight lasts. */
  startMusic() {
    this.wantsMusic = true
    if (!this.ctx || !this.musicOn || this.muted || !this.band) return
    this._musicFade && clearTimeout(this._musicFade); this._musicFade = null
    this.setIntensity(this.intensity)
    this.band.play()
  }

  stopMusic(fade = true) {
    this.wantsMusic = false
    if (!this.band) return
    if (!fade || !this.music) { this.band.stop(); return }
    const t = this._now()
    this.music.gain.cancelScheduledValues(t)
    this.music.gain.setTargetAtTime(0, t, 0.18)
    this._musicFade && clearTimeout(this._musicFade)
    this._musicFade = setTimeout(() => { this._musicFade = null; this.band.stop() }, 700)
  }

  /** Something enormous has joined the flight: the drum comes in with it. */
  setChase(on) { if (this.band) this.band.chase = !!on }

  /** Weather you can hear. */
  setWeather(kind = 'clear') {
    this.weather = kind
    if (!this.rainGain) return
    const t = this._now(), level = { rain: 0.05, thunder: 0.062, snow: 0.004, wind: 0.012 }[kind] ?? 0
    this.rainGain.gain.cancelScheduledValues(t)
    this.rainGain.gain.setTargetAtTime(level, t, 0.6)
    this.rainFilter.frequency.setTargetAtTime(kind === 'wind' ? 900 : 3400, t, 0.4)
  }

  /** Spray or grass hissing under the wings. */
  setSkim(level = 0) { if (!this.skimGain) return; const t = this._now(); this.skimGain.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.055, t, 0.05) }

  /** Everything else steps back for a moment so one sound can land. */
  duck(depth = 0.4, seconds = 0.5) {
    if (!this.musicDuck) return
    const t = this._now(), g = this.musicDuck.gain
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.02); g.setTargetAtTime(1, t + seconds, 0.35)
  }

  _rumble(dur, vol, from, to, delay = 0) {
    if (!this.ctx || this.muted || !this.paperNoise) return
    const t = this._now() + delay, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain()
    src.buffer = this.paperNoise; src.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(vol * 0.45, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(f); f.connect(g); g.connect(this.sfx || this.master); src.start(t); src.stop(t + dur + 0.05)
  }

  /** near: 0 far away, 1 on top of you. */
  thunder(near = 1) {
    if (near > 0.6) { this.paperRustle(0.16, 0.3); this.duck(0.35, 0.7) }
    this._rumble(1.6 + (1 - near) * 1.4, 0.2 + near * 0.32, 260 + near * 1100, 60, (1 - near) * 0.7)
  }

  /** The gong that brings a giant in. */
  gong() {
    this.duck(0.5, 0.6)
    for (const [f, v, d] of [[98, 0.2, 2.2], [147, 0.12, 1.8], [233, 0.07, 1.4], [311, 0.045, 1.1]]) this._tone(f, d, 'sine', v, f * 0.985)
    this._rumble(1.4, 0.12, 900, 120)
  }

  /** Rubber creaking as it is drawn back, a little higher with every notch. */
  stretch(charge = 0, out = true, good = false) {
    this.paperRustle(0.045, 0.025 + charge * 0.03)
    this._tone(92 + charge * 150, 0.07, 'triangle', 0.05 + charge * 0.05, (92 + charge * 150) * (out ? 1.16 : 0.86))
    if (good) this._tone(this.scale[2] * 4, 0.12, 'sine', 0.06)
  }

  /** Letting go: the crack, the band ringing, and the air opening up. */
  snap(power = 1, sweet = false) {
    this.duck(0.3, 0.5)
    this.paperRustle(0.05, 0.3 + power * 0.12)
    this._tone(210 + power * 120, 0.09, 'square', 0.1, 70)
    if (this.ctx && !this.muted) { // the twang wobbles as it dies
      const t = this._now(), o = this.ctx.createOscillator(), w = this.ctx.createOscillator(), d = this.ctx.createGain(), g = this.ctx.createGain()
      o.type = 'triangle'; o.frequency.setValueAtTime(150 + power * 60, t); o.frequency.exponentialRampToValueAtTime(82, t + 0.5); w.frequency.value = 27; d.gain.value = 26
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
      w.connect(d); d.connect(o.frequency); o.connect(g); g.connect(this.sfx || this.master); o.start(t); w.start(t); o.stop(t + 0.6); w.stop(t + 0.6)
    }
    this._rumble(0.8, 0.16 + power * 0.16, 2600, 260)
    if (sweet) [0, 2, 4].forEach((k, i) => { if (this.ctx && !this.muted) setTimeout(() => this._tone(this.scale[k] * 4, 0.24, 'sine', 0.1), i * 55) })
  }

  splash(size = 1) { this.paperRustle(0.42 * size, 0.18); this._rumble(0.5 * size, 0.16, 1800, 240) }

  /** A paper ball meeting the ground. */
  thump(k = 1) { this._tone(128, 0.16, 'sine', 0.24 * k, 52); this.paperRustle(0.09, 0.09 * k) }
}
