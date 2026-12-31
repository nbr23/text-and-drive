import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { advance, directions, tickLength } from './simulation.js'
import { recordRun, replayRun, rulesVersion } from './replay.js'
import {
  decodeReplay, decodeReplayLink, encodeReplay, maxLinkLength, maxPseudoLength, maxReplayBytes, replayLink,
} from './replay-format.js'

const base = 'https://example.com/game/'

async function share(recording) {
  const link = await replayLink(base + '?debug#previous', recording)
  assert.ok(link.startsWith(base + '#replay='))
  assert.match(new URL(link).hash, /^#replay=~?[A-Za-z0-9_-]+$/)
  assert.ok(link.length <= maxLinkLength)
  const decoded = await decodeReplayLink(new URL(link).hash)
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

test('a serialized run reproduces a Snake loss with steering, braking and two turns on one tick', async () => {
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
  const recording = await share(live.recording)
  assert.equal(recording.seed, 3)
  assert.equal(recording.ticks, result.ticks)
  for (const frameLength of [tickLength, 1 / 30]) {
    const playback = finish(replayRun(recording), frameLength)
    assert.deepEqual(playback.result, result)
    assert.deepEqual(playback.turns, [directions.ArrowDown, directions.ArrowLeft])
  }
})

test('steering from tick zero reproduces a fatal crash', async () => {
  const live = recordRun(new Set(['KeyA']), { seed: 0 })
  const { result } = finish(live, tickLength)
  assert.equal(result.ending, 'crash')
  assert.deepEqual(finish(replayRun(await share(live.recording)), 1 / 60).result, result)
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
    { tick: 0, steer: 0, brake: true, gas: false },
    { tick: 2, turn: 'ArrowUp' },
    { tick: 2, turn: 'ArrowLeft' },
    { tick: 2, steer: 0, brake: false, gas: false },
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

test('a replay without controls preserves an unsigned seed and an empty input list', async () => {
  const live = recordRun(new Set(), { seed: 0xffffffff })
  finish(live, tickLength)
  assert.deepEqual((await share(live.recording)).inputs, [])
})

test('short replay links and files include the arcade name in the same header', async () => {
  const live = recordRun(new Set(['KeyD']), { seed: 3 })
  finish(live, tickLength)
  live.recording.pseudo = 'AX7'
  const hash = '#replay=BAAAAAMAAAEiAAEDQVg3Ag'
  assert.deepEqual(await decodeReplayLink(hash), live.recording)
  assert.equal(await replayLink(base, live.recording), base + hash)
  assert.equal(Buffer.from(encodeReplay(live.recording)).toString('base64url'), hash.slice(8))
})

test('replay names round-trip at every supported length without shifting inputs', async () => {
  const live = recordRun(new Set(['KeyD']), { seed: 3 })
  finish(live, tickLength)
  for (let length = 0; length <= maxPseudoLength; length++) {
    live.recording.pseudo = '0'.repeat(length)
    for (const split of [false, true]) {
      const bytes = encodeReplay(live.recording, split)
      assert.deepEqual(decodeReplay(bytes, split), live.recording)
    }
    await share(live.recording)
  }
})

test('replay names reject invalid characters, excess length and truncation', () => {
  const live = recordRun(new Set())
  finish(live, tickLength)
  for (const pseudo of ['abc', 'A'.repeat(maxPseudoLength + 1), 'A B', 'A\0B']) {
    assert.throws(() => encodeReplay({ ...live.recording, pseudo }), /name/)
  }
  const bytes = encodeReplay({ ...live.recording, pseudo: 'A' })
  assert.throws(() => decodeReplay(bytes.slice(0, -1)), /name/)
  for (const byte of [0, 255]) {
    bytes[bytes.length - 1] = byte
    assert.throws(() => decodeReplay(bytes), /name/)
  }
  const oversized = encodeReplay(live.recording)
  oversized[11] = maxPseudoLength + 1
  assert.throws(() => decodeReplay(new Uint8Array([...oversized, ...Array(maxPseudoLength + 1).fill(65)])), /name/)
})

test('compression fits a file-only replay into a link and preserves every change', async () => {
  const keys = new Set()
  const live = recordRun(keys, { seed: 309 })
  const turns = { 434: 'ArrowDown', 600: 'ArrowLeft', 1133: 'ArrowDown', 1291: 'ArrowRight' }
  for (let tick = 0; tick < 3000; tick++) {
    if (turns[tick]) live.press(turns[tick])
    keys.clear()
    keys.add(tick % 2 ? 'KeyA' : 'KeyD')
    if (live.step()) break
  }
  live.recording.pseudo = 'Z99'
  const file = encodeReplay(live.recording)
  assert.ok(Buffer.from(file).toString('base64url').length > maxLinkLength)
  const link = await replayLink(base, live.recording)
  assert.ok(link.startsWith(base + '#replay=~'))
  assert.ok(link.length <= maxLinkLength)
  assert.deepEqual(await decodeReplayLink(new URL(link).hash), live.recording)
  const longBase = base + 'a'.repeat(maxLinkLength - link.length)
  assert.equal((await replayLink(longBase, live.recording)).length, maxLinkLength)
  assert.equal(await replayLink(longBase + 'a', live.recording), null)
  assert.deepEqual(decodeReplay(file), live.recording)
})

test('compressed links reject broken streams, excessive expansion and invalid runs', async () => {
  const pack = (bytes) => '#replay=~' + deflateRawSync(bytes).toString('base64url')
  const oversized = pack(new Uint8Array(maxReplayBytes + 1))
  assert.ok(oversized.length < maxLinkLength)
  await assert.rejects(decodeReplayLink(oversized), /limits/)
  const live = recordRun(new Set(['KeyD']), { seed: 3 })
  finish(live, tickLength)
  const split = encodeReplay(live.recording, true)
  assert.deepEqual(await decodeReplayLink(pack(split)), live.recording)
  await assert.rejects(decodeReplayLink(pack(split).slice(0, -4)))
  await assert.rejects(decodeReplayLink(pack(split.slice(0, -1))), /input/)
  split[split.length - 2] = 255
  await assert.rejects(decodeReplayLink(pack(split)), /input/)
})

test('invalid Base64URL, noncanonical encodings and oversized links or files are rejected', async () => {
  for (const hash of ['#replay=', '#replay=+/', '#replay=AB', '#replay=a', '#replay=' + 'a'.repeat(maxLinkLength)]) {
    await assert.rejects(decodeReplayLink(hash))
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

test('replays reproduce wiping and honking, and reject actions while a hand is busy', async () => {
  const keys = new Set()
  const live = recordRun(keys, { seed: 3 })
  const accepted = []
  const { result } = finish(live, tickLength, (tick) => {
    if (tick === 30) keys.add('KeyD')
    if (tick === 40) accepted.push(live.act('wipe'), live.act('honk'))
    if (tick === 90) keys.clear()
    if (tick === 200) accepted.push(live.act('honk'))
    if (tick === 210) live.press('ArrowUp')
    if (tick === 280) live.press('ArrowUp')
  })
  assert.deepEqual(accepted, [true, false, true])
  assert.deepEqual(live.recording.inputs, [
    { tick: 30, steer: 1, brake: false, gas: false },
    { tick: 40, action: 'wipe' },
    { tick: 90, steer: 0, brake: false, gas: false },
    { tick: 200, action: 'honk' },
    { tick: 280, turn: 'ArrowUp' },
  ])
  const playback = replayRun(await share(live.recording))
  assert.deepEqual(finish(playback, 1 / 60).result, result)
  assert.deepEqual(playback.run, { ...live.run, lag: playback.run.lag, random: playback.run.random })
  const inputs = live.recording.inputs.toSpliced(2, 0, { tick: 50, action: 'honk' })
  assert.throws(() => finish(replayRun({ ...live.recording, inputs }), tickLength), /action/)
})

test('a replay shared before wipers and horn existed plays back to the same result', async () => {
  const recording = await decodeReplayLink('#replay=AwAAEJIAAAOHAAkDT0xEggXhA4YKhwrkCIEKiAWACuED')
  assert.equal(recording.pseudo, 'OLD')
  const { result } = finish(replayRun(recording), tickLength)
  assert.deepEqual(result, { ending: 'snake', ticks: 903, score: 0, distance: 74.10983632540068, kills: 2 })
})

test('a version 3 replay that crashes in late traffic keeps the traffic and Snake speed it was recorded with', async () => {
  const recording = await decodeReplayLink('#replay=~Y2ZgYNBnYFCXZghhCjPm4GRj52BiBEEGRhCbgREEmRg5YYJs7DAhhDqYCBtMBFkN5w2Wk0xbWLtZlrC6GQkyMjMKM91hmsz6mbmF9QojWECIaTtjJwuUKXCb-S1EWJBxPtNkJmOIcEIpRIypg3kpTNcRRn6o4H3mQv1ZTAA')
  assert.equal(recording.rulesVersion, 3)
  assert.deepEqual(decodeReplay(encodeReplay(recording)), recording)
  const { run, step } = replayRun(recording)
  let ending
  while (!ending) ending = step()
  assert.equal(ending, 'crash')
  assert.deepEqual([run.ticks, run.snake.score, run.kills], [10011, 1, 9])
  assert.ok(Math.abs(run.z - 2478.5702981253094) < 1e-6)
  const current = replayRun({ ...recording, rulesVersion })
  assert.throws(() => { while (!current.step()); }, /wrong tick/)
})

test('a replay reproduces flooring it, including while steering, honking and braking', async () => {
  const keys = new Set()
  const live = recordRun(keys, { seed: 3 })
  const { result } = finish(live, 1 / 60, (tick) => {
    if (tick === 20) keys.add('KeyW')
    if (tick === 60) keys.add('KeyA')
    if (tick === 70) keys.delete('KeyA')
    if (tick === 90) live.act('honk')
    if (tick === 200) keys.add('KeyS')
    if (tick === 240) keys.delete('KeyS')
    if (tick === 400) keys.delete('KeyW')
  })
  const pedals = live.recording.inputs.filter(({ action }) => !action).map(({ tick, brake, gas }) => ({ tick, brake, gas }))
  assert.deepEqual(pedals, [
    { tick: 20, brake: false, gas: true },
    { tick: 60, brake: false, gas: true },
    { tick: 70, brake: false, gas: true },
    { tick: 200, brake: true, gas: false },
    { tick: 240, brake: false, gas: true },
    { tick: 400, brake: false, gas: false },
  ])
  assert.deepEqual(finish(replayRun(await share(live.recording)), tickLength).result, result)
})
