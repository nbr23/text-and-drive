import test from 'node:test'
import assert from 'node:assert/strict'
import { nightfall } from './sunset.js'

test('a run starts at sunset, darkens steadily and stays dark', () => {
  assert.equal(nightfall(0), 0)
  assert.equal(nightfall(30), 0)
  for (let time = 31; time <= 150; time++) assert.ok(nightfall(time) > nightfall(time - 1))
  assert.equal(nightfall(150), 1)
  assert.equal(nightfall(600), 1)
})
