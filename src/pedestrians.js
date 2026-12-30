import * as T from 'three'
import { figure } from './figure.js'
import { flipPhone, hold } from './flipphone.js'

const man = { chest: 41, waist: 35, hips: 36, depth: 27, stride: 148, swing: 0.36, neck: 6.6, armSize: 1, handSize: 1 }
const woman = {
  chest: 35, waist: 29, hips: 38, depth: 24, stride: 141, swing: 0.31, neck: 5.3, armSize: 0.86, handSize: 0.86, bust: 1.5,
  headSize: 0.95,
}
const broad = { chest: 52, waist: 52, hips: 45, depth: 38, stride: 132, swing: 0.25, neck: 8.2, armSize: 1.2, handSize: 1.08, headSize: 1.05 }
const child = {
  chest: 35, waist: 33, hips: 34, depth: 24, stride: 153, swing: 0.48, neck: 5.4, armSize: 0.88, handSize: 0.9, headSize: 1.3,
  kid: true,
}

const cast = [
  { ...man, outfit: 'tracksuit', jumpy: true, height: 188, beard: true, top: 'track' },
  { ...woman, outfit: 'coral-tee', jumpy: true, height: 162, cut: 'pony', top: 'tee', bag: 'black' },
  { ...child, outfit: 'striped-boy', height: 119, hat: 'cap', hatColor: 'blue', top: 'tee', shorts: true, pack: 'red' },
  { ...broad, outfit: 'burgundy-polo', jumpy: true, height: 181, beard: true, hat: 'cap', hatColor: 'cream', top: 'polo', shorts: true },
  { ...woman, outfit: 'mustard-jacket', jumpy: true, height: 175, cut: 'bun', top: 'jacket', shoe: 'leather', bag: 'brown' },
  { ...man, outfit: 'office-tie', height: 197, waist: 32, top: 'tie', shoe: 'leather' },
  { ...woman, outfit: 'teal-stripe', height: 154, chest: 43, waist: 41, hips: 47, depth: 33, stride: 131, neck: 6.4, armSize: 1.02,
    cut: 'bob', top: 'tee' },
  { ...man, outfit: 'rust-hoodie', height: 172, hat: 'beanie', hatColor: 'knit', top: 'hoodie', pack: 'olive' },
  { ...woman, outfit: 'magenta-track', height: 169, cut: 'bob', top: 'track' },
  { ...man, outfit: 'road-worker', jumpy: true, height: 177, chest: 46, waist: 42, depth: 31, neck: 7.4, hat: 'hardhat', hatColor: 'yellow',
    top: 'vest', shoe: 'boot' },
  { ...child, outfit: 'pink-hoodie-girl', height: 132, cut: 'puffs', top: 'hoodie', pack: 'teal' },
  { ...man, outfit: 'olive-jacket', jumpy: true, height: 168, stride: 125, swing: 0.21, stoop: 0.15, cut: 'bald', top: 'jacket', shoe: 'leather' },
  { ...woman, outfit: 'teal-runner', height: 181, swing: 0.44, cut: 'pony', top: 'sport', shorts: true },
  { ...broad, outfit: 'sand-tee', height: 192, cut: 'bald', beard: true, top: 'tee' },
  { ...woman, outfit: 'mauve-jacket', jumpy: true, height: 159, waist: 35, depth: 28, stride: 122, swing: 0.22, stoop: 0.1, cut: 'bun',
    top: 'jacket', shoe: 'leather', bag: 'black' },
  { ...man, outfit: 'red-hoodie', height: 182, top: 'hoodie', pack: 'navy' },
]

const { smoothstep, damp, lerp } = T.MathUtils
const legLength = 84
const ankleHeight = 8
const soleLength = 27
const soleCenter = 6
const noticeSeconds = 0.6
const panicSeconds = 0.3
const phoneChance = 1 / 46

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

function reachArm({ upper, lower }, [lift, twist, spread, bend, roll], amount) {
  upper.rotation.set(
    lerp(upper.rotation.x, lift, amount), lerp(0, twist, amount), lerp(upper.rotation.z, spread, amount),
  )
  lower.rotation.set(lerp(lower.rotation.x, bend, amount), lerp(0, roll, amount), 0)
}

function textingArm(side) {
  return [-0.5, -side * 0.4, side * 0.08, -1.75, side * 1.35]
}

function startledArm(side) {
  return [-1.15, 0, side * 0.45, -1.5, side * 0.5]
}

function pedestrian(style, index, random, wardrobe) {
  const group = new T.Group()
  const { hips, torso: body, head: face, limbs, meshes, ground: shadowGround } = figure(style, wardrobe)
  group.add(hips, ...meshes)
  const height = style.height / 100
  const scale = height / (style.kid ? 188 : 180)
  const stride = style.stride * scale
  group.scale.setScalar(scale)
  let lastActor, lastX, lastTime, phase, walking, alarm, phone, phoneSide

  function pose(person, time, secondsAway = Infinity) {
    const { x, z, velocity, hit } = person
    const direction = Math.sign(velocity)
    const facing = direction * Math.PI / 2
    const fright = style.jumpy ? 1 - smoothstep(secondsAway, panicSeconds, noticeSeconds) : 0
    if (lastActor !== person) {
      phase = (index * 0.38) % 1
      group.rotation.y = facing
      walking = person.wait > 0 ? 0 : 1
      alarm = fright
      lastActor = person
      phoneSide = random() < phoneChance ? -direction : 0
      if (phoneSide) {
        phone ??= flipPhone()
        hold(phone, limbs.find(({ side }) => side === phoneSide))
      }
      if (phone) phone.visible = Boolean(phoneSide)
    } else if (time > lastTime) {
      const distance = Math.abs(x - lastX)
      const dt = time - lastTime
      phase = (phase + distance / stride) % 1
      walking = damp(walking, distance || hit ? 1 : 0, 14, dt)
      alarm = damp(alarm, fright, 16, dt)
      group.rotation.y = damp(group.rotation.y, facing, 10, dt)
    }
    lastX = x
    lastTime = time
    const angle = phase * 2 * Math.PI
    const motion = walking * (1 - hit)
    const upright = 1 - hit
    const shock = phoneSide ? 0 : alarm * upright
    const sway = Math.cos(angle) * motion * (1 - shock)
    const bounce = Math.cos(2 * angle + 0.38)
    const glance = phoneSide ? 0 : smoothstep(Math.sin(time * 1.5 + index * 2.4), 0.6, 1)
    const turn = lerp(glance * 0.58, 1.15, shock) * direction * upright
    const bow = phoneSide ? 0.5 * upright : 0
    hips.position.y = 91.3 - motion * 2.75 * (style.stride / 145) ** 2 * (1 + bounce)
    const lean = (style.stoop ?? 0.045) + 0.016 * bounce * motion
    body.rotation.set(lean - shock * 0.12, sway * 0.13 - shock * direction * 0.35, -0.043 * Math.sin(angle) * motion)
    face.rotation.set(bow - lean * 0.7, -sway * 0.09 - turn, -body.rotation.z * 0.8)
    for (const limb of limbs) {
      swingArm(limb, style, sway, hit)
      if (limb.side === phoneSide) reachArm(limb, textingArm(limb.side), upright)
      else reachArm(limb, startledArm(limb.side), shock)
      const cycle = limb.side < 0 ? (phase + 0.5) % 1 : phase
      step(limb, cycle, style, hips.position.y, walking, hit)
    }
    const ground = 0.12 * smoothstep(Math.abs(x), 7.43, 7.95)
    const lift = 8 * hit * (1 - hit) + hit * scale * (style.chest / 2 + style.depth / 8 + 4.5)
    group.position.set(x - direction * hit * 2, ground + 0.015 + lift, -z)
    group.rotation.x = hit * 2.5 * Math.PI
    shadowGround.value = ground
  }

  return { group, pose }
}

export function pedestrians(count, random = Math.random, wardrobe) {
  const people = Array.from({ length: count }, (_, i) => pedestrian(cast[i % cast.length], i, random, wardrobe))
  for (let i = people.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1))
    const person = people[i]
    people[i] = people[other]
    people[other] = person
  }
  return people
}
