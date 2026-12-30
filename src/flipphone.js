import * as T from 'three'
import { batch, box } from './street.js'

const screenGreen = 0x9ccf45
const casing = 0x3a3d47
const keys = 0xc9cdd6
const hinge = -39
const openAngle = 0.35
const glowSize = 32

function glowTexture() {
  const pixels = new Uint8Array(glowSize * glowSize * 4)
  for (let i = 0; i < glowSize * glowSize; i++) {
    const x = (i % glowSize + 0.5) / glowSize * 2 - 1
    const y = (Math.floor(i / glowSize) + 0.5) / glowSize * 2 - 1
    pixels.set([255, 255, 255, 255 * Math.max(0, 1 - Math.hypot(x, y)) ** 2], i * 4)
  }
  const map = new T.DataTexture(pixels, glowSize, glowSize)
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

const screenMaterial = new T.MeshBasicMaterial({ color: screenGreen })
const glowMaterial = new T.SpriteMaterial({
  map: glowTexture(), color: screenGreen, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false,
})

export function flipPhone() {
  const phone = new T.Group()
  phone.name = 'phone'
  const base = new T.Group()
  box(base, 0, hinge + 5, 0, 1.4, 10, 6, casing)
  box(base, 0.75, hinge + 5, 0, 0.2, 8, 4.6, keys)
  const lid = new T.Group()
  box(lid, 0, -5, 0, 1, 10, 6, casing)
  batch(base)
  batch(lid)
  const screen = new T.Mesh(new T.BoxGeometry(0.2, 7.6, 5), screenMaterial)
  screen.position.set(0.6, -5, 0)
  const glow = new T.Sprite(glowMaterial)
  glow.position.set(3, -5, 0)
  glow.scale.setScalar(22)
  lid.add(screen, glow)
  lid.position.y = hinge
  lid.rotation.z = openAngle
  phone.add(base, lid)
  return phone
}

export function hold(phone, { lower, side }) {
  phone.position.set(side * -3, 0, 0)
  phone.rotation.y = side > 0 ? Math.PI : 0
  lower.add(phone)
}
