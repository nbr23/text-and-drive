import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { maxPedestrians, randomSource } from './simulation.js'
import { pedestrians } from './pedestrians.js'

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
  const [{ group, pose }] = pedestrians(1)
  const person = { x: 8.2, z: 13, velocity: -1.5, wait: 1, hit: 0 }
  pose(person, 0)
  const initial = bounds(group)
  assert.ok(initial.getSize(new T.Vector3()).x < 0.5)
  pose(person, 0.25)
  assert.deepEqual(bounds(group), initial)
})

test('walkers settle when blocked, turn around and reset when assigned to a new crossing', () => {
  const [{ group, pose }] = pedestrians(1)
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
