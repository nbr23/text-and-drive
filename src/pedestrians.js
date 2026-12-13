import * as T from 'three'
import { batch, box } from './street.js'

const man = { chest: 41, waist: 35, hips: 36, depth: 27, stride: 148, swing: 0.36 }
const woman = { chest: 35, waist: 29, hips: 39, depth: 25, stride: 141, swing: 0.31, jaw: 13, taper: 4 }
const broad = { chest: 52, waist: 54, hips: 45, depth: 40, stride: 132, swing: 0.25 }
const child = { chest: 35, waist: 33, hips: 34, depth: 24, stride: 153, swing: 0.48, jaw: 14, kid: true }
const cream = 0xffebc9
const leather = 0x322126
const denim = 0x3e5470
const navy = 0x282d41
const gold = 0xffb337

const cast = [
  { ...man, height: 188, skin: 0x975239, hair: 0x241818, cut: 'crop', beard: true,
    top: 'track', shirt: 0x31649b, trim: cream, pants: navy },
  { ...woman, height: 162, skin: 0xf1b183, hair: 0x823b20, cut: 'pony',
    top: 'tee', shirt: 0xe65544, trim: cream, pants: denim, bag: leather },
  { ...child, height: 119, skin: 0xd98c52, hair: 0x432b1e, cut: 'cap',
    top: 'stripe', shirt: gold, trim: 0x23508b, pants: denim, shorts: true, pack: 0xc34329 },
  { ...broad, height: 181, skin: 0xe7a272, hair: 0x633f2d, cut: 'cap', beard: true,
    top: 'polo', shirt: 0x862539, trim: cream, pants: 0xbb9764, shorts: true },
  { ...woman, height: 175, skin: 0x8b4936, hair: 0x2d1d22, cut: 'bun', shades: true,
    top: 'jacket', shirt: 0xd3994b, trim: leather, pants: 0x42333d, bag: 0x78392e },
  { ...man, height: 197, waist: 32, skin: 0xf2b68a, hair: 0x452520, cut: 'swept',
    top: 'tie', shirt: 0xb4cee1, trim: 0x9c2a32, pants: 0x3b3740 },
  { ...woman, height: 154, chest: 43, waist: 41, hips: 47, depth: 33, stride: 131, skin: 0xd59066,
    hair: 0x271c20, cut: 'bob', top: 'stripe', shirt: 0x248889, trim: cream, pants: navy },
  { ...man, height: 172, skin: 0xc47549, hair: 0x2d2020, cut: 'beanie',
    top: 'hoodie', shirt: 0x985431, trim: 0x334847, pants: denim, pack: 0x655039 },
  { ...woman, height: 169, skin: 0xf3bd91, hair: 0xe9b260, cut: 'bob',
    top: 'track', shirt: 0x922656, trim: 0xffc486, pants: 0x393349 },
  { ...man, height: 177, chest: 46, waist: 42, depth: 31, skin: 0x854431, hair: 0x291d20, cut: 'hardhat',
    top: 'vest', shirt: 0xff7027, trim: 0xffed71, pants: 0x554d46 },
  { ...child, height: 132, skin: 0x975739, hair: 0x2b1a1a, cut: 'puffs',
    top: 'hoodie', shirt: 0xcc426b, trim: gold, pants: 0x563666, pack: 0x2e9293 },
  { ...man, height: 168, stride: 125, swing: 0.21, stoop: 0.15, skin: 0xe8aa85, hair: 0xbeb6a8, cut: 'bald',
    top: 'jacket', shirt: 0x64724e, trim: 0xebbe79, pants: 0x6f5140, shades: true },
  { ...woman, height: 181, skin: 0xc27c54, hair: 0x251819, cut: 'pony', swing: 0.44,
    top: 'sport', shirt: 0x37aeae, trim: cream, pants: navy, shorts: true },
  { ...broad, height: 192, skin: 0x75402c, hair: 0x22181a, cut: 'bald', beard: true,
    top: 'tee', shirt: 0xe5c28e, trim: 0x52222f, pants: denim, shades: true },
  { ...woman, height: 159, waist: 35, depth: 28, stride: 122, swing: 0.22, stoop: 0.1,
    skin: 0xe2a578, hair: 0xd3c5b3, cut: 'bun', top: 'jacket', shirt: 0x835581, trim: cream, pants: navy, bag: leather },
  { ...man, height: 182, skin: 0xf5b991, hair: 0x734729, cut: 'swept',
    top: 'hoodie', shirt: 0xa02e26, trim: 0xf3d5ad, pants: 0x504838, pack: navy },
]

const round = new T.SphereGeometry(0.5, 10, 7)
const material = new T.MeshLambertMaterial({ vertexColors: true })
const { smoothstep, damp } = T.MathUtils
const legLength = 84
const ankleHeight = 8
const soleLength = 27
const soleCenter = 6

function finish(group, side = 0) {
  batch(group)
  const [mesh] = group.children
  mesh.material = material
  if (side) {
    const { position, color } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const shade = 0.4 + 0.6 * smoothstep(side * position.getX(i), -6, 4)
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade)
    }
  }
  return group
}

function oval(group, x, y, z, w, h, d, color) {
  const mesh = box(group, x, y, z, w, h, d, color)
  mesh.geometry = round
  return mesh
}

function shape(group, color, rings) {
  const segments = rings.length - 1
  const geometry = new T.CylinderGeometry(1, 1, 1, 12, segments, false, Math.PI)
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [y, width, depth, z = 0] = rings[Math.round((0.5 - p.getY(i)) * segments)]
    p.setXYZ(i, p.getX(i) * width / 2, y, z + p.getZ(i) * depth / 2)
  }
  geometry.computeVertexNormals()
  box(group, 0, 0, 0, 1, 1, 1, color).geometry = geometry
}

function hairstyle(group, { hair, cut, trim, shirt }) {
  if (cut === 'bald') {
    shape(group, hair, [[18, 16, 12, -4], [14, 20, 15, -3.5], [10, 18, 13, -4], [6, 14, 9, -5]])
    return
  }
  const bob = cut === 'bob'
  const swept = cut === 'swept'
  shape(group, hair, [
    [swept ? 28 : 26, 8, 11, swept ? 3 : -1], [24, 17, 19], [20, 21, 23],
    [17, 21, 23, -1], [12, 19, 15, -4], [bob ? -3 : 6, bob ? 24 : 13, 10, -5],
  ])
  if (swept) oval(group, -1, 22, 7, 18, 9, 11, hair).rotation.z = 0.32
  for (const side of [-1, 1]) {
    oval(group, side * 8, 14, 2, 4, 11, 7, hair)
    if (bob) oval(group, side * 9, 9, -1, 6, 28, 17, hair).rotation.x = 0.27
    if (cut === 'puffs') oval(group, side * 10, 19, -7, 13, 14, 14, hair)
  }
  if (cut === 'bun') oval(group, 0, 22, -10, 15, 15, 15, hair)
  if (cut === 'pony') {
    oval(group, 0, 18, -12, 9, 8, 9, shirt)
    oval(group, 0, 7, -17, 12, 28, 12, hair).rotation.x = 0.29
  }
  if (cut === 'cap' || cut === 'hardhat' || cut === 'beanie') {
    const color = cut === 'hardhat' ? gold : trim
    shape(group, color, [[29, 7, 8], [26, 19, 22], [21, 23, 26], [16, 23, 26]])
    if (cut === 'beanie') shape(group, color, [[21, 24, 27], [15, 24, 27]])
    else oval(group, 0, 17, 10, 23, 2.4, 21, color).rotation.x = 0.08
  }
}

function head(style) {
  const { skin, hair, beard, shades, kid, jaw = 16 } = style
  const group = new T.Group()
  shape(group, skin, [
    [24, 9, 10], [21, 17, 19], [16, 19, 21], [12, 18, 20], [9, 18, 19, 1],
    [4, jaw, 15, 3], [1, jaw - 5, 10, 5], [0, 5, 5, 7],
  ])
  for (const side of [-1, 1]) {
    oval(group, side * 9, 10, 0, 3.3, 5.8, 4, skin)
    if (shades) {
      box(group, side * 4.3, 12, 9.1, 8.5, 4.4, 2.5, navy).rotation.y = side * 0.38
      box(group, side * 9, 13, 4, 1, 1.3, 9, leather)
    } else {
      oval(group, side * 4, 12, 9, 3.3, 1.5, 1.6, 0x311a1a).rotation.y = side * 0.44
      oval(group, side * 4, 13.8, 9, 5.2, 1.2, 1.6, hair).rotation.y = side * 0.44
    }
  }
  shape(group, skin, [[14, 2, 2, 9], [8, 3.6, kid ? 3 : 5, 11], [7, 4, 2, 10]])
  oval(group, 0, 5, 10.3, 6.8, 1.35, 1.6, 0x733732)
  if (beard) {
    shape(group, hair, [[8, 18, 16, 1], [4, 17, 17, 3], [-1, 12, 12, 5], [-3, 8, 7, 6]])
    oval(group, 0, 6, 10.5, 10, 3, 3, hair)
  }
  hairstyle(group, style)
  group.position.set(0, 65, 4)
  if (kid) group.scale.set(1.35, 1.24, 1.3)
  return finish(group)
}

function torso(style) {
  const { chest, waist, hips, depth, top, shirt, trim, pants, skin } = style
  const group = new T.Group()
  const hem = top === 'tie' ? 14 : top === 'jacket' ? 3 : 8
  const width = Math.max(waist, hips)
  const collar = top === 'track' || top === 'jacket' || top === 'polo'
  const front = depth / 2 + 1
  const middle = depth - (style.taper ?? 0)
  shape(group, pants, [
    [hem + 2, width - 3, depth - 3], [1, hips, depth, -1], [-5, hips - 2, depth - 3, -2], [-9, hips - 9, 15, -2],
  ])
  shape(group, shirt, [
    [62, 16, 17], [58, chest - 5, 21], [52, chest, depth * 0.86], [41, chest, depth, 1],
    [33, chest - 2, middle, 1], [24, waist, middle, 1], [hem + 4, width + 2, depth + 2],
    [hem, width + 4, depth + 4],
  ])
  shape(group, skin, [[73, 13, 13, 4], [64, 12, 14, 2], [59, 17, 19]])
  shape(group, collar ? shirt : trim, [[collar ? 65 : 62, 17, 19], [59, 24, 23]])
  if (top === 'stripe' || top === 'vest') {
    const band = top === 'vest' ? 5 : 8
    shape(group, trim, [[41, chest + 1, depth + 1, 1], [41 - band, chest, depth + 1, 0.5]])
    shape(group, trim, [[24, waist + 2, depth + 1, 1], [24 - band, width + 2, depth + 2, 1]])
  }
  if (top === 'tie') {
    shape(group, leather, [[16, width + 3, depth + 3], [12, width + 3, depth + 3]])
    shape(group, trim, [[61, 6, 5, 10], [55, 4, 4, 13], [42, 5, 3, front], [22, 8, 4, front], [18, 1, 2, front]])
  }
  if (top === 'track' || top === 'jacket') {
    shape(group, trim, [
      [64, 2, 3, 9], [52, 2, 3, depth * 0.43], [41, 2, 3, front],
      [33, 2, 3, middle / 2 + 1], [24, 2, 3, middle / 2 + 1], [hem, 2, 4, front + 1],
    ])
  }
  if (top === 'hoodie') {
    oval(group, 0, 55, -11, 32, 22, 21, shirt)
    oval(group, 0, 61, -3, 34, 10, 27, shirt)
    for (const side of [-1, 1]) box(group, side * 4, 54, 12, 1, 15, 1.5, cream).rotation.x = -0.26
  }
  accessories(group, style)
  return finish(group)
}

function accessories(group, { pack, bag, chest, depth, trim }) {
  if (pack) {
    const z = -depth / 2 - 6
    shape(group, pack, [[55, 19, 9, z], [49, 30, 16, z], [18, 32, 19, z], [14, 26, 14, z]])
    box(group, 0, 28, z - 9, 23, 16, 6, pack)
    box(group, 0, 35, z - 9, 23.5, 2, 6.5, trim)
    for (const side of [-1, 1]) {
      box(group, side * 12, 56, -3, 5, 6, depth, pack)
      box(group, side * 12, 44, 9, 5, 26, 5, pack).rotation.x = -0.12
    }
  }
  if (bag) {
    const x = chest / 2 - 3
    box(group, x, 46, -12, 3, 35, 3, bag).rotation.x = 0.68
    box(group, x, 46, 1, 3, 27, 3, bag).rotation.x = 0.32
    box(group, x, 58, 1, 3, 3, 11, bag)
    box(group, x, 23, -15, 12, 21, 26, bag)
    box(group, x + 1, 30, -15, 13, 8, 27, bag)
    box(group, x + 8, 26, -15, 1, 5, 5, gold)
  }
}

function arm(style, side) {
  const { chest, depth, shirt, trim, skin, top } = style
  const upper = new T.Group()
  const lower = new T.Group()
  const long = ['hoodie', 'jacket', 'track', 'tie'].includes(top)
  const sleeve = top === 'vest' ? navy : shirt
  const width = 12 + (depth - 24) * 0.27
  const cuff = long ? 32 : 20
  if (!long) shape(upper, skin, [[-9, width, width + 1], [-23, width - 2, width], [-33, 9, 10]])
  if (top === 'sport') {
    oval(upper, 0, -6, 0, 12, 25, 14, skin)
  } else {
    shape(upper, sleeve, [
      [5, 7, 9], [2, width + 1, 15], [-6, width + 3, width + 5],
      [3 - cuff, width + 1, width + 3], [-cuff, width + 2, width + 3],
    ])
    if (top === 'polo' || top === 'stripe' || top === 'tee') {
      shape(upper, trim, [[-17, width + 2, width + 4], [-20, width + 3, width + 4]])
    }
  }
  shape(lower, long ? shirt : skin, [
    [4, width - 2, width - 2], [-3, width, width + 1], [-10, width - 1, width],
    [-23, long ? 10 : 6, long ? 11 : 7], [-26, 7, 8],
  ])
  if (top === 'track') {
    box(upper, side * (width / 2 + 1), -14, 0, 1.5, 32, 4, trim)
    box(lower, side * (width / 2 - 1), -10, 0, 1.5, 24, 4, trim).rotation.z = -side * 0.06
  }
  shape(lower, skin, [[-22, 6, 7], [-29, 6, 9], [-37, 5, 8, 1], [-40, 4, 5, 1]])
  oval(lower, -side * 2, -31, 4, 4, 8, 4, skin).rotation.x = -0.29
  upper.position.set(side * chest / 2, 52, 0)
  lower.position.y = -30
  finish(upper, side).add(finish(lower, side))
  return { upper, lower }
}

function leg(style, side) {
  const { hips, pants, shorts, skin, top, trim } = style
  const thigh = new T.Group()
  const shin = new T.Group()
  const foot = new T.Group()
  const width = hips / 2
  const sport = top === 'sport'
  const hem = sport ? -19 : shorts ? -36 : -43
  const boots = ['tie', 'jacket', 'vest'].includes(top)
  shape(thigh, pants, [
    [6, width - 7, 12], [-5, width, 22, -1], [hem + 8, width - 2, 20],
    [hem, width - 1, 18],
  ])
  if (shorts) {
    shape(thigh, skin, [[hem + 6, 15, 17], [-36, 12, 14], [-43, 10, 11]])
    shape(shin, skin, [[2, 10, 11], [-6, 12, 13, -1], [-13, 13, 15, -2], [-32, 8, 10], [-41, 8, 9]])
    oval(shin, 0, 0, 0, 13, 16, 15, skin)
    shape(shin, cream, [[-26, 11, 13, -1], [-38, 10, 12]])
    shape(shin, trim, [[-28, 11, 13, -0.8], [-30, 11, 13, -0.8]])
  } else {
    shape(shin, pants, [
      [7, width - 6, 12], [3, width - 2, 18, 1], [-2, width - 1, 18], [-6, width - 3, 16, -1], [-14, width - 2, 19, -2],
      [-33, width - 5, 15, -1], [-36, width - 2, 17], [-40, width - 3, 16],
    ])
  }
  const upper = top === 'vest' ? 0x965024 : boots ? leather : navy
  shape(foot, upper, [[5, 11, 14], [0, 13, 17, 1], [-3, 13, 24, 5], [-5.5, 13, soleLength, soleCenter]])
  shape(foot, boots ? 0x241c23 : cream, [
    [-5, 13.5, soleLength, soleCenter], [-ankleHeight, 13.5, soleLength, soleCenter],
  ])
  if (!boots) box(foot, side * 6, -2, 4, 1.4, 2, 12, trim).rotation.x = 0.3
  thigh.position.x = side * hips / 4
  shin.position.y = foot.position.y = -legLength / 2
  finish(thigh, side).add(finish(shin, side))
  shin.add(finish(foot, side))
  return { thigh, shin, foot }
}

function step({ thigh, shin, foot, side }, phase, style, height, walking, hit) {
  const swing = smoothstep(phase, 0.52, 1)
  const toe = smoothstep(phase, 0.365, 0.59) * (1 - smoothstep(phase, 0.59, 0.86))
  const heel = 1 - smoothstep(phase, 0, 0.09) + smoothstep(phase, 0.84, 1)
  const pitch = (0.9 * toe - 0.21 * heel) * walking
  const pivot = soleCenter + Math.sign(pitch) * soleLength / 2
  const sin = Math.sin(pitch)
  const cos = Math.cos(pitch)
  const forward = (0.205 - phase + swing) * style.stride * walking + pivot * (1 - cos) - ankleHeight * sin
  const drop = height - (ankleHeight * cos + pivot * sin + walking * 4 * Math.sin(Math.PI * swing))
  const bend = Math.acos(Math.min(1, Math.hypot(forward, drop) / legLength))
  const reach = Math.atan2(forward, drop) + bend
  thigh.rotation.x = (-reach + hit * side * 3) * (1 - hit)
  thigh.rotation.z = hit * side * (style.chest / 2 - style.hips / 4) / legLength
  shin.rotation.x = (2 * bend + hit * 2) * (1 - hit)
  foot.rotation.x = (pitch + reach - 2 * bend) * (1 - hit)
}

function swingArm({ upper, lower, side }, style, sway, hit) {
  const swing = side * sway * style.swing
  const carrying = style.bag && side > 0
  const shoulder = carrying ? 0.28 + swing * 0.2 : 0.11 + swing
  const elbow = style.top === 'sport' ? 0.91 : 0.35
  upper.rotation.x = (shoulder + hit * 5) * (1 - hit)
  upper.rotation.z = side * (0.11 + 0.45 * hit) * (1 - hit)
  lower.rotation.x = (carrying ? -1.53 : swing * 0.5 - elbow) * (1 - hit)
}

function pedestrian(style, index) {
  const group = new T.Group()
  const hips = new T.Group()
  const body = torso(style)
  const face = head(style)
  group.add(hips)
  hips.add(body)
  body.add(face)
  const limbs = [-1, 1].map((side) => {
    const limb = { side, ...arm(style, side), ...leg(style, side) }
    body.add(limb.upper)
    hips.add(limb.thigh)
    return limb
  })
  const height = style.height / 100
  const scale = height / (style.kid ? 188 : 180)
  const stride = style.stride * scale
  group.scale.setScalar(scale)
  let lastActor, lastX, lastTime, phase, walking

  function pose(person, time) {
    const { x, z, velocity, hit } = person
    const direction = Math.sign(velocity)
    const facing = direction * Math.PI / 2
    if (lastActor !== person) {
      phase = (index * 0.38) % 1
      group.rotation.y = facing
      walking = person.wait > 0 ? 0 : 1
      lastActor = person
    } else if (time > lastTime) {
      const distance = Math.abs(x - lastX)
      const dt = time - lastTime
      phase = (phase + distance / stride) % 1
      walking = damp(walking, distance || hit ? 1 : 0, 14, dt)
      group.rotation.y = damp(group.rotation.y, facing, 10, dt)
    }
    lastX = x
    lastTime = time
    const angle = phase * 2 * Math.PI
    const motion = walking * (1 - hit)
    const sway = Math.cos(angle) * motion
    const bounce = Math.cos(2 * angle + 0.38)
    const glance = smoothstep(Math.sin(time * 1.5 + index * 2.4), 0.6, 1) * direction * (1 - hit)
    hips.position.y = 91.3 - motion * 2.75 * (style.stride / 145) ** 2 * (1 + bounce)
    const lean = (style.stoop ?? 0.045) + 0.016 * bounce * motion
    body.rotation.set(lean, sway * 0.13, -0.043 * Math.sin(angle) * motion)
    face.rotation.set(-lean * 0.7, -sway * 0.09 - glance * 0.58, -body.rotation.z * 0.8)
    for (const limb of limbs) {
      swingArm(limb, style, sway, hit)
      const cycle = limb.side < 0 ? (phase + 0.5) % 1 : phase
      step(limb, cycle, style, hips.position.y, walking, hit)
    }
    const ground = 0.12 * smoothstep(Math.abs(x), 7.43, 7.95)
    const lift = 8 * hit * (1 - hit) + hit * scale * (style.chest / 2 + style.depth / 8 + 4.5)
    group.position.set(x - direction * hit * 2, ground + 0.015 + lift, -z)
    group.rotation.x = hit * 2.5 * Math.PI
    return ground
  }

  return { group, pose, height, width: style.chest * scale }
}

export function pedestrians(count, random = Math.random) {
  const people = Array.from({ length: count }, (_, i) => pedestrian(cast[i % cast.length], i))
  for (let i = people.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1))
    const person = people[i]
    people[i] = people[other]
    people[other] = person
  }
  return people
}
