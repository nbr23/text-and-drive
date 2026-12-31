import * as T from 'three'
import { vehicleSizes } from './simulation.js'
import { batch, box, glowTexture, surface } from './street.js'
import { brightenAtNight, shadowMaterial } from './sunset.js'

const glass = 0x292635
const trim = 0x211e26
const chrome = 0xc8c3b9
const amber = 0xff941c
const red = 0xf52216
const unlitRed = 0x5a1a1c
const sides = [-1, 1]
const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 12)
const tire = new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateZ(Math.PI / 2)
const disc = new T.CircleGeometry(0.5, 16)
const pane = new T.PlaneGeometry()
const arch = new T.RingGeometry(0.49, 0.59, 12, 1, 0, Math.PI)
const rollBar = new T.TorusGeometry(0.41, 0.075, 5, 12, Math.PI)

function corners([y, width, back, front, cut]) {
  const x = width / 2
  return [
    [-x + cut, y, front], [x - cut, y, front], [x, y, front - cut], [x, y, back + cut],
    [x - cut, y, back], [-x + cut, y, back], [-x, y, back + cut], [-x, y, front - cut],
  ]
}

function panel(group, color, a, b, c, d) {
  const geometry = new T.PlaneGeometry()
  geometry.attributes.position.array.set([...c, ...d, ...a, ...b])
  geometry.computeVertexNormals()
  box(group, 0, 0, 0, 1, 1, 1, color).geometry = geometry
}

function shell(group, color, ...sections) {
  let lower = corners(sections[0])
  for (const section of sections.slice(1)) {
    const upper = corners(section)
    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8
      panel(group, color, lower[i], lower[next], upper[i], upper[next])
    }
    lower = upper
  }
  for (const [a, b, c, d] of [[0, 1, 7, 2], [7, 2, 6, 3], [6, 3, 5, 4]]) {
    panel(group, color, lower[a], lower[b], lower[c], lower[d])
  }
}

function windowPane(group, a, b, c, d) {
  const stops = [[1, 0x382a36], [0.89, 0x91585a], [0.73, 0x544056], [0.32, 0x312e41], [0, 0x171822]]
  const geometry = new T.PlaneGeometry(1, 1, 1, stops.length - 1)
  const colors = []
  for (const [i, [t, tint]] of stops.entries()) {
    for (let axis = 0; axis < 3; axis++) {
      geometry.attributes.position.setComponent(i * 2, axis, T.MathUtils.lerp(a[axis], c[axis], t))
      geometry.attributes.position.setComponent(i * 2 + 1, axis, T.MathUtils.lerp(b[axis], d[axis], t))
    }
    const color = new T.Color(tint)
    colors.push(...color, ...color)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  box(group, 0, 0, 0, 1, 1, 1, glass).geometry = geometry
}

function windows(group, paint, base, roof, open = false) {
  const lower = corners(base)
  const upper = corners(roof)
  for (const i of open ? [7, 0, 1] : lower.keys()) {
    const next = (i + 1) % 8
    const points = [lower[i], lower[next], upper[i], upper[next]]
    if (i % 2) panel(group, paint, ...points)
    else windowPane(group, ...points)
  }
}

function cabin(group, paint, base, roof) {
  windows(group, paint, base, roof)
  const [y, width, back, front, cut] = roof
  shell(group, paint, roof, [y + 0.08, width - 0.14, back + 0.1, front - 0.1, cut])
}

function spokes(count) {
  const geometry = new T.RingGeometry(0.14, 0.46, count * 3)
  geometry.setIndex(Array.from(geometry.index.array).filter((_, i) => Math.floor(i / 6) % 3 === 0))
  return geometry
}

const alloy = spokes(5)
const steel = spokes(8)

function axle(group, z, width, radius, rim = steel) {
  const diameter = radius * 2
  for (const side of sides) {
    const x = side * width / 2
    box(group, x - side * 0.11, radius, z, 0.28, diameter, diameter, 0x17151b).geometry = tire
    function face(offset, size, color, geometry = disc) {
      box(group, x + side * offset, radius, z, size, size, 0, color, undefined, side * Math.PI / 2).geometry = geometry
    }
    face(0.012, diameter, 0x0c0a10, arch)
    face(0.033, diameter * 0.71, chrome)
    face(0.036, diameter * 0.62, 0x3a343d)
    face(0.039, diameter * 0.71, chrome, rim)
    face(0.042, diameter * 0.25, 0x978d88)
  }
}

function plate(group, y, z) {
  const out = Math.sign(z)
  box(group, 0, y, z, 0.45, 0.185, 0.03, trim)
  box(group, 0, y, z + out * 0.017, 0.4, 0.145, 0.012, 0xffebbf)
  box(group, 0, y + 0.045, z + out * 0.025, 0.39, 0.025, 0.008, 0x45668c)
  for (const x of [-0.07, 0.07]) box(group, x, y - 0.015, z + out * 0.025, 0.105, 0.047, 0.008, 0x55454a)
}

function headlights(group, x, y, z, width, height) {
  group.userData.headlight = [x, y, z]
  for (const side of sides) {
    box(group, side * x, y, z, width + 0.045, height + 0.05, 0.075, trim)
    box(group, side * x, y, z + 0.04, width, height, 0.03, 0xffdb96)
    box(group, side * x, y + 0.01, z + 0.06, width * 0.86, height * 0.55, 0.02, 0xfff8df)
    box(group, side * (x + width * 0.41), y, z + 0.065, width * 0.18, height, 0.025, amber)
  }
}

function highBrakeLight(group, y, z, width, height, depth) {
  box(group, 0, y, z, width, height, depth, unlitRed)
  group.userData.highBrakeLight = { y, z: z - depth / 2, width, height }
}

function grille(group, y, z, width, height, bars, border = chrome) {
  box(group, 0, y, z, width, height, 0.08, border)
  box(group, 0, y, z + 0.04, width - 0.07, height - 0.07, 0.04, 0x17151b)
  const step = (height - 0.07) / (bars + 1)
  for (let i = 1; i <= bars; i++) {
    box(group, 0, y - height / 2 + 0.035 + i * step, z + 0.065, width - 0.09, step * 0.34, 0.02, 0xa69d98)
  }
}

function cockpit(group, paint) {
  windows(group, paint, [0.99, 1.71, -1, 1.06, 0.08], [1.45, 1.54, -0.6, 0.5, 0.065], true)
  box(group, 0, 1.45, 0.47, 1.54, 0.055, 0.07, paint)
  box(group, 0, 1, -0.12, 1.55, 0.04, 1.85, trim)
  box(group, 0, 1.07, -0.92, 1.56, 0.15, 0.56, 0x32232a)
  for (const side of sides) {
    const x = side * 0.42
    box(group, x, 1.18, -0.34, 0.6, 0.41, 0.2, 0xb77850).rotation.x = -0.16
    box(group, x, 1.42, -0.39, 0.34, 0.2, 0.16, 0xe0ab79)
    box(group, x, 1.14, -0.72, 0.55, 0.76, 0.3, trim).geometry = rollBar
  }
}

function passengerCar(group, paint, style) {
  const classic = style === 'sedan'
  const open = style === 'convertible'
  const belt = classic ? 1.06 : 0.99
  shell(group, paint,
    [0.22, 1.62, -2.07, 2.03, 0.12], [0.37, 1.84, -2.16, 2.16, 0.16],
    [belt - 0.15, 1.84, -2.12, 2.09, 0.13], [belt - 0.06, 1.78, -2.08, 2.03, 0.14],
    [belt, 1.69, -1.67, 1.24, 0.12])
  if (open) cockpit(group, paint)
  else {
    const rear = classic ? -1.5 : -1.65
    const roof = classic ? 1.48 : 1.4
    cabin(group, paint, [belt, 1.7, rear, 1.19, 0.095], [roof, 1.46, -0.91, classic ? 0.62 : 0.45, 0.1])
    for (const side of sides) {
      box(group, side * 0.79, (belt + roof) / 2, -0.13, 0.045, 0.45, 0.105, trim).rotation.z = side * 0.28
      box(group, side * 0.922, 0.63, -0.13, 0.01, 0.41, 0.016, trim)
    }
    if (classic) highBrakeLight(group, belt + 0.032, rear + 0.022, 0.36, 0.065, 0.07)
  }

  for (const side of sides) {
    const x = side * 0.922
    box(group, x, 0.4, 0, 0.033, 0.075, 1.95, classic ? trim : paint)
    box(group, x, belt - 0.21, open ? -0.5 : 0.1, 0.03, 0.048, 0.2, trim)
    if (!open) box(group, x, belt - 0.21, -0.88, 0.03, 0.048, 0.2, trim)
    box(group, side * 0.851, belt, -0.16, 0.024, 0.027, 2.79, classic ? chrome : trim)
    box(group, side * 0.935, belt + 0.045, 0.84, 0.25, 0.1, 0.16, trim)
    box(group, side * 0.958, belt + 0.08, 0.86, 0.2, 0.09, 0.14, paint)
    box(group, x, 0.69, 1.87, 0.02, 0.06, 0.155, amber)
    box(group, x, 0.74, -1.9, 0.02, 0.13, 0.18, 0xb31c1b)
  }
  for (const z of [-1.36, 1.35]) axle(group, z, 1.84, 0.34, classic ? steel : alloy)
  if (style === 'sportSedan') {
    for (const side of sides) box(group, side * 0.58, 1, -1.93, 0.08, 0.15, 0.12, trim)
    box(group, 0, 1.08, -1.95, 1.68, 0.06, 0.24, paint)
    highBrakeLight(group, 1.08, -2.07, 0.5, 0.06, 0.02)
  }
  carBumpers(group, paint, classic)
}

function carBumpers(group, paint, classic) {
  for (const end of sides) {
    const z = end * 2.16
    box(group, 0, 0.52, z, 1.65, 0.24, 0.11, paint)
    box(group, 0, 0.58, z + end * 0.055, 1.66, 0.055, 0.02, classic ? chrome : trim)
    plate(group, 0.49, z + end * 0.06)
  }
  box(group, 0, 0.345, 2.15, 1.32, 0.11, 0.06, trim)
  if (classic) grille(group, 0.78, 2.125, 0.68, 0.23, 3)
  else {
    grille(group, 0.74, 2.125, 0.59, 0.17, 1, trim)
    for (const side of sides) box(group, side * 0.63, 0.42, 2.22, 0.19, 0.07, 0.02, 0xffdc91)
  }
  headlights(group, 0.574, classic ? 0.79 : 0.75, 2.11, classic ? 0.41 : 0.49, classic ? 0.16 : 0.12)
  box(group, 0, 0.79, -2.136, 1.59, 0.244, 0.07, classic ? 0x5a2027 : trim)
  group.userData.taillight = [0.6, 0.79, -2.18]
  for (const side of sides) {
    if (classic) {
      box(group, side * 0.575, 0.79, -2.18, 0.43, 0.18, 0.03, red)
      box(group, side * 0.575, 0.83, -2.2, 0.43, 0.055, 0.02, 0xff753e)
      box(group, side * 0.375, 0.79, -2.205, 0.08, 0.18, 0.02, 0xffddac)
    } else {
      for (const x of [0.47, 0.68]) {
        box(group, side * x, 0.79, -2.18, 0.18, 0.18, 0, red, undefined, Math.PI).geometry = disc
        box(group, side * x, 0.79, -2.19, 0.105, 0.105, 0, 0xff6331, undefined, Math.PI).geometry = disc
      }
      const exhaust = box(group, side * 0.58, 0.25, -2.1, 0.15, 0.24, 0.12, 0x918888)
      exhaust.geometry = cylinder
      exhaust.rotation.x = Math.PI / 2
      box(group, side * 0.58, 0.25, -2.225, 0.115, 0.085, 0, trim, undefined, Math.PI).geometry = disc
    }
  }
  box(group, 0, 0.8, -2.19, 0.126, 0.074, 0.022, chrome)
}

function pickup(group, paint, { width, length }, crew) {
  const end = length / 2
  const back = end - (crew ? 4.08 : 3.36)
  const bed = end + back
  const accent = crew ? 0xaba08d : trim
  shell(group, paint,
    [0.39, width - 0.14, -end + 0.13, end - 0.15, 0.12],
    [0.59, width, -end + 0.03, end - 0.07, 0.09],
    [0.96, width, -end + 0.03, end - 0.07, 0.09])
  shell(group, paint, [0.96, width, back, end - 0.07, 0.09],
    [1.25, width, back, end - 0.07, 0.09], [1.34, width - 0.12, back, end - 0.24, 0.08])
  cabin(group, paint, [1.34, width - 0.13, back, end - 1.17, 0.09],
    [1.91, width - 0.32, back + 0.04, end - 1.68, 0.095])
  const center = back - bed / 2
  box(group, 0, 0.965, center, width - 0.23, 0.02, bed - 0.14, 0x2d282f)
  box(group, 0, 1.13, -end + 0.08, width - 0.22, 0.41, 0.12, paint)
  highBrakeLight(group, 1.91, back, 0.46, 0.08, 0.085)
  box(group, 0, 1.34, -end + 0.06, width - 0.12, 0.06, 0.14, trim)
  box(group, 0, 1.12, -end, 0.37, 0.1, 0.06, trim)
  box(group, 0, 0.84, -end, width - 0.42, crew ? 0.09 : 0.18, 0.05, accent)
  box(group, 0, 0.83, -end - 0.035, 0.18, 0.09, 0.025, chrome)
  for (const side of sides) {
    const x = side * width / 2
    box(group, x - side * 0.065, 1.14, center + 0.044, 0.13, 0.36, bed + 0.06, paint)
    box(group, x - side * 0.065, 1.34, center, 0.14, 0.06, bed, trim)
    box(group, x, 0.94, back, 0.015, 0.74, 0.025, trim)
    box(group, x, 0.64, 0, 0.025, crew ? 0.15 : 0.08, length - 0.32, accent)
    box(group, x, 0.44, 0, 0.23, 0.1, length - 3.06, accent)
    box(group, x, 1.14, back + (crew ? 1.38 : 0.41), 0.03, 0.07, 0.24, chrome)
    if (crew) {
      box(group, x - side * 0.11, 1.63, back + 1.1, 0.045, 0.59, 0.12, trim).rotation.z = side * 0.165
      box(group, x, 0.96, back + 1.1, 0.025, 0.58, 0.023, trim)
      box(group, x, 1.14, back + 0.33, 0.03, 0.07, 0.24, chrome)
    }
    box(group, x, 1.47, end - 1.59, 0.29, 0.18, 0.16, trim)
    box(group, x + side * 0.04, 1.53, end - 1.57, 0.22, 0.11, 0.16, accent)
    const lx = side * (width / 2 - 0.15)
    box(group, lx, 0.98, -end, 0.205, 0.55, 0.06, 0x742228)
    box(group, lx, 1.03, -end - 0.04, 0.155, 0.37, 0.04, red)
    box(group, lx, 0.8, -end - 0.04, 0.155, 0.071, 0.04, 0xffe5b9)
    box(group, x, 1.02, -end + 0.14, 0.027, 0.37, 0.14, red)
  }
  group.userData.taillight = [width / 2 - 0.15, 1.03, -end]
  for (const direction of sides) {
    const z = direction * end
    box(group, 0, 0.55, z, width - 0.07, 0.22, 0.14, chrome)
    box(group, 0, 0.64, z + direction * 0.04, width - 0.05, 0.08, 0.1, trim)
    plate(group, 0.55, z + direction * 0.075)
    axle(group, direction * (end - 0.99), width, 0.43, crew ? alloy : steel)
  }
  grille(group, 0.97, end - 0.055, 1.06, 0.54, crew ? 2 : 5)
  if (crew) box(group, 0, 0.97, end + 0.03, 0.096, 0.5, 0.045, chrome)
  box(group, 0, 1, end + 0.054, 0.17, 0.086, 0.024, 0x31527a)
  headlights(group, 0.738, 1.054, end - 0.04, 0.338, 0.208)
  for (const side of sides) box(group, side * 0.74, 0.833, end, 0.33, 0.084, 0.065, amber)
}

function driver() {
  const group = new T.Group()
  const round = new T.SphereGeometry(0.5, 10, 8)
  box(group, 0.42, 1.21, -0.05, 0.5, 0.43, 0.34, 0x426080).geometry = round
  box(group, 0.42, 1.51, -0.04, 0.25, 0.31, 0.27, 0xd7956d).geometry = round
  box(group, 0.42, 1.59, -0.08, 0.28, 0.21, 0.29, 0x372523).geometry = round
  box(group, 0.42, 1.54, 0.07, 0.22, 0.06, 0.06, trim)
  for (const x of [0.23, 0.61]) {
    box(group, x, 1.22, 0.26, 0.12, 0.13, 0.49, 0xd7956d).rotation.x = 0.14
  }
  return batch(group)
}

function sign(text, background, color) {
  const ctx = surface(512, 96)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 512, 96)
  ctx.font = '70px anton'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(text, 256, 50, 482)
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function clearanceLights(group, y, z, color) {
  for (let i = -2; i <= 2; i++) {
    box(group, i * 0.46, y, z, 0.135, 0.075, 0.075, color)
  }
}

function cargoBox(group, { width, length }, semi, label) {
  const end = length / 2
  const depth = length - (semi ? 4.9 : 2.65)
  const center = -end + depth / 2
  const stripe = semi ? 0x9c3427 : 0x24506a
  box(group, 0, 2.47, center, width, 2.74, depth, semi ? 0xdfd8c6 : 0xf1ede1)
  box(group, 0, 2.42, -end, width - 0.2, 2.51, 0.04, 0x645c5b)
  box(group, 0, 2.42, -end - 0.025, width - 0.29, 2.42, 0.04, 0xc4bfb6)
  box(group, 0, 2.59, -end - 0.085, 1.78, 0.36, 0, 0xffffff, label, Math.PI)
  clearanceLights(group, 3.75, -end, red)
  if (semi) {
    box(group, 0, 2.42, -end - 0.05, 0.03, 2.45, 0.035, trim)
    for (const side of sides) {
      box(group, side * 0.29, 2.42, -end - 0.05, 0.065, 2.45, 0.05, 0x887e76)
      box(group, side * 0.41, 1.62, -end - 0.065, 0.32, 0.065, 0.03, trim)
      for (const y of [1.42, 2.37, 3.41]) {
        box(group, side * 1.02, y, -end - 0.06, 0.24, 0.1, 0.045, 0x817677)
      }
    }
  } else {
    for (let i = 1; i < 8; i++) box(group, 0, 1.21 + i * 0.3, -end - 0.05, 2.14, 0.025, 0.025, 0x938c87)
    box(group, 0, 1.42, -end - 0.07, 0.32, 0.13, 0.07, trim)
  }
  for (const side of sides) {
    const x = side * width / 2
    box(group, x, 1.17, center, 0.05, 0.15, depth, chrome)
    box(group, x, 1.45, center, 0.04, 0.26, depth, stripe)
    box(group, x, 1.68, center, 0.04, 0.055, depth, stripe)
    box(group, x + side * 0.02, 2.67, center, depth * 0.8, depth * 0.16, 0, 0xffffff, label, side * Math.PI / 2)
    box(group, x, 3.78, center, 0.05, 0.12, depth, chrome)
    for (const z of [-end + 0.06, -end + depth - 0.06]) box(group, x, 2.47, z, 0.06, 2.74, 0.12, chrome)
    for (let i = 0; i < 10; i++) {
      box(group, x + side * 0.03, 1.17, -end + (i + 0.5) * depth / 10, 0.023, 0.075, depth / 20, 0xba281c)
    }
    box(group, side * 0.81, 0.72, -end + 0.1, 0.12, 0.74, 0.14, trim)
    box(group, side * 0.86, 0.88, -end, 0.63, 0.32, 0.12, trim)
    for (const x of [0.69, 0.89, 1.08]) {
      box(group, side * x, 0.89, -end - 0.07, 0.145, 0.145, 0, x > 1 ? amber : red, undefined, Math.PI).geometry = disc
    }
    box(group, side * 1.02, 0.54, -end + 0.56, 0.4, 0.76, 0.08, trim)
  }
  group.userData.taillight = [0.8, 0.89, -end - 0.07]
  box(group, 0, 0.37, -end, width - 0.12, 0.15, 0.16, chrome)
  for (let i = -2; i <= 2; i++) box(group, i * 0.46, 0.37, -end - 0.085, 0.23, 0.075, 0.02, 0xba281c)
  plate(group, 0.8, -end - 0.05)
}

function truck(group, paint, size, semi, label) {
  const { length, width } = size
  const end = length / 2
  const back = end - (semi ? 4.41 : 2.45)
  const front = end - (semi ? 1.76 : 0.1)
  box(group, 0, 0.78, 0, 1.76, 0.48, length - 0.1, trim)
  cargoBox(group, size, semi, label)
  shell(group, paint,
    [0.57, 2.23, back, front, 0.09], [1.84, 2.28, back, front, 0.1],
    [1.96, 2.21, back, front - 0.03, 0.12])
  cabin(group, paint, [1.96, 2.21, back, front - 0.03, 0.12], [2.86, 2.15, back, front - 0.25, 0.12])
  box(group, 0, 2.41, front - 0.14, 0.06, 0.94, 0.06, trim).rotation.x = -0.24
  box(group, 0, 2.85, front - 0.15, 2.25, 0.14, 0.37, paint)
  clearanceLights(group, 2.91, front + 0.03, amber)
  if (semi) {
    shell(group, paint, [0.68, 2.24, front - 0.12, end - 0.08, 0.12], [1.33, 2.26, front, end - 0.08, 0.16])
    shell(group, paint, [1.3, 1.48, front - 0.08, end - 0.07, 0.07], [1.84, 1.31, front - 0.06, end - 0.16, 0.1])
    shell(group, paint, [2.86, 2.21, back, back + 1.5, 0.1], [3.48, 2.1, back, back + 0.91, 0.11])
    grille(group, 1.24, end - 0.05, 1.25, 1.16, 10)
    box(group, 0, 1.24, end + 0.04, 0.055, 1.1, 0.03, chrome)
  } else {
    shell(group, 0xd9d6ca, [2.94, 2.09, back, front - 0.37, 0.09], [3.55, 2.16, back, back + 0.69, 0.1])
    grille(group, 1.21, end - 0.075, 1.26, 0.71, 5, trim)
    box(group, 0, 1.49, end - 0.006, 1.26, 0.075, 0.045, chrome)
  }
  for (const side of sides) {
    const x = side * 1.14
    box(group, side * 1.094, 2.42, back + 0.5, 0.09, 1.01, 0.99, paint)
    box(group, x, 1.69, front - 1.22, 0.06, 0.085, 0.26, chrome)
    box(group, x, 1.33, (front + back) / 2, 0.035, 0.08, front - back - 0.19, chrome)
    box(group, side * 1.22, 2.27, front - 0.33, 0.32, 0.055, 0.075, trim)
    box(group, side * 1.32, 2.36, front - 0.33, 0.18, 0.52, 0.16, trim)
    if (semi) {
      box(group, side * 1.2, 2.49, back + 0.19, 0.16, 2.65, 0.16, chrome).geometry = cylinder
      box(group, side * 1.2, 1.87, back + 0.19, 0.23, 1.48, 0.22, 0x908989).geometry = cylinder
      const tank = box(group, side * 0.96, 0.79, back + 0.96, 0.52, 1.72, 0.52, chrome)
      tank.geometry = cylinder
      tank.rotation.x = Math.PI / 2
    }
    const step = semi ? front - 0.59 : back + 0.32
    for (const y of [0.53, 0.75]) box(group, x, y, step, 0.22, 0.08, 0.58, chrome)
  }
  box(group, 0, 0.56, end - 0.02, width - 0.14, 0.27, 0.16, chrome)
  box(group, 0, 0.47, end + 0.06, width - 0.17, 0.052, 0.03, trim)
  plate(group, 0.57, end + 0.065)
  headlights(group, 0.87, semi ? 1.07 : 0.96, end - 0.055, 0.38, 0.23)
  axle(group, end - 1.16, 2.28, 0.52)
  axle(group, -end + 1.62, width, 0.52)
  if (semi) {
    axle(group, -end + 2.83, width, 0.52)
    axle(group, end - 4.95, width, 0.52)
    axle(group, end - 6.14, width, 0.52)
  }
}

function busSign(group, school, label, z) {
  const direction = Math.sign(z)
  const rotation = direction > 0 ? 0 : Math.PI
  box(group, 0, 2.88, z + direction * 0.018, school ? 1.34 : 1.83, 0.32, 0, 0xffffff, label, rotation)
  for (const side of sides) {
    if (school) {
      box(group, side * 0.89, 2.88, z, 0.44, 0.25, 0.05, trim)
      for (const [x, color] of [[0.79, amber], [0.99, red]]) {
        box(group, side * x, 2.88, z + direction * 0.035, 0.164, 0.164, 0, color, undefined, rotation).geometry = disc
      }
    } else box(group, side * 1.055, 2.88, z, 0.15, 0.095, 0.06, direction > 0 ? amber : red)
  }
}

function bus(group, paint, { width, length }, school, label) {
  const end = length / 2
  const hood = school ? 1.48 : 0
  const front = end - hood
  const stripe = school ? trim : 0x245282
  const roof = school ? paint : 0xd6d0c8
  const belt = school ? 1.64 : 1.42
  shell(group, paint, [0.36, width - 0.13, -end + 0.06, front - 0.06, 0.11],
    [0.52, width, -end, front, 0.09], [belt, width, -end, front, 0.09])
  windows(group, school ? paint : trim, [belt, width, -end, front, 0.09], [2.69, width, -end, front - 0.13, 0.09])
  shell(group, roof, [2.69, width, -end, front - 0.13, 0.09], [3.05, width, -end, front - 0.13, 0.09],
    [3.21, width - 0.34, -end + 0.13, front - 0.24, 0.15])
  busSign(group, school, label, front - 0.13)
  busSign(group, school, label, -end)
  if (school) {
    shell(group, paint, [0.53, width - 0.09, front - 0.1, end - 0.07, 0.12],
      [1.23, width - 0.1, front, end - 0.11, 0.17], [1.56, 1.45, front, end - 0.15, 0.1])
    grille(group, 1.13, end - 0.068, 1.25, 0.91, 7, trim)
    box(group, 0, 1.68, -end - 0.02, 0.99, 2, 0.045, trim)
    box(group, 0, 1.68, -end - 0.045, 0.91, 1.93, 0.042, paint)
    for (const y of [1.21, 2.14]) box(group, 0, y, -end - 0.075, 0.7, 0.68, 0.025, glass)
    box(group, 0.26, 1.68, -end - 0.08, 0.21, 0.064, 0.03, trim)
  } else {
    shell(group, 0x9d9490, [3.2, 2.07, -4.5, 0.38, 0.1], [3.45, 1.85, -4.39, 0.14, 0.12])
    box(group, 0, 1.49, -end, 1.69, 0.85, 0.08, trim)
    for (let i = 0; i < 9; i++) box(group, 0, 1.14 + i * 0.085, -end - 0.05, 1.56, 0.04, 0.03, 0x938b88)
    box(group, 0, 1.24, end, width - 0.11, 0.29, 0.035, stripe)
    box(group, 0, 0.88, end, 0.19, 0.09, 0.03, chrome)
  }
  box(group, 0, (belt + 2.69) / 2, front - 0.07, 0.073, 2.72 - belt, 0.075, trim).rotation.x = -0.12
  for (const side of sides) {
    const x = side * width / 2
    box(group, side * 0.56, belt + 0.1, front, 0.87, 0.034, 0.033, trim).rotation.z = 0.1
    box(group, x, 2.27, front - 0.29, 0.29, 0.06, 0.1, trim)
    box(group, x + side * 0.095, 2.13, front - 0.29, 0.15, 0.44, 0.19, trim)
    box(group, x, belt - 0.083, -hood / 2, 0.035, 0.145, length - hood - 0.13, stripe)
    box(group, x, 0.77, -hood / 2, 0.04, school ? 0.08 : 0.32, length - hood - 0.13, stripe)
    box(group, x, 2.19, -hood / 2, 0.04, 0.044, length - hood - 0.19, school ? trim : chrome)
    if (school) box(group, x, 1.13, -hood / 2, 0.038, 0.075, length - hood - 0.13, trim)
    for (let i = 0; i <= 9; i++) {
      const offset = -end + 0.1 + i * (length - hood - 0.29) / 9
      box(group, x, (belt + 2.69) / 2, offset, 0.06, 2.73 - belt, school ? 0.11 : 0.15, school ? paint : trim)
    }
    box(group, 0, 0.53, side * end, width - 0.04, 0.235, 0.14, trim)
    box(group, 0, 0.6, side * (end + 0.07), width - 0.07, 0.034, 0.02, 0x776969)
    plate(group, 0.52, side * (end + 0.075))
    const tail = side * (width / 2 - 0.21)
    box(group, tail, 1.08, -end - 0.025, 0.24, 0.69, 0.05, trim)
    for (const [i, color] of [0xffdfaa, red, red, amber].entries()) {
      const lamp = box(group, tail, 0.84 + 0.16 * i, -end - 0.06, 0.164, 0.128, 0, color, undefined, Math.PI)
      if (school) lamp.geometry = disc
    }
  }
  group.userData.taillight = [width / 2 - 0.21, 1.08, -end - 0.06]
  headlights(group, 0.87, 0.92, end - (school ? 0.063 : 0), 0.398, 0.208)
  const door = front - (school ? 0.98 : 0.87)
  box(group, -width / 2, 1.51, door, 0.1, 2.37, 1.33, trim)
  for (const dz of [-0.312, 0.312]) {
    for (const y of [0.94, 2.07]) box(group, -width / 2 - 0.06, y, door + dz, 0.04, 1, 0.54, 0x453e49)
  }
  axle(group, end - (school ? 0.91 : 2.66), width, 0.51)
  axle(group, -end + 2.37, width, 0.51)
}

const paints = {
  sedan: [0xd6b898, 0x486075, 0x943a2b, 0x305750, 0x534b51],
  sportSedan: [0x366480, 0xb7afa0, 0xc77138],
  convertible: [0xe33128, 0xf6e5bd],
  pickup: [0xa4271b, 0x335371],
  crewCab: [0x273039, 0xe8d7b8],
  boxTruck: [0x26618a],
  semi: [0xba3524],
  schoolBus: [0xffb220],
  cityBus: [0xeee4cd],
}

export function vehicleBody(style, paint, label) {
  const model = style === 'sportSedan' ? 'sedan' : style
  const group = new T.Group()
  group.name = model
  const size = vehicleSizes[model]
  if (model === 'pickup' || model === 'crewCab') pickup(group, paint, size, model === 'crewCab')
  else if (model === 'boxTruck' || model === 'semi') truck(group, paint, size, model === 'semi', label)
  else if (model === 'cityBus' || model === 'schoolBus') bus(group, paint, size, model === 'schoolBus', label)
  else passengerCar(group, paint, style)
  return batch(group)
}

function lamps(glow, color, options) {
  return new T.SpriteMaterial({
    map: glow,
    color,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    ...options,
  })
}

export function parkedModel(rand, oversized) {
  const roll = rand()
  if (oversized) return ['boxTruck', 'semi', 'schoolBus', 'cityBus'][Math.floor(roll * 4)]
  if (roll < 0.012) return 'convertible'
  if (roll < 0.075) return 'pickup'
  if (roll < 0.14) return 'crewCab'
  return 'sedan'
}

const vehicleShadow = shadowMaterial({ value: 0 }, 0.7, 0)

export function vehicleFleet() {
  const labels = {
    schoolBus: sign('SCHOOL BUS', '#ffb220', '#211914'),
    cityBus: sign('202  CONCORD', '#1c1919', '#ffad35'),
    boxTruck: sign('PIKE MOVERS', '#215682', '#fff4dd'),
    semi: sign('KEYSTONE FREIGHT', '#9d291a', '#fff4dd'),
  }
  const bodies = {}
  for (const [style, colors] of Object.entries(paints)) {
    for (const paint of colors) {
      const body = vehicleBody(style, paint, labels[style])
      bodies[body.name] ??= []
      bodies[body.name].push(body)
    }
  }
  const driverModel = driver()
  const glow = glowTexture()
  const headlight = brightenAtNight(lamps(glow, 0xffce78))
  const taillight = lamps(glow, 0xff1905, { blending: T.NormalBlending, fog: false })
  const brakeHalo = lamps(glow, 0xff1408, { blending: T.NormalBlending, fog: false })
  const brakeCore = lamps(glow, 0xffa078, { fog: false })
  const brakeBar = new T.MeshBasicMaterial({ color: 0xff8468, fog: false })
  function addLight(group, light, x, y, z, width, height) {
    light.position.set(x, y, z)
    light.scale.set(width, height, 1)
    group.add(light)
  }
  function addLights(group, material, [x, y, z], width, height) {
    for (const side of sides) addLight(group, new T.Sprite(material), side * x, y, z, width, height)
  }
  function addHighBrakeLight(group, { y, z, width, height }) {
    const bar = new T.Mesh(pane, brakeBar)
    bar.rotation.y = Math.PI
    addLight(group, bar, 0, y, z - 0.01, width, height)
    addLight(group, new T.Sprite(brakeHalo), 0, y, z - 0.03, width * 2.6, 0.75)
    addLight(group, new T.Sprite(brakeCore), 0, y, z - 0.05, width * 1.8, 0.42)
  }
  function create(model, rand) {
    const choices = bodies[model]
    return choices[Math.floor(rand() * choices.length)].clone()
  }
  return {
    parked(rand, oversized = false) {
      return create(parkedModel(rand, oversized), rand)
    },
    moving(model, front) {
      const body = create(model, Math.random)
      const bodywork = body.children.find((mesh) => !mesh.material.map)
      const shadow = new T.Mesh(bodywork.geometry, vehicleShadow)
      shadow.frustumCulled = false
      body.add(shadow)
      if (model === 'convertible') body.add(driverModel.clone())
      const [x, y, z] = front ? body.userData.headlight : body.userData.taillight
      addLights(body, front ? headlight : taillight, [x, y, z + (front ? 0.1 : -0.08)], 1.08, 0.79)
      const [brakeX, brakeY, brakeZ] = body.userData.taillight
      const brakeLights = new T.Group()
      brakeLights.name = 'brakeLights'
      brakeLights.visible = false
      addLights(brakeLights, brakeHalo, [brakeX, brakeY, brakeZ - 0.1], 2.5, 1.8)
      addLights(brakeLights, brakeCore, [brakeX, brakeY, brakeZ - 0.12], 1.4, 1)
      if (body.userData.highBrakeLight) addHighBrakeLight(brakeLights, body.userData.highBrakeLight)
      body.add(brakeLights)
      return body
    },
  }
}
