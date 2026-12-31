import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { vehicleSizes } from './simulation.js'
import { parkedModel, vehicleBody } from './vehicles.js'

const bodies = [...Object.keys(vehicleSizes), 'sportSedan'].map((style) => vehicleBody(style, 0xffffff, new T.Texture()))

test('every body fits its collision dimensions apart from mirrors and bumper trim', () => {
  for (const body of bodies) {
    const model = body.name
    const { width, length } = vehicleSizes[model]
    const bounds = new T.Box3().setFromObject(body)
    const size = bounds.getSize(new T.Vector3())
    assert.ok(Math.abs(bounds.min.y) < 0.001, model)
    assert.ok(Math.abs(size.x - width) < 0.4, model)
    assert.ok(Math.abs(size.z - length) < 0.25, model)
  }
})

test('the sport sedan has a lower roof with the same road footprint', () => {
  const [sedan, sportSedan] = bodies.filter((body) => body.name === 'sedan')
  const classic = new T.Box3().setFromObject(sedan)
  const sport = new T.Box3().setFromObject(sportSedan)
  assert.ok(sport.max.y < classic.max.y)
  for (const axis of ['x', 'z']) {
    assert.equal(sport.min[axis], classic.min[axis])
    assert.equal(sport.max[axis], classic.max[axis])
  }
})

test('each body needs one mesh for its bodywork and at most one for signage', () => {
  for (const body of bodies) {
    assert.equal(body.children.filter((mesh) => !mesh.material.map).length, 1, body.name)
    assert.ok(body.children.length <= 2, body.name)
  }
})

test('headlight and taillight glows stay at opposite ends of every body', () => {
  for (const body of bodies) {
    const { width, length } = vehicleSizes[body.name]
    for (const [key, end] of [['headlight', 1], ['taillight', -1]]) {
      const [x, y, z] = body.userData[key]
      assert.ok(x > 0 && x < width / 2, body.name)
      assert.ok(y > 0 && y < 1.5, body.name)
      assert.ok(Math.abs(z - end * length / 2) < 0.15, body.name)
    }
  }
})

test('closed cars and pickups carry a brake light above the taillights', () => {
  for (const body of bodies) {
    const { highBrakeLight, taillight } = body.userData
    if (['sedan', 'pickup', 'crewCab'].includes(body.name)) assert.ok(highBrakeLight.y > taillight[1] + 0.2, body.name)
    else assert.equal(highBrakeLight, undefined, body.name)
  }
})

test('regular spaces get mostly sedans, occasional pickups and rare convertibles', () => {
  const counts = new Map()
  for (let i = 0; i < 1000; i++) {
    const model = parkedModel(() => i / 1000, false)
    counts.set(model, (counts.get(model) ?? 0) + 1)
  }
  assert.equal(counts.size, 4)
  assert.ok(counts.get('sedan') > 750)
  assert.ok(counts.get('pickup') > 30)
  assert.ok(counts.get('crewCab') > 30)
  assert.ok(counts.get('convertible') > 0 && counts.get('convertible') < 25)
})

test('long parking bays accommodate both truck and bus styles', () => {
  const models = new Set()
  for (let i = 0; i < 100; i++) models.add(parkedModel(() => i / 100, true))
  assert.deepEqual(models, new Set(['boxTruck', 'semi', 'schoolBus', 'cityBus']))
})
