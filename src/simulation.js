export const tickLength = 1 / 120
export const columns = 20
export const rows = 16
export const blockLength = 80
export const crosswalk = 13
const obstacles = [6, 21, 43, 64]
const unsignaledObstacles = [6, 15, 43, 64]
export const guardrailX = 11.55
export const poles = [9, 49]
export const signalInterval = 5
export const playerHalfLength = 1.85
const playerHalfWidth = 0.87
export const forwardRange = 265
export const mirrorRange = 155
export const followerSpeed = 60
const hornGap = 190
const swerveSpeed = 10
const mergeGap = 6
export const flooredTopSpeed = 60
const flooredThrust = 9.5
const coastingDrag = 4
const gearRatios = [470, 278, 200, 125]
const snakePace = { slowest: 0.36, fastest: 0.18, ramp: 20, secondsPerPoint: 15 }
export const lanes = [-5.55, -1.85, 1.85, 5.55]
const maxTrafficAhead = 24
const fleetSize = 12
const trafficGap = 45
const passingGap = 70
const rushHour = { peak: 240, sameWay: 1.6, oncoming: 4 }
const trafficAcceleration = 4
const trafficBraking = 6
const cruiseVariation = 0.2
const paceChanges = [
  { chance: 0.45, pace: 0, duration: 3 },
  { chance: 0.25, pace: 0.5, duration: 3 },
  { chance: 0.3, pace: 1.4, duration: 4 },
]
const stoppedSpeed = 0.1
const pedestrianClearance = 0.55
const crosswalkHalfWidth = 7.7
const crossingOffset = 0.7
const crossingStopGap = 1.5
const maxPedestriansAhead = 10
export const blocksBehind = Math.ceil(mirrorRange / blockLength)
export const maxTraffic = maxTrafficAhead + blocksBehind * lanes.length * 2
export const maxPedestrians = maxPedestriansAhead + (blocksBehind + 1) * 2
export const vehicleSizes = {
  sedan: { width: 1.84, length: 4.4 },
  convertible: { width: 1.84, length: 4.4 },
  pickup: { width: 2, length: 5.2 },
  crewCab: { width: 2.04, length: 5.6 },
  boxTruck: { width: 2.45, length: 8 },
  semi: { width: 2.5, length: 14 },
  cityBus: { width: 2.5, length: 11.8 },
  schoolBus: { width: 2.4, length: 10.4 },
}
const spawnClearance = Math.max(...Object.values(vehicleSizes).map((size) => size.length)) / 2 + crossingStopGap
const followerReach = playerHalfLength + vehicleSizes.sedan.length / 2
const trafficStages = [
  { start: 4, limit: 4, interval: 2 },
  { start: 30, limit: 5, interval: 1.5 },
  { start: 60, limit: 8, interval: 1 },
  { start: 90, limit: maxTrafficAhead, interval: 0 },
]
const trafficPlan = [
  { x: lanes[0], start: trafficStages[0].start, velocity: -9 },
  { x: lanes[2], start: 8, velocity: 8 },
  { x: lanes[1], start: 6, velocity: -12 },
  { x: lanes[3], start: 14, velocity: 11, openingVelocity: 8 },
]
const openingEnd = 60
const openingTraffic = [
  { x: lanes[3], z: 24 },
  { x: lanes[0], z: 34 },
  { x: lanes[1], z: 110 },
]
export const handActions = {
  wipe: { hand: 'wheel', ticks: Math.round(0.8 / tickLength) },
  honk: { hand: 'phone', ticks: Math.round(0.6 / tickLength) },
}
export const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }

export function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function randomStream(seed, salt) {
  let mixed = seed ^ salt
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85ebca6b)
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35)
  return randomSource((mixed ^ (mixed >>> 16)) >>> 0)
}

function randomStreams(seed) {
  return {
    traffic: randomStream(seed, 0x9e3779b9),
    pedestrians: randomStream(seed, 0x3c6ef372),
    food: randomStream(seed, 0xdaa66d2b),
  }
}

function freshSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

export function newSnake() {
  return {
    body: [
      [6, 6],
      [5, 6],
      [4, 6],
      [3, 6],
      [3, 7],
      [3, 8],
      [3, 9],
      [4, 9],
      [5, 9],
      [6, 9],
      [6, 10],
      [6, 11],
    ],
    food: [14, 6],
    direction: [1, 0],
    turns: [],
    timer: -0.75,
    score: 0,
  }
}

export function turn(snake, direction) {
  const [x, y] = snake.turns.at(-1) ?? snake.direction
  if (snake.turns.length >= 2 || x * direction[0] + y * direction[1] !== 0) return false
  snake.turns.push(direction)
  return true
}

export function isHandBusy({ busy }, hand) {
  return Boolean(busy) && handActions[busy.action].hand === hand
}

export function startAction(run, action) {
  if (run.busy) return false
  run.busy = { action, ticks: handActions[action].ticks }
  return true
}

export function turnSnake(run, direction) {
  return !isHandBusy(run, 'phone') && turn(run.snake, direction)
}

export function stepSnake(snake, random) {
  snake.direction = snake.turns.shift() ?? snake.direction
  const [dx, dy] = snake.direction
  const [x, y] = snake.body[0]
  const nx = x + dx,
    ny = y + dy
  if (nx < 0 || ny < 0 || nx >= columns || ny >= rows) return false
  const eating = nx === snake.food[0] && ny === snake.food[1]
  if (!eating) snake.body.pop()
  if (snake.body.some(([a, b]) => nx === a && ny === b)) return false
  snake.body.unshift([nx, ny])
  if (eating) {
    snake.score++
    if (snake.body.length === columns * rows) snake.body.length = 12
    do {
      snake.food = [Math.floor(random() * columns), Math.floor(random() * rows)]
    } while (snake.body.some(([a, b]) => a === snake.food[0] && b === snake.food[1]))
  }
  return true
}

export function newRun({ debug = false, seed = freshSeed(), random } = {}) {
  const streams = random ? { traffic: random, pedestrians: random, food: random } : randomStreams(seed)
  const followingDistance = followerSpeed * (6 + streams.traffic() * 2)
  const run = {
    seed,
    ticks: 0,
    lag: 0,
    x: lanes[2],
    z: 0,
    speed: 0,
    gear: 0,
    rpm: 0,
    engineLoad: 0,
    steer: 0,
    busy: null,
    time: 0,
    brake: false,
    brakeDive: 0,
    brakeDiveVelocity: 0,
    health: 100,
    roadsideContact: null,
    kills: 0,
    snake: debug ? null : newSnake(),
    traffic: [],
    lastTrafficSpawn: -Infinity,
    vehiclePool: [],
    pedestrians: [],
    random: streams,
    nextCrossing: crossingInterval(streams.pedestrians),
    trafficPlan: trafficPlan.map((lane) => ({ ...lane, next: lane.start + streams.traffic() * 2 })),
    followingDistance,
    rearGap: followingDistance,
    followerX: lanes[2],
    followerVx: 0,
    honked: false,
  }
  for (const { x, z } of openingTraffic) {
    addCar(run, run.trafficPlan.find((lane) => lane.x === x), z + streams.traffic() * 10)
  }
  for (let z = crosswalk; z - crossingOffset < forwardRange; z += blockLength) addCrossing(run, z)
  return run
}

function takeDamage(run, events, car) {
  run.health = Math.max(0, run.health - 25)
  run.speed *= 0.85
  run.steer = 0
  if (run.health > 0) events.scrape?.(car)
  return run.health === 0
}

function nextVehicle(pool, random) {
  if (!pool.length) {
    pool.push('pickup', 'crewCab', 'boxTruck', 'semi', 'cityBus', 'schoolBus')
    while (pool.length < fleetSize) pool.push('sedan')
    if (random() < 0.2) pool[pool.length - 1] = 'convertible'
  }
  return pool.splice(Math.floor(random() * pool.length), 1)[0]
}

function crossingDistance(pedestrians, x, z, velocity, { width, length }) {
  if (!velocity) return Infinity
  const direction = Math.sign(velocity)
  const clearance = width / 2 + pedestrianClearance
  let distance = Infinity
  for (const person of pedestrians) {
    if (person.hit) continue
    const gap = direction * (person.z - z) - length / 2
    if (gap < pedestrianClearance) continue
    const timeToClear = (gap + length) / Math.abs(velocity)
    const walkTime = Math.max(0, timeToClear - (person.wait ?? 0))
    const endX = person.x + person.velocity * walkTime
    if (Math.min(person.x, endX) > x + clearance || Math.max(person.x, endX) < x - clearance) continue
    distance = Math.min(distance, gap - crossingStopGap)
  }
  return Math.max(0, distance)
}

function spawnDelay(run, lane) {
  const { peak, sameWay, oncoming } = rushHour
  const progress = Math.min(1, run.time / peak)
  const [shortest, peakRate] = lane.velocity < 0 ? [4, oncoming] : [7, sameWay]
  return (shortest + run.random.traffic() * 2) / (1 + (peakRate - 1) * progress)
}

function driverHabits(run, lane) {
  const velocity = run.time < openingEnd ? lane.openingVelocity ?? lane.velocity : lane.velocity
  const random = run.random.traffic
  return {
    velocity: velocity * (1 + (random() * 2 - 1) * cruiseVariation),
    pace: 1,
    nextPaceChange: run.time + random() * 5,
  }
}

function addCar(run, lane, z) {
  run.traffic.push({ x: lane.x, z, model: nextVehicle(run.vehiclePool, run.random.traffic), ...driverHabits(run, lane) })
}

function hasCarAlongside(run, car) {
  return run.traffic.some((other) =>
    other.x !== car.x && other.velocity * car.velocity > 0 && Math.abs(other.z - car.z) < passingGap)
}

function updatePace(run, car) {
  if (!(run.time >= car.nextPaceChange)) return
  const random = run.random.traffic
  if (car.pace !== 1) {
    car.pace = 1
    car.nextPaceChange = run.time + 4 + random() * 8
    return
  }
  let roll = random()
  const change = paceChanges.find(({ chance }) => (roll -= chance) < 0) ?? paceChanges.at(-1)
  const blocksRoad = change.pace < 1 && hasCarAlongside(run, car)
  car.pace = blocksRoad ? 1 : change.pace
  car.nextPaceChange = run.time + change.duration * (1 + random())
}

function advanceTraffic(run, car, size, dt) {
  const direction = Math.sign(car.velocity)
  const cruise = Math.abs(car.velocity) * (car.pace ?? 1)
  const previousSpeed = car.speed ?? cruise
  const velocity = direction * Math.max(cruise, previousSpeed)
  let distance = crossingDistance(run.pedestrians, car.x, car.z, velocity, size)
  for (const other of run.traffic) {
    if (other.x !== car.x || direction * (other.z - car.z) <= 0) continue
    const gap = direction * (other.z - car.z) - (size.length + vehicleSizes[other.model ?? 'sedan'].length) / 2
    distance = Math.min(distance, gap - 2)
  }
  distance = Math.max(0, distance)
  const speedLimit = Math.sqrt(2 * trafficBraking * distance)
  const pacedSpeed = Math.max(cruise, previousSpeed - trafficBraking * dt)
  car.speed = Math.min(pacedSpeed, previousSpeed + trafficAcceleration * dt, speedLimit)
  car.braking = car.speed < previousSpeed || car.speed < stoppedSpeed
  const playerGap = run.z - car.z - playerHalfLength - size.length / 2
  if (direction > 0 && playerGap >= 0) distance = Math.min(distance, Math.max(0, playerGap - 2))
  car.z += direction * Math.min(car.speed * dt, distance)
}

function spawnTraffic(run, dt) {
  const stage = trafficStages.findLast((stage) => run.time >= stage.start)
  if (!stage || run.time - run.lastTrafficSpawn < stage.interval) return
  for (const [index, lane] of run.trafficPlan.entries()) {
    if (run.time < lane.next) continue
    if (run.traffic.length >= maxTraffic) return
    const ahead = run.traffic.filter((car) => {
      if (stage.limit === maxTrafficAhead) return car.z >= run.z
      const size = vehicleSizes[car.model ?? 'sedan']
      return car.z + size.length / 2 > run.z - playerHalfLength
    })
    if (ahead.length >= stage.limit) return
    if (run.time < openingEnd && lane.velocity > 0 && ahead.some((car) => car.velocity > 0)) continue
    let z = run.z + 130 + run.random.traffic() * 30
    const obstacles = []
    for (const car of run.traffic) {
      if (car.x === lane.x) obstacles.push({ z: car.z, gap: trafficGap })
      else if (car.velocity > 0 && lane.velocity > 0) obstacles.push({ z: car.z, gap: passingGap })
    }
    for (const person of run.pedestrians) {
      if (!person.hit) obstacles.push({ z: person.z, gap: spawnClearance })
    }
    for (const obstacle of obstacles.sort((a, b) => a.z - b.z)) {
      if (Math.abs(obstacle.z - z) < obstacle.gap) z = obstacle.z + obstacle.gap
    }
    if (z + lane.velocity * dt > run.z + forwardRange) continue
    lane.next = run.time + spawnDelay(run, lane)
    addCar(run, lane, z)
    run.lastTrafficSpawn = run.time
    if (stage.interval) {
      run.trafficPlan.splice(index, 1)
      run.trafficPlan.push(lane)
      return
    }
  }
}

function updateTraffic(run, dt, events) {
  spawnTraffic(run, dt)
  for (let i = run.traffic.length - 1; i >= 0; i--) {
    const car = run.traffic[i]
    const size = vehicleSizes[car.model ?? 'sedan']
    updatePace(run, car)
    advanceTraffic(run, car, size, dt)
    const { width, length } = size
    const clearance = width / 2 + playerHalfWidth
    const reach = length / 2 + playerHalfLength
    const dx = run.x - car.x
    const dz = Math.abs(car.z - run.z)
    if (dz < reach && Math.abs(dx) < clearance) {
      if (Math.abs(dx) < clearance - 0.54) return true
      run.x = car.x + Math.sign(dx) * (clearance + 0.01)
      if (!car.scraping && takeDamage(run, events, car)) return true
      car.scraping = true
    } else if (dz >= reach || Math.abs(dx) > clearance + 0.31) {
      car.scraping = false
    }
    if (car.z + length / 2 < run.z - mirrorRange || car.z > run.z + forwardRange) run.traffic.splice(i, 1)
  }
  return false
}

function blocksCrossing(x, z, size, walkerX, walkerZ) {
  return Math.abs(walkerZ - z) < size.length / 2 + pedestrianClearance &&
    Math.abs(walkerX - x) < size.width / 2 + pedestrianClearance
}

function updateFollower(run, travel, dt, events) {
  const gap = run.rearGap + travel
  const z = run.z - gap - followerReach
  const dx = run.x - run.followerX
  const closingSpeed = followerSpeed * (1 - run.speed / 12)
  const swerveGap = Math.max(mergeGap, closingSpeed * (0.45 + Math.abs(dx) / swerveSpeed))
  const targetVx = run.rearGap <= swerveGap ? Math.max(-swerveSpeed, Math.min(swerveSpeed, dx * 6)) : 0
  run.followerVx += (targetVx - run.followerVx) * (1 - Math.exp(-14 * dt))
  const nextX = run.followerX + run.followerVx * dt
  if (run.pedestrians.some((p) => !p.hit && blocksCrossing(nextX, z, vehicleSizes.sedan, p.x, p.z))) {
    run.followerVx = 0
  } else {
    run.followerX = nextX
  }

  const aligned = Math.abs(run.x - run.followerX) < vehicleSizes.sedan.width / 2 + playerHalfWidth
  let targetGap = run.rearGap
  if (aligned || run.rearGap > mergeGap || closingSpeed < 0) {
    targetGap = Math.min(run.followingDistance, run.rearGap - closingSpeed * dt)
  }
  const movement = gap - targetGap
  const distance = crossingDistance(run.pedestrians, run.followerX, z, movement / dt, vehicleSizes.sedan)
  run.rearGap = gap - Math.sign(movement) * Math.min(Math.abs(movement), distance)
  if (!run.honked && run.rearGap <= hornGap) {
    run.honked = true
    events.horn?.()
  } else if (run.rearGap > hornGap + 15) {
    run.honked = false
  }
  return run.rearGap <= 0
}

function canWalk(run, person, nextX) {
  const z = run.z - run.rearGap - followerReach
  if (blocksCrossing(run.followerX, z, vehicleSizes.sedan, nextX, person.z)) return false
  for (const car of run.traffic) {
    if (blocksCrossing(car.x, car.z, vehicleSizes[car.model ?? 'sedan'], nextX, person.z)) return false
  }
  return true
}

function crossingInterval(random) {
  return 2.5 + random() * 1.5
}

function addCrossing(run, z) {
  const random = run.random.pedestrians
  for (const side of [1, -1]) {
    const curb = side * (crosswalkHalfWidth + 0.5)
    const wait = random() < 0.25 ? 0.5 + random() * 3 : 0
    const person = {
      x: wait ? curb : (random() * 2 - 1) * crosswalkHalfWidth,
      z: z - side * crossingOffset,
      velocity: -side * (1.3 + random() * 0.4),
      wait,
      hit: 0,
    }
    if (!canWalk(run, person, person.x)) person.x = curb
    run.pedestrians.push(person)
  }
}

function spawnCrossing(run) {
  run.nextCrossing += crossingInterval(run.random.pedestrians)
  if (run.pedestrians.length + 2 > maxPedestrians) return
  if (run.pedestrians.filter((person) => person.z >= run.z).length + 2 > maxPedestriansAhead) return
  const start = run.z + forwardRange + crossingOffset
  let z = Math.ceil((start - crosswalk) / blockLength) * blockLength + crosswalk
  while (run.pedestrians.some((person) => Math.abs(person.z - z) < 2)) z += blockLength
  addCrossing(run, z)
}

export function roadsideObstacles(side, block) {
  return side > 0 && block % signalInterval === 0 ? unsignaledObstacles : obstacles
}

export function roadsideRumble({ x, speed }) {
  const drift = Math.abs(x) - lanes.at(-1)
  const strength = Math.min(1, Math.max(0, (drift - 0.6) / 0.6))
  return strength * Math.min(1, speed / 12)
}

function hitsRoadside(run, events) {
  const x = Math.abs(run.x)
  if (x < 7) {
    run.roadsideContact = null
    return false
  }
  const side = Math.sign(run.x)
  const limit = guardrailX - playerHalfWidth
  const front = run.z + 1.25
  const block = Math.floor(front / blockLength)
  const z = front % blockLength
  const near = (offset) => Math.abs(z - offset) < 1.35
  const signal = side > 0 && block % signalInterval !== 0
  let obstacle = null
  let clearance = 1.06
  if (roadsideObstacles(side, block).some(near)) {
    obstacle = 8.35
    clearance = 1.12
  } else if (poles.some(near)) obstacle = 9.45
  else if (near(side > 0 ? 12.6 : 16)) obstacle = 10.6
  else if (signal && near(crosswalk + 3)) obstacle = 8.5

  if (obstacle && Math.abs(x - obstacle) < clearance) {
    if (Math.abs(x - obstacle) < 0.72) return true
    const edge = obstacle + Math.sign(x - obstacle) * clearance
    run.x = side * Math.min(edge, limit)
  } else if (x > limit) {
    obstacle = 'guardrail'
    run.x = side * limit
  } else {
    const stillTouching = run.roadsideContact === 'guardrail' ? x >= limit - 0.2 : obstacle === run.roadsideContact
    if (!stillTouching) run.roadsideContact = null
    return false
  }
  if (run.roadsideContact === obstacle) return false
  run.roadsideContact = obstacle
  return takeDamage(run, events)
}

export function rankScores(scores, current) {
  return [current, ...scores]
    .sort((a, b) => b.snake - a.snake || b.meters - a.meters)
    .slice(0, 5)
}

function updateEngine(run, topSpeed, dt) {
  const revs = run.speed * gearRatios[run.gear]
  if (run.gear < gearRatios.length - 1 && revs > 4800) run.gear++
  else if (run.gear > 0 && revs < 2100) run.gear--
  const target = Math.max(900, run.speed * gearRatios[run.gear])
  run.rpm += (target - run.rpm) * (1 - Math.exp(-12 * dt))
  run.engineLoad = run.brake || run.rpm > target + 250 ? 0 : run.speed < topSpeed ? 1 : 0.4
}

function updateBrakeDive(run, dt) {
  const target = run.brake ? Math.min(run.speed / 6, 1) : 0
  run.brakeDiveVelocity += ((target - run.brakeDive) * 256 - run.brakeDiveVelocity * 20) * dt
  run.brakeDive += run.brakeDiveVelocity * dt
}

export function snakeInterval({ snake, time }) {
  const { slowest, fastest, ramp, secondsPerPoint } = snakePace
  const progress = snake.score + time / secondsPerPoint
  return fastest + (slowest - fastest) * Math.exp(-progress / ramp)
}

export function advance(run, elapsed, step) {
  run.lag += elapsed
  while (run.lag >= tickLength) {
    run.lag -= tickLength
    const reason = step()
    if (reason) return reason
  }
}

export function drivingInput(keys) {
  const brake = keys.has('KeyS') || keys.has('Space')
  return {
    steer: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
    brake,
    gas: keys.has('KeyW') && !brake,
  }
}

function updateSpeed(run, cruisingSpeed, gas, dt) {
  const flooring = gas && !run.brake
  const topSpeed = flooring ? flooredTopSpeed : Math.max(cruisingSpeed, run.speed - coastingDrag * dt)
  const thrust = flooring ? flooredThrust * (1 - run.speed / flooredTopSpeed) : 5.2 - 0.09 * run.speed
  run.speed = Math.max(0, Math.min(topSpeed, run.speed + dt * (run.brake ? -13 : thrust)))
  updateEngine(run, flooring ? topSpeed : cruisingSpeed, dt)
}

export function update(run, { steer, brake, gas }, events = {}) {
  const dt = tickLength
  run.ticks++
  run.time += dt
  run.brake = brake
  const wheelTurn = isHandBusy(run, 'wheel') ? 0 : steer
  run.steer += (wheelTurn - run.steer) * (1 - Math.exp(-10 * dt))
  if (run.busy && --run.busy.ticks === 0) run.busy = null
  updateSpeed(run, Math.min(37, 24 + run.z * 0.006), gas, dt)
  updateBrakeDive(run, dt)
  const angle = run.steer * Math.min(0.5, 9 / (run.speed || 1))
  run.x += Math.sin(angle) * run.speed * dt
  const travel = Math.cos(angle) * run.speed * dt
  run.z += travel
  if (updateFollower(run, travel, dt, events) || hitsRoadside(run, events) || updateTraffic(run, dt, events)) {
    run.health = 0
    return 'crash'
  }

  if (run.time >= run.nextCrossing) spawnCrossing(run)
  for (let i = run.pedestrians.length - 1; i >= 0; i--) {
    const person = run.pedestrians[i]
    if (person.z < run.z - mirrorRange) {
      run.pedestrians.splice(i, 1)
      continue
    }
    if (!person.hit) {
      const nextX = person.x + person.velocity * dt
      if (person.wait > 0) person.wait = Math.max(0, person.wait - dt)
      else if (canWalk(run, person, nextX)) person.x = nextX
      if (Math.abs(person.x) > 9.8 && person.velocity * person.x > 0) person.velocity *= -1
      if (run.speed <= 0.5 || Math.abs(person.x - run.x) >= 1.07 || Math.abs(person.z - run.z - 0.85) >= 1.47) continue
      person.impactSpeed = run.speed * 0.68
      run.kills++
      events.hit?.(person)
    }
    const flight = Math.min(dt, 1 - person.hit)
    person.hit += flight
    person.z += flight * person.impactSpeed
  }
  if (!run.snake) return
  run.snake.timer += dt
  const interval = snakeInterval(run)
  if (run.snake.timer >= interval) {
    run.snake.timer -= interval
    const score = run.snake.score
    if (!stepSnake(run.snake, run.random.food)) return 'snake'
    events.tick?.(score !== run.snake.score)
  }
}
