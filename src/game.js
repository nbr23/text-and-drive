import dashURL from '../assets/dash-empty.png'
import wheelHandURL from '../assets/wheel-hand.png'
import phoneURL from '../assets/phone.png'
import skyURL from '../assets/sky.png'
import wallsURL from '../assets/block.png'
import billboardsURL from '../assets/billboards.png'
import horn from '../assets/horn.wav'
import oopsie from '../assets/remarks/oopsie.wav'
import watchOut from '../assets/remarks/watch-out.wav'
import myBad from '../assets/remarks/my-bad.wav'
import sorry from '../assets/remarks/sorry.wav'
import didntSeeYouThere from '../assets/remarks/didnt-see-you-there.wav'
import bitBusyHere from '../assets/remarks/bit-busy-here.wav'
import jailwalker from '../assets/remarks/jailwalker.wav'
import jaywalker from '../assets/remarks/jaywalker.wav'
import recklessWalking from '../assets/remarks/reckless-walking.wav'
import pothole from '../assets/remarks/pothole.wav'
import leaveADent from '../assets/remarks/leave-a-dent.wav'
import notPaying from '../assets/remarks/not-paying.wav'
import oopsieFemale from '../assets/remarks/female/oopsie.wav'
import watchOutFemale from '../assets/remarks/female/watch-out.wav'
import myBadFemale from '../assets/remarks/female/my-bad.wav'
import sorryFemale from '../assets/remarks/female/sorry.wav'
import didntSeeYouThereFemale from '../assets/remarks/female/didnt-see-you-there.wav'
import bitBusyHereFemale from '../assets/remarks/female/bit-busy-here.wav'
import jailwalkerFemale from '../assets/remarks/female/jailwalker.wav'
import jaywalkerFemale from '../assets/remarks/female/jaywalker.wav'
import recklessWalkingFemale from '../assets/remarks/female/reckless-walking.wav'
import potholeFemale from '../assets/remarks/female/pothole.wav'
import leaveADentFemale from '../assets/remarks/female/leave-a-dent.wav'
import notPayingFemale from '../assets/remarks/female/not-paying.wav'
import rearEnded from '../assets/remarks/punchlines/rear-ended.wav'
import stupidGame from '../assets/remarks/punchlines/stupid-game.wav'
import payingAttention from '../assets/remarks/punchlines/paying-attention.wav'
import oneJaywalker from '../assets/remarks/punchlines/one-jaywalker.wav'
import jaywalkers from '../assets/remarks/punchlines/jaywalkers.wav'
import remembered from '../assets/remarks/punchlines/remembered.wav'
import { advance, directions, isHandBusy, rankScores, roadsideRumble } from './simulation.js'
import { recordRun, replayRun } from './replay.js'
import {
  decodeReplay, decodeReplayLink, encodeReplay, maxPseudoLength, maxReplayBytes, replayLink,
} from './replay-format.js'
import { dashboard, handReach, phone, windshield } from './cockpit.js'
import { audioSystem } from './audio.js'
import { nightfall } from './sunset.js'
import { loadWardrobe } from './wardrobe.js'
import { world } from './world.js'

const $ = (selector) => document.querySelector(selector)
const roadRegion = new Intl.Locale(navigator.language).region
const useMiles = roadRegion === 'US' || roadRegion === 'GB'
const metersPerMile = 1609.344
const roadUnits = useMiles
  ? { speedUnit: 'mph', speedFactor: 3600 / metersPerMile, speedMax: 140, odometerDivisor: metersPerMile }
  : { speedUnit: 'km/h', speedFactor: 3.6, speedMax: 220, odometerDivisor: 1000 }
const distanceUnit = useMiles ? 'mi' : 'm'
const driverVoiceCount = 2
const impactAlertSeconds = 1.5
const nightSteps = 40
const endingDelay = { crash: 760, snake: 1400 }
const headBlink = { interval: 140, count: 8 }
const actionKeys = { KeyE: 'wipe', KeyQ: 'honk' }
const remarks = [
  ['Oopsie!', oopsie, oopsieFemale],
  ['Watch out!', watchOut, watchOutFemale],
  ['Ah… my bad.', myBad, myBadFemale],
  ['Oh… uhh… sorry.', sorry, sorryFemale],
  ['Oh. Didn’t see you there.', didntSeeYouThere, didntSeeYouThereFemale],
  ['Bit busy here!', bitBusyHere, bitBusyHereFemale],
  ['Jailwalker!', jailwalker, jailwalkerFemale],
  ['Hey… jaywalker!', jaywalker, jaywalkerFemale],
  ['That\'s called reckless walking!', recklessWalking, recklessWalkingFemale],
  ['Was that a pothole?', pothole, potholeFemale],
  ['Uh, I think that’s gonna leave a dent…', leaveADent, leaveADentFemale],
]
const carRemark = ['I’m not paying for this!', notPaying, notPayingFemale]
const carRemarkInterval = 3

const loadingLines = [
  'Unbuckling seatbelt…',
  'Disabling lane assist…',
  'Typing “omw”…',
  'Angling mirrors for selfies…',
  'Ignoring the low fuel light…',
  'Charging phone to 100%…',
]

async function load(url, image = new Image()) {
  image.src = url
  await image.decode()
  return image
}

const punchlines = {
  rearEnded: ['You got rear-ended. That bastard was probably texting...', rearEnded],
  stupidGame: ['Whatever, it\'s just a stupid game.', stupidGame],
  payingAttention: ['Were you even paying attention?', payingAttention],
  oneJaywalker: ['Before you got to sue that one reckless jaywalker.', oneJaywalker],
  jaywalkers: ['Before you got to sue those reckless jaywalkers.', jaywalkers],
  remembered: ['You will totally be remembered for your fantastic Snake score.', remembered],
}

function punchline(crash, { kills, rearGap }) {
  if (rearGap <= 0) return punchlines.rearEnded
  if (!crash) return kills ? punchlines.stupidGame : punchlines.payingAttention
  if (kills <= 1) return kills ? punchlines.oneJaywalker : punchlines.remembered
  const [line, clip] = punchlines.jaywalkers
  return [line.replace('those', `those ${kills}`), clip]
}

const scoresKey = 'text-and-drive.scores'
const subtitlesKey = 'text-and-drive.subtitles'

function formatDistance(meters) {
  return useMiles ? (meters / metersPerMile).toFixed(3) : String(meters)
}

function formatTimecode(time) {
  const seconds = Math.round(time * 100) / 100
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0')
  return minutes + ':' + (seconds % 60).toFixed(2).padStart(5, '0')
}

function loadScores() {
  try {
    const scores = JSON.parse(localStorage.getItem(scoresKey) || '[]')
    return scores.filter((row) =>
      [row?.snake, row?.kills, row?.meters].every((n) => Number.isSafeInteger(n) && n >= 0),
    )
  } catch {
    return []
  }
}

function saveScores(scores) {
  try {
    localStorage.setItem(scoresKey, JSON.stringify(scores))
  } catch {}
}

function loadSubtitles() {
  try {
    return localStorage.getItem(subtitlesKey) !== 'off'
  } catch {
    return true
  }
}

function saveSubtitles(shown) {
  try {
    localStorage.setItem(subtitlesKey, shown ? 'on' : 'off')
  } catch {}
}

function labelButton(button, label, key) {
  button.title = `${label} (${key})`
  button.setAttribute('aria-label', label)
}

function showSubtitles(shown) {
  $('#remark').hidden = !shown
  $('#subtitles').classList.toggle('off', !shown)
  labelButton($('#subtitles'), shown ? 'Hide subtitles' : 'Show subtitles', 'C')
}

function toggleSubtitles() {
  const shown = $('#remark').hidden
  showSubtitles(shown)
  saveSubtitles(shown)
}

function showScores(scores, current) {
  const body = $('#scores tbody')
  body.replaceChildren()
  const rows = scores.includes(current) ? scores : [...scores, current]
  rows.forEach((score, index) => {
    const row = body.insertRow()
    const rank = index < scores.length ? String(index + 1).padStart(2, '0') : ''
    row.insertCell().textContent = rank
    if (score === current) row.className = 'current'
    const name = score.pseudo || (score === current ? 'You' : '')
    if (name) row.cells[0].append(' ' + name)
    row.insertCell().textContent = score.snake
    row.insertCell().textContent = formatDistance(score.meters)
    row.insertCell().textContent = score.kills
  })
}

async function copyReplay(link) {
  try {
    await navigator.clipboard.writeText(link)
    $('#copy-replay').textContent = 'Link copied'
  } catch {
    const field = $('#replay-link')
    field.value = link
    field.hidden = false
    field.select()
  }
}

function downloadReplay(recording) {
  const file = new Blob([encodeReplay(recording)], { type: 'application/octet-stream' })
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(file)
  anchor.download = 'replay.tdr'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}

function setupNameInput() {
  const input = $('#pseudo')
  input.maxLength = maxPseudoLength
  $('#outcome').style.setProperty('--name-length', maxPseudoLength)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  input.oninput = () => {
    const clean = (text) => text.replace(/[^a-z0-9]/gi, '').toUpperCase()
    const caret = clean(input.value.slice(0, input.selectionStart)).length
    input.value = clean(input.value)
    input.setSelectionRange(caret, caret)
  }
  input.onkeydown = (event) => {
    if (event.key === 'Escape') $('#name-entry').hidden = true
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const index = Math.min(input.selectionStart, input.maxLength - 1)
    const current = alphabet.indexOf(input.value[index])
    const next = event.key === 'ArrowUp' ? current + 1 : Math.max(0, current) - 1
    input.setRangeText(alphabet.at(next % alphabet.length), index, index + 1, 'select')
  }
}

function showResults(recording, scores, score, isCurrent) {
  const base = location.protocol === 'file:' ? $('link[rel="canonical"]').href : location.href
  const copy = $('#copy-replay')
  const form = $('#name-entry')
  const input = $('#pseudo')
  const ranked = scores.includes(score)
  let link

  async function prepareShare() {
    const { pseudo } = recording
    $('#share').hidden = true
    $('#replay-link').hidden = true
    try {
      const url = await replayLink(base, recording)
      if (!isCurrent() || pseudo !== recording.pseudo) return
      link = url
    } catch {
      if (isCurrent()) $('#replay-status').textContent = 'This run is too long to share.'
      return
    }
    copy.hidden = !link
    copy.textContent = 'Copy replay link'
    $('#replay-status').textContent = link ? '' : 'Too long for a link. Download the replay to share it.'
    $('#share').hidden = false
    return true
  }

  async function submit(pseudo, action) {
    form.hidden = true
    if (pseudo) {
      recording.pseudo = pseudo
      score.pseudo = pseudo
      if (ranked) saveScores(scores)
      showScores(scores, score)
      if (!await prepareShare()) return
    }
    action?.()
  }

  function offerName(label, action) {
    if (!form.hidden) return submit(input.value, action)
    if (!score || recording.pseudo) return action()
    $('#save-name').textContent = label
    input.value = ''
    form.hidden = false
    input.focus()
    form.onsubmit = (event) => {
      event.preventDefault()
      submit(event.submitter === $('#skip-name') ? '' : input.value, action)
    }
  }

  copy.onclick = () => offerName('Copy link', () => link && copyReplay(link))
  $('#download-replay').onclick = () => offerName('Download', () => downloadReplay(recording))
  if (ranked) offerName('Save')
  prepareShare()
}

function clearReplayHash() {
  if (location.hash.startsWith('#replay')) history.replaceState(null, '', location.href.split('#')[0])
}

async function game() {
  if (navigator.userAgentData?.mobile ?? /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent)) {
    $('#coming-soon').hidden = false
    $('#loader').hidden = true
    return
  }
  let tease = Math.floor(Math.random() * loadingLines.length)
  $('#status').textContent = loadingLines[tease]
  const teaser = setInterval(() => {
    tease = (tease + 1 + Math.floor(Math.random() * (loadingLines.length - 1))) % loadingLines.length
    $('#status').textContent = loadingLines[tease]
  }, 1100)
  const [dashImage, wheelHand, walls, phoneImage, billboards, wardrobe, skyImage] = await Promise.all([
    load(dashURL),
    load(wheelHandURL),
    load(wallsURL),
    load(phoneURL),
    load(billboardsURL),
    loadWardrobe(load),
    load(skyURL),
    document.fonts.load('21px barlow-condensed'),
    document.fonts.load('40px silkscreen'),
    document.fonts.load('94px anton'),
  ]).finally(() => clearInterval(teaser))
  const scene = world($('#world'), walls, billboards, wardrobe, $('#mirror canvas'), skyImage)
  const dash = dashboard($('#dash'), dashImage, wheelHand, roadUnits)
  const glass = windshield($('#glass'))
  const handset = phone($('#phone'), phoneImage)
  const voiceClips = [...remarks, carRemark, ...Object.values(punchlines)].flatMap(([, ...clips]) => clips)
  const audio = audioSystem(voiceClips, horn)
  const keys = new Set()
  const debug = new URLSearchParams(location.search).has('debug') && !location.hash.startsWith('#replay')
  $('#speed-unit').textContent = roadUnits.speedUnit.toUpperCase()
  $('#distance-unit').textContent = distanceUnit.toUpperCase()
  $('#score-distance-unit').textContent = useMiles ? 'Miles' : 'Meters'
  if (debug) {
    $('#snakeKeys').textContent = 'Debug (Snake off)'
    $('#scores').hidden = true
    $('#open-replay').hidden = true
  }
  let session = recordRun(keys, { debug })
  let run = session.run
  let mode = 'ready'
  let playbackRate = 1
  let driverVoice
  let scores = loadScores()
  let night = 0
  let darkenings = []
  let shake = 0,
    caption = '',
    remarkUntil = 0,
    carHits = 0,
    impactUntil = 0,
    last = 0
  function enter(next) {
    mode = document.body.dataset.mode = next
    document.body.toggleAttribute('data-replay', Boolean(session.replaying) && next !== 'over')
    document.body.toggleAttribute('data-intro', false)
    keys.clear()
    handset.reset()
    $('#remark').textContent = ''
    if (next === 'ready') $('#start span').textContent = 'Start engine'
    if (next === 'paused') $('#start span').textContent = 'Resume'
    if (next === 'over') $('#start span').textContent = session.replaying ? 'Play game' : 'Try again'
    $('#replay').hidden = debug || !(next === 'over' || (next === 'paused' && session.replaying))
    $('#replay').textContent = next === 'paused' ? 'New run' : 'Watch replay'
    $('#replay-controls').hidden = !session.replaying || !['running', 'paused'].includes(next)
    $('#pause').title = session.replaying ? 'Pause (Space or Esc)' : 'Pause (Esc)'
    $('#replay-result').hidden = next !== 'over' || !session.replaying
    $('#name-entry').hidden = true
    $('#share').hidden = true
    $('#replay-link').hidden = true
    $('#replay-status').textContent = ''
    if (next !== 'running') audio.throttle(null)
  }
  function reset(nextSession) {
    audio.stopSpeaking()
    session = nextSession
    run = session.run
    shake = remarkUntil = impactUntil = 0
    glass.clear()
    handset.screen(run.snake)
    if (session.replaying) {
      const { pseudo } = session.recording
      $('#replay-name').hidden = !pseudo
      $('#replay-name strong').textContent = pseudo
    } else {
      clearReplayHash()
      playbackRate = 1
      $('#replay-speed').textContent = '1×'
    }
  }
  function start(nextSession, { autoplay = false } = {}) {
    if ((mode === 'running' && !nextSession) || mode === 'impact') return
    const audioReady = audio.start()
    if (mode === 'over' || nextSession) reset(nextSession ?? recordRun(keys, { debug }))
    if (autoplay && !audioReady) {
      enter('paused')
      const { pseudo } = session.recording
      document.body.toggleAttribute('data-intro', true)
      $('h2').textContent = pseudo ? `${pseudo}’s replay` : 'Replay'
      $('#outcome p').textContent = 'Press Enter or Space to play with sound.'
      render()
      return
    }
    if (run.ticks === 0) {
      if (!session.replaying || driverVoice === undefined) driverVoice = Math.floor(Math.random() * driverVoiceCount)
      audio.tone(180, 520, 0.36, 0.12)
    }
    enter('running')
    last = performance.now()
  }
  function pause() {
    if (mode === 'paused') return start()
    if (mode !== 'running') return
    enter('paused')
    $('h2').textContent = session.replaying ? 'Replay paused' : 'Paused'
    $('#outcome p').textContent = debug ? 'Snake is disabled.' : $('#tagline').textContent
  }
  function finish(reason) {
    enter('impact')
    const crash = reason === 'crash'
    if (crash) {
      impactUntil = Infinity
      audio.impact(true)
      glass.blood(453, 320, 1.3, run.time)
      glass.crack(730, 345)
      shake = 0.22
      $('#flash').animate([{ opacity: 1 }, { opacity: 0 }], 420)
    } else {
      audio.tone(790, 80, 0.83, 0.29)
      for (let i = 0; i < headBlink.count; i++) {
        setTimeout(() => handset.screen(run.snake, i % 2 === 1), i * headBlink.interval)
      }
    }
    const meters = Math.floor(run.z)
    let score
    $('#scores').hidden = debug || session.replaying
    if (session.replaying) {
      const { pseudo } = session.recording
      const title = pseudo ? `Replay · ${pseudo}` : 'Replay'
      $('#replay-result').textContent =
        `${title} · Score ${run.snake.score} · ${formatDistance(meters)} ${distanceUnit} · Liabilities ${run.kills}`
    } else if (!debug) {
      score = { snake: run.snake.score, kills: run.kills, meters }
      scores = rankScores(scores, score)
      saveScores(scores)
      showScores(scores, score)
    }
    setTimeout(() => {
      enter('over')
      $('h2').textContent = crash ? 'YOU DIED!!!!' : 'GAME OVER!'
      if (debug && run.rearGap > 0) $('#outcome p').textContent = `Drove ${formatDistance(meters)} ${distanceUnit}.`
      else narrate(punchline(crash, run))
      if (debug) return
      const { recording } = session
      showResults(recording, scores, score, () => mode === 'over' && session.recording === recording)
    }, endingDelay[reason])
  }
  function narrate([line, clip]) {
    $('#outcome p').textContent = line
    audio.stopSpeaking()
    audio.speak(voiceClips.indexOf(clip))
  }
  function runWipers() {
    glass.wipe(run.time)
    audio.wipe()
  }
  function sayRemark([line], index) {
    if (audio.isSpeaking()) return
    caption = '“' + line + '”'
    remarkUntil = run.time + Math.max(1.5, audio.speak(index * driverVoiceCount + driverVoice))
  }
  const events = {
    press: handset.press,
    act(action) {
      if (action === 'wipe') runWipers()
      else audio.honk()
    },
    horn: audio.honk,
    scrape(car) {
      if (car && carHits++ % carRemarkInterval === 0) sayRemark(carRemark, remarks.length)
      shake = 0.065
      impactUntil = run.time + impactAlertSeconds
      audio.impact(false)
      audio.tone(270, 65, 0.45, 0.13, 'sawtooth')
      $('#health').animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], 350)
    },
    hit(person) {
      audio.impact(false)
      const index = (run.seed + run.kills - 1) % remarks.length
      sayRemark(remarks[index], index)
      shake = 0.089
      impactUntil = run.time + impactAlertSeconds
      glass.blood(800 + (person.x - run.x) * 335, 385, 0.98, run.time)
    },
    tick(ate) {
      handset.screen(run.snake)
      if (ate) audio.tone(720, 1330, 0.18, 0.17)
    },
  }
  function darkenCockpit() {
    const level = Math.round(nightfall(run.time) * nightSteps) / nightSteps
    if (level !== night) darkenings = [handset.darken, ...dash.darkenings]
    const count = level < night ? darkenings.length : 1
    night = level
    for (const darken of darkenings.splice(0, count)) darken(night)
  }
  function render() {
    const rumble = mode === 'running' ? roadsideRumble(run) : 0
    const bounce = Math.sin(performance.now() * 0.092) * shake + Math.sin(run.time * 68) * rumble * 0.021
    if (mode === 'running') {
      if (glass.isWipeDue(run.time)) runWipers()
      glass.animate(run.time)
      audio.throttle(run, rumble)
    }
    darkenCockpit()
    scene.draw(run, bounce)
    dash.draw(run, bounce)
    const lunge = handReach(run, 'honk')
    const sway = Math.sin(run.time * 3) * 0.4 + bounce * 35
    $('#phone').style.transform =
      `translate(${lunge * -84}%, ${lunge * 12 + sway}%) rotate(${8 - run.steer * 3 + bounce * 36 - lunge * 20}deg) scale(${1 - lunge * 0.1})`
    $('#speed').textContent = Math.round(run.speed * roadUnits.speedFactor)
    const distance = formatDistance(Math.floor(run.z))
    $('#distance').textContent = useMiles ? distance : distance.padStart(5, '0')
    $('#count').textContent = run.kills
    if (session.replaying) {
      $('#timecode').textContent = formatTimecode(run.time)
      $('#impact').hidden = run.time >= impactUntil
      $('#replay-controls').style.setProperty('--progress', run.ticks / session.recording.ticks)
    }
    if ($('#integrity').value !== run.health) {
      $('#integrity').value = run.health
      $('#percent').textContent = run.health + '%'
      $('#health').classList.toggle('critical', run.health <= 25)
    }
    if (mode === 'running') $('#remark').textContent = run.time < remarkUntil || audio.isSpeaking() ? caption : ''
  }
  function frame(time) {
    const delta = Math.max(0, Math.min((time - last) / 1000, 0.15))
    last = time
    if (mode === 'running') {
      const elapsed = delta * playbackRate
      const reason = advance(run, elapsed, () => {
        scene.mark(run)
        return session.step(events)
      })
      if (reason) finish(reason)
      if (mode === 'running') handset.animate(elapsed)
    }
    if (mode === 'running' || mode === 'impact') {
      shake *= Math.exp(-delta * 6)
      render()
    }
    requestAnimationFrame(frame)
  }
  function mute() {
    const muted = audio.toggle()
    $('#sound').classList.toggle('muted', muted)
    labelButton($('#sound'), muted ? 'Unmute' : 'Mute', 'M')
  }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen().catch(() => {})
  }
  function exitReplay() {
    reset(recordRun(keys, { debug }))
    enter('ready')
    render()
  }
  async function openReplayLink() {
    const { hash } = location
    if (!hash.startsWith('#replay') || debug) return
    const canOpen = () => mode !== 'impact' && (session.replaying || mode === 'ready' || mode === 'over')
    if (!canOpen()) return
    const current = session
    const recording = await decodeReplayLink(hash).catch(() => null)
    if (location.hash !== hash || session !== current || !canOpen()) return
    if (!recording) {
      exitReplay()
      $('#replay-status').textContent = 'Invalid or incompatible replay link.'
      return
    }
    start(replayRun(recording), { autoplay: true })
  }
  $('#open-replay').onclick = () => $('#replay-file').click()
  $('#replay-file').onchange = async (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    let recording
    try {
      if (file.size > maxReplayBytes) throw new Error('Replay file too large')
      recording = decodeReplay(new Uint8Array(await file.arrayBuffer()))
    } catch {
      $('#replay-status').textContent = 'Invalid or incompatible replay file.'
      return
    }
    if (mode !== 'ready' && mode !== 'over') return
    clearReplayHash()
    start(replayRun(recording))
  }
  $('#restart-replay').onclick = () => start(replayRun(session.recording))
  $('#replay-speed').onclick = () => {
    playbackRate = playbackRate === 4 ? 0.5 : playbackRate * 2
    $('#replay-speed').textContent = playbackRate + '×'
  }
  $('#exit-replay').onclick = exitReplay
  $('#fullscreen').onclick = fullscreen
  $('#sound').onclick = mute
  $('#subtitles').onclick = toggleSubtitles
  $('#pause').onclick = pause
  $('#play-replay').onclick = () => start()
  $('#start').onclick = () => start()
  $('#replay').onclick = () => start(mode === 'paused' ? recordRun(keys) : replayRun(session.recording))
  setupNameInput()
  showSubtitles(loadSubtitles())
  $('main').addEventListener('click', (e) => {
    if (session.replaying && e.detail) e.target.closest('nav button, #replay-controls button')?.blur()
  })
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input')) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.target.matches('button:focus-visible, a:focus-visible') && ['Space', 'Enter'].includes(e.code)) return
    if (directions[e.code] || e.code === 'Space') e.preventDefault()
    if (e.repeat) return
    if (mode === 'running' && session.replaying && e.code === 'Space') return pause()
    if (e.code === 'Escape' || e.code === 'KeyP') return pause()
    if (e.code === 'KeyM') return mute()
    if (e.code === 'KeyC') return toggleSubtitles()
    if (e.code === 'KeyF') return fullscreen()
    if (e.code === 'Enter' || (mode !== 'running' && e.code === 'Space')) return start()
    if (mode !== 'running' || session.replaying) return
    const action = actionKeys[e.code]
    if (action) {
      if (action === 'wipe' && glass.isWiping()) return
      if (session.act(action)) events.act(action)
      return
    }
    keys.add(e.code)
    const direction = directions[e.code]
    if (run.snake && direction && !isHandBusy(run, 'phone')) {
      handset.press(direction)
      session.press(e.code)
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    if (mode === 'running') pause()
  })
  window.addEventListener('resize', () => {
    scene.resize()
    render()
  })
  handset.screen(run.snake)
  render()
  document.body.dataset.mode = mode
  window.addEventListener('hashchange', openReplayLink)
  openReplayLink()
  requestAnimationFrame(frame)
}

game().catch((error) => {
  console.error(error)
  $('#loader').hidden = true
  $('#status').textContent = 'Couldn’t start the game. Use a desktop browser with WebGL 2 enabled.'
})
