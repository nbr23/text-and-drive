import { directions, drivingInput, newRun, turn, update } from './simulation.js'

export const rulesVersion = 3

export function recordRun(keys, { seed, debug } = {}) {
  const run = newRun({ seed, debug })
  const recording = debug ? null : { rulesVersion, seed: run.seed, ticks: 0, inputs: [], pseudo: '' }
  let previous = { steer: 0, brake: false }

  function press(code) {
    if (run.snake && turn(run.snake, directions[code])) {
      recording.inputs.push({ tick: run.ticks, turn: code })
    }
  }

  function step(events) {
    const input = drivingInput(keys)
    if (recording && (input.steer !== previous.steer || input.brake !== previous.brake)) {
      recording.inputs.push({ tick: run.ticks, ...input })
      previous = input
    }
    const ending = update(run, input, events)
    if (recording && ending) recording.ticks = run.ticks
    return ending
  }

  return { run, recording, press, step }
}

export function replayRun(recording) {
  const { seed, ticks, inputs } = recording
  if (recording.rulesVersion !== rulesVersion) throw new Error('Unsupported replay rules version')
  if (!Number.isSafeInteger(ticks) || ticks < 1) throw new Error('Incomplete replay')
  const run = newRun({ seed })
  let input = { steer: 0, brake: false }
  let index = 0

  function step(events) {
    while (inputs[index]?.tick === run.ticks) {
      const change = inputs[index++]
      if (change.turn) {
        const direction = directions[change.turn]
        if (!turn(run.snake, direction)) throw new Error('Invalid replay turn')
        events?.press?.(direction)
      } else {
        input = change
      }
    }
    const ending = update(run, input, events)
    if (Boolean(ending) !== (run.ticks === ticks)) throw new Error('Replay ended at the wrong tick')
    return ending
  }

  return { run, recording, step, replaying: true }
}
