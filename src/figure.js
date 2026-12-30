import * as T from 'three'
import { dyeing } from './dyes.js'
import { addHead } from './head.js'
import { atlas, cell, curve, halves, sample, sculpture, spot } from './sculpture.js'
import { shadowMaterial, sunsetMaterial } from './sunset.js'

const { clamp, lerp, smoothstep } = T.MathUtils
const jointNames = ['hips', 'torso', 'head']
const limbNames = ['upper', 'lower', 'thigh', 'shin', 'foot']
const pelvisJoint = 0
const torsoJoint = 1
const headJoint = 2
const shoulderHeight = 52
const bags = { red: [0, 0], olive: [1, 0], teal: [2, 0], navy: [0, 1], black: [1, 1], brown: [2, 1] }
const hats = { blue: [0, 0], cream: [1, 0], knit: [0, 1], yellow: [1, 1] }
const standingCollars = ['track', 'jacket', 'polo', 'tie']
const ribbedHems = ['track', 'jacket', 'hoodie']
const shortSleeves = ['tee', 'polo']

function thickness(depth) {
  return clamp(depth / 27, 0.88, 1.25)
}

function addShell(body, rings, front, back, joint, scoop = 0) {
  const turns = halves(20)
  body.grid(turns.length - 1, rings.length - 1, (i, j) => {
    const [y, width, depth, z, v, shade = 1] = rings[j]
    const { turn, half } = turns[i]
    const angle = (turn - 0.25) * 2 * Math.PI
    const dip = j < 2 ? scoop * Math.max(0, Math.cos(angle)) ** 2 : 0
    return {
      at: [curve(angle, 0.85) * width / 2, y - dip * 40, z + curve(angle + Math.PI / 2, 0.85) * depth / 2],
      uv: spot(half ? back : front, (turn - half) * 2 * cell, (v + dip) * cell),
      shade,
      joints: [joint],
    }
  })
}

function torsoRings({ chest, waist, hips, depth, bust = 0, top, neck }) {
  const width = Math.max(waist, hips)
  const collar = standingCollars.includes(top)
    ? [[66.5, 1.3, 2.3, 2.2, 0.01, 0.6], [67, 3.3, 4.3, 2.2, 0.012], [62.5, 5, 6, 1, 0.05, 0.85], [60, 10, 7, 0, 0.08, 0.95]]
      .map(([y, w, d, ...rest], i) => [top === 'polo' || top === 'tie' ? y - 2 + i * 0.5 : y, neck * 2 + w, neck * 2 + d, ...rest])
    : [[60, neck * 2 - 1, neck * 2 - 0.5, 1, 0.005, 0.7], [60.8, neck * 2 + 2, neck * 2 + 2.5, 1, 0.01], [59.4, neck * 2 + 9, neck * 2 + 6, 0, 0.06]]
  const hem = ribbedHems.includes(top)
    ? [
      [14, width + 2.5, depth + 1, 0, 0.86], [10.5, width + 4, depth + 2, 0, 0.92],
      [9, width + 1.5, depth, 0, 0.94, 0.75], [4, width + 1.5, depth, 0, 1, 0.9],
    ]
    : top === 'tie'
      ? [[14, width + 2, depth, 0, 0.86], [9, width + 1.5, depth, 0, 0.93], [4, width + 1.5, depth, 0, 1]]
      : [[14, width + 2, depth + 1, 0, 0.86], [4, width + 2.5, depth + 2, 0, 1]]
  return [
    ...collar, [57.5, chest * 0.83, depth * 0.76, -0.5, 0.12], [53.5, chest - 1, depth * 0.83, -0.5, 0.19],
    [47, chest - 1.5, depth - 2.5 + bust, bust * 0.5, 0.3], [40, chest - 2, depth + bust * 1.4, 0.5 + bust * 0.7, 0.42],
    [31, lerp(chest, waist, 0.45) - 1.5, depth - 1, 0.5, 0.57], [22, waist + 1.5, depth - 1, 0.5, 0.72],
    ...hem, [4.2, width - 5, depth - 5, 0, 1, 0.4],
  ]
}

function addTorso(body, style, rings) {
  const { hips, depth, top } = style
  const seatDepth = 22 * thickness(depth)
  addShell(body, [
    [5, hips - 2, seatDepth - 3, 0, 0.05, 0.6], [0, hips * 0.6, seatDepth - 2, -0.6, 0.1, 0.8],
    [-6, hips * 0.42, seatDepth - 5, -1, 0.16, 0.7], [-10, hips * 0.3, seatDepth * 0.45, -1, 0.2, 0.5], [-12, 3, 3, -1, 0.22, 0.4],
  ], 'legFront', 'legBack', pelvisJoint)
  addShell(body, rings, 'chest', 'back', torsoJoint, standingCollars.includes(top) ? 0 : 0.075)
  if (top === 'hoodie') addHood(body, style)
}

function hoodSpot(dx, dy) {
  return spot('back', cell / 2 + dx * 180, 200 - dy * 80)
}

function addHood(body, { chest, neck }) {
  body.blob([0, 57.5, -neck - 3], [chest * 0.31, 6.5, 6.5], torsoJoint, hoodSpot)
  body.blob([0, 60, -1], [neck + 4, 3.4, neck + 4.5], torsoJoint, hoodSpot)
}

function addNeck(body, { neck }) {
  body.grid(12, 3, (i, j) => {
    const [y, grow, z, shade] = [[76, 0, 1.2, 0.45], [68, 0, 1.4, 0.6], [62, 0.6, 1, 0.85], [54, 3.6, 0, 0.9]][j]
    const angle = i / 12 * 2 * Math.PI
    const radius = neck - 1.2 + grow
    return {
      at: [Math.sin(angle) * radius, y, z + Math.cos(angle) * radius],
      uv: spot('hand', 240 + 60 * Math.cos(angle), 70 + j * 25),
      shade,
      joints: [torsoJoint, headJoint, [1, 0.7, 0.2, 0][j]],
    }
  })
}

const jacketArm = [
  [-13, 2, 90, 0.3, 0.3, 0.02], [-11, 3, 85, 6, 9, 0.02], [-6, 2.4, 72, 7, 10, 0.06], [-2, 0.7, 52, 7.4, 9.6, 0.1], [0.3, -3, 28, 7.2, 9, 0.16],
  [1, -8, 8, 7, 8.4, 0.24], [1, -16, 0, 6.6, 7.7, 0.38],
]
const longSleeve = [
  ...jacketArm, [1, -23, 0, 6.1, 7.2, 0.48], [1, -27, 0, 6, 7.1, 0.53], [1, -30, 0, 6.2, 7.2, 0.57],
  [1, -33, 0, 6.1, 7.1, 0.61], [1, -38, 0, 6.2, 7, 0.68], [1, -46, 0, 5.8, 6.5, 0.82], [1, -51, 0, 5.8, 6.3, 0.91],
  [1, -52.5, 0, 4.4, 5, 0.935, 0.8], [1, -56, 0, 4.2, 4.8, 1, 0.9], [1, -55.5, 0, 3, 3.6, 1, 0.4],
]
const bareForearm = [
  [1, -26, 0, 4.5, 5.1, 0.53], [1, -30, 0, 4.4, 4.9, 0.57], [1, -34, 0, 4.7, 5.2, 0.63], [1, -40, 0, 4.4, 4.9, 0.72],
  [1, -48, 0, 3.2, 4, 0.86], [1, -55, 0, 2.7, 3.8, 0.97], [1, -57, 0, 2.5, 3.7, 1],
]
const shortSleeve = [
  ...jacketArm, [1, -20, 0, 7, 8, 0.432], [1, -19.5, 0, 4.8, 5.5, 0.455, 0.6], ...bareForearm,
]
const bareArm = [
  [-13, 0, 90, 0.3, 0.3, 0.02], [-11, 1.5, 85, 4.2, 6.5, 0.02], [-6, 1, 72, 5, 7.2, 0.06], [-2, -0.5, 52, 5.4, 7, 0.1], [0.2, -4, 26, 5.2, 6.4, 0.17],
  [0.6, -9, 6, 5, 5.8, 0.26], [1, -16, 0, 4.7, 5.4, 0.38], ...bareForearm,
]

function sleeve(top) {
  if (top === 'sport') return bareArm
  return shortSleeves.includes(top) ? shortSleeve : longSleeve
}

function addArm(body, { chest, top, armSize, handSize }, side, upper) {
  const lower = upper + 1
  const shoulder = chest / 2
  body.tube(sleeve(top), 12, side, ([x, y, tilt, across, depth, v, shade = 1], angle, turn) => {
    const slope = tilt * Math.PI / 180
    const out = Math.cos(angle) * across * armSize
    const inner = smoothstep(-Math.cos(angle), 0, 1) * smoothstep(y, -50, 0)
    const elbow = clamp((-24 - y) / 13, 0, 1)
    return {
      at: [
        shoulder + x + out * Math.cos(slope), shoulderHeight + y + out * Math.sin(slope), Math.sin(angle) * depth * armSize,
      ],
      uv: spot('sleeve', turn * cell, v * cell),
      shade: shade * (1 - 0.5 * inner),
      joints: x < 1 ? [torsoJoint, upper, (Math.max(0, x + 11) / 12) ** 2] : [upper, lower, elbow],
    }
  })
  addHand(body, shoulder, side, lower, handSize)
}

const palm = [
  [5, 140, 346, 2.5], [60, 128, 368, 2.3], [120, 114, 380, 2.2], [180, 111, 378, 2.1], [240, 116, 358, 1.9],
  [300, 124, 356, 1.7], [380, 131, 350, 1.5], [440, 160, 344, 1.3], [480, 186, 322, 0.9], [490, 215, 300, 0.2],
]
const thumb = [[120, 330, 372, 1.6], [170, 345, 412, 1.7], [220, 358, 420, 1.6], [280, 366, 418, 1.4], [320, 374, 410, 1], [334, 390, 402, 0.2]]

function addHand(body, shoulder, side, joint, size) {
  for (const outline of [palm, thumb]) {
    body.tube(outline, 8, side, ([row, from, to, thickness], angle) => {
      const px = (from + to) / 2 + Math.sin(angle) * (to - from) / 2
      const curl = 3.2 * (row / cell) ** 2 + (outline === thumb ? 1.2 : 0)
      return {
        at: [shoulder + 1 + (Math.cos(angle) * thickness - curl) * size, -2.5 - row / 27 * size, (px - 240) / 27 * size],
        uv: spot('hand', px, row),
        shade: 0.8 + 0.2 * Math.cos(angle),
        joints: [joint],
      }
    })
  }
}

const seat = [[6, 14.5, 18, 0, 0.02], [0, 17.6, 22, -0.6, 0.08], [-7, 18.6, 22.2, -1, 0.15]]
const trouserLeg = [
  ...seat, [-16, 17.8, 20.6, -0.6, 0.25], [-28, 16, 18.4, 0, 0.38], [-36, 15, 17.2, 0.4, 0.45],
  [-42, 14.8, 17, 0.6, 0.5], [-48, 14.6, 16.8, 0, 0.56], [-55, 14.8, 17.2, -0.9, 0.65],
]
const cuffedLeg = [
  ...trouserLeg, [-66, 14, 16.4, -0.9, 0.78], [-74, 13.8, 16, -0.4, 0.88], [-78, 14, 16.4, 0, 0.92],
  [-79.5, 11.6, 14.2, 0, 0.94], [-83, 11.4, 14, 0, 1], [-82.5, 8, 10, 0, 1],
]
const straightLeg = [
  ...trouserLeg, [-66, 14.4, 17, -0.6, 0.78], [-76, 14.2, 17.4, 0, 0.9], [-84, 14.6, 19, 0.6, 1], [-83, 9, 12, 0.6, 1, 0.4],
]
const bareShin = [
  [-42, 11.8, 13.6, 0.6, 0.5], [-48, 11.4, 13.2, 0, 0.56], [-55, 12.2, 14.4, -1.2, 0.65], [-62, 11.4, 13.6, -1.2, 0.73],
  [-67.5, 9.8, 11.6, -0.8, 0.792], [-68, 10.6, 12.6, -0.8, 0.81], [-76, 9.4, 11.4, -0.4, 0.9], [-84, 9.4, 11.8, 0, 1],
]
const kneeShorts = [
  ...seat, [-16, 18.4, 21.5, -0.6, 0.25], [-28, 18.4, 21.5, 0, 0.38], [-36, 18.8, 22, 0.2, 0.442],
  [-35, 12.4, 14.4, 0.4, 0.46, 0.55], ...bareShin,
]
const runningShorts = [
  ...seat, [-19, 19, 22.8, -0.6, 0.272], [-18, 15.4, 18, -0.6, 0.29, 0.55], [-28, 14, 16.4, 0, 0.38], [-36, 12.6, 14.6, 0.4, 0.45],
  ...bareShin,
]

function legRings({ top, shorts }) {
  if (shorts) return top === 'sport' ? runningShorts : kneeShorts
  return top === 'track' ? cuffedLeg : straightLeg
}

function addLeg(body, style, side, thigh) {
  const { hips, depth } = style
  const center = hips / 4
  const rings = legRings(style)
  const turns = halves(16)
  const stout = thickness(depth)
  body.grid(turns.length - 1, rings.length - 1, (i, j) => {
    const [y, width, length, z, v, shade = 1] = rings[j]
    const { turn, half } = turns[i]
    const angle = turn * 2 * Math.PI
    const inner = smoothstep(-Math.cos(angle), 0.1, 1) * smoothstep(y, -60, 0)
    const taper = lerp(hips / 36, 1, smoothstep(-y, 30, 84) * 0.6)
    return {
      at: [
        side * (center + Math.cos(angle) * width / 2 * taper), y,
        z + Math.sin(angle) * length / 2 * lerp(stout, 1, smoothstep(-y, 30, 84)),
      ],
      uv: spot(half ? 'legBack' : 'legFront', (turn - half) * 2 * cell, v * cell),
      shade: shade * (1 - 0.5 * inner),
      joints: y > -7 ? [thigh, pelvisJoint, (y + 7) / 18] : [thigh, thigh + 1, clamp((-32 - y) / 20, 0, 1)],
    }
  }, side > 0)
  addShoe(body, style.shoe, center, side, thigh + 2)
}

const sneaker = [
  [5, 308, 0, 304, 336], [12, 288, 3.2, 306, 340], [40, 266, 5, 314, 350], [80, 246, 6, 319, 356],
  [130, 226, 6.3, 321, 361], [180, 198, 6, 322, 362], [225, 176, 5.4, 322, 362], [270, 155, 4.8, 322, 362],
  [320, 136, 4.6, 322, 361], [345, 146, 4.6, 322, 360], [375, 178, 4.7, 322, 360], [420, 195, 4.9, 322, 359],
  [465, 172, 4.9, 322, 357], [490, 172, 4.4, 322, 355], [502, 190, 3, 322, 352], [507, 230, 0, 322, 350],
]
const leather = sneaker.map(([px, top, width, rim, bottom]) => [px, top + 12, width * 0.93, rim, bottom - 8])
const boot = [
  [5, 330, 0, 326, 365], [12, 310, 3.4, 330, 372], [40, 272, 5.4, 334, 380], [80, 262, 6.4, 338, 388],
  [130, 260, 6.7, 338, 392], [180, 226, 6.4, 338, 390], [225, 196, 5.8, 338, 390], [270, 145, 5.3, 338, 386],
  [320, 72, 5.1, 338, 376], [345, 78, 5.1, 338, 384], [375, 90, 5.2, 338, 390], [420, 92, 5.3, 338, 383],
  [465, 93, 5.2, 338, 388], [490, 112, 4.7, 338, 386], [502, 180, 3.2, 338, 380], [507, 240, 0, 338, 376],
]
const shoes = { sneaker, leather, boot }
const shoeSection = [
  [0, 1], [0.5, 1], [1, 1], [1.06, 0.95], [1.06, 0.7], [1, 0.68], [0.96, 0.45], [0.74, 0.12], [0.36, 0], [0, 0],
]
const shoeOutline = [...shoeSection, ...shoeSection.slice(1, -1).reverse().map(([x, y]) => [-x, y]), shoeSection[0]]

function addShoe(body, kind = 'sneaker', center, side, joint) {
  const outline = shoes[kind]
  body.grid(shoeOutline.length - 1, outline.length - 1, (i, j) => {
    const [px, top, width, rim, bottom] = outline[j]
    const [across, down] = shoeOutline[i]
    const upper = down < 0.6
    const row = upper ? lerp(Math.min(top + 12, rim), rim, down / 0.68) : lerp(rim + 3, bottom, (down - 0.68) / 0.32)
    const drop = upper ? lerp(top, 322, down / 0.68) : lerp(322, 368, (down - 0.68) / 0.32)
    return {
      at: [side * (center + across * width), -92 + (368 - drop) * 27 / 502, 19.5 - (px - 5) * 27 / 502],
      uv: spot('shoe', clamp(px, 14, 498), row),
      shade: down === 1 ? 0.5 : 1,
      joints: [joint],
    }
  }, side < 0)
}

function addStrap(body, path, width, side) {
  body.grid(1, path.length - 1, (i, j) => {
    const [x, y, z] = path[j]
    return {
      at: [side * (x + (i - 0.5) * width), y, z],
      uv: spot('bag', 200 + i * 60, 20 + j / path.length * 60),
      joints: [torsoJoint],
    }
  }, side < 0)
}

function chestDepth(rings, x, y) {
  const [, width, depth, z] = sample(rings, y)
  const across = Math.min(0.95, Math.abs(x) / (width / 2))
  return [z, depth / 2 * (1 - across ** (2 / 0.85)) ** (0.85 / 2)]
}

function overShoulder(x, armSize) {
  return [[57, -11], [60.6, -8.2], [62.4, -3], [62.4, 3], [60.6, 8], [57, 10.6]].map(([y, z]) => [x, y, z * armSize])
}

function addBackpack(body, { chest, depth, armSize }, rings) {
  const x = chest * 0.3
  body.blob([0, 33, -depth / 2 - 6.5], [chest * 0.37, 20, 8], torsoJoint, (dx, dy) =>
    spot('bag', cell / 2 - dx * 250, cell / 2 - dy * 250), { power: 0.55, sides: 16 })
  const front = [[0, 50], [0, 42], [0, 34], [1.5, 27], [3.5, 22], [5, 19]].map(([out, y]) => {
    const [z, reach] = chestDepth(rings, x + out, y)
    return [x + out, y, Math.max(z + reach + 0.9, y > 48 ? 10.4 * armSize : 0)]
  })
  const path = [[x, 46, -depth / 2 - 2], ...overShoulder(x, armSize), ...front, [x + 6.5, 17, -depth / 2]]
  for (const side of [-1, 1]) addStrap(body, path, 4.6, side)
}

function addShoulderBag(body, { chest, armSize }) {
  const x = chest / 2 + 1
  body.blob([x, 21, -14], [5, 10, 12.5], torsoJoint, (dx, dy, dz) =>
    spot('bag', cell / 2 - dz * 250, cell / 2 - dy * 250), { power: 0.5, sides: 16 })
  addStrap(body, [
    [x, 30, -23], [x - 3, 44, -16], ...overShoulder(x - 7.5, armSize), [x - 6, 46, 11 * armSize], [x - 2, 34, 6], [x, 30, -4],
  ], 2.6, 1)
}

function skeleton({ chest, hips }) {
  const joints = Object.fromEntries(jointNames.map((name) => [name, new T.Bone()]))
  joints.hips.add(joints.torso)
  joints.torso.add(joints.head)
  joints.head.position.set(0, 65, 2)
  const limbs = [-1, 1].map((side) => {
    const limb = Object.fromEntries(limbNames.map((name) => [name, new T.Bone()]))
    limb.upper.position.set(side * chest / 2, shoulderHeight, 0)
    limb.lower.position.y = -30
    limb.thigh.position.x = side * hips / 4
    limb.shin.position.y = limb.foot.position.y = -42
    joints.torso.add(limb.upper)
    limb.upper.add(limb.lower)
    joints.hips.add(limb.thigh)
    limb.thigh.add(limb.shin)
    limb.shin.add(limb.foot)
    return { side, ...limb }
  })
  const bones = [...Object.values(joints), ...limbs.flatMap((limb) => limbNames.map((name) => limb[name]))]
  return { ...joints, limbs, bones }
}

function sculpt(style) {
  const body = sculpture()
  const rings = torsoRings(style)
  addTorso(body, style, rings)
  addNeck(body, style)
  addHead(body, style)
  for (const [i, side] of [-1, 1].entries()) {
    const first = jointNames.length + i * limbNames.length
    addArm(body, style, side, first)
    addLeg(body, style, side, first + 2)
  }
  if (style.pack) addBackpack(body, style, rings)
  if (style.bag) addShoulderBag(body, style)
  return body.geometry()
}

function dress({ outfit, hatColor, pack, bag }, wardrobe) {
  const extras = []
  const satchel = pack ?? bag
  if (satchel) extras.push({ name: 'bag', image: wardrobe.bags, across: 3, column: bags[satchel][0], row: bags[satchel][1] })
  if (hatColor) extras.push({ name: 'hat', image: wardrobe.hats, across: 2, column: hats[hatColor][0], row: hats[hatColor][1] })
  return atlas(wardrobe.outfits[outfit], extras)
}

const tailored = new WeakMap()

function tailor(style, wardrobe) {
  if (!tailored.has(style)) {
    tailored.set(style, { geometry: sculpt(style), map: wardrobe ? dress(style, wardrobe) : null })
  }
  return tailored.get(style)
}

export function figure(style, wardrobe) {
  const { bones, ...joints } = skeleton(style)
  const { geometry, map } = tailor(style, wardrobe)
  const ground = { value: 0 }
  const skin = new T.Skeleton(bones)
  joints.hips.updateMatrixWorld(true)
  skin.calculateInverses()
  const { uniforms, wear } = dyeing(style)
  const meshes = [sunsetMaterial(map, uniforms), shadowMaterial(ground)].map((material) => {
    const mesh = new T.SkinnedMesh(geometry, material)
    mesh.bind(skin, new T.Matrix4())
    mesh.frustumCulled = false
    return mesh
  })
  return { ...joints, meshes, ground, map, wear }
}
