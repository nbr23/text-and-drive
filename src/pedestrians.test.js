import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { maxPedestrians, randomSource } from './simulation.js'
import { crowdSize, pedestrians } from './pedestrians.js'

function bounds(group) {
  group.updateMatrixWorld(true)
  return new T.Box3().setFromObject(group, true)
}

test('the crossing pool includes children, short and tall adults, and wide builds', () => {
  const people = pedestrians(maxPedestrians, randomSource(27))
  const sizes = people.map(({ group, pose }) => {
    pose({ x: 0, z: 13, velocity: 1.5, hit: 0 }, 0)
    return bounds(group).getSize(new T.Vector3())
  })
  assert.ok(sizes.filter(({ y }) => y < 1.4).length >= 2)
  assert.ok(sizes.some(({ y }) => y > 1.45 && y < 1.6))
  assert.ok(sizes.some(({ y }) => y > 1.9))
  assert.ok(sizes.some(({ z }) => z > 0.7))
})

test('each walk keeps a foot planted through the stride in both directions', () => {
  for (const { group, pose } of pedestrians(maxPedestrians, randomSource(10))) {
    for (const velocity of [-1.5, 1.5]) {
      const person = { x: 0, z: 13, velocity, hit: 0 }
      let narrowest = Infinity
      let widest = 0
      for (let frame = 0; frame <= 60; frame++) {
        const time = frame / 50
        person.x = time * velocity
        pose(person, time)
        const { min, max } = bounds(group)
        assert.ok(min.y > 0 && min.y < 0.02)
        narrowest = Math.min(narrowest, max.x - min.x)
        widest = Math.max(widest, max.x - min.x)
      }
      assert.ok(widest - narrowest > 0.2)
    }
  }
})

test('a pedestrian waiting at the curb stands still from the first frame', () => {
  const [{ group, pose }] = pedestrians(1, () => 0.5)
  const person = { x: 8.2, z: 13, velocity: -1.5, wait: 1, hit: 0 }
  pose(person, 0)
  const initial = bounds(group)
  assert.ok(initial.getSize(new T.Vector3()).x < 0.5)
  pose(person, 0.25)
  assert.deepEqual(bounds(group), initial)
})

test('walkers settle when blocked, turn around and reset when assigned to a new crossing', () => {
  const [{ group, pose }] = pedestrians(1, () => 0.5)
  const person = { x: 2, z: 13, velocity: 1.5, hit: 0 }
  pose(person, 0)
  const initial = bounds(group)
  pose(person, 1)
  assert.ok(bounds(group).getSize(new T.Vector3()).x < 0.5)
  person.velocity *= -1
  pose(person, 1.1)
  assert.ok(Math.abs(group.rotation.y) < Math.PI / 3)
  person.x -= 1.5
  pose(person, 2.1)
  assert.ok(group.rotation.y < -1.55)
  person.hit = 1
  pose(person, 3.1)
  assert.ok(bounds(group).max.y < 0.8)
  pose({ x: 2, z: 13, velocity: 1.5, hit: 0 }, 0)
  assert.deepEqual(bounds(group), initial)
})

test('some pedestrians throw their hands up only at the last moment', () => {
  const reactions = pedestrians(maxPedestrians, () => 0.5).map(({ group, pose }) => {
    const person = { x: 0, z: 13, velocity: 1.5, wait: 1, hit: 0 }
    pose(person, 0, 3)
    const calm = bounds(group)
    pose(person, 0.5, 0.7)
    const unaware = bounds(group)
    pose(person, 1, 0.25)
    const startled = bounds(group)
    assert.ok(Math.abs(startled.min.y - calm.min.y) < 0.001)
    return { early: unaware.max.z - calm.max.z, late: startled.max.z - calm.max.z }
  })
  assert.ok(reactions.every(({ early }) => Math.abs(early) < 0.05))
  const startled = reactions.filter(({ late }) => late > 0.1)
  assert.ok(startled.length >= 5 && startled.length < reactions.length)
})

test('phone users hold it in the hand that faces the car and never look up', () => {
  for (const velocity of [-1.5, 1.5]) {
    const phones = pedestrians(maxPedestrians, () => 0).flatMap(({ group, pose }) => {
      const person = { x: 0, z: 13, velocity, wait: 1, hit: 0 }
      pose(person, 0, 3)
      const calm = bounds(group)
      pose(person, 0.5, 0.25)
      assert.deepEqual(bounds(group), calm)
      const phone = group.getObjectByName('phone')
      return phone ? [{ at: bounds(phone).getCenter(new T.Vector3()), group }] : []
    })
    assert.equal(phones.length, maxPedestrians)
    for (const { at, group } of phones) {
      assert.ok(at.y > 0.65)
      assert.ok((at.x - group.position.x) * velocity > 0)
      assert.ok(at.z - group.position.z > -0.05)
    }
  }
})

test('about one pedestrian in 46 is on the phone', () => {
  const people = pedestrians(maxPedestrians, randomSource(12))
  let phones = 0
  for (let crossing = 0; crossing < 600; crossing++) {
    for (const { group, pose } of people) {
      pose({ x: 0, z: 13, velocity: 1.5, hit: 0 }, 0)
      if (group.getObjectByName('phone')) phones++
    }
  }
  const oneIn = people.length * 600 / phones
  assert.ok(oneIn > 38 && oneIn < 56, `one in ${oneIn}`)
})

test('hit pedestrians land limp in varied poses, touching the road without sinking into it', () => {
  for (const impactSpeed of [6, 20]) {
    const footprints = new Set()
    for (const { group, pose } of pedestrians(maxPedestrians, randomSource(8))) {
      const person = { x: 0, z: 13, velocity: 1.3 + footprints.size * 0.02137, hit: 0, impactSpeed }
      pose(person, 0)
      for (let frame = 1; frame <= 20; frame++) {
        person.hit = frame / 20
        pose(person, frame / 20)
        assert.ok(bounds(group).min.y > -0.03)
      }
      const { min, max } = bounds(group)
      assert.ok(min.y < 0.03)
      assert.ok(max.y < 0.75)
      footprints.add(`${(max.x - min.x).toFixed(2)} ${(max.z - min.z).toFixed(2)}`)
      pose(person, 2)
      assert.deepEqual(bounds(group), new T.Box3(min, max))
    }
    assert.ok(footprints.size > maxPedestrians / 2)
  }
})

test('clothes, features, bags and hats vary, with the most outfits for children', () => {
  const people = pedestrians(crowdSize, () => 0.5).map(({ group, pose, wear }) => {
    pose({ x: 0, z: 13, velocity: 1.5, hit: 0 }, 0)
    const counts = []
    wear((count) => counts.push(count) && 0)
    const [outfits, features, bags, hats] = counts
    return { child: bounds(group).max.y < 1.4, outfits, features, bags, hats }
  })
  assert.ok(people.every(({ child, outfits, features }) => outfits >= (child ? 5 : 4) && features >= 4))
  assert.equal(people.filter(({ bags }) => bags >= 4).length, 10)
  assert.equal(people.filter(({ hats }) => hats >= 4).length, 6)
})

test('about a quarter of the crowd are children, and the same child never comes up twice in a row', () => {
  assert.ok(crowdSize >= maxPedestrians)
  const heights = pedestrians(crowdSize, randomSource(3)).map(({ group, pose }) => {
    pose({ x: 0, z: 13, velocity: 1.5, hit: 0 }, 0)
    return bounds(group).max.y
  })
  const spots = heights.flatMap((height, i) => height < 1.45 ? [i] : [])
  assert.ok(Math.abs(spots.length / crowdSize - 0.25) < 0.03)
  const gaps = spots.map((spot, i) => (spots[(i + 1) % spots.length] - spot + crowdSize) % crowdSize)
  assert.ok(Math.min(...gaps) >= 3)
})

test('a honk makes jumpy pedestrians throw their hands up sooner, but only when the car is close', () => {
  const raised = (honkAt) => pedestrians(crowdSize, () => 0.5).filter(({ group, pose }) => {
    const person = { x: 0, z: 13, velocity: 1.5, wait: 1, hit: 0 }
    pose(person, 0, 3)
    const calm = bounds(group)
    if (honkAt) pose(person, 0.5, honkAt, true)
    pose(person, 1, 1)
    return bounds(group).max.z - calm.max.z > 0.1
  }).length
  assert.equal(raised(), 0)
  assert.equal(raised(2.5), 0)
  assert.ok(raised(1.4) >= 5)
})
