import test from 'node:test'
import assert from 'node:assert/strict'
import {
  newSnake, newRun, advance, drivingInput, update, turn, stepSnake, directions, lanes, blockLength, crosswalk,
  guardrailX, roadsideRumble, forwardRange, mirrorRange, randomSource, rankScores, tickLength, vehicleSizes,
  flooredTopSpeed, handActions, startAction, turnSnake, playerHalfLength, snakeInterval,
} from './simulation.js'

function emptyRoad(random) {
  const run = newRun({ debug: true, random })
  run.traffic = []
  run.pedestrians = []
  run.nextCrossing = Infinity
  return run
}

function drive(run, seconds, held = [], onStep = () => {}, onTick = () => {}) {
  const keys = new Set(held)
  const events = {
    hit() {},
    tick(ate) {
      if (ate) run.snake.food = [0, 0]
      onTick(run.snake)
    },
  }
  for (let i = 0; i < seconds * 120; i++) {
    onStep(i, keys)
    const result = update(run, drivingInput(keys), events)
    if (result) return result
  }
}

function play(run, seconds, onStep) {
  return drive(run, seconds, [], onStep, (snake) => {
    const [x, y] = snake.body[0]
    if (x === 14 && y === 6 && snake.direction[0] === 1) {
      snake.food = [14, 12]
      turn(snake, directions.ArrowDown)
    } else if (x === 14 && y === 12) {
      turn(snake, directions.ArrowLeft)
    } else if (x === 4 && y === 12) {
      turn(snake, directions.ArrowUp)
    } else if (x === 4 && y === 4) {
      turn(snake, directions.ArrowRight)
    } else if (x === 14 && y === 4) {
      turn(snake, directions.ArrowDown)
    }
  })
}

test('every visible crosswalk has a pair of walkers before the first frame', () => {
  const run = newRun()
  for (let z = crosswalk; z < forwardRange; z += blockLength) {
    const walkers = run.pedestrians.filter((p) => Math.abs(p.z - z) < 1)
    assert.equal(walkers.length, 2)
    assert.ok(walkers[0].velocity * walkers[1].velocity < 0)
  }
})

test('later pairs spawn beyond the camera on schedule, even with the brake held', () => {
  for (const roll of [0.2, 0.9]) {
    for (const held of [[], ['Space']]) {
      const run = newRun({ random: () => roll })
      const initial = run.pedestrians.length
      drive(run, 2.5 + roll * 1.5 - 0.05, held)
      assert.equal(run.pedestrians.length, initial)
      drive(run, 0.1, held)
      assert.equal(run.pedestrians.length, initial + 2)
      assert.ok(run.pedestrians.slice(initial).every((p) => p.z - run.z > forwardRange))
    }
  }
})

test('pedestrians walking in either direction can start in any lane', () => {
  const random = randomSource(27)
  const walkers = Array.from({ length: 16 }, () => newRun({ random }).pedestrians).flat()
  for (const x of lanes) {
    for (const direction of [-1, 1]) {
      assert.ok(walkers.some((p) => Math.abs(p.x - x) < 1 && p.velocity * direction > 0))
    }
  }
})

test('one pedestrian can wait at the curb while the other is already crossing', () => {
  const run = newRun({ random: randomSource(14) })
  const [waiting, walking] = run.pedestrians
  const curb = waiting.x
  const start = walking.x
  assert.ok(curb > 7.7 && waiting.velocity < 0)
  drive(run, 1, ['Space'])
  assert.equal(waiting.x, curb)
  assert.ok(walking.x > start)
  drive(run, 1.5, ['Space'])
  assert.ok(waiting.x < 7.7)
})

test('traffic can clear the crosswalk during a curb wait', () => {
  const run = emptyRoad()
  const car = { x: lanes[3], z: 50, velocity: 10 }
  run.traffic.push(car)
  run.pedestrians.push({ x: 8.2, z: 60, velocity: -1.5, wait: 2, hit: 0 })
  drive(run, 1.5, ['Space'])
  assert.ok(Math.abs(car.z - 65) < 0.01)
})

test('pedestrians spawn clear of a truck straddling the camera limit', () => {
  const run = emptyRoad(() => 0.62)
  const z = crosswalk + 4 * blockLength
  run.z = z - forwardRange - 1
  const truck = { model: 'semi', x: lanes[2], z: z - 2, velocity: 8 }
  run.traffic.push(truck)
  run.nextCrossing = 0
  drive(run, 1 / 120, ['Space'])
  assert.equal(run.pedestrians.length, 2)
  assert.ok(run.pedestrians.every((p) => Math.abs(p.z - z) < 1 && Math.abs(p.x - truck.x) > vehicleSizes.semi.width / 2))
})

test('cars are already on the road before the first frame, clear of the player and the crosswalks', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const run = newRun({ seed })
    assert.deepEqual(run.traffic.map((car) => car.x), [lanes[3], lanes[0], lanes[1]])
    assert.ok(run.traffic.filter((car) => car.z < 50).length >= 2)
    for (const { z, model } of run.traffic) {
      const reach = vehicleSizes[model].length / 2
      assert.ok(z - reach > playerHalfLength)
      assert.ok(run.pedestrians.every((person) => Math.abs(person.z - z) > reach + 1))
    }
  }
})

test('Snake can still end a run in the opening seconds', () => {
  const run = newRun({ random: () => 0.9 })
  assert.equal(drive(run, 6), 'snake')
  assert.equal(run.snake.score, 1)
})

test('debug runs keep driving without Snake ticks or losses', () => {
  const run = newRun({ debug: true })
  assert.equal(run.snake, null)
  assert.equal(drive(run, 12, [], undefined, assert.fail), undefined)
  assert.equal(drive(run, 24), 'crash')
})

test('pedestrians already mid-crossing count once per hit in the right lane', () => {
  const run = newRun({ random: randomSource(5) })
  run.traffic = []
  run.x = lanes[3]
  assert.equal(play(run, 2.5), undefined)
  assert.equal(run.kills, 1)
  assert.equal(play(run, 5), undefined)
  assert.equal(run.kills, 2)
  assert.equal(run.snake.score, 2)
})

test('the first slower car leaves room to pass on the right', () => {
  const run = newRun({ random: () => 0.5 })
  assert.equal(play(run, 11.5), undefined)
  const ahead = run.traffic.filter((car) => car.z >= run.z && car.velocity > 0)
  assert.equal(ahead.length, 1)
  assert.equal(ahead[0].x, run.x)
  assert.equal(play(run, 6, (_, keys) => {
    if (run.x < 4.65) keys.add('KeyD')
    else keys.delete('KeyD')
  }), undefined)
  assert.ok(ahead[0].z < run.z)
  const next = run.traffic.filter((car) => car.z >= run.z && car.velocity > 0)
  assert.deepEqual(next.map((car) => car.x), [lanes[3]])
})

test('slow opening traffic keeps either right lane from staying clear, but swapping lanes gets past it', () => {
  for (const lane of [2, 3]) {
    let longest = 0
    for (let seed = 1; seed <= 40; seed++) {
      const run = newRun({ seed, debug: true })
      run.x = lanes[lane]
      assert.equal(drive(run, 40), 'crash')
      longest = Math.max(longest, run.time)
    }
    assert.ok(longest < 34)
  }
  for (let seed = 1; seed <= 40; seed++) {
    const run = newRun({ seed, debug: true })
    const driver = { lane: 0 }
    while (run.time < 59.9) {
      assert.equal(update(run, weave(run, driver)), undefined)
      assert.ok(run.traffic.every((car) => car.velocity <= 8 * 1.2))
    }
  }
})

test('the outer right lane speeds up after the first minute', () => {
  for (const [time, velocity] of [[59, 8], [60, 11]]) {
    const run = emptyRoad(() => 0.5)
    run.time = time
    run.trafficPlan = run.trafficPlan.filter((lane) => lane.x === lanes[3])
    drive(run, tickLength)
    assert.deepEqual(run.traffic.map((car) => car.velocity), [velocity])
  }
})

test('traffic capacity increases across all lanes at each time threshold', () => {
  for (const [start, limit] of [[4, 4], [30, 5], [60, 8], [90, 24]]) {
    const run = emptyRoad(() => 0)
    run.time = start - 0.05
    run.trafficPlan = [run.trafficPlan[0]]
    run.trafficPlan[0].next = 0
    for (let i = 0; i < limit - 1; i++) {
      const x = lanes[i % lanes.length]
      run.traffic.push({ x, z: 30 + 30 * Math.floor(i / lanes.length), velocity: x < 0 ? -9 : 8 })
    }
    drive(run, 0.04, ['Space'])
    assert.equal(run.traffic.length, limit - 1)
    drive(run, 0.02, ['Space'])
    assert.equal(run.traffic.length, limit)
    run.time += 7
    drive(run, 0.1, ['Space'])
    assert.equal(run.traffic.length, limit)
  }
})

test('pending lanes take turns instead of spawning together as capacity opens', () => {
  const run = emptyRoad(() => 0)
  run.time = 40
  drive(run, 1.4, ['Space'])
  assert.deepEqual(run.traffic.map((car) => car.x), [lanes[0]])
  drive(run, 0.2, ['Space'])
  assert.deepEqual(run.traffic.map((car) => car.x), [lanes[0], lanes[2]])
})

test('one right lane stays clear until the first minute ends or the player finishes passing', () => {
  for (const pass of [true, false]) {
    const run = emptyRoad(() => 0)
    run.time = 59
    run.trafficPlan = run.trafficPlan.filter((lane) => lane.x === lanes[3])
    const car = { x: lanes[2], z: -1, velocity: 8, model: 'semi' }
    run.traffic.push(car)
    run.x = lanes[3]
    drive(run, 0.8, ['Space'])
    assert.equal(run.traffic.length, 1)
    if (pass) car.z = -10
    drive(run, pass ? 0.1 : 0.3, ['Space'])
    assert.equal(run.traffic.length, 2)
    assert.equal(run.traffic[1].x, lanes[3])
  }
})

test('new cars leave a gap beside the other right lane throughout a run, but ignore oncoming cars', () => {
  for (const [time, x, velocity, spawnZ] of [
    [90, lanes[2], 8, 210], [400, lanes[2], 8, 210], [90, lanes[1], -12, 130],
  ]) {
    const run = emptyRoad(() => 0)
    run.time = time
    run.trafficPlan = run.trafficPlan.filter((lane) => lane.x === lanes[3])
    run.traffic.push({ x, z: 140, velocity, model: 'sedan' })
    drive(run, tickLength, ['Space'])
    assert.equal(run.traffic.length, 2)
    assert.ok(Math.abs(run.traffic[1].z - spawnZ) < 0.5)
  }
})

test('cars in the same lane cruise at different speeds', () => {
  const run = emptyRoad(randomSource(1))
  run.time = 90
  run.trafficPlan = [run.trafficPlan[0]]
  const cars = new Set()
  assert.equal(drive(run, 20, [], () => run.traffic.forEach((car) => cars.add(car))), undefined)
  const speeds = [...cars].map((car) => -car.velocity)
  assert.ok(speeds.length >= 3)
  assert.equal(new Set(speeds).size, speeds.length)
  assert.ok(speeds.every((speed) => speed >= 9 * 0.8 && speed <= 9 * 1.2))
})

test('a car can brake to a stop for no reason, pull away and later speed up', () => {
  const run = emptyRoad(() => 0)
  const rolls = [0, 0, 0, 0.99]
  run.random.traffic = () => rolls.shift() ?? 0
  run.trafficPlan = []
  const car = { model: 'sedan', x: lanes[0], z: 200, velocity: -9, pace: 1, nextPaceChange: 1 }
  run.traffic.push(car)
  drive(run, 0.9)
  assert.equal(car.speed, 9)
  drive(run, 0.5)
  assert.ok(car.speed > 5 && car.speed < 9)
  assert.equal(car.braking, true)
  drive(run, 1.5)
  assert.equal(car.speed, 0)
  assert.equal(car.braking, true)
  drive(run, 1.5)
  assert.ok(car.speed > 0)
  assert.equal(car.braking, false)
  assert.equal(drive(run, 6), undefined)
  assert.ok(car.speed > 9 * 1.3)
})

test('a car never slows on a whim beside another car heading the same way', () => {
  for (const [x, velocity, slows] of [[lanes[3], 11, false], [lanes[1], -12, true]]) {
    const run = emptyRoad(() => 0)
    run.trafficPlan = []
    const car = { model: 'sedan', x: lanes[2], z: 100, velocity: 8, pace: 1, nextPaceChange: 0 }
    run.traffic.push(car, { model: 'sedan', x, z: 120, velocity })
    drive(run, 1, ['Space'])
    assert.equal(car.speed < 8, slows)
  }
})

function carAhead(run, x) {
  let ahead = { gap: Infinity, speed: Infinity }
  for (const car of run.traffic) {
    const reach = vehicleSizes[car.model].length / 2 + playerHalfLength
    const gap = car.z - run.z - reach
    if (car.x === x && gap > -2 * reach && gap < ahead.gap) ahead = { gap, speed: car.speed }
  }
  return ahead
}

function weave(run, driver) {
  const lanesAhead = [carAhead(run, lanes[2]), carAhead(run, lanes[3])]
  const closing = lanesAhead.map(({ speed }) => Math.max(0, run.speed - speed))
  const current = lanesAhead[driver.lane]
  const other = 1 - driver.lane
  const settled = Math.abs(run.x - lanes[2 + driver.lane]) < 0.4
  const otherIsClear = lanesAhead[other].gap > Math.max(current.gap + 4, closing[other] * 0.6 + 3)
  if (settled && current.gap < 60 && current.gap > closing[driver.lane] * 0.45 && otherIsClear) driver.lane = other

  const offset = lanes[2 + driver.lane] - run.x
  const coasting = Math.abs(offset) < 0.9 && run.steer * offset > 0.25 * Math.abs(offset)
  const steer = Math.abs(offset) < 0.1 || coasting ? 0 : Math.sign(offset)
  const brake = lanesAhead.some(({ gap }, lane) => {
    const inTheWay = lane === driver.lane || Math.abs(offset) >= 1.8
    return inTheWay && gap > -1 && gap < closing[lane] ** 2 / 22 + closing[lane] * 0.1 + 4 && closing[lane] > 0
  })
  return { steer, brake, gas: false }
}

test('traffic keeps building through a long run without walling off both right lanes for long', () => {
  const windows = Array.from({ length: 8 }, () => ({ ticks: 0, stuck: 0, distance: 0, carsAhead: 0 }))
  for (let seed = 1; seed <= 40; seed++) {
    const run = newRun({ seed, debug: true })
    const driver = { lane: 0 }
    while (run.time < 239.9) {
      const window = windows[Math.floor(run.time / 30)]
      const start = run.z
      if (update(run, weave(run, driver))) break
      window.ticks++
      window.distance += run.z - start
      if (carAhead(run, lanes[2]).gap < 60 && carAhead(run, lanes[3]).gap < 60) window.stuck++
      window.carsAhead += run.traffic.filter((car) => car.z > run.z && car.z < run.z + 200).length
    }
  }
  for (const { ticks, stuck, distance } of windows.slice(3)) {
    assert.ok(ticks > 0.9 * 40 * 30 / tickLength)
    assert.ok(stuck / ticks < 0.35)
    assert.ok(distance / ticks / tickLength > 27)
  }
  const density = windows.map(({ ticks, carsAhead }) => carsAhead / ticks)
  for (let i = 1; i < density.length; i++) assert.ok(density[i] > density[i - 1])
  assert.ok(density[0] > 2)
  assert.ok(density.at(-1) > 3 * density[0])
})

test('traffic in both directions queues for a crossing pedestrian and resumes once clear', () => {
  for (const [model, x, direction] of [['sedan', lanes[2], 1], ['semi', lanes[1], -1]]) {
    const run = emptyRoad()
    const person = { x: x - direction * 3.5, z: 60, velocity: direction * 1.25, hit: 0 }
    const lead = { model, x, z: person.z - direction * 15, velocity: direction * 10 }
    const next = { ...lead, model: 'sedan', z: lead.z - direction * 16 }
    run.pedestrians.push(person)
    run.traffic.push(lead, next)
    drive(run, 3.5, ['Space'])
    const halfLength = vehicleSizes[model].length / 2
    assert.ok(direction * (person.z - lead.z) > halfLength)
    assert.ok(direction * (lead.z - next.z) > halfLength + vehicleSizes.sedan.length / 2)
    const stopped = [lead.z, next.z]
    drive(run, 0.3, ['Space'])
    assert.deepEqual([lead.z, next.z], stopped)
    drive(run, 2, ['Space'])
    assert.ok(direction * (lead.z - stopped[0]) > 0)
    assert.ok(direction * (next.z - stopped[1]) > 0)
    assert.equal(run.kills, 0)
  }
})

test('traffic brakes while slowing and stopped, but not while cruising or pulling away', () => {
  for (const [x, direction] of [[lanes[2], 1], [lanes[1], -1]]) {
    const run = emptyRoad()
    const person = { x: x - direction * 3.5, z: 60, velocity: direction * 1.25, hit: 0 }
    const car = { model: 'sedan', x, z: person.z - direction * 15, velocity: direction * 10 }
    run.pedestrians.push(person)
    run.traffic.push(car)
    drive(run, 0.1, ['Space'])
    assert.equal(car.speed, 10)
    assert.equal(car.braking, false)
    while (car.speed === 10) drive(run, tickLength, ['Space'])
    assert.equal(car.braking, true)
    while (car.speed > 0.1) {
      drive(run, tickLength, ['Space'])
      assert.equal(car.braking, true)
    }
    drive(run, 0.2, ['Space'])
    assert.equal(car.braking, true)
    while (car.speed < 1) drive(run, tickLength, ['Space'])
    assert.equal(car.braking, false)
  }
})

test('a pedestrian waits for the rear of a truck already in the crossing', () => {
  const run = emptyRoad()
  const truck = { model: 'semi', x: lanes[3], z: 60, velocity: 8 }
  const person = { x: 7.3, z: truck.z, velocity: -1.5, hit: 0 }
  run.traffic.push(truck)
  run.pedestrians.push(person)
  drive(run, 0.8, ['Space'])
  assert.ok(person.x > truck.x + vehicleSizes.semi.width / 2)
  drive(run, 1, ['Space'])
  assert.ok(person.x < truck.x + vehicleSizes.semi.width / 2)
})

test('traffic ignores fallen pedestrians and walkers in other lanes', () => {
  const run = emptyRoad()
  const car = { model: 'sedan', x: lanes[2], z: 45, velocity: 10 }
  run.traffic.push(car)
  run.pedestrians.push(
    { x: car.x, z: 55, velocity: 1.5, hit: 1, impactSpeed: 10 },
    { x: lanes[0], z: 55, velocity: 1.5, hit: 0 },
  )
  drive(run, 2, ['Space'])
  assert.ok(Math.abs(car.z - 65) < 0.01)
})

test('new traffic spawns clear of occupied crossings without skipping a wave', () => {
  const run = emptyRoad(() => 0)
  run.time = 10
  const lane = run.trafficPlan[0]
  lane.next = 0
  run.vehiclePool.push('semi')
  run.pedestrians.push({ x: lane.x, z: 130, velocity: 1.5, hit: 0 })
  drive(run, 0.1, ['Space'])
  assert.equal(run.traffic.length, 1)
  assert.ok(run.traffic[0].z > 130 + vehicleSizes.semi.length / 2)
})

test('the rear follower waits for a walker before closing the gap again', () => {
  const run = emptyRoad()
  run.rearGap = 60
  run.pedestrians.push({ x: run.x - 1, z: -30, velocity: 1.5, hit: 0 })
  assert.equal(drive(run, 1.2, ['Space']), undefined)
  assert.ok(run.rearGap > 28)
  assert.equal(drive(run, 1.5, ['Space']), 'crash')
})

test('braking stops the car while Snake keeps moving', () => {
  const run = newRun()
  drive(run, 1)
  assert.ok(run.speed > 0)
  drive(run, 1, ['KeyS'])
  assert.equal(run.speed, 0)
  assert.ok(Math.abs(run.brakeDive) < 0.01)
  const distance = run.z
  assert.equal(drive(run, 4, ['Space']), 'snake')
  assert.equal(run.z, distance)
  assert.equal(run.kills, 0)
})

test('the car dips progressively under braking and settles after release', () => {
  const run = newRun()
  run.speed = 18
  drive(run, 1 / 60, ['Space'])
  assert.ok(run.brakeDive > 0 && run.brakeDive < 0.1)
  drive(run, 0.3, ['Space'])
  assert.ok(run.brakeDive > 0.9 && run.brakeDive < 1.1)
  drive(run, 0.1)
  assert.ok(run.brakeDive > 0 && run.brakeDive < 0.6)
  drive(run, 0.5)
  assert.ok(Math.abs(run.brakeDive) < 0.01)
})

test('upshifts drop revs under acceleration and braking returns the engine to idle', () => {
  const run = newRun()
  drive(run, 2)
  const { speed, rpm } = run
  drive(run, 0.5)
  assert.ok(run.speed > speed)
  assert.ok(run.rpm < rpm)
  assert.equal(run.engineLoad, 1)
  drive(run, 1.5, ['KeyS'])
  assert.equal(run.gear, 0)
  assert.equal(run.engineLoad, 0)
  assert.equal(Math.round(run.rpm), 900)
})

test('braking cannot delay randomized traffic waves', () => {
  for (const roll of [0, 0.9]) {
    const run = newRun({ debug: true, random: () => roll })
    run.traffic = []
    drive(run, 2, ['Space'])
    drive(run, 2 + roll * 2 - 0.05)
    assert.equal(run.traffic.length, 0)
    drive(run, 0.1)
    assert.equal(run.traffic.length, 1)
    assert.ok(run.z < 40)
    assert.equal(run.traffic[0].x, lanes[0])
    drive(run, 1.9)
    assert.equal(run.traffic.length, 1)
    drive(run, 0.1)
    assert.deepEqual(run.traffic.map((car) => car.x), [lanes[0], lanes[1]])
  }
})

test('oncoming cars keep spawning at full frequency while the player is stopped', () => {
  const run = emptyRoad(() => 0)
  run.trafficPlan = [run.trafficPlan[0]]
  run.time = 90
  assert.equal(drive(run, 0.1, ['Space']), undefined)
  assert.equal(run.speed, 0)
  assert.equal(run.traffic.length, 1)
  const stoppedAt = run.z
  drive(run, 1.7, ['Space'])
  assert.equal(run.traffic.length, 1)
  assert.equal(drive(run, 0.2, ['Space']), undefined)
  assert.equal(run.z, stoppedAt)
  assert.equal(run.traffic.length, 2)
  const [first, second] = run.traffic
  assert.equal(first.x, second.x)
  assert.ok(second.z - first.z >= 45)
})

test('each lane spawns cars faster until four minutes in, then holds the pace', () => {
  for (const [x, delays] of [[lanes[0], [4 / 1.75, 1.6, 1, 1]], [lanes[2], [7 / 1.15, 7 / 1.3, 7 / 1.6, 7 / 1.6]]]) {
    for (const [i, time] of [60, 120, 240, 600].entries()) {
      const run = emptyRoad(() => 0)
      run.time = time
      run.trafficPlan = run.trafficPlan.filter((lane) => lane.x === x)
      drive(run, tickLength, ['Space'])
      assert.equal(run.traffic.length, 1)
      assert.ok(Math.abs(run.trafficPlan[0].next - time - delays[i]) < 0.02)
    }
  }
})

test('a full lane admits a pending car as soon as a gap opens', () => {
  const run = emptyRoad(() => 0)
  run.time = 90
  const lane = run.trafficPlan.find((lane) => lane.x === run.x)
  run.trafficPlan = [lane]
  for (const z of [220, 130, 175]) {
    run.traffic.push({ x: lane.x, z, velocity: lane.velocity, model: 'sedan' })
  }
  drive(run, 5.5, ['Space'])
  assert.equal(run.traffic.length, 3)
  assert.equal(drive(run, 0.2, ['Space']), undefined)
  assert.equal(run.traffic.length, 3)
  assert.ok(run.traffic.at(-1).z < 131)
})

test('the follower appears late and holds its lane until the final second', () => {
  const run = emptyRoad(() => 0)
  const startX = run.x
  drive(run, 6, [], () => assert.ok(run.rearGap > mirrorRange))
  drive(run, 0.4, ['KeyD'])
  drive(run, 4.5, ['Space'])
  assert.ok(run.x > startX + 3)
  assert.equal(run.honked, true)
  assert.ok(run.rearGap > mirrorRange)

  drive(run, 1.9, ['Space'])
  assert.ok(run.rearGap < mirrorRange)
  assert.equal(run.followerX, startX)
  drive(run, 0.5, ['Space'])
  assert.ok(run.followerX > startX && run.followerX < run.x)
  assert.equal(drive(run, 0.6, ['Space']), 'crash')
  assert.ok(Math.abs(run.followerX - run.x) < 0.1)
})

test('the follower waits longer to swerve while the player is still rolling', () => {
  const run = newRun({ debug: true })
  run.speed = 8
  run.rearGap = 40
  run.x = lanes[1]
  const startX = run.followerX
  drive(run, 0.25)
  assert.equal(run.followerX, startX)
  drive(run, 0.5, ['Space'])
  assert.ok(run.followerX < startX)
  assert.equal(drive(run, 0.5, ['Space']), 'crash')
})

test('a late lane change delays rear impact until the cars overlap', () => {
  const run = newRun({ debug: true })
  run.rearGap = 3
  run.honked = true
  run.x = lanes[3]
  assert.equal(drive(run, 0.2, ['Space']), undefined)
  assert.ok(run.rearGap > 0)
  assert.equal(drive(run, 1, ['Space']), 'crash')
  assert.ok(Math.abs(run.followerX - run.x) < 1.8)
})

test('parking causes a fatal rear impact even with Snake alive', () => {
  const run = newRun({ random: () => 0.5 })
  assert.equal(play(run, 8, (_, keys) => keys.add('Space')), 'crash')
  assert.equal(run.health, 0)
  assert.equal(run.z, 0)
  assert.ok(run.rearGap <= 0)
  assert.ok(Math.abs(run.time - 7) < 0.01)
})

test('accelerating after the horn opens the gap again but briefly releasing the brake cannot reset it', () => {
  const run = newRun({ debug: true, random: () => 0 })
  const input = { steer: 0, brake: true }
  let horns = 0
  for (let i = 0; i < 360; i++) update(run, input, { horn: () => horns++ })
  assert.equal(horns, 1)
  assert.equal(run.honked, true)
  assert.equal(drive(run, 9), undefined)
  assert.equal(run.honked, false)
  assert.equal(run.rearGap, run.followingDistance)
  assert.equal(drive(run, 12, ['Space'], (i, held) => {
    if (i % 120 === 0) held.delete('Space')
    if (i % 120 === 12) held.add('Space')
  }), 'crash')
  assert.ok(run.rearGap <= 0)
})

test('steering off either side from the start crashes into a tree or lamp post at full health', () => {
  for (const [key, x, z] of [['KeyA', -8.35, 21], ['KeyD', 8.35, 15]]) {
    const run = newRun()
    run.traffic = []
    assert.equal(drive(run, 4, [key], () => assert.equal(run.health, 100)), 'crash')
    assert.ok(Math.abs(run.x - x) < 0.72)
    assert.ok(run.z < z && run.z > z - 3)
    assert.equal(run.health, 0)
  }
})

test('keeping Snake alive still requires avoiding slower traffic', () => {
  const run = newRun()
  assert.equal(play(run, 41), 'crash')
  assert.ok(run.time > 12 && run.time < 25)
})

function movingCar() {
  const run = newRun()
  run.traffic = []
  run.vehiclePool = []
  run.z = 350
  run.speed = 20
  return run
}

test('traffic draws a varied fleet and keeps each model until it leaves view', () => {
  const run = movingCar()
  run.time = 12
  drive(run, 0.1)
  const models = run.traffic.map((car) => car.model)
  const fleet = [...models, ...run.vehiclePool]
  for (const model of ['pickup', 'crewCab', 'boxTruck', 'semi', 'cityBus', 'schoolBus']) {
    assert.equal(fleet.filter((name) => name === model).length, 1)
  }
  assert.ok(fleet.filter((name) => name === 'convertible').length <= 1)
  drive(run, 0.5)
  assert.deepEqual(run.traffic.map((car) => car.model), models)
  run.traffic[0].z = run.z - mirrorRange - 8
  drive(run, 0.1)
  assert.equal(run.traffic.length, 0)
  assert.equal(run.vehiclePool.length, 11)
})

test('oncoming trucks stay in the mirror until the whole vehicle passes out of range', () => {
  const run = movingCar()
  const truck = { model: 'semi', x: lanes[0], z: run.z - mirrorRange + 2, velocity: -9 }
  run.traffic.push(truck)
  drive(run, 0.2)
  assert.ok(run.z - truck.z > mirrorRange)
  assert.deepEqual(run.traffic, [truck])
  drive(run, 0.2)
  assert.equal(run.traffic.length, 0)
})

test('traffic and pedestrians in the mirror leave room for new arrivals ahead', () => {
  const run = emptyRoad(() => 0.5)
  run.time = 90
  run.trafficPlan = [run.trafficPlan[0]]
  run.nextCrossing = run.time
  for (const x of lanes) {
    for (const z of [-100, -50, 50]) run.traffic.push({ x, z, model: 'sedan', velocity: x < 0 ? -9 : 8 })
  }
  for (const z of [-100, -20, 60, 140, 220]) {
    for (const x of [-5, 5]) run.pedestrians.push({ x, z, velocity: 1.5, hit: 0 })
  }
  drive(run, 0.1)
  assert.equal(run.traffic.length, 13)
  assert.equal(run.pedestrians.length, 12)
})

test('overtaken cars keep driving in the mirror and stop short when the player brakes', () => {
  const run = emptyRoad()
  run.trafficPlan = []
  run.speed = 20
  const car = { model: 'sedan', x: run.x, z: -6, velocity: 11 }
  run.traffic.push(car)
  drive(run, 2)
  assert.ok(run.z - car.z > 22)
  assert.ok(Math.abs(car.z - 16) < 0.01)
  assert.equal(drive(run, 5, ['Space']), undefined)
  assert.deepEqual(run.traffic, [car])
  assert.ok(run.z - car.z > 4 && run.z - car.z < 10)
})

test('pedestrians keep crossing in the mirror and hit pedestrians land and stay put', () => {
  const run = emptyRoad()
  run.speed = 20
  const walker = { x: -6, z: 0, velocity: 1.5, hit: 0 }
  const struck = { x: run.x, z: 1, velocity: -1.5, hit: 0 }
  run.pedestrians.push(walker, struck)
  drive(run, 2)
  const landing = struck.z
  assert.ok(landing > 1)
  drive(run, 4)
  assert.deepEqual(run.pedestrians, [walker, struck])
  assert.ok(Math.abs(walker.x - 3) < 0.01)
  assert.equal(struck.z, landing)
  assert.equal(run.kills, 1)
  drive(run, 1)
  assert.deepEqual(run.pedestrians, [struck])
  drive(run, 1)
  assert.equal(run.pedestrians.length, 0)
})

test('truck length and bus width affect rear impacts and sideswipes', () => {
  for (const model of ['sedan', 'semi']) {
    const run = movingCar()
    run.traffic.push({ model, x: run.x, z: run.z + 8, velocity: 20 })
    assert.equal(drive(run, 0.1), model === 'semi' ? 'crash' : undefined)
  }
  for (const model of ['sedan', 'cityBus']) {
    const run = movingCar()
    run.traffic.push({ model, x: run.x + 2, z: run.z, velocity: 20 })
    assert.equal(drive(run, 0.1), undefined)
    assert.equal(run.health, model === 'cityBus' ? 75 : 100)
  }
})

test('a sustained sideswipe costs one health segment and separates both cars', () => {
  const run = movingCar()
  const car = { x: run.x + 1.8, z: run.z, velocity: 20 }
  run.traffic.push(car)
  assert.equal(drive(run, 0.5, ['KeyD']), undefined)
  assert.equal(run.health, 75)
  assert.ok(car.x - run.x >= 1.79)
  assert.equal(drive(run, 0.2, ['KeyA']), undefined)
  assert.equal(drive(run, 0.4, ['KeyD']), undefined)
  assert.equal(run.health, 50)
})

test('the fourth distinct scrape is fatal and a new run restores health', () => {
  const run = movingCar()
  for (let i = 1; i <= 4; i++) {
    run.traffic = [{ x: run.x + 1.6, z: run.z + 4, velocity: -9 }]
    assert.equal(drive(run, 0.01), i === 4 ? 'crash' : undefined)
    assert.equal(run.health, 100 - 25 * i)
  }
  assert.equal(newRun().health, 100)
})

test('head-on collisions and rear-ending another car are fatal at full health', () => {
  for (const velocity of [-12, 8]) {
    const run = movingCar()
    run.traffic.push({ x: run.x, z: run.z + 5, velocity })
    assert.equal(drive(run, 0.2), 'crash')
    assert.equal(run.health, 0)
  }
})

test('grazing a tree is survivable but driving into a tree is fatal', () => {
  const run = movingCar()
  run.z = 323
  run.x = 7.4
  assert.equal(drive(run, 0.2), undefined)
  assert.equal(run.health, 75)
  run.x = 8.35
  run.z = 360
  assert.equal(drive(run, 0.2), 'crash')
})

test('rumble warns on either side before damage and clears on recovery or stopping', () => {
  for (const side of [-1, 1]) {
    const run = movingCar()
    run.x = side * lanes.at(-1)
    assert.equal(roadsideRumble(run), 0)
    drive(run, 0.17, [side > 0 ? 'KeyD' : 'KeyA'])
    const warning = roadsideRumble(run)
    assert.ok(warning > 0 && warning < 1)
    assert.ok(Math.abs(run.x) < 7)
    assert.equal(run.health, 100)
    drive(run, 0.08, [side > 0 ? 'KeyD' : 'KeyA'])
    assert.equal(roadsideRumble(run), 1)
    assert.equal(roadsideRumble({ x: run.x, speed: 0 }), 0)
    drive(run, 0.4, [side > 0 ? 'KeyA' : 'KeyD'])
    assert.equal(roadsideRumble(run), 0)
  }
})

test('the car crosses the sidewalk and takes damage once per guardrail contact', () => {
  for (const side of [-1, 1]) {
    const run = movingCar()
    const outward = side > 0 ? 'KeyD' : 'KeyA'
    const inward = side > 0 ? 'KeyA' : 'KeyD'
    run.x = side * 10.2
    assert.equal(drive(run, 0.1, [outward]), undefined)
    assert.ok(Math.abs(run.x) > 10.2)
    assert.equal(run.health, 100)
    assert.equal(drive(run, 0.3, [outward]), undefined)
    assert.equal(Math.abs(run.x), guardrailX - 0.87)
    assert.equal(run.health, 75)
    assert.equal(drive(run, 0.2, [inward]), undefined)
    assert.equal(drive(run, 0.3, [outward]), undefined)
    assert.equal(run.health, 50)
  }
})

test('the top five scores break ties by distance and ignore casualties', () => {
  const scores = [
    { snake: 1, meters: 2000, kills: 0 },
    { snake: 3, meters: 700, kills: 1 },
    { snake: 5, meters: 120, kills: 2 },
    { snake: 3, meters: 900, kills: 3 },
    { snake: 2, meters: 900, kills: 1 },
  ]
  const current = { snake: 3, meters: 900, kills: 4 }
  const ranked = rankScores(scores, current)
  assert.deepEqual(ranked, [scores[2], current, scores[3], scores[1], scores[4]])
  assert.deepEqual(rankScores(ranked, scores[0]), ranked)
})

test('Snake rejects reversals and queues perpendicular turns', () => {
  const snake = newSnake()
  turn(snake, directions.ArrowLeft)
  turn(snake, directions.ArrowDown)
  turn(snake, directions.ArrowUp)
  turn(snake, directions.ArrowLeft)
  assert.ok(stepSnake(snake))
  assert.deepEqual(snake.body[0], [6, 7])
  assert.ok(stepSnake(snake))
  assert.deepEqual(snake.body[0], [5, 7])
  turn(snake, directions.ArrowUp)
  assert.equal(stepSnake(snake), false)
})

test('Snake keeps speeding up gently long after the first apples without passing its top speed', () => {
  const interval = (score, time) => snakeInterval({ snake: { score }, time })
  const curve = [[0, 0], [5, 24], [10, 44], [20, 79], [30, 110], [40, 138], [60, 191]].map((at) => interval(...at))
  assert.equal(curve[0], 0.36)
  for (let i = 1; i < curve.length; i++) assert.ok(curve[i] < curve[i - 1] - 0.005)
  assert.ok(curve[2] > 0.26)
  assert.ok(curve[4] > 0.2)
  assert.ok(interval(0, 60) < interval(0, 0))
  assert.ok(interval(300, 1000) >= 0.18)
})

test('Snake moves once per interval', () => {
  const run = emptyRoad()
  run.trafficPlan = []
  run.snake = { ...newSnake(), timer: 0, score: 10, food: [0, 0] }
  const [start] = run.snake.body[0]
  const interval = snakeInterval(run)
  drive(run, interval - 0.02)
  assert.equal(run.snake.body[0][0], start)
  drive(run, 0.03)
  assert.equal(run.snake.body[0][0], start + 1)
})

const scriptedSeed = 961
const scriptedTurns = {
  447: 'ArrowDown',
  614: 'ArrowLeft',
  1155: 'ArrowDown',
  1317: 'ArrowRight',
  1881: 'ArrowUp',
  2273: 'ArrowLeft',
  2857: 'ArrowDown',
}
const scriptedHolds = [['KeyD', 780, 820], ['KeyS', 1300, 1360], ['KeyA', 2800, 2890]]

function gameplayState({ lag, ...state }) {
  return JSON.stringify(state)
}

function playScript(nextFrame) {
  const run = newRun({ seed: scriptedSeed })
  const states = []
  let ending
  for (let frame = 0; !ending && frame < 6000; frame++) {
    ending = advance(run, nextFrame(frame), () => {
      const held = scriptedHolds.filter(([, from, to]) => run.ticks >= from && run.ticks < to)
      const direction = directions[scriptedTurns[run.ticks]]
      if (direction) turn(run.snake, direction)
      const keys = new Set(held.map(([key]) => key))
      const reason = update(run, drivingInput(keys))
      states.push(gameplayState(run))
      return reason
    })
  }
  return { run, states, ending }
}

test('the same seed and inputs reach identical states at every tick under any frame schedule', () => {
  const expected = playScript(() => tickLength)
  assert.equal(expected.ending, 'crash')
  assert.equal(expected.states.length, expected.run.ticks)
  assert.ok(expected.run.snake.score >= 2)
  assert.ok(expected.run.kills > 0)
  assert.ok(expected.run.traffic.length > 0)
  const jitter = randomSource(5)
  for (const nextFrame of [() => 1 / 30, () => 1 / 60, () => 1 / 144, () => jitter() ** 3 * 0.15]) {
    const { run, states, ending } = playScript(nextFrame)
    assert.equal(ending, expected.ending)
    assert.equal(run.ticks, expected.run.ticks)
    const divergence = states.findIndex((state, i) => state !== expected.states[i])
    assert.equal(divergence, -1)
  }
})

test('fractions of a tick carry over until a whole tick has elapsed', () => {
  const run = newRun()
  const step = () => update(run, { steer: 0, brake: false })
  advance(run, tickLength * 0.6, step)
  assert.equal(run.ticks, 0)
  assert.equal(run.time, 0)
  advance(run, tickLength * 0.6, step)
  assert.equal(run.ticks, 1)
  assert.equal(run.time, tickLength)
  advance(run, tickLength * 2.9, step)
  assert.equal(run.ticks, 4)
  assert.ok(Math.abs(run.lag - tickLength * 0.1) < 1e-9)
})

test('placing Snake food leaves the traffic and pedestrian streams unchanged', () => {
  const seed = 42
  const run = newRun({ seed })
  const untouched = newRun({ seed })
  const { snake } = run
  for (let i = 0; i < 50; i++) {
    snake.body = [[6, 6], [5, 6]]
    snake.food = [7, 6]
    assert.ok(stepSnake(snake, run.random.food))
  }
  assert.equal(snake.score, 50)
  assert.notEqual(run.random.food(), untouched.random.food())
  for (const stream of ['traffic', 'pedestrians']) {
    const draw = ({ random }) => Array.from({ length: 200 }, () => random[stream]())
    assert.deepEqual(draw(run), draw(untouched))
  }
})

test('a run can be recreated from its seed and different seeds diverge', () => {
  const run = newRun()
  assert.equal(gameplayState(newRun({ seed: run.seed })), gameplayState(run))
  assert.notEqual(newRun().seed, run.seed)
  const openings = [1, 2, 3].map((seed) => newRun({ seed }))
  for (const read of [(run) => run.followingDistance, (run) => run.pedestrians[0].x, (run) => run.random.food()]) {
    assert.equal(new Set(openings.map(read)).size, openings.length)
  }
})

test('wiping ignores steering until the hand returns, but braking and Snake still work', () => {
  const run = newRun({ seed: 1 })
  run.speed = 20
  const input = { steer: 1, brake: true }
  assert.ok(startAction(run, 'wipe'))
  assert.ok(turnSnake(run, directions.ArrowUp))
  for (let i = 0; i < handActions.wipe.ticks; i++) update(run, input)
  assert.equal(run.steer, 0)
  assert.equal(run.x, lanes[2])
  assert.ok(run.speed < 20 - 13 * 0.75)
  update(run, input)
  assert.ok(run.steer > 0)
})

test('honking ignores Snake turns until the hand returns, but steering and the snake keep moving', () => {
  const run = newRun({ seed: 1 })
  run.snake.timer = 0
  const [head] = run.snake.body
  assert.ok(startAction(run, 'honk'))
  for (let i = 0; i < handActions.honk.ticks; i++) {
    assert.equal(turnSnake(run, directions.ArrowUp), false)
    update(run, { steer: 1, brake: false })
  }
  assert.ok(run.steer > 0.9)
  assert.ok(run.snake.body[0][0] > head[0])
  assert.ok(turnSnake(run, directions.ArrowUp))
})

test('only one hand action runs at a time', () => {
  const run = newRun({ seed: 1 })
  assert.ok(startAction(run, 'honk'))
  assert.equal(startAction(run, 'wipe'), false)
  for (let i = 0; i < handActions.honk.ticks; i++) update(run, { steer: 0, brake: false })
  assert.ok(startAction(run, 'wipe'))
})

test('honking does nothing for the pedestrians ahead', () => {
  const walks = [false, true].map((honk) => {
    const run = emptyRoad(() => 0.5)
    run.speed = 25
    run.pedestrians = [-1.5, 0.3, 1.5].map((velocity) => ({ x: run.x + 0.4, z: 30, velocity, wait: 0, hit: 0 }))
    if (honk) startAction(run, 'honk')
    for (let i = 0; i < 240; i++) update(run, { steer: 0, brake: false })
    return { pedestrians: run.pedestrians, kills: run.kills }
  })
  assert.equal(walks[1].kills, 1)
  assert.deepEqual(walks[1], walks[0])
})

test('flooring it eventually reaches the same top speed at any distance, then settles back smoothly', () => {
  const cruise = emptyRoad(() => 0.5)
  drive(cruise, 2)
  const [near, distant] = [0, 5000].map((z) => {
    const run = Object.assign(emptyRoad(() => 0.5), { z })
    run.trafficPlan = []
    drive(run, 2, ['KeyW'])
    assert.ok(run.speed > cruise.speed * 1.5)
    drive(run, 38, ['KeyW'])
    assert.ok(run.speed > flooredTopSpeed * 0.99 && run.speed <= flooredTopSpeed)
    return run
  })
  assert.equal(near.speed, distant.speed)
  const peak = near.speed
  drive(near, 0.5)
  assert.ok(near.speed < peak && near.speed > peak - 3)
  drive(near, 15)
  assert.ok(near.speed <= 37)
})

test('the brake overrides the accelerator, which still works while a hand is busy', () => {
  const [braked, both, busy, free] = Array.from({ length: 4 }, () => Object.assign(emptyRoad(() => 0.5), { speed: 20 }))
  drive(braked, 1, ['KeyS'])
  drive(both, 1, ['KeyS', 'KeyW'])
  assert.equal(both.speed, braked.speed)
  startAction(busy, 'wipe')
  drive(busy, 0.5, ['KeyW'])
  drive(free, 0.5, ['KeyW'])
  assert.equal(busy.speed, free.speed)
})

test('a scrape reports the car that was hit, but not poles, trees or guardrails', () => {
  const scraped = []
  const events = { scrape: (car) => scraped.push(car) }
  const run = emptyRoad(() => 0.5)
  run.speed = 20
  const car = { x: run.x + 1.6, z: run.z + 4, velocity: -9 }
  run.traffic = [car]
  update(run, { steer: 0, brake: false }, events)
  run.traffic = []
  run.x = guardrailX
  update(run, { steer: 0, brake: false }, events)
  assert.deepEqual(scraped, [car, undefined])
})
