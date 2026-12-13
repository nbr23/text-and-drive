import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { vehicleSizes } from './simulation.js'
import { parkedModel, vehicleBody } from './vehicles.js'

test('every body fits its collision dimensions apart from mirrors and bumper trim', () => {
  for (const [model, { width, length }] of Object.entries(vehicleSizes)) {
    const body = vehicleBody(model, 0xffffff, new T.Texture())
    const bounds = new T.Box3().setFromObject(body)
    const size = bounds.getSize(new T.Vector3())
    assert.ok(Math.abs(bounds.min.y) < 0.001, model)
    assert.ok(Math.abs(size.x - width) < 0.4, model)
    assert.ok(Math.abs(size.z - length) < 0.25, model)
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
