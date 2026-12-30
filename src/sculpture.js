import * as T from 'three'
import { surface } from './street.js'

export const cell = 512
const { clamp, lerp } = T.MathUtils
const columns = 6
const rows = 2
const bleed = 6
const sheet = {
  face: [0, 0], profile: [1, 0], nape: [0, 1], hand: [1, 1],
  chest: [2, 0], back: [3, 0], sleeve: [4, 0],
  legFront: [2, 1], legBack: [3, 1], shoe: [4, 1],
  hat: [5, 0], bag: [5, 1],
}

export function atlas([head, clothes], extras) {
  const ctx = surface(columns * cell / 2, rows * cell / 2)
  ctx.drawImage(head, 0, 0, cell, cell)
  ctx.drawImage(clothes, cell, 0, cell * 1.5, cell)
  for (const { name, image, across, column, row } of extras) {
    const [left, top] = sheet[name]
    const size = image.naturalWidth / across
    ctx.drawImage(image, column * size, row * size, size, size, left * cell / 2, top * cell / 2, cell / 2, cell / 2)
  }
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function spot(name, x, y) {
  const [column, row] = sheet[name]
  return [
    (column + clamp(x, bleed, cell - bleed) / cell) / columns,
    1 - (row + clamp(y, bleed, cell - bleed) / cell) / rows,
  ]
}

export function sample(table, key) {
  const ascending = table[0][0] < table.at(-1)[0]
  let i = 1
  while (i < table.length - 1 && (ascending ? table[i][0] < key : table[i][0] > key)) i++
  const [from, to] = [table[i - 1], table[i]]
  const amount = clamp((key - from[0]) / (to[0] - from[0]), 0, 1)
  return from.map((value, j) => lerp(value, to[j], amount))
}

export function curve(angle, power) {
  const value = Math.sin(angle)
  return Math.sign(value) * Math.abs(value) ** power
}

export function halves(sides) {
  const turns = []
  for (const half of [0, 0.5]) {
    for (let i = 0; i <= sides / 2; i++) turns.push({ turn: half + i / sides, half })
  }
  return turns
}

function smoothSeams({ position, normal }) {
  const sums = new Map()
  const keys = []
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((n) => Math.round(n * 100)).join()
    keys.push(key)
    if (!sums.has(key)) sums.set(key, new T.Vector3())
    sums.get(key).add(new T.Vector3().fromBufferAttribute(normal, i))
  }
  for (const sum of sums.values()) sum.normalize()
  keys.forEach((key, i) => normal.setXYZ(i, ...sums.get(key)))
}

export function sculpture() {
  const position = []
  const uv = []
  const color = []
  const skinIndex = []
  const skinWeight = []
  const index = []

  function vertex({ at, uv: [u, v], shade = 1, joints: [first, second = first, amount = 0] }) {
    position.push(...at)
    uv.push(u, v)
    color.push(shade, shade, shade)
    skinIndex.push(first, second, 0, 0)
    skinWeight.push(1 - amount, amount, 0, 0)
  }

  function grid(across, down, point, flip = false) {
    const start = position.length / 3
    for (let j = 0; j <= down; j++) {
      for (let i = 0; i <= across; i++) vertex(point(i, j))
    }
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const a = start + j * (across + 1) + i
        const b = a + across + 1
        if (flip) index.push(a, a + 1, b, b, a + 1, b + 1)
        else index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }

  function tube(rings, sides, side, place) {
    grid(sides, rings.length - 1, (i, j) => {
      const turn = i / sides
      const point = place(rings[j], (turn - 0.5) * 2 * Math.PI, turn)
      point.at[0] *= side
      return point
    }, side > 0)
  }

  function blob([x, y, z], [width, height, depth], joint, paint, { power = 1, sides = 10 } = {}) {
    grid(sides, 6, (i, j) => {
      const angle = i / sides * 2 * Math.PI
      const drop = j / 6 * Math.PI
      const rim = Math.abs(curve(drop, power))
      const [dx, dy, dz] = [
        curve(angle, power) * rim, curve(drop + Math.PI / 2, power), curve(angle + Math.PI / 2, power) * rim,
      ]
      return {
        at: [x + dx * width, y + dy * height, z + dz * depth],
        uv: paint(dx, dy, dz),
        shade: 0.85 + 0.15 * dy,
        joints: [joint],
      }
    })
  }

  function geometry() {
    const result = new T.BufferGeometry()
    result.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    result.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    result.setAttribute('color', new T.Float32BufferAttribute(color, 3))
    result.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndex, 4))
    result.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeight, 4))
    result.setIndex(index)
    result.computeVertexNormals()
    smoothSeams(result.attributes)
    return result
  }

  return { grid, tube, blob, geometry }
}
