import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { blockLength, crosswalk, guardrailX, newRun, poles, randomSource, roadsideObstacles, signalInterval } from './simulation.js'
import { billboardAds, sectionCount, signPanels, streamStreet } from './street.js'

function panelKey(uv, i) {
  return [uv.getX(i), uv.getY(i)].join(',')
}

const labels = new Map(Array.from(signPanels, ([label, plane]) => [panelKey(plane.attributes.uv, 0), label]))

function street() {
  const scene = new T.Scene()
  const maps = {
    road: new T.Texture(),
    leaves: new T.Texture(),
    brick: new T.Texture(),
    diner: new T.Texture(),
    garage: new T.Texture(),
    windows: Array.from({ length: 3 }, () => new T.Texture()),
    liquor: new T.Texture(),
    signs: new T.Texture(),
    glow: new T.Texture(),
    fleet: {
      parked(rand, oversized) {
        const car = new T.Group()
        car.name = oversized ? 'semi' : 'sedan'
        return car
      },
    },
  }
  const draw = streamStreet(scene, maps, randomSource(123))
  const run = newRun()
  draw(run)
  function signs(block) {
    const mesh = block.children.at(-1).children.find((mesh) => mesh.material.map === maps.signs)
    const { position, normal, uv } = mesh.geometry.attributes
    const panels = []
    for (let i = 0; i < position.count; i += 4) {
      panels.push({
        label: labels.get(panelKey(uv, i)),
        x: (position.getX(i) + position.getX(i + 3)) / 2,
        y: position.getY(i),
        z: (position.getZ(i) + position.getZ(i + 3)) / 2,
        facing: normal.getZ(i),
      })
    }
    return panels
  }
  function directories(block) {
    const panels = signs(block)
    return [-1, 1].map((side) => panels
      .filter(({ x, facing }) => Math.sign(x) === side && Math.abs(x) < 13 && facing === 1)
      .sort((a, b) => b.y - a.y)
      .map(({ label }) => label))
  }
  return { scene, draw, run, signs, directories }
}

test('both shopping centers stay put through redraws and change on every retry', () => {
  const { scene, draw, run, directories } = street()
  const first = scene.children[0]
  const opening = first.children.at(-1)
  draw(run)
  assert.equal(first.children.at(-1), opening)
  let previous = directories(first).map(([name]) => name)
  let current = run
  for (let i = 0; i < 6; i++) {
    current.z = blockLength * sectionCount
    draw(current)
    current = newRun()
    draw(current)
    const next = directories(first).map(([name]) => name)
    assert.ok(next.every((name) => !previous.includes(name)))
    previous = next
  }
})

test('the road extends behind the follower at the start and across block boundaries', () => {
  const { scene, draw, run } = street()
  for (const z of [0, blockLength - 1, blockLength, blockLength * 10]) {
    run.z = z
    draw(run)
    const blocks = scene.children.filter((group) => group.visible).map((group) => -group.position.z)
    const first = Math.floor((z - 155) / blockLength) * blockLength
    for (let start = first; start < z + 240; start += blockLength) assert.ok(blocks.includes(start))
  }
})

test('passed scenery stays in the mirror until it can be recycled ahead', () => {
  const { scene, draw, run } = street()
  const [first, second] = scene.children
  const old = first.children.at(-1)
  const ahead = second.children.at(-1)
  let disposed = 0
  for (const mesh of old.children) mesh.geometry.addEventListener('dispose', () => disposed++)
  run.z = blockLength * 3 - 1
  draw(run)
  assert.equal(first.children.at(-1), old)
  assert.equal(disposed, 0)
  run.z++
  draw(run)
  assert.equal(scene.children.length, sectionCount)
  assert.equal(disposed, old.children.length)
  assert.equal(first.position.z, -blockLength * sectionCount)
  assert.notEqual(first.children.at(-1), old)
  assert.equal(second.position.z, -blockLength)
  assert.equal(second.children.at(-1), ahead)
})

test('billboards alternate sides, cycle through the ads and change the opener on retry', () => {
  const { scene, draw, run, signs } = street()
  for (let n = 0; n <= billboardAds.length; n++) {
    run.z = n * blockLength
    draw(run)
    const panels = signs(scene.children[n % sectionCount]).filter(({ y }) => y > 10)
    assert.equal(panels.length, 1)
    const [ad] = panels
    assert.equal(Math.sign(ad.x), n % 2 === 0 ? -1 : 1)
    assert.ok(ad.facing > 0.8)
    assert.equal(ad.label, billboardAds[n % billboardAds.length])
  }
  draw(newRun())
  assert.equal(signs(scene.children[0]).find(({ y }) => y > 10).label, billboardAds[1])
})

test('plazas remix tenants without repeating nearby shops and list their storefronts in order', () => {
  const { scene, draw, run, signs, directories } = street()
  let previous = []
  const mixes = new Map()
  for (let n = 0; n < 16; n++) {
    run.z = n * blockLength + 5
    draw(run)
    const block = scene.children[n % sectionCount]
    const current = directories(block)
    assert.equal(new Set(current.flat()).size, 8)
    assert.ok(current.flat().every((label) => !previous.includes(label)))
    for (const [i, [name, ...tenants]] of current.entries()) {
      const side = i === 0 ? -1 : 1
      const storefronts = signs(block)
        .filter(({ x, facing, label }) => x * side > 20 && Math.abs(facing) < 0.01 && label !== 'USED CARS')
        .sort((a, b) => b.z - a.z)
        .map(({ label }) => label)
      assert.deepEqual(storefronts, tenants)
      if (!mixes.has(name)) mixes.set(name, new Set())
      mixes.get(name).add(tenants.join(','))
    }
    previous = current.flat()
  }
  assert.ok([...mixes.values()].some((tenants) => tenants.size > 1))
})

test('gun shops sit between liquor and either daycare or check cashing', () => {
  const { scene, draw, run, directories, signs } = street()
  const neighbors = new Set()
  const seen = new Set()
  for (let n = 0; n < 32; n++) {
    run.z = n * blockLength
    draw(run)
    const block = scene.children[n % sectionCount]
    for (const { label } of signs(block)) seen.add(label)
    for (const [, ...tenants] of directories(block)) {
      if (!tenants.includes('GUN SHOP')) continue
      assert.equal(tenants[1], 'GUN SHOP')
      assert.ok(tenants.includes('LIQUOR'))
      neighbors.add(tenants[0] === 'LIQUOR' ? tenants[2] : tenants[0])
    }
  }
  assert.deepEqual(neighbors, new Set(['DAYCARE', 'CHECK CASHING']))
  for (const label of ['FIREWORKS', 'LAWYERS', 'USED CARS', 'CAR WASH']) assert.ok(seen.has(label), label)
})

test('roadside obstacles remain at the collision points as shopping centers change', () => {
  const { scene, draw, run } = street()
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 1)
  for (let n = 0; n < 20; n++) {
    run.z = n * blockLength + 5
    draw(run)
    const block = scene.children[n % sectionCount]
    block.updateMatrixWorld()
    const present = (x, z) => {
      ray.ray.origin.set(x, 0.8, block.position.z - z + 0.5)
      return ray.intersectObject(block).length > 0
    }
    for (const side of [-1, 1]) {
      for (const z of roadsideObstacles(side, n)) assert.ok(present(side * 8.35, z))
      for (const z of poles) assert.ok(present(side * 9.45, z))
      assert.ok(present(side * 10.6, side === 1 ? 12.6 : 16))
    }
    assert.equal(present(8.5, crosswalk + 3), n % signalInterval !== 0)
  }
})

test('guardrails meet the collision boundary on both sides through block seams', () => {
  const { scene } = street()
  scene.updateMatrixWorld()
  const ray = new T.Raycaster()
  for (const side of [-1, 1]) {
    ray.ray.direction.set(side, 0, 0)
    for (const z of [0.01, 36, blockLength - 0.01, blockLength + 0.01]) {
      ray.ray.origin.set(side * 10, 0.82, -z)
      const [hit] = ray.intersectObject(scene)
      assert.ok(Math.abs(hit.point.x - side * guardrailX) < 0.001)
    }
  }
})

function litLamps(block) {
  const signal = block.children.at(-2)
  const [light, ...others] = signal.children.filter(({ visible }) => visible)
  assert.equal(others.length, 0)
  const { position, color } = light.children[0].geometry.attributes
  const lamps = new Set()
  for (let i = 0; i < position.count; i++) {
    const [r, g] = [color.getX(i), color.getY(i)]
    if (Math.max(r, g) < 0.3) continue
    lamps.add(g > r ? 'green' : g > 0.1 ? 'orange' : 'red')
  }
  assert.equal(lamps.size, 1)
  return [...lamps][0]
}

test('about a quarter of the signals turn orange, then red, before the car arrives at any speed', () => {
  for (const speed of [10, 60]) {
    const { scene, draw, run } = street()
    Object.assign(run, { seed: 77, speed })
    const seen = new Map()
    for (run.z = 0; run.z < 100 * blockLength; run.z += 4) {
      draw(run)
      for (const n of [0, 1].map((ahead) => Math.floor(run.z / blockLength) + ahead)) {
        const distance = n * blockLength + crosswalk + 3 - run.z
        if (n % signalInterval === 0 || distance <= 0) continue
        const colors = seen.get(n) ?? []
        const color = litLamps(scene.children[n % sectionCount])
        if (colors.at(-1) !== color) colors.push(color)
        seen.set(n, colors)
      }
    }
    const sequences = [...seen.values()].map((colors) => colors.join())
    const changing = sequences.filter((colors) => colors !== 'green')
    assert.ok(changing.length > sequences.length * 0.12 && changing.length < sequences.length * 0.4)
    assert.ok(changing.every((colors) => 'green,orange,red'.endsWith(colors)))
  }
})

test('a signal that turned red is green again on the next run', () => {
  const { scene, draw, run } = street()
  const colors = () => scene.children.filter((_, n) => n > 0 && n < 4).map(litLamps)
  run.speed = 20
  for (run.seed = 0; !colors().includes('red'); run.seed++) {
    for (run.z = 0; run.z < 4 * blockLength; run.z += 5) draw(run)
  }
  draw(newRun())
  assert.deepEqual(colors(), ['green', 'green', 'green'])
})
