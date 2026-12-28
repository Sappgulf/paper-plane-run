/**
 * The music bed: a small paper band that plays by the bar. A plucked line, a
 * soft bass and a pad keep time from the audio clock; a drum joins when
 * something big does. Nothing is recorded, every note is made here.
 */
const N = (m) => 440 * 2 ** ((m - 69) / 12)
/** Root note, the scale above it, the four chords (as scale steps) and the pace of each place. */
export const TUNES = Object.freeze({
  city: { root: 55, scale: [0, 2, 4, 7, 9], chords: [0, 3, 1, 4], bpm: 104 },
  harbor: { root: 57, scale: [0, 2, 4, 7, 9], chords: [0, 2, 3, 1], bpm: 96 },
  storm: { root: 57, scale: [0, 2, 3, 7, 8], chords: [0, 4, 3, 1], bpm: 112 },
  sunset: { root: 56, scale: [0, 2, 4, 7, 9], chords: [0, 4, 3, 2], bpm: 92 },
  aurora: { root: 57, scale: [0, 2, 4, 6, 9], chords: [0, 1, 3, 2], bpm: 84 },
  midnight: { root: 55, scale: [0, 3, 5, 7, 10], chords: [0, 2, 4, 3], bpm: 88 },
  dawn: { root: 50, scale: [0, 2, 4, 7, 9], chords: [0, 3, 4, 1], bpm: 100 },
  reef: { root: 52, scale: [0, 2, 4, 6, 9], chords: [0, 2, 1, 3], bpm: 80 },
  desk: { root: 53, scale: [0, 2, 4, 7, 9], chords: [0, 4, 1, 3], bpm: 108 },
})
const PLUCK = [[0, 2, 4, 2, 5, 4, 2, 1], [0, 4, 2, 5, 4, 7, 5, 2], [2, 0, 4, 2, 7, 4, 5, 4], [0, 2, 5, 4, 2, 7, 4, 2]]

/** What sounds at one eighth note. Pure, so the tune can be checked without hearing it. */
export function notesAt(tune, step, { heat = 0, chase = false, height = 0 } = {}) {
  const bar = Math.floor(step / 8), beat = step % 8, chord = tune.chords[bar % 4], out = []
  const pitch = (k, up = 0) => { let m = tune.root + 12 * (Math.floor(k / 5) + up) + tune.scale[((k % 5) + 5) % 5]; while (m > 96) m -= 12; return m }
  if (beat === 0) { out.push({ kind: 'bass', note: pitch(chord, -1), beats: 3.4, vol: 0.5 }); for (const k of [0, 2, 4]) out.push({ kind: 'pad', note: pitch(chord + k), beats: 7.6, vol: 0.13 }) }
  if (beat === 5 && (heat > 0.3 || chase)) out.push({ kind: 'bass', note: pitch(chord + 2, -1), beats: 1, vol: 0.3 })
  const line = PLUCK[(bar >> 1) % 4], rest = heat < 0.25 && !chase ? beat % 2 === 1 || (bar % 4 === 3 && beat > 4) : bar % 4 === 3 && beat === 7
  if (!rest) out.push({ kind: 'pluck', note: pitch(chord + line[beat], 1), beats: 1.6, vol: beat % 4 === 0 ? 0.5 : 0.34 })
  if ((heat > 0.55 || height > 1) && beat % 4 === 2) out.push({ kind: 'bell', note: pitch(chord + line[(beat + 3) % 8], 2), beats: 2.2, vol: 0.16 })
  if (chase) { if (beat === 0 || beat === 3 || beat === 6) out.push({ kind: 'drum', note: beat === 0 ? 38 : 43, beats: 0.6, vol: beat === 0 ? 0.95 : 0.6 }); out.push({ kind: 'shaker', note: 0, beats: 0.2, vol: beat % 2 ? 0.1 : 0.17 }) } else if (heat > 0.4 && beat % 2 === 1) out.push({ kind: 'shaker', note: 0, beats: 0.2, vol: 0.08 })
  return out
}

export function createBand(ctx, out, noise) {
  const verb = ctx.createDelay(0.6), back = ctx.createGain(), wet = ctx.createGain()
  verb.delayTime.value = 0.29; back.gain.value = 0.34; wet.gain.value = 0.3; verb.connect(back); back.connect(verb); verb.connect(wet); wet.connect(out)
  let timer = null, step = 0, at = 0, tune = TUNES.city
  const band = { heat: 0, chase: false, height: 0 }
  const voice = (n, t, len) => {
    const g = ctx.createGain(), end = t + len
    if (n.kind === 'shaker') { if (!noise) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 6200; g.gain.setValueAtTime(n.vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.connect(f); f.connect(g); g.connect(out); s.start(t, (step * 0.137) % 1.5); s.stop(t + 0.08); return }
    const o = ctx.createOscillator(), hz = N(n.note)
    if (n.kind === 'drum') { o.type = 'sine'; o.frequency.setValueAtTime(hz * 2.6, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.09); g.gain.setValueAtTime(n.vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.36); return }
    const soft = n.kind === 'pad'
    o.type = n.kind === 'bass' || soft ? 'triangle' : n.kind === 'bell' ? 'sine' : 'triangle'; o.frequency.value = hz
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(n.vol, t + (soft ? 0.5 : 0.008))
    if (soft) { g.gain.setValueAtTime(n.vol, end - 0.4); g.gain.linearRampToValueAtTime(0.0001, end) } else g.gain.exponentialRampToValueAtTime(0.0001, end)
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(n.kind === 'bass' ? 420 : soft ? 900 : 1900 + band.heat * 1500, t); if (n.kind === 'pluck') f.frequency.exponentialRampToValueAtTime(700, t + 0.25)
    o.connect(f); f.connect(g); g.connect(out); if (n.kind === 'pluck' || n.kind === 'bell') g.connect(verb)
    if (soft) { const d = ctx.createOscillator(); d.type = 'sine'; d.frequency.value = hz * 1.004; d.connect(f); d.start(t); d.stop(end + 0.02) }
    o.start(t); o.stop(end + 0.02)
  }
  const pump = () => {
    const now = ctx.currentTime
    if (at < now - 0.3) at = now + 0.06 // the tab slept: pick up from here, never catch up in a burst
    while (at < now + 0.22) { const eighth = 30 / (tune.bpm * (1 + band.heat * 0.05 + (band.chase ? 0.1 : 0))); for (const n of notesAt(tune, step, band)) voice(n, at, n.beats * eighth); step++; at += eighth }
  }
  band.play = () => { if (timer) return; at = ctx.currentTime + 0.08; pump(); timer = setInterval(pump, 80) }
  band.stop = () => { clearInterval(timer); timer = null }
  band.place = (id) => { tune = TUNES[id] ?? TUNES.city }
  Object.defineProperty(band, 'playing', { get: () => timer !== null })
  return band
}
