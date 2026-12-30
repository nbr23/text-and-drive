import * as T from 'three'
import { cell, curve, sample, spot } from './sculpture.js'

const { lerp } = T.MathUtils
const joint = 2
const chinHeight = 66
const chinRow = 505
const pixelsPerUnit = 27.5
const facePixels = 25.5
const profilePixels = 23.9
const earPixel = 268
const beardRow = 300
const headDepth = 3.5
const beardedSkull = [
  [-186, 0.3, 0.3, 0.3], [-181, 2.2, 2.2, 2.7], [-164, 4.2, 4.2, 5.2], [-130, 6.2, 6.2, 7.7], [-85, 7.6, 7.7, 9.5],
  [-35, 8.4, 8.6, 10.4], [8, 8.6, 8.8, 10.6], [50, 8.5, 8.75, 10.5], [95, 8.3, 8.7, 10.3], [130, 8, 8.7, 10],
  [165, 7.8, 7.8, 9.8], [200, 7.6, 7.9, 9.5], [235, 7.5, 8.1, 9], [275, 7.45, 8.3, 8.4], [295, 7.4, 8.5, 8],
  [325, 7.4, 8.9, 7.4], [360, 7.2, 8.9, 6.8], [385, 7, 8.8, 6.2], [420, 6.7, 8.8, 5.4], [470, 5.7, 8.3, 4.4],
  [500, 3.8, 7, 3], [506, 1, 4, 1],
]
const jaw = [[295, 7.4], [325, 7.1], [360, 6.6], [385, 6.2], [420, 5.4], [470, 4], [500, 2.3], [506, 0.6]]
const shavenSkull = beardedSkull.map(([row, width, front, back]) =>
  [row, row > beardRow ? sample(jaw, row)[1] : width, front - (row > 460 ? 0.6 : 0), back])
const nose = [[95, 0], [130, 0.5], [165, 0.8], [200, 1.5], [235, 2.2], [275, 2.6], [295, 1.4], [325, 0.2], [340, 0]]
const lookAngles = [0, 7, 15, 26, 40, 54, 66]
const faceTurns = [...lookAngles.slice(1).reverse().map((angle) => -angle), ...lookAngles]
const sideTurns = [66, 82, 100, 118, 134]
const napeTurns = [134, 150, 165, 180, 195, 210, 226]
const bobRings = [
  [30, 8.7, 10.7, 1], [130, 9, 10.9, 1], [235, 9.4, 11.2, 1], [330, 9.8, 11, 1], [420, 10, 10.4, 1], [480, 9.6, 9.6, 0.9],
  [470, 7.4, 8, 0.5], [330, 7.6, 9, 0.5], [150, 7.4, 8.6, 0.5],
]
const ponytail = [
  [80.5, -5, 2, 90], [81, -8.8, 1.9, 110], [79.5, -11.6, 2.8, 140], [74, -13.4, 3.4, 190], [66, -13.8, 3.2, 260],
  [59, -12.8, 2.2, 320], [54, -12, 0.3, 350],
]
const hatEdges = { cap: 62, hardhat: 50, beanie: 78 }

function height(row) {
  return chinHeight + (chinRow - row) / pixelsPerUnit
}

function sideways(z) {
  return Math.min(425, earPixel - z * profilePixels)
}

function scaled(body, size) {
  const place = (point) => {
    const [x, y, z] = point.at
    point.at = [x * size, 64 + (y - 64) * size, 2 + (z - 2) * size]
    return point
  }
  return {
    grid: (across, down, point, flip) => body.grid(across, down, (i, j) => place(point(i, j)), flip),
    blob: ([x, y, z], radii, paint) => body.blob(
      [x * size, 64 + (y - 64) * size, 2 + (z - 2) * size], radii.map((radius) => radius * size), joint, paint,
    ),
  }
}

function hairSpot(dx, dy, dz) {
  return spot('nape', cell / 2 + (dx + dz * 0.3) * 110, 170 - dy * 100)
}

function crownSpot(bald, x, z, row) {
  if (bald) return spot('face', cell / 2 + x * 13, 8 + (8 - row) * 0.35)
  return spot('nape', cell / 2 + x * 19, 150 + z * 9 + (8 - row) * 0.9)
}

function addSkull(body, skull, bald) {
  const views = [
    ['face', faceTurns, (x) => cell / 2 + x * facePixels],
    ['profile', sideTurns, (x, z) => sideways(z)],
    ['nape', napeTurns, (x) => cell / 2 - x * pixelsPerUnit],
    ['profile', sideTurns.map((angle) => 360 - angle).reverse(), (x, z) => sideways(z)],
  ]
  const brow = skull.findIndex(([row]) => row > 0)
  for (const [view, turns, across, crown] of views.flatMap((view) => [[...view, true], [...view, false]])) {
    const rings = crown ? skull.slice(0, brow + 1) : skull.slice(brow)
    body.grid(turns.length - 1, rings.length - 1, (i, j) => {
      const [row, width, front, back] = rings[j]
      const angle = turns[i] * Math.PI / 180
      const x = curve(angle, 0.86) * width
      const plain = curve(angle + Math.PI / 2, 0.86) * (Math.cos(angle) > 0 ? front : back)
      let z = plain
      if (view === 'face') {
        z += sample(nose, row)[1] * Math.exp(-((x / 1.9) ** 2))
        z -= 0.9 * Math.exp(-(((Math.abs(x) - 3.4) / 1.8) ** 2) - ((row - 165) / 26) ** 2)
      }
      const hairline = view === 'face' && j === (crown ? brow : 0) ? 30 * Math.max(0, 1 - (x / 6.5) ** 2) : 0
      return {
        at: [x, height(row - hairline), headDepth + z],
        uv: crown ? crownSpot(bald, x, plain, row) : spot(view, across(x, plain), row),
        shade: row > 420 ? lerp(1, 0.55, (row - 420) / 86) : 1,
        joints: [joint],
      }
    })
  }
}

function addEars(body) {
  for (const side of [-1, 1]) {
    body.grid(8, 4, (i, j) => {
      const tilt = i / 8 * 2 * Math.PI
      const reach = j / 4
      const px = earPixel + 40 * reach * Math.cos(tilt)
      const row = 235 + 88 * reach * Math.sin(tilt)
      const flare = px > earPixel ? 0.6 * (1 - reach ** 3) : 0
      return {
        at: [side * (7.5 + 1.1 * (1 - reach ** 4) + flare), height(row), headDepth + (earPixel - px) / profilePixels],
        uv: spot('profile', px, row),
        joints: [joint],
      }
    }, side < 0)
  }
}

function addBob(body) {
  const views = [
    ['profile', [96, 108, 121, 134], (x, z) => Math.max(330, sideways(z))],
    ['nape', napeTurns, (x) => cell / 2 - x * 24],
    ['profile', [226, 239, 252, 264], (x, z) => Math.max(330, sideways(z))],
  ]
  for (const [view, turns, across] of views) {
    body.grid(turns.length - 1, bobRings.length - 1, (i, j) => {
      const [row, width, back, shade] = bobRings[j]
      const angle = turns[i] * Math.PI / 180
      const x = curve(angle, 0.86) * width
      const z = curve(angle + Math.PI / 2, 0.86) * back
      return {
        at: [x, height(row), headDepth + z],
        uv: spot(view, across(x, z), Math.min(row, 440)),
        shade,
        joints: [joint],
      }
    })
  }
}

function addPonytail(body) {
  body.grid(8, ponytail.length - 1, (i, j) => {
    const [y, z, radius, row] = ponytail[j]
    const angle = i / 8 * 2 * Math.PI
    const upright = j < 3 ? 0.4 : 0
    return {
      at: [Math.sin(angle) * radius, y + Math.cos(angle) * radius * upright, z + Math.cos(angle) * radius * (1 - upright)],
      uv: spot('nape', cell / 2 + Math.sin(angle) * 100, row),
      shade: j === 1 ? 0.4 : 1,
      joints: [joint],
    }
  })
}

function addHat(body, skull, hat) {
  const edge = hatEdges[hat]
  const roomy = hat === 'hardhat' ? 1.13 : hat === 'beanie' ? 1.07 : 1.05
  const rings = skull.filter(([row]) => row < edge - 12)
  rings.push(sample(skull, edge))
  if (hat === 'beanie') rings.splice(-1, 0, sample(skull, 12), sample(skull, 14))
  const rim = rings.length
  const lip = (j) => hat === 'beanie' && j >= rim - 2 ? 0.7 : 0
  body.grid(20, rim, (i, j) => {
    const [row, width, front, back] = rings[Math.min(j, rim - 1)]
    const angle = i / 20 * 2 * Math.PI
    const grow = j === rim ? 0.94 : roomy
    const extra = j === rim ? 0 : 0.35 + lip(j)
    const depth = Math.cos(angle) > 0 ? front : back
    return {
      at: [
        curve(angle, 0.9) * (width * grow + extra),
        height(row) + (j === rim ? 0 : 0.7 * (roomy - 1) * 12),
        headDepth + curve(angle + Math.PI / 2, 0.9) * (depth * grow + extra),
      ],
      uv: spot('hat', (0.5 - Math.abs(i / 20 - 0.5)) * 2 * cell, (row + 186) / (edge + 186) * cell),
      shade: j === rim ? 0.4 : 1,
      joints: [joint],
    }
  })
  if (hat !== 'beanie') addBrim(body, sample(skull, edge), hat, roomy)
}

function addBrim(body, [row, width, front, back], hat, roomy) {
  const cap = hat === 'cap'
  const spread = cap ? 1.15 : Math.PI
  const sides = cap ? 12 : 20
  const profile = [[0, 0.3], [1, 0], [1, -0.5], [0, -0.2]]
  body.grid(sides, 3, (i, j) => {
    const angle = (i / sides * 2 - 1) * spread
    const [out, rise] = profile[j]
    const forward = Math.max(0, Math.cos(angle))
    const reach = out * (cap ? 7.5 * Math.sqrt(Math.max(0, 1 - (angle / spread) ** 2)) : 1.4 + 2.6 * forward ** 3)
    const depth = Math.cos(angle) > 0 ? front : back
    return {
      at: [
        curve(angle, 0.9) * (width * roomy + 0.3 + reach * (cap ? 0.15 : 1)),
        height(row) + rise - (cap ? out * (1.2 + 1.6 * Math.sin(angle) ** 2) : 0),
        headDepth + curve(angle + Math.PI / 2, 0.9) * (depth * roomy + 0.3) + (cap ? reach : reach * Math.cos(angle)),
      ],
      uv: spot('hat', cell / 2 + Math.sin(angle) * 200, 200 + out * 200),
      shade: j < 2 ? 1 : 0.45,
      joints: [joint],
    }
  })
}

export function addHead(sculpted, { beard, cut, hat, headSize = 1 }) {
  const body = scaled(sculpted, headSize)
  const skull = beard ? beardedSkull : shavenSkull
  addSkull(body, skull, cut === 'bald')
  addEars(body)
  if (cut === 'bob') addBob(body)
  if (cut === 'pony') addPonytail(body)
  if (cut === 'bun') body.blob([0, 85, -9], [5, 5, 4.6], hairSpot)
  if (cut === 'puffs') for (const side of [-1, 1]) body.blob([side * 8.5, 88, -2], [5, 5.2, 5], hairSpot)
  if (hat) addHat(body, skull, hat)
}
