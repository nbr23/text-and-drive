import * as T from 'three'
import { vehicleSizes } from './simulation.js'
import { batch, box, surface } from './street.js'

const glass = 0x292635
const trim = 0x211e26
const chrome = 0xb8ac9e
const tire = new T.CylinderGeometry(0.5, 0.5, 1, 16).rotateZ(Math.PI / 2)

function axle(group, z, width, radius) {
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.09)
    box(group, x, radius, z, 0.3, radius * 2, radius * 2, 0x110f14).geometry = tire
    box(group, x + side * 0.15, radius, z, 0.04, radius * 1.3, radius * 1.3, chrome).geometry = tire
    box(group, x + side * 0.17, radius, z, 0.025, radius * 0.8, radius * 0.8, 0x403843).geometry = tire
  }
}

function bumpers(group, width, length, height) {
  for (const end of [-1, 1]) {
    const z = end * length / 2
    box(group, 0, height - 0.28, z, width, 0.22, 0.15, trim)
    box(group, 0, height - 0.21, z + end * 0.08, width, 0.045, 0.02, chrome)
    box(group, 0, height - 0.3, z + end * 0.09, 0.46, 0.18, 0.02, 0xffe8bd)
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - 0.29)
      box(group, x, height, z, 0.5, 0.22, 0.1, end > 0 ? 0xffe2a8 : 0xfb2411)
      box(group, x, height, z + end * 0.055, 0.43, 0.08, 0.02, end > 0 ? 0xfffbe5 : 0xff7748)
      box(group, x + side * 0.21, height, z + end * 0.06, 0.08, 0.22, 0.04, 0xff8e1c)
    }
  }
}

function passengerCar(group, paint, open) {
  box(group, 0, 0.68, 0, 1.84, 0.69, 4.26, paint)
  box(group, 0, 1.04, -0.03, 1.79, 0.11, 4, paint)
  box(group, 0, 0.81, -2.16, 1.67, 0.3, 0.09, 0x39242a)
  box(group, 0, 1.04, -2.07, 1.76, 0.035, 0.14, chrome)
  box(group, 0, 0.82, 2.15, 1.7, 0.3, 0.06, trim)
  for (let i = 0; i < 6; i++) box(group, -0.15 + i * 0.06, 0.8, 2.19, 0.031, 0.098, 0.02, 0x9d8780)
  if (open) {
    box(group, 0, 1.1, 0, 1.57, 0.04, 1.95, trim)
    box(group, 0, 1.14, -1, 1.62, 0.12, 0.36, 0x312528)
    for (const side of [-1, 1]) {
      box(group, side * 0.42, 1.23, -0.34, 0.62, 0.34, 0.19, 0xc3895b)
      box(group, side * 0.42, 1.47, -0.35, 0.35, 0.24, 0.16, 0xe0ab79)
    }
  } else {
    box(group, 0, 1.29, 0, 1.63, 0.42, 1.86, glass)
    box(group, 0, 1.54, 0, 1.65, 0.1, 1.87, paint)
    box(group, 0, 1.59, 0, 1.59, 0.016, 1.85, 0xee9b64)
  }
  for (const side of [-1, 1]) {
    box(group, side * 0.89, 1.06, 0, 0.042, 0.03, 3.8, 0xff9756)
    box(group, side * 0.922, 0.93, -0.31, 0.021, 0.055, 0.25, trim)
    box(group, side * 0.97, 1.14, 0.78, 0.24, 0.12, 0.21, paint)
    box(group, side * 0.93, 0.61, 0, 0.03, 0.076, 4.11, trim)
    if (!open) {
      box(group, side * 0.922, 0.93, 0.82, 0.021, 0.055, 0.25, trim)
      box(group, side * 0.922, 0.83, 0, 0.021, 0.46, 0.021, trim)
      box(group, side * 0.81, 1.27, 0, 0.047, 0.5, 0.1, trim)
    }
    if (open && side < 0) continue
    box(group, 0, 1.27, side * 1.13, 1.58, 0.11, 0.71, glass).rotation.x = side * 0.74
    box(group, 0, 1.43, side * 0.998, 1.56, 0.015, 0.14, 0x915859).rotation.x = side * 0.74
    box(group, 0, 1.473, side * 0.955, 1.56, 0.015, 0.064, 0xe69361).rotation.x = side * 0.74
    for (const x of [-0.815, 0.815]) {
      box(group, x, 1.27, side * 1.13, 0.08, 0.12, 0.75, paint).rotation.x = side * 0.74
    }
  }
  for (const z of [-1.37, 1.37]) axle(group, z, 1.8, 0.34)
}

function pickup(group, paint, { width, length }, crew) {
  const end = length / 2
  const cab = crew ? 2.36 : 1.65
  const back = end - 1.48 - cab
  const bed = end + back
  box(group, 0, 0.7, 0, width, 0.56, length - 0.08, paint)
  box(group, 0, 1.11, (back + end) / 2, width, 0.38, end - back, paint)
  box(group, 0, 1.58, back + cab / 2, 1.86, 0.64, cab, glass)
  box(group, 0, 1.94, back + cab / 2, 1.94, 0.14, cab + 0.08, paint)
  box(group, 0, 1.53, end - 1.35, 1.86, 0.1, 0.72, glass).rotation.x = 1.07
  box(group, 0, 1.8, end - 1.44, 1.84, 0.08, 0.09, 0x925959)
  box(group, 0, 1.94, back - 0.05, 0.42, 0.07, 0.05, 0xf84029)
  box(group, 0, 1.34, -end, width, 0.05, 0.14, trim)
  box(group, 0, 1.01, end, 1.21, 0.56, 0.05, trim)
  for (let i = 0; i < 4; i++) box(group, 0, 0.82 + i * 0.12, end + 0.04, 1.18, 0.05, 0.03, chrome)
  box(group, 0, 0.98, back - bed / 2, width - 0.12, 0.04, bed, trim)
  box(group, 0, 1.12, -end + 0.05, width, 0.42, 0.12, paint)
  box(group, 0, 1.21, -end - 0.02, 0.38, 0.09, 0.04, trim)
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.07)
    box(group, x, 1.14, back - bed / 2, 0.14, 0.42, bed, paint)
    box(group, x, 1.36, back - bed / 2, 0.16, 0.05, bed, trim)
    box(group, x, 1.59, back + 0.07, 0.14, 0.65, 0.17, paint)
    if (crew) box(group, x, 1.6, back + 1.04, 0.09, 0.68, 0.13, trim)
    box(group, x, 1.57, end - 1.33, 0.1, 0.1, 0.78, paint).rotation.x = 1.07
    box(group, side * 1.03, 1.42, end - 1.55, 0.3, 0.19, 0.18, trim)
    box(group, side * width / 2, 0.64, 0, 0.045, 0.12, length - 0.1, crew ? chrome : trim)
    box(group, side * width / 2, 1.19, end - 2.3, 0.04, 0.055, 0.26, chrome)
    box(group, side * width / 2, 0.47, 0, 0.24, 0.1, 2.03, trim)
  }
  for (const z of [0.93 - end, end - 0.93]) axle(group, z, width, 0.43)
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

function truck(group, paint, { width, length }, semi, label) {
  const end = length / 2
  const trailer = length - (semi ? 4.8 : 2.7)
  const z = -end + trailer / 2
  const cargo = semi ? 0xdfd8c6 : 0xf1ede1
  const stripe = semi ? 0x9c3427 : 0x24506a
  box(group, 0, 0.76, 0, 1.9, 0.55, length, trim)
  box(group, 0, 2.43, z, width, 2.82, trailer, cargo)
  box(group, 0, 2.4, -end - 0.02, width - 0.21, 2.49, 0.06, 0xbdb7ae)
  box(group, 0, 2.58, -end - 0.12, 1.96, 0.41, 0, 0xffffff, label, Math.PI)
  for (const x of [-0.84, -0.06, 0.06, 0.84]) box(group, x, 2.39, -end - 0.09, 0.045, 2.5, 0.05, chrome)
  const hood = semi ? 1.62 : 0.35
  const cab = semi ? 2.65 : 2.2
  const center = end - hood - cab / 2
  box(group, 0, 1.15, end - hood / 2, 2.25, 1.14, hood, paint)
  box(group, 0, 1.28, center, 2.28, 1.44, cab, paint)
  box(group, 0, 2.38, center, 2.2, 0.86, cab, glass)
  box(group, 0, 2.91, center, 2.3, 0.23, cab + 0.06, paint)
  box(group, 0, 2.38, end - hood, 0.07, 0.87, 0.06, trim)
  box(group, 0, 2.73, end - hood, 2.17, 0.13, 0.02, 0x694952)
  for (let i = -2; i <= 2; i++) {
    box(group, i * 0.45, 2.99, end - hood + 0.05, 0.12, 0.07, 0.1, 0xff971c)
    box(group, i * 0.52, 3.75, -end, 0.13, 0.07, 0.09, 0xef3815)
  }
  box(group, 0, 1.18, end, 1.18, 1.11, 0.07, chrome)
  for (let i = 0; i < 9; i++) box(group, 0, 0.75 + i * 0.11, end + 0.04, 1, 0.07, 0.05, trim)
  for (const side of [-1, 1]) {
    const x = side * width / 2
    box(group, x, 1.3, z, 0.04, 0.26, trailer, stripe)
    box(group, x + side * 0.02, 2.63, z, trailer * 0.83, trailer * 0.17, 0, 0xffffff, label, side * Math.PI / 2)
    box(group, x, 3.78, z, 0.05, 0.11, trailer, chrome)
    for (let i = 0; i < 10; i++) {
      box(group, x, 1.08, -end + (i + 0.5) * trailer / 10, 0.06, 0.08, trailer / 20, 0xba281c)
    }
    box(group, side * 1.1, 2.37, end - hood, 0.11, 0.88, 0.12, paint)
    box(group, side * 1.26, 2.19, end - hood - 0.12, 0.27, 0.5, 0.16, trim)
    box(group, side * 1.09, 2.4, center - 0.68, 0.12, 1, 0.97, paint)
    if (semi) box(group, side * 1.16, 2.39, center - 1.23, 0.15, 2.92, 0.15, chrome)
  }
  axle(group, end - 1.16, 2.25, 0.52)
  axle(group, -end + 1.62, width, 0.52)
  if (semi) {
    axle(group, -end + 2.83, width, 0.52)
    axle(group, end - 4.95, width, 0.52)
    axle(group, end - 6.14, width, 0.52)
  }
}

function bus(group, paint, { width, length }, school, label) {
  const end = length / 2
  const hood = school ? 1.48 : 0
  const stripe = school ? trim : 0x245282
  const roof = school ? paint : 0xc2bdb3
  box(group, 0, 1.04, 0, width, 1.27, length, paint)
  box(group, 0, 2.17, -hood / 2, width, 1.07, length - hood, glass)
  box(group, 0, 2.94, -hood / 2, width, 0.5, length - hood, roof)
  if (school) {
    box(group, 0, 1.12, end, 1.21, 0.94, 0.08, trim)
    for (let i = 0; i < 6; i++) box(group, 0, 0.8 + 0.13 * i, end + 0.05, 1.13, 0.04, 0.03, chrome)
    box(group, 0, 1.69, -end, 0.99, 1.94, 0.05, trim)
    box(group, 0, 1.69, -end - 0.04, 0.91, 1.88, 0.05, paint)
    for (const y of [1.24, 2.12]) box(group, 0, y, -end - 0.07, 0.7, 0.65, 0.04, glass)
  } else {
    box(group, 0, 3.27, -2, 2, 0.23, 4.8, 0x9d9490)
    box(group, 0, 1.72, end, width - 0.08, 1.11, 0.05, glass)
    for (let i = 0; i < 6; i++) box(group, 0, 1.13 + i * 0.08, -end, 1.53, 0.05, 0.04, trim)
  }
  for (const side of [-1, 1]) {
    const x = side * width / 2
    const z = side > 0 ? end - hood : -end
    box(group, 0, 2.92, z + side * 0.02, 1.66, 0.35, 0, 0xffffff, label, side > 0 ? 0 : Math.PI)
    box(group, 0, 2.12, z, 0.08, 1.15, 0.07, trim)
    box(group, 0, 2.57, z + side * 0.04, width - 0.1, 0.16, 0.02, 0x59424b)
    box(group, x, 2.15, end - hood - 0.34, 0.33, 0.45, 0.21, trim)
    box(group, x, 1.52, -hood / 2, 0.035, 0.14, length - hood, stripe)
    box(group, x, 0.84, -hood / 2, 0.04, school ? 0.09 : 0.3, length - hood, stripe)
    box(group, x, 2.19, -hood / 2, 0.04, 0.04, length - hood, chrome)
    for (let i = 0; i <= 9; i++) {
      const offset = -end + 0.09 + i * (length - hood - 0.18) / 9
      box(group, x, 2.18, offset, 0.06, 1.14, 0.13, school ? paint : trim)
    }
    for (const dx of [-0.99, 0.99]) {
      box(group, dx, 2.92, z, 0.2, 0.19, 0.08, school ? 0x9a2417 : 0xff9c34)
    }
  }
  box(group, -width / 2, 1.5, end - hood - 1.12, 0.1, 2.31, 1.35, trim)
  for (const dx of [-0.32, 0.32]) {
    box(group, -width / 2 - 0.06, 1.62, end - hood - 1.12 + dx, 0.04, 1.87, 0.54, 0x453e49)
  }
  axle(group, end - (school ? 1.14 : 2.66), width, 0.51)
  axle(group, -end + 2.37, width, 0.51)
}

const paints = {
  sedan: [0xd6b898, 0x486075, 0x943a2b, 0x366480, 0xe88426, 0xb7afa0, 0xe8c597, 0x534b51],
  convertible: [0xe33128, 0xf6e5bd],
  pickup: [0xa4271b, 0x335371],
  crewCab: [0x273039, 0xe8d7b8],
  boxTruck: [0x26618a],
  semi: [0xba3524],
  schoolBus: [0xffb220],
  cityBus: [0xeee4cd],
}

export function vehicleBody(model, paint, label) {
  const group = new T.Group()
  group.name = model
  const size = vehicleSizes[model]
  if (model === 'pickup' || model === 'crewCab') pickup(group, paint, size, model === 'crewCab')
  else if (model === 'boxTruck' || model === 'semi') truck(group, paint, size, model === 'semi', label)
  else if (model === 'cityBus' || model === 'schoolBus') bus(group, paint, size, model === 'schoolBus', label)
  else passengerCar(group, paint, model === 'convertible')
  bumpers(group, size.width, size.length, lampHeight(model))
  return batch(group)
}

function lampHeight(model) {
  return model === 'sedan' || model === 'convertible' ? 0.84 : 1
}

function headlightTexture() {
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

function lamps(glow, oncoming) {
  return new T.SpriteMaterial({
    map: glow,
    color: oncoming ? 0xffce78 : 0xff1905,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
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

export function vehicleFleet() {
  const labels = {
    schoolBus: sign('SCHOOL BUS', '#ffb220', '#211914'),
    cityBus: sign('202  CONCORD', '#1c1919', '#ffad35'),
    boxTruck: sign('PIKE MOVERS', '#215682', '#fff4dd'),
    semi: sign('KEYSTONE FREIGHT', '#9d291a', '#fff4dd'),
  }
  const bodies = {}
  for (const [model, colors] of Object.entries(paints)) {
    bodies[model] = colors.map((paint) => vehicleBody(model, paint, labels[model]))
  }
  const driverModel = driver()
  const glow = headlightTexture()
  const headlight = lamps(glow, true)
  const taillight = lamps(glow, false)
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
      if (model === 'convertible') body.add(driverModel.clone())
      const { length, width } = vehicleSizes[model]
      for (const side of [-1, 1]) {
        const light = new T.Sprite(front ? headlight : taillight)
        light.position.set((width / 2 - 0.29) * side, lampHeight(model), (length / 2 + 0.12) * (front ? 1 : -1))
        light.scale.set(1.5, 1.1, 1)
        body.add(light)
      }
      return body
    },
  }
}
