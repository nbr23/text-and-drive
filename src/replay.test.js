import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, directions, tickLength } from './simulation.js'
import { recordRun, replayRun, rulesVersion } from './replay.js'
import {
  decodeReplay, decodeReplayLink, encodeReplay, maxLinkLength, maxReplayBytes, replayLink,
} from './replay-format.js'

const base = 'https://example.com/game/'

function share(recording) {
  const link = replayLink(base + '?debug#previous', encodeReplay(recording))
  assert.ok(link.startsWith(base + '#replay='))
  assert.match(new URL(link).hash, /^#replay=[A-Za-z0-9_-]+$/)
  assert.ok(link.length <= maxLinkLength)
  const decoded = decodeReplayLink(new URL(link).hash)
  assert.deepEqual(decoded, recording)
  return decoded
}

function finish(session, frameLength, beforeTick = () => {}) {
  const { run } = session
  const turns = []
  const events = { press: (direction) => turns.push(direction) }
  while (run.ticks < 2000) {
    const ending = advance(run, frameLength, () => {
      beforeTick(run.ticks)
      return session.step(events)
    })
    if (ending) {
      const result = { ending, ticks: run.ticks, score: run.snake.score, distance: run.z, kills: run.kills }
      return { result, turns }
    }
  }
  assert.fail('Run did not end')
}

test('a serialized run reproduces a Snake loss with steering, braking and two turns on one tick', () => {
  const keys = new Set()
  const live = recordRun(keys, { seed: 3 })
  const { result } = finish(live, 1 / 144, (tick) => {
    if (tick === 12) keys.add('KeyD')
    if (tick === 60) keys.clear()
    if (tick === 120) keys.add('Space')
    if (tick === 148) keys.clear()
    if (tick === 250) keys.add('KeyA')
    if (tick === 280) keys.clear()
    if (tick === 440) {
      live.press('ArrowDown')
      live.press('ArrowLeft')
    }
  })
  assert.equal(result.ending, 'snake')
  assert.ok(result.score > 0 && result.distance > 0 && result.kills > 0)
  const recording = share(live.recording)
  assert.equal(recording.seed, 3)
  assert.equal(recording.ticks, result.ticks)
  for (const frameLength of [tickLength, 1 / 30]) {
    const playback = finish(replayRun(recording), frameLength)
    assert.deepEqual(playback.result, result)
    assert.deepEqual(playback.turns, [directions.ArrowDown, directions.ArrowLeft])
  }
})

test('steering from tick zero reproduces a fatal crash', () => {
  const live = recordRun(new Set(['KeyA']), { seed: 0 })
  const { result } = finish(live, tickLength)
  assert.equal(result.ending, 'crash')
  assert.deepEqual(finish(replayRun(share(live.recording)), 1 / 60).result, result)
})

test('only changes to effective controls and accepted Snake turns are recorded', () => {
  const keys = new Set(['KeyA', 'KeyD', 'KeyS'])
  const live = recordRun(keys)
  live.step()
  keys.delete('KeyS')
  keys.add('Space')
  live.step()
  keys.clear()
  live.press('ArrowLeft')
  live.press('ArrowUp')
  live.press('ArrowLeft')
  live.press('ArrowDown')
  live.step()
  assert.deepEqual(live.recording.inputs, [
    { tick: 0, steer: 0, brake: true },
    { tick: 2, turn: 'ArrowUp' },
    { tick: 2, turn: 'ArrowLeft' },
    { tick: 2, steer: 0, brake: false },
  ])
})

test('playback rejects incompatible rules and unfinished or truncated runs', () => {
  const live = recordRun(new Set())
  const { recording } = live
  assert.throws(() => replayRun(recording), /Incomplete/)
  finish(live, tickLength)
  assert.throws(() => replayRun({ ...recording, rulesVersion: recording.rulesVersion + 1 }), /version/)
  const truncated = replayRun({ ...recording, ticks: recording.ticks - 1 })
  assert.throws(() => finish(truncated, tickLength), /wrong tick/)
})

test('a replay without controls preserves an unsigned seed and an empty input list', () => {
  const live = recordRun(new Set(), { seed: 0xffffffff })
  finish(live, tickLength)
  assert.deepEqual(share(live.recording).inputs, [])
})

test('a long sequence of one-tick changes fits in a file when it exceeds the link limit', () => {
  const keys = new Set()
  const live = recordRun(keys, { seed: 309 })
  const turns = { 434: 'ArrowDown', 600: 'ArrowLeft', 1133: 'ArrowDown', 1291: 'ArrowRight' }
  for (let tick = 0; tick < 3000; tick++) {
    if (turns[tick]) live.press(turns[tick])
    keys.clear()
    keys.add(tick % 2 ? 'KeyA' : 'KeyD')
    if (live.step()) break
  }
  const file = encodeReplay(live.recording)
  assert.equal(replayLink(base, file), null)
  assert.deepEqual(decodeReplay(file), live.recording)
})

test('invalid Base64URL, noncanonical encodings and oversized links or files are rejected', () => {
  for (const hash of ['#replay=', '#replay=+/', '#replay=AB', '#replay=a', '#replay=' + 'a'.repeat(maxLinkLength)]) {
    assert.throws(() => decodeReplayLink(hash))
  }
  assert.throws(() => decodeReplay(new Uint8Array(maxReplayBytes + 1)), /size/)
})

test('imports reject truncated, incompatible, unfinished and impossible recordings before playback', () => {
  const live = recordRun(new Set(['KeyD']), { seed: 42 })
  finish(live, tickLength)
  const bytes = encodeReplay(live.recording)
  for (let size = 0; size < bytes.length; size++) {
    assert.throws(() => decodeReplay(bytes.subarray(0, size)))
  }
  const invalid = (changes) => decodeReplay(encodeReplay({ ...live.recording, ...changes }))
  assert.throws(() => invalid({ rulesVersion: rulesVersion + 1 }), /version/)
  assert.throws(() => invalid({ ticks: live.recording.ticks - 1 }), /wrong tick/)
  assert.throws(() => invalid({ ticks: live.recording.ticks + 1 }), /wrong tick/)
  assert.throws(() => invalid({ inputs: [{ tick: 0, turn: 'ArrowLeft' }] }), /turn/)
  assert.throws(() => invalid({ inputs: [{ tick: live.recording.ticks, turn: 'ArrowUp' }] }), /input/)
  assert.throws(() => invalid({ inputs: [...live.recording.inputs, ...live.recording.inputs] }), /order/)
  for (const suffix of [[15], [128], [130, 0], [128, 128, 128, 128, 1], [2, 0]]) {
    assert.throws(() => decodeReplay(new Uint8Array([...bytes.slice(0, -1), ...suffix])))
  }
  bytes.fill(255, 5, 9)
  assert.throws(() => decodeReplay(bytes), /limits/)
})
