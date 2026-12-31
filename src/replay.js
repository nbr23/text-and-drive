import { directions, drivingInput, newRun, startAction, turnSnake, update } from './simulation.js'

export const rulesVersion = 4
const supportedRules = {
  3: { steadyTraffic: true, steepSnake: true },
  [rulesVersion]: {},
}

export function rulesFor(version) {
  if (!Object.hasOwn(supportedRules, version)) throw new Error('Unsupported replay rules version')
  return supportedRules[version]
}

export function recordRun(keys, { seed, debug } = {}) {
  const run = newRun({ seed, debug })
  const recording = debug ? null : { rulesVersion, seed: run.seed, ticks: 0, inputs: [], pseudo: '' }
  let previous = { steer: 0, brake: false, gas: false }

  function press(code) {
    if (run.snake && turnSnake(run, directions[code])) {
      recording.inputs.push({ tick: run.ticks, turn: code })
    }
  }

  function act(action) {
    if (!startAction(run, action)) return false
    recording?.inputs.push({ tick: run.ticks, action })
    return true
  }

  function step(events) {
    const input = drivingInput(keys)
    if (recording && Object.keys(input).some((key) => input[key] !== previous[key])) {
      recording.inputs.push({ tick: run.ticks, ...input })
      previous = input
    }
    const ending = update(run, input, events)
    if (recording && ending) recording.ticks = run.ticks
    return ending
  }

  return { run, recording, press, act, step }
}

export function replayRun(recording) {
  const { seed, ticks, inputs } = recording
  const rules = rulesFor(recording.rulesVersion)
  if (!Number.isSafeInteger(ticks) || ticks < 1) throw new Error('Incomplete replay')
  const run = newRun({ seed, ...rules })
  let input = { steer: 0, brake: false, gas: false }
  let index = 0

  function step(events) {
    while (inputs[index]?.tick === run.ticks) {
      const change = inputs[index++]
      if (change.turn) {
        const direction = directions[change.turn]
        if (!turnSnake(run, direction)) throw new Error('Invalid replay turn')
        events?.press?.(direction)
      } else if (change.action) {
        if (!startAction(run, change.action)) throw new Error('Invalid replay action')
        events?.act?.(change.action)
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
