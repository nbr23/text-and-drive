import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  blockLength, blocksBehind, crosswalk, guardrailX, poles, randomSource, roadsideObstacles, signalInterval, vehicleSizes,
} from './simulation.js'
import { lampGlowMaterial, nightUniforms, streetMaterial } from './sunset.js'

export const sectionCount = blocksBehind + 4

export function surface(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

export function glowTexture() {
  const ctx = surface(128, 128)
  const halo = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  halo.addColorStop(0, '#ffffffff')
  halo.addColorStop(0.18, '#ffffff94')
  halo.addColorStop(0.37, '#ffffff39')
  halo.addColorStop(1, '#ffffff00')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(ctx.canvas)
}

function texture(source, glow = 0) {
  const map = new T.CanvasTexture(source.canvas)
  map.userData.glow = glow
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function roadTexture(rand) {
  const ctx = surface(1024, 2048)
  const raster = ctx.createImageData(1024, 2048)
  const pixels = raster.data
  for (let x = 0; x < 1024; x++) {
    const track = Math.cos(((x % 128) * Math.PI) / 64)
    const worn = Math.cos(((x - 512) * Math.PI) / 128)
    const v = 70 - 6 * track - worn * 4 + rand() * 5 - 23 * Math.pow(Math.abs(x - 512) / 512, 8)
    for (let y = 0; y < 2048; y++) {
      const i = 4 * (y * 1024 + x)
      const l = v + rand() * 37 - rand() * 41 + 2 * Math.sin(y / 50 + x / 18)
      pixels[i] = l
      pixels[i + 1] = l * 0.94
      pixels[i + 2] = l * 1.04
      pixels[i + 3] = 255
    }
  }
  ctx.putImageData(raster, 0, 0)
  for (let i = 0; i < 130; i++) {
    ctx.beginPath()
    let x = rand() * 1024,
      y = rand() * 2048
    ctx.moveTo(x, y)
    const vx = rand() * 10 - 5
    for (let j = 0; j < 20; j++) {
      x += rand() * 14 - 7 + vx
      y += rand() * 16 - 4
      ctx.lineTo(x, y)
    }
    ctx.lineWidth = rand() * 1.8
    ctx.strokeStyle = '#19141b75'
    ctx.stroke()
  }
  ctx.fillStyle = '#ffb62bc9'
  for (const x of [495, 518]) ctx.fillRect(x, 0, 11, 2048)
  ctx.fillStyle = '#fff7dac2'
  for (const x of [14, 1001]) ctx.fillRect(x, 0, 9, 2048)
  for (const x of [258, 755]) {
    for (let y = 0; y < 2048; y += 512) ctx.fillRect(x, y, 10, 206)
  }
  for (let i = 0; i < 80000; i++) {
    ctx.fillStyle = rand() > 0.55 ? '#30272550' : '#16171924'
    ctx.fillRect(rand() * 1024, rand() * 2048, rand() * 3, rand() * 6)
  }
  const map = texture(ctx)
  map.wrapT = T.RepeatWrapping
  map.repeat.y = 2.5
  return map
}

function treeTexture(rand) {
  const ctx = surface(512, 512)
  for (let i = 0; i < 64; i++) {
    const angle = i * 2.4
    const radius = Math.sqrt(rand()) * (156 + Math.sin(angle * 7) * 32)
    const x = 256 + Math.cos(angle) * radius
    const y = 254 + Math.sin(angle) * radius
    ctx.lineWidth = 5
    ctx.strokeStyle = '#3c3027'
    ctx.beginPath()
    ctx.moveTo(256, 430)
    ctx.lineTo(x, y)
    ctx.stroke()
    for (let j = 0; j < 220; j++) {
      const dx = (rand() + rand() - 1) * 72
      const dy = (rand() + rand() - 1) * 72
      const light = 25 - (dy + y * 0.2) * 0.15 + rand() * 10
      ctx.fillStyle = 'hsl(76 31% ' + light + '%)'
      ctx.fillRect(x + dx, y + dy, 3 + rand() * 8, 3 + rand() * 8)
    }
  }
  return texture(ctx)
}

const plazas = [
  ['PIKE PLAZA', '#88312a'],
  ['CONCORD SQUARE', '#244b42'],
  ['KIRKWOOD CENTER', '#293f62'],
  ['BRANDYWINE SHOPS', '#733645'],
  ['CHESTER CROSSING', '#3c5140'],
  ['MILL CREEK PLAZA', '#304060'],
  ['BROOKSIDE CENTER', '#872d23'],
  ['STANTON SQUARE', '#32483e'],
  ['LIBERTY PLAZA', '#64304c'],
  ['FAIRFAX COMMONS', '#27546a'],
  ['PENNY HILL MALL', '#854124'],
  ['PAPER MILL SHOPS', '#43592a'],
]

const shops = [
  'STEAKS & HOAGIES', 'CLEANERS', 'PIZZA', 'FAMILY PHARMACY', 'NAILS & SPA', 'CHINA WOK',
  'BEER & WINE', 'BAGELS', 'BARBER SHOP', 'SOFT PRETZELS', 'DENTAL CARE', 'PET SUPPLY',
  'ITALIAN DELI', 'VIDEO RENTAL', 'DISCOUNT SHOES', 'TAX SERVICE', 'WINGS & STEAKS',
  'DOLLAR MART', 'OPTICAL', 'TANNING', 'BAGEL & DELI', 'LAUNDROMAT', 'PIZZA & SUBS',
]

const specialties = [
  ['CHECK CASHING', '#ffcf36', '#1e3127'],
  ['DAYCARE', '#fff2b8', '#147c87', 'bold 88px Georgia'],
  ['LIQUOR', '#841b34', '#ffe3ad'],
  ['FIREWORKS', '#c02719', '#fff38c'],
  ['LAWYERS', '#192944', '#f7d386', 'bold 82px Georgia'],
  ['ICE CREAM', '#f8dec2', '#ab2951'],
]

const signs = [
  ...plazas.map(([name, color]) => [name, color, '#fff2cb', 'bold 60px Georgia']),
  ...shops.map((name, i) => [name, '#fff0cd', ['#ac2422', '#20385a', '#215343'][i % 3]]),
  ...specialties,
  ['GUN SHOP', '#252126', '#fff3dc'],
  ['USED CARS', '#b7231b', '#ffec8d'],
  ['CAR WASH', '#12569a', '#f7ffff'],
  ['HIT BY A PEDESTRIAN?', '#fff1cb', '#192944'],
  ['SUE THEM!', '#a81721', '#fff1cb'],
]

export const billboardAds = [
  'PEDESTRIAN HIT YOUR CAR? WE SUE THEM!',
  'HE IS OUR SAVIOR',
  '$9.99 DIVORCE',
  'LUCKY 7 CASINO',
  'PLAY THE LOTTERY. QUIT YOUR JOB.',
  'YOUR AD HERE. 555-0100',
]
const signColumns = 4
const signHeight = Math.ceil(signs.length / signColumns) * 128
const atlasWidth = signColumns * 512
const billboardHeight = 352
const atlasHeight = signHeight + Math.ceil(billboardAds.length / 2) * billboardHeight

function panel(x, y, width, height) {
  const plane = new T.PlaneGeometry()
  const uv = plane.attributes.uv
  const bottom = atlasHeight - y - height
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + uv.getX(i) * width) / atlasWidth, (bottom + uv.getY(i) * height) / atlasHeight)
  }
  return plane
}

export const signPanels = new Map()
for (const [i, [label]] of signs.entries()) {
  signPanels.set(label, panel(i % signColumns * 512, Math.floor(i / signColumns) * 128, 512, 128))
}
for (const [i, label] of billboardAds.entries()) {
  const y = signHeight + Math.floor(i / 2) * billboardHeight
  signPanels.set(label, panel(i % 2 * 1024, y, 1024, billboardHeight))
}

function signTexture(image) {
  const ctx = surface(atlasWidth, atlasHeight)
  ctx.fillStyle = '#31272a'
  ctx.fillRect(0, 0, atlasWidth, signHeight)
  ctx.drawImage(image, 0, signHeight)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, [label, background, ink, font]] of signs.entries()) {
    const x = (i % signColumns) * 512
    const y = Math.floor(i / signColumns) * 128
    ctx.fillStyle = background
    ctx.fillRect(x + 6, y + 5, 500, 118)
    ctx.fillStyle = ink
    ctx.font = font ?? '88px anton'
    ctx.fillText(label, x + 256, y + 66, 464)
  }
  return texture(ctx, 0.7)
}

function wallTextures(image) {
  const crop = (x, y, w, h) => {
    const ctx = surface(w, h)
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
    return texture(ctx, 0.75)
  }
  const brick = surface(768, 256)
  for (let x = 0; x < 768; x += 256) {
    for (let y = 0; y < 256; y += 32) brick.drawImage(image, 112, 21, 256, 32, x, y, 256, 32)
  }
  return {
    brick: texture(brick),
    windows: [crop(518, 1310, 500, 219), crop(67, 548, 194, 125), crop(307, 551, 160, 121)],
    liquor: crop(9, 783, 491, 238),
    garage: crop(3, 184, 506, 325),
    diner: crop(515, 1218, 506, 315),
  }
}

const cube = new T.BoxGeometry()
const flat = new T.PlaneGeometry()
const disc = new T.CircleGeometry(1, 20)
const materials = new Map()

export function box(group, x, y, z, w, h, d, color, map, rotation = 0) {
  const item = new T.Mesh(d ? cube : flat, null)
  item.position.set(x, y, z)
  item.scale.set(w, h, d || 1)
  item.rotation.y = rotation
  item.userData.color = new T.Color(color)
  item.userData.map = map
  group.add(item)
  return item
}

function lamp(...part) {
  box(...part).userData.lamp = 1
}

function beam(group, start, end, size, color) {
  const from = new T.Vector3(...start),
    to = new T.Vector3(...end)
  const center = from.clone().lerp(to, 0.5)
  const part = box(group, center.x, center.y, center.z, size, size, from.distanceTo(to), color)
  part.lookAt(to)
}

export function batch(group) {
  const buckets = new Map()
  const normal = new T.Vector3()
  for (const part of group.children) {
    const { color, map, lamp = 0 } = part.userData
    if (!buckets.has(map)) buckets.set(map, [])
    part.updateMatrix()
    const geometry = new T.BufferGeometry().copy(part.geometry).applyMatrix4(part.matrix)
    if (!geometry.hasAttribute('color')) {
      const colors = new T.BufferAttribute(new Float32Array(geometry.attributes.normal.count * 3), 3)
      for (let i = 0; i < geometry.attributes.normal.count; i++) {
        normal.fromBufferAttribute(geometry.attributes.normal, i)
        const shade = map ? 1 : 0.65 + normal.y * 0.34 - normal.x * 0.14 - normal.z * 0.21
        colors.setXYZ(i, color.r * shade, color.g * shade, color.b * shade)
      }
      geometry.setAttribute('color', colors)
    }
    const lamps = new Float32Array(geometry.attributes.position.count).fill(lamp)
    geometry.setAttribute('lamp', new T.BufferAttribute(lamps, 1))
    buckets.get(map).push(geometry)
  }
  group.clear()
  for (const [map, geometries] of buckets) {
    if (!materials.has(map)) materials.set(map, streetMaterial(map))
    group.add(new T.Mesh(mergeGeometries(geometries), materials.get(map)))
  }
  return group
}

function ground(group, x, z, w, length, color, map, y = 0.012) {
  box(group, x, y, z, w, length, 0, color, map).rotation.x = -Math.PI / 2
}

function streetLight(group, side, z, glow) {
  const x = side * 8.35
  box(group, x, 3.75, z, 0.14, 7.5, 0.14, 0x473d40)
  box(group, x, 0.55, z, 0.32, 1.1, 0.32, 0x343137)
  beam(group, [x, 7.5, z], [side * 6.85, 8.35, z], 0.12, 0x504041)
  box(group, side * 6.25, 8.35, z, 1.33, 0.14, 0.16, 0x433942)
  box(group, side * 5.5, 8.35, z, 1, 0.2, 0.53, 0x39303b)
  lamp(group, side * 5.5, 8.23, z, 0.88, 0.07, 0.49, 0xffcb75)
  box(group, side * 5.5, 8.2, z + 0.3, 3, 2.2, 0, 0xffb65c, glow)
  ground(group, side * 5.5, z, 12, 17, 0x8a5626, glow, 0.16)
}

const signalOffset = crosswalk + 3
const lampColors = [0x27ff92, 0xffa21c, 0xff3420]
const lensColors = [0x9dffd0, 0xffd860, 0xff5a40]
const signalLanes = [1.85, 5.55]
const changingShare = 0.25
const orangeSeconds = 2.6
const redSeconds = 1.3
const slowestApproach = 8

function changesOnApproach(seed, block) {
  let hash = Math.imul(seed ^ Math.imul(block, 0x9e3779b1), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32 < changingShare
}

function signal(group, side, lit) {
  const z = -signalOffset
  box(group, side * 8.5, 3.05, z, 0.19, 6.1, 0.19, 0x34303a)
  box(group, side * 5, 6, z, 7, 0.14, 0.14, 0x40373b)
  for (const lane of signalLanes) {
    const x = side * lane
    box(group, x, 5.42, z, 0.55, 1.44, 0.44, 0x241f26)
    for (let i = -1; i <= 1; i++) {
      const lens = [group, x, 5.42 + 0.44 * i, z + 0.24, 0.29, 0.3, 0.05]
      if (i + 1 === lit) lamp(...lens, lampColors[lit])
      else box(...lens, 0x46322d)
      box(group, x, 5.6 + 0.44 * i, z + 0.32, 0.4, 0.05, 0.28, 0x231d20)
    }
  }
}

function signalGlow(group, side, lit, glow) {
  const layers = [
    [disc, 0.17, 0.34, { color: lensColors[lit] }],
    [flat, 2.4, 0.3, { color: lampColors[lit], map: glow, transparent: true, depthWrite: false }],
  ]
  for (const [geometry, size, depth, options] of layers) {
    const material = new T.MeshBasicMaterial({ ...options, fog: false })
    for (const lane of signalLanes) {
      const light = new T.Mesh(geometry, material)
      light.position.set(side * lane, 5.42 + 0.44 * (lit - 1), depth - signalOffset)
      light.scale.set(size, size, 1)
      group.add(light)
    }
  }
}

function pole(group, side, z) {
  const x = side * 9.45
  box(group, x, 5.4, z, 0.22, 10.8, 0.22, 0x433134)
  for (const height of [8.7, 10.1]) {
    box(group, x, height, z, 2.6, 0.15, 0.16, 0x39272a)
    for (const dx of [-1, 1]) {
      box(group, x + dx, height + 0.1, z, 0.13, 0.32, 0.13, 0x241d24)
      for (let j = 0; j < 8; j++) {
        const p = (t) => [x + dx, height + 0.21 - 1.25 * Math.sin((t * Math.PI) / 8), z - t * 5]
        beam(group, p(j), p(j + 1), 0.036, 0x231d24)
      }
    }
  }
}

function tree(group, x, z, height, leaves, rand) {
  box(group, x, height * 0.3, z, 0.32, height * 0.6, 0.32, 0x594336)
  const color = pick([0xddd69c, 0xb3c698, 0xffcf8c, 0xb8ba91], rand)
  const width = height * (0.66 + rand() * 0.45)
  for (const angle of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    box(group, x, height * 0.68, z, width, height * 0.85, 0, color, leaves, angle)
  }
}

function guardrail(group, side) {
  const x = (offset) => side * (guardrailX + offset)
  box(group, x(0.12), 0.72, -blockLength / 2, 0.1, 0.38, blockLength, 0x78747a)
  for (const y of [0.62, 0.82]) {
    box(group, x(0.05), y, -blockLength / 2, 0.1, 0.14, blockLength, 0xc0bbb2)
  }
  for (let z = -2; z > -blockLength; z -= 4) {
    box(group, x(0.25), 0.46, z, 0.16, 0.96, 0.18, 0x655b58)
    box(group, x(0.12), 0.96, z, 0.1, 0.14, 0.16, 0xffae32)
  }
}

function roadBlock(road) {
  const group = new T.Group()
  ground(group, 0, -40, 15.4, 80, 0xffffff, road, 0)
  for (let x = -7.2; x < 7.5; x += 1.15) ground(group, x, -crosswalk, 0.65, 3, 0xe2ceb3)
  ground(group, 3.8, -crosswalk + 2.7, 7.1, 0.32, 0xe2ceb3)
  for (let j = 0; j < 10; j++) {
    for (const x of [-0.17, 0.17]) box(group, x, 0.022, -j * 8, 0.09, 0.044, 0.15, 0xffb83c)
  }
  for (const side of [-1, 1]) {
    guardrail(group, side)
    box(group, side * 10.55, 0.07, -40, 1.8, 0.14, 80, 0xb4a897)
    box(group, side * 8.7, 0.06, -40, 1.96, 0.12, 80, 0x79824f)
    box(group, side * 7.8, 0.1, -40, 0.23, 0.2, 80, 0xd7c4ab)
    for (let i = 0; i < 40; i++) {
      const z = -i * 2 - 1
      ground(group, side * 10.55, z, 1.8, 0.035, 0x615453, undefined, 0.15)
    }
    for (const offset of poles) pole(group, side, -offset)
  }
  return batch(group)
}

function pick(values, rand, except) {
  const choices = except === undefined ? values : values.filter((value) => value !== except)
  return choices[Math.floor(rand() * choices.length)]
}

function pickTenants(rand, used) {
  const neighbors = ['DAYCARE', 'CHECK CASHING'].filter((shop) => !used.has(shop))
  if (neighbors.length && !used.has('LIQUOR') && rand() < 0.24) {
    const trio = [pick(neighbors, rand), 'GUN SHOP', 'LIQUOR']
    return rand() < 0.5 ? trio.reverse() : trio
  }
  const available = shops.filter((shop) => !used.has(shop))
  const first = pick(available, rand)
  const [specialty] = pick(specialties.filter(([label]) => !used.has(label)), rand)
  const tenants = [first, pick(available, rand, first)]
  tenants.splice(Math.floor(rand() * 3), 0, specialty)
  return tenants
}

function plazaPair(rand, previous, opening) {
  const used = new Set([...previous.flat(), ...opening])
  return Array.from({ length: 2 }, () => {
    const [name] = pick(plazas.filter(([label]) => !used.has(label)), rand)
    const plaza = [name, ...pickTenants(rand, used)]
    for (const label of plaza) used.add(label)
    return plaza
  })
}

function sign(group, map, label, x, y, z, width, rotation = 0) {
  box(group, x, y, z, width, width / 4, 0, 0xffffff, map, rotation).geometry = signPanels.get(label)
}

function billboard(group, side, divider, map, label) {
  const angle = -side * 0.55
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  function part(x, y, z, w, h, d, color, texture) {
    const cx = side * 22 + x * cos + z * sin
    return box(group, cx, y, divider - x * sin + z * cos, w, h, d, color, texture, angle)
  }
  const steel = 0x50484a
  part(0, 0.5, -0.55, 1.5, 1, 1.5, 0xaea294)
  part(0, 4.5, -0.55, 0.92, 9, 0.92, steel)
  part(0, 8.2, -0.55, 14, 0.9, 0.75, steel)
  part(0, 10.65, 0, 16.18, 5.68, 0.38, 0x393139)
  part(0, 10.65, 0.21, 16, 5.5, 0, 0xffffff, map).geometry = signPanels.get(label)
  part(0, 7.72, 0.48, 16.2, 0.14, 0.96, 0x887d75)
  for (const x of [-6, -2, 2, 6]) {
    part(x, 7.6, 0.72, 0.11, 0.13, 2.3, steel)
    part(x, 7.78, 1.8, 0.86, 0.34, 0.34, 0x302d34)
  }
}

function directory(group, side, map, plaza, tall) {
  const x = side * 10.6
  const z = side === 1 ? -12.6 : -16
  const y = tall ? 4.17 : 2.55
  const width = tall ? 3.7 : 3.1
  box(group, x, y / 2, z, 0.38, y, 0.4, 0x514748)
  box(group, x, 0.42, z, 0.74, 0.84, 0.8, 0xa5917c)
  box(group, x, y, z, width + 0.08, width + 0.08, 0.4, 0x392f30)
  for (const [i, label] of plaza.entries()) {
    const row = y + (1.5 - i) * width / 4
    sign(group, map, label, x, row, z + 0.21, width)
    sign(group, map, label, x, row, z - 0.21, width, Math.PI)
  }
}

function shoppingCenter(group, side, z, setback, tenants, maps, rand) {
  const x = side * setback
  const rotation = -side * Math.PI / 2
  const height = 5.6 + rand() * 1.3
  const trim = pick([0x31574d, 0x7d3029, 0x344760, 0x7c5946], rand)
  const siding = pick([0xccad90, 0xad674e, 0xe4d5b8], rand)
  box(group, x + side * 8, height / 2, z, 16, height, 45, siding)
  box(group, x + side * 8, height / 2, z + 22.52, 16, height, 0, 0xbba298, maps.brick)
  box(group, x + side * 8, height, z, 16.6, 0.32, 45.6, trim)
  if (tenants.includes('LAWYERS')) {
    sign(group, maps.signs, 'HIT BY A PEDESTRIAN?', x + side * 8, height - 1.76, z + 22.58, 11.6)
    sign(group, maps.signs, 'SUE THEM!', x + side * 8, height - 4.21, z + 22.58, 8)
  } else sign(group, maps.signs, tenants[0], x + side * 8, height - 1.7, z + 22.58, 9)
  box(group, x - side * 0.9, 3.3, z, 2.2, 0.42, 45.2, trim)
  lamp(group, x - side * 1.92, 3.13, z, 0.18, 0.08, 45, 0xffd592)
  const raised = pick([-1, 0, 1, 2], rand)
  const windowOffset = Math.floor(rand() * maps.windows.length)
  for (const [i, tenant] of tenants.entries()) {
    const center = z + 15 - i * 15
    const windows = tenant === 'LIQUOR' ? maps.liquor : maps.windows[(i + windowOffset) % maps.windows.length]
    box(group, x - side * 0.04, 1.58, center, 14.8, 3.16, 0, 0xffe6ce, windows, rotation)
    if (i === raised) {
      box(group, x, height / 2 + 2.35, center, 1, height - 2.3, 13, siding)
      box(group, x, height + 1.2, center, 1.3, 0.28, 13.4, trim)
      sign(group, maps.signs, tenant, x - side * 0.54, 5.06, center, 11, rotation)
    } else sign(group, maps.signs, tenant, x - side * 0.16, 4.52, center, 7.6, rotation)
    box(group, x + side * 6, height + 0.55, center, 3, 1.1, 2.2, 0x76686a)
    if (windows !== maps.windows[0] && windows !== maps.liquor) {
      box(group, x - side * 0.1, 1.28, center, 0.25, 2.56, 1.8, 0x363139)
      box(group, x - side * 0.24, 1.28, center, 0.05, 2.56, 0.08, 0xc4ac95)
    }
  }
  for (const offset of [-22.5, -7.5, 7.5, 22.5]) {
    box(group, x - side * 1.6, 1.55, z + offset, 0.58, 3.1, 0.6, 0x985542)
  }
}

function roadsideShop(group, side, z, maps, rand, garage) {
  const x = side * (15 + rand() * 4)
  const wall = garage ? maps.garage : maps.diner
  const trim = garage ? 0x344969 : 0x9d352a
  const height = garage ? 6 : 4.9
  box(group, x + side * 6, height / 2, z, 12, height, 17, 0x9e7664)
  box(group, x - side * 0.02, height / 2, z, 17, height, 0, 0xffe5ce, wall, -side * Math.PI / 2)
  box(group, x + side * 6, height / 2, z + 8.52, 12, height, 0, 0xd9bfac, wall)
  box(group, x + side * 6, height, z, 13, 0.42, 18, trim)
  box(group, x + side * 6, height + 0.26, z, 13, 0.1, 18, 0xffe3bd)
}

function gasStation(group, side, z, maps) {
  const x = side * 21
  box(group, x, 5.1, z, 14, 0.85, 18, 0xe3d5b7)
  box(group, x, 5.2, z, 14.1, 0.51, 18.1, 0xbd3024)
  lamp(group, x, 4.9, z, 14.1, 0.1, 18.1, 0xffb521)
  for (const offset of [-5, 5]) {
    box(group, x, 2.4, z + offset, 0.6, 4.8, 0.6, 0xe6d8c3)
    box(group, x, 0.1, z + offset, 10, 0.2, 1.6, 0xaba098)
    for (const dx of [-3.5, 3.5]) {
      box(group, x + dx, 1.1, z + offset, 1.15, 2, 0.8, 0xcc3328)
      box(group, x + dx, 1.46, z + offset, 1.2, 0.95, 0.85, 0xe8dfc9)
      box(group, x + dx, 1.5, z + offset + 0.44, 0.86, 0.53, 0.03, 0x231e24)
      lamp(group, x + dx, 4.64, z + offset, 1.6, 0.12, 1.3, 0xffefc5)
    }
  }
  box(group, side * 36, 2.26, z, 10, 4.52, 19, 0xb88463)
  box(group, side * 31, 4.2, z, 1, 0.72, 19, 0xb72922)
  box(group, side * 30.96, 1.8, z, 18, 3.6, 0, 0xffffff, maps.windows[0], -side * Math.PI / 2)
}

function parkingRow(group, parking, x, z, halfLength, fleet, rand, occupancy = 0.43) {
  for (let i = -halfLength; i <= halfLength; i++) {
    const line = z + 3 * i
    ground(group, x, line, 5.2, 0.11, 0xe1d4b5)
    if (i === halfLength || rand() > occupancy) continue
    const car = fleet.parked(rand)
    const { width, length } = vehicleSizes[car.name]
    car.position.set(x, 0, line + 1.5)
    car.rotation.y = -Math.sign(x) * Math.PI / 2
    parking.add(car)
    ground(group, x, line + 1.5, length + 0.4, width + 0.3, 0x292327)
  }
}

const pennant = new T.PlaneGeometry()
pennant.attributes.position.setX(2, 0)
pennant.setIndex([0, 2, 1, 1, 2, 0])

function roofSigns(group, map, label, x, z, width, depth) {
  const side = Math.sign(x)
  box(group, x, 5.35, z + depth / 2, 11, 2.75, 0.3, 0x453c3a)
  box(group, x - side * width / 2, 5.35, z, 0.3, 2.75, 11, 0x453c3a)
  sign(group, map, label, x, 5.35, z + depth / 2 + 0.16, 11)
  sign(group, map, label, x - side * (width / 2 + 0.16), 5.35, z, 11, -side * Math.PI / 2)
}

function dealership(group, parking, side, z, maps, rand) {
  const x = side * 32
  box(group, x, 2.25, z, 12, 4.5, 16, 0xe3d7bf)
  box(group, x, 2, z + 8.02, 11.6, 3.4, 0, 0xffefe0, maps.windows[0])
  box(group, side * 25.98, 2, z, 15.6, 3.4, 0, 0xffefe0, maps.windows[0], -side * Math.PI / 2)
  box(group, x, 4.25, z, 13, 0.74, 17, 0xb4221c)
  box(group, x, 4.7, z, 13, 0.16, 17, 0xffda58)
  roofSigns(group, maps.signs, 'USED CARS', x, z, 13, 17)
  parkingRow(group, parking, side * 19, z, 3, maps.fleet, rand, 1)
  for (const end of [-1, 1]) {
    box(group, side * 16, 2.5, z + end * 10, 0.13, 5, 0.13, 0xbeb4a7)
    beam(group, [side * 16, 5, z + end * 10], [side * 16, 4, z], 0.04, 0x3a3437)
  }
  for (let i = 0; i < 20; i++) {
    const offset = i - 9.5
    const color = [0xff3325, 0xffeb46, 0x419bff, 0xffffff][i % 4]
    const y = 3.56 + Math.abs(offset) / 10
    box(group, side * 16, y, z + offset, 0.84, 0.88, 0, color, undefined, Math.PI / 2).geometry = pennant
  }
}

const roller = new T.CylinderGeometry(0.5, 0.5, 1, 12)

function carWash(group, side, z, maps) {
  const x = side * 26
  ground(group, x, z, 19, 21, 0x494955)
  for (const offset of [-9, -3, 3, 9]) {
    box(group, x + offset, 2, z, 0.8, 4, 14, 0xc8d9d7)
    box(group, x + offset, 0.65, z, 0.84, 1.3, 14.1, 0x237ac1)
    box(group, x + offset, 0.54, z + 7.6, 0.2, 1.08, 0.2, 0xffbd2a)
  }
  box(group, side * 16.55, 1.43, z, 0.15, 0.24, 14.1, 0x32cdd9)
  for (const offset of [-4.5, 0, 4.5]) {
    box(group, side * 16.59, 2.65, z + offset, 3.8, 1.7, 0, 0xadc8d4, maps.windows[1], -side * Math.PI / 2)
  }
  for (const bay of [-6, 0, 6]) {
    box(group, x + bay, 3.93, z + 6, 4.3, 0.12, 0.45, 0xfffada)
    for (const edge of [-1, 1]) {
      const brush = x + bay + edge * 1.85
      box(group, brush, 2, z + 4, 0.14, 4, 0.14, 0x282334)
      for (let i = 0; i < 6; i++) {
        const color = i % 2 ? 0x319dc0 : 0x27489e
        box(group, brush, 0.6 + i * 0.46, z + 4, 1.24, 0.44, 1.24, color).geometry = roller
      }
    }
  }
  box(group, x, 4.65, z, 20, 1.3, 15, 0x145293)
  box(group, x, 5.3, z, 20.1, 0.24, 15.1, 0x32cdd9)
  roofSigns(group, maps.signs, 'CAR WASH', x, z, 20, 15)
}

function cornerLot(group, parking, side, z, lot, maps, rand) {
  if (lot === 'gas') gasStation(group, side, z, maps)
  else if (lot === 'dealership') dealership(group, parking, side, z, maps, rand)
  else if (lot === 'carWash') carWash(group, side, z, maps)
  else if (lot === 'parking') {
    if (rand() < 0.55) {
      const truck = maps.fleet.parked(rand, true)
      const { width, length } = vehicleSizes[truck.name]
      truck.position.set(side * 16, 0, z)
      truck.rotation.y = rand() < 0.5 ? 0 : Math.PI
      parking.add(truck)
      ground(group, side * 16, z, width + 0.3, length + 0.4, 0x292327)
      for (const x of [14, 18]) ground(group, side * x, z, 0.12, 17, 0xe1d4b5)
    } else parkingRow(group, parking, side * 17, z, 3, maps.fleet, rand)
    parkingRow(group, parking, side * 30, z, 3, maps.fleet, rand)
    ground(group, side * 37, z, 7, 24, 0x7b824a)
    for (const offset of [-7, 0, 7]) tree(group, side * 37, z + offset, 10, maps.leaves, rand)
  } else roadsideShop(group, side, z, maps, rand, lot === 'garage')
}

function scenery(block, pair, ad, maps, parking, rand) {
  const group = new T.Group()
  ground(group, 0, -40, 400, blockLength, 0x687045, undefined, -0.04)
  const tallSide = pick([-1, 1], rand)
  let lot
  for (const side of [-1, 1]) {
    const hasBillboard = side === (block % 2 === 0 ? -1 : 1)
    const plaza = pair[side === 1 ? 1 : 0]
    const setback = 23 + rand() * 5
    const [center, corner, divider] = hasBillboard || rand() < 0.5 ? [-27, -67, -54] : [-53, -13, -26]
    if (hasBillboard) billboard(group, side, divider, maps.signs, ad)
    ground(group, side * 28, -40, 32, blockLength, 0x645b60, undefined, 0)
    directory(group, side, maps.signs, plaza, side === tallSide)
    shoppingCenter(group, side, center, setback, plaza.slice(1), maps, rand)
    parkingRow(group, parking, side * (setback - 5.3), center, 7, maps.fleet, rand)
    lot = pick(['parking', 'parking', 'gas', 'garage', 'diner', 'dealership', 'carWash'], rand, lot)
    cornerLot(group, parking, side, corner, lot, maps, rand)
    for (const offset of roadsideObstacles(side, block)) {
      if ((!hasBillboard || offset > -divider) && rand() < 0.3) {
        tree(group, side * 8.35, -offset, 6 + rand() * 3, maps.leaves, rand)
      } else streetLight(group, side, -offset, maps.glow)
    }
    for (let i = 0; i < 11; i++) {
      tree(group, side * (46 + rand() * 10), -rand() * blockLength, 11 + rand() * 10, maps.leaves, rand)
    }
    for (const z of [-3, divider, -70]) {
      if (hasBillboard && z === divider) continue
      if ((lot === 'dealership' || lot === 'carWash') && Math.abs(z - corner) <= 10) continue
      ground(group, side * 13.7, z, 2.8, 4, 0x707849)
      tree(group, side * 13.7, z, 6 + rand() * 4, maps.leaves, rand)
    }
  }
  return batch(group)
}

export function streamStreet(scene, maps, rand = Math.random) {
  const lampGlow = lampGlowMaterial(maps.glow)
  materials.set(maps.glow, lampGlow)
  const road = roadBlock(maps.road)
  const lights = lampColors.map((color, lit) => {
    const group = new T.Group()
    signal(group, 1, lit)
    batch(group)
    signalGlow(group, 1, lit, maps.glow)
    return group
  })
  const sections = Array.from({ length: sectionCount }, () => {
    const group = road.clone()
    const signal = new T.Group().add(...lights.map((light) => light.clone()))
    const parking = new T.Group()
    group.add(parking)
    scene.add(group)
    return { group, signal, parking }
  })
  function light(section, lit) {
    section.lit = lit
    section.signal.children.forEach((group, i) => { group.visible = i === lit })
  }
  function updateSignal(section, { seed, z, speed }) {
    const distance = section.index * blockLength + signalOffset - z
    if (distance < 0 || section.lit === 2 || !changesOnApproach(seed, section.index)) return
    const seconds = distance / Math.max(speed, slowestApproach)
    const lit = seconds < redSeconds ? 2 : seconds < orangeSeconds ? 1 : 0
    if (lit > section.lit) light(section, lit)
  }
  let lastRun, previous
  let opening = []
  let firstAd = 0
  return (run) => {
    lampGlow.visible = nightUniforms.night.value > 0
    const restart = run !== lastRun
    if (restart) {
      if (lastRun) firstAd = (firstAd + 1) % billboardAds.length
      lastRun = run
      previous = []
    }
    const first = Math.floor(run.z / blockLength) - blocksBehind
    for (let n = first; n < first + sectionCount; n++) {
      const section = sections[(n + sectionCount) % sectionCount]
      const { group, landscape } = section
      if (!restart && section.index === n) continue
      if (landscape) {
        group.remove(landscape)
        for (const mesh of landscape.children) mesh.geometry.dispose()
      }
      section.index = n
      light(section, 0)
      if (n % signalInterval !== 0) group.add(section.signal)
      else group.remove(section.signal)
      const pair = plazaPair(rand, previous, n === 0 ? opening : [])
      if (n === 0) opening = pair.map(([name]) => name)
      previous = pair
      section.parking.clear()
      const ad = billboardAds.at((n + firstAd) % billboardAds.length)
      section.landscape = scenery(n, pair, ad, maps, section.parking, rand)
      group.add(section.landscape)
      group.position.z = -n * blockLength
    }
    for (const section of sections) updateSignal(section, run)
  }
}

export function streets(scene, image, billboards, fleet) {
  const rand = randomSource(34)
  return streamStreet(scene, {
    road: roadTexture(rand),
    leaves: treeTexture(rand),
    signs: signTexture(billboards),
    glow: glowTexture(),
    fleet,
    ...wallTextures(image),
  })
}
