import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, directions, tickLength } from './simulation.js'
import { recordRun, replayRun } from './replay.js'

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
  const recording = JSON.parse(JSON.stringify(live.recording))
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
  assert.deepEqual(finish(replayRun(live.recording), 1 / 60).result, result)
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
