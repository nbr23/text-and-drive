const referenceRPM = 2400
const masterVolume = 0.45
const wipeStroke = 0.4

function speedFactor(speed, start, full) {
  return Math.min(1, Math.max(0, (speed - start) / (full - start)))
}

function engineBuffer(context, noise) {
  const buffer = context.createBuffer(1, noise.length, context.sampleRate)
  const samples = buffer.getChannelData(0)
  const cylinders = [1, 0.48, 0.88, 0.58]
  const firings = buffer.duration * referenceRPM / 30
  let start = 0
  for (let i = 0; i < firings; i++) {
    const jitter = i === firings - 1 ? 0 : Math.random() * 0.12 - 0.06
    const end = Math.round(((i + 1 + jitter) * samples.length) / firings)
    const pressure = cylinders[i % 4] * (0.84 + Math.random() * 0.32)
    for (let j = start; j < end; j++) {
      const t = (j - start) / (end - start)
      const pulse = (1 - Math.exp(-60 * t)) * Math.exp(-4 * t) * (1 - t)
      const phase = 2 * Math.PI * t
      samples[j] = pressure * pulse * (Math.sin(phase) + 0.6 * Math.sin(phase * 2) + 1.3 * noise[j])
    }
    start = end
  }
  return buffer
}

function rumbleBuffer(context, noise) {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate / 10), context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) {
    const t = i / context.sampleRate
    const pulse = Math.sin(2 * Math.PI * 90 * t) + 0.6 * noise[i]
    samples[i] = pulse * Math.exp(-42 * t) * Math.min(1, t * 500)
  }
  return buffer
}

async function loadClip(clip) {
  try {
    if (typeof clip !== 'string') return clip.slice().buffer
    const response = await fetch(clip)
    if (!response.ok) throw new Error(`HTTP ${response.status} loading ${clip}`)
    return await response.arrayBuffer()
  } catch (error) {
    console.error('Could not load audio clip', error)
  }
}

export function audioSystem(remarkClips, hornClip) {
  let context, master, noise, engine, road, rumble, tires, voice, horn
  const hornData = loadClip(hornClip)
  const clips = remarkClips.map(loadClip)
  const remarks = []
  let muted = false

  async function decode(clip) {
    const data = await clip
    try {
      if (data) return await context.decodeAudioData(data)
    } catch (error) {
      console.error('Could not decode audio clip', error)
    }
  }

  function filteredSource(buffer, cutoff) {
    const source = context.createBufferSource()
    source.buffer = buffer
    const filter = context.createBiquadFilter()
    filter.frequency.value = cutoff
    const volume = context.createGain()
    volume.gain.value = 0
    source.connect(filter).connect(volume).connect(master)
    return { source, cutoff: filter.frequency, gain: volume.gain }
  }

  function tireScreech(source) {
    const volume = context.createGain()
    volume.gain.value = 0
    volume.connect(master)
    const bands = [[1, 32], [1.09, 55], [2.03, 120]].map(([ratio, resonance]) => {
      const filter = context.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = resonance
      source.connect(filter).connect(volume)
      return { frequency: filter.frequency, ratio }
    })
    return { bands, gain: volume.gain }
  }

  function start() {
    if (!context) {
      context = new AudioContext()
      master = context.createGain()
      master.gain.value = muted ? 0 : masterVolume
      const highpass = context.createBiquadFilter()
      highpass.type = 'highpass'
      highpass.frequency.value = 40
      const compressor = context.createDynamicsCompressor()
      compressor.threshold.value = -6
      compressor.knee.value = 4
      master.connect(highpass).connect(compressor).connect(context.destination)

      noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      engine = filteredSource(engineBuffer(context, samples), 500)
      engine.source.playbackRate.value = 900 / referenceRPM
      engine.source.loop = true
      engine.source.start()
      road = filteredSource(noise, 850)
      tires = tireScreech(road.source)
      road.source.loop = true
      road.source.start()
      rumble = filteredSource(rumbleBuffer(context, samples), 380)
      rumble.source.loop = true
      rumble.source.start()
      horn = decode(hornData)
      clips.forEach(async (clip, index) => {
        remarks[index] = await decode(clip)
      })
    }
    context.resume()
    return context.state === 'running'
  }

  function updateTires({ speed, steer, brake }, now) {
    const cornering = Math.max(0, Math.abs(steer) - 0.25) * speedFactor(speed, 4, 22)
    const braking = brake ? speedFactor(speed, 8, 20) : 0
    const slip = Math.min(1, cornering + braking)
    tires.gain.setTargetAtTime(slip * 1.8, now, 0.04)
    if (!slip) return
    const pitch = 620 + speed * 7 + slip * 160 + braking * 130 + 32 * Math.sin(now * 43)
    for (const band of tires.bands) band.frequency.setTargetAtTime(pitch * band.ratio, now, 0.025)
  }

  function throttle(run, strength = 0) {
    if (!context) return
    const now = context.currentTime
    rumble.gain.setTargetAtTime(strength * 0.48, now, 0.025)
    if (!run) {
      engine.gain.setTargetAtTime(0, now, 0.025)
      road.gain.setTargetAtTime(0, now, 0.025)
      tires.gain.setTargetAtTime(0, now, 0.025)
      return
    }
    const { speed, rpm, engineLoad } = run
    engine.source.playbackRate.setTargetAtTime(Math.max(900, rpm) / referenceRPM, now, 0.025)
    engine.cutoff.setTargetAtTime(320 + rpm * 0.08 + engineLoad * 850, now, 0.05)
    engine.gain.setTargetAtTime(0.32 + engineLoad * 0.32, now, 0.04)
    road.gain.setTargetAtTime(speed * 0.009, now, 0.1)
    rumble.source.playbackRate.setTargetAtTime(0.55 + speed * 0.022, now, 0.04)
    updateTires(run, now)
  }

  function envelope(param, now, gain, length) {
    param.setValueAtTime(0, now)
    param.linearRampToValueAtTime(gain, now + 0.006)
    param.exponentialRampToValueAtTime(0.0001, now + length)
  }

  function tone(hz, end, length, gain, type = 'square') {
    if (!context) return
    const now = context.currentTime
    const osc = context.createOscillator()
    const volume = context.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(hz, now)
    osc.frequency.exponentialRampToValueAtTime(end, now + length)
    envelope(volume.gain, now, gain, length)
    osc.connect(volume).connect(master)
    osc.start(now)
    osc.stop(now + length)
  }

  function impact(fatal) {
    if (!context) return
    const now = context.currentTime
    const length = fatal ? 1.25 : 0.45
    tone(125, 38, fatal ? 0.75 : 0.38, fatal ? 0.8 : 0.46, 'sine')
    const burst = filteredSource(noise, fatal ? 2200 : 760)
    envelope(burst.gain, now, fatal ? 0.95 : 0.56, length)
    burst.source.start(now, Math.random() * (noise.duration - length), length)
  }

  function wipe() {
    if (!context) return
    for (const [delay, pitch] of [[0, 1500], [wipeStroke, 1150]]) {
      const start = context.currentTime + delay
      const { source, cutoff, gain } = filteredSource(noise, pitch)
      cutoff.setValueAtTime(pitch * 0.6, start)
      cutoff.linearRampToValueAtTime(pitch, start + wipeStroke * 0.6)
      gain.setValueAtTime(0, start)
      gain.linearRampToValueAtTime(0.2, start + wipeStroke * 0.35)
      gain.linearRampToValueAtTime(0, start + wipeStroke)
      source.start(start, Math.random() * (noise.duration - wipeStroke), wipeStroke)
    }
    tone(85, 60, 0.14, 0.16, 'sine')
  }

  function play(buffer) {
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(master)
    source.start()
    return source
  }

  async function honk() {
    const buffer = await horn
    if (!muted && buffer) play(buffer)
  }

  function speak(index) {
    const buffer = remarks[index]
    if (muted || voice || !buffer) return buffer?.duration ?? 0
    voice = play(buffer)
    voice.onended = () => { voice = undefined }
    return buffer.duration
  }

  function isSpeaking() {
    return Boolean(voice)
  }

  function stopSpeaking() {
    if (!voice) return
    voice.onended = null
    voice.stop()
    voice = undefined
  }

  function toggle() {
    muted = !muted
    if (master) master.gain.setTargetAtTime(muted ? 0 : masterVolume, context.currentTime, 0.008)
    if (muted) stopSpeaking()
    return muted
  }

  return { start, throttle, tone, impact, wipe, honk, speak, isSpeaking, stopSpeaking, toggle }
}
