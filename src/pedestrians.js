import * as T from 'three'
import { figure } from './figure.js'
import { flipPhone, hold } from './flipphone.js'
import { tumbler } from './tumble.js'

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

const adults = [
  { ...man, outfit: 'tracksuit', jumpy: true, height: 188, beard: true, top: 'track' },
  { ...woman, outfit: 'coral-tee', jumpy: true, height: 162, cut: 'pony', top: 'tee', bag: 'black' },
  { ...broad, outfit: 'burgundy-polo', jumpy: true, height: 181, beard: true, hat: 'cap', hatColor: 'cream', top: 'polo', shorts: true },
  { ...woman, outfit: 'mustard-jacket', jumpy: true, height: 175, cut: 'bun', top: 'jacket', shoe: 'leather', bag: 'brown' },
  { ...man, outfit: 'office-tie', height: 197, waist: 32, top: 'tie', shoe: 'leather' },
  { ...woman, outfit: 'teal-stripe', height: 154, chest: 43, waist: 41, hips: 47, depth: 33, stride: 131, neck: 6.4, armSize: 1.02,
    cut: 'bob', top: 'tee' },
  { ...man, outfit: 'rust-hoodie', height: 172, hat: 'beanie', hatColor: 'knit', top: 'hoodie', pack: 'olive' },
  { ...woman, outfit: 'magenta-track', height: 169, cut: 'bob', top: 'track' },
  { ...man, outfit: 'road-worker', jumpy: true, moustache: true, height: 177, chest: 46, waist: 42, depth: 31, neck: 7.4, hat: 'hardhat', hatColor: 'yellow',
    top: 'vest', shoe: 'boot' },
  { ...man, outfit: 'olive-jacket', jumpy: true, height: 168, stride: 125, swing: 0.21, stoop: 0.15, cut: 'bald', top: 'jacket', shoe: 'leather' },
  { ...woman, outfit: 'teal-runner', height: 181, swing: 0.44, cut: 'pony', top: 'sport', shorts: true },
  { ...broad, outfit: 'sand-tee', height: 192, cut: 'bald', beard: true, top: 'tee' },
  { ...woman, outfit: 'mauve-jacket', jumpy: true, height: 159, waist: 35, depth: 28, stride: 122, swing: 0.22, stoop: 0.1, cut: 'bun',
    top: 'jacket', shoe: 'leather', bag: 'black' },
  { ...man, outfit: 'red-hoodie', height: 182, top: 'hoodie', pack: 'navy' },
]

const children = [
  { ...child, outfit: 'striped-boy', height: 119, hat: 'cap', hatColor: 'blue', top: 'tee', shorts: true, pack: 'red' },
  { ...child, outfit: 'pink-hoodie-girl', height: 132, cut: 'puffs', top: 'hoodie', pack: 'teal' },
]

const childShare = 1 / 4
export const crowdSize = Math.round(adults.length / (1 - childShare))

const { smoothstep, damp, lerp } = T.MathUtils
const legLength = 84
const ankleHeight = 8
const soleLength = 27
const soleCenter = 6
const noticeSeconds = 0.6
const panicSeconds = 0.3
const honkedNoticeSeconds = 1.5
const honkedPanicSeconds = 1.1
const phoneChance = 1 / 46

function step({ thigh, shin, foot }, phase, style, height, walking) {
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
  thigh.rotation.set(-reach, 0, 0)
  shin.rotation.set(2 * bend, 0, 0)
  foot.rotation.set(pitch + reach - 2 * bend, 0, 0)
}

function swingArm({ upper, lower, side }, style, sway) {
  const swing = side * sway * style.swing
  const carrying = style.bag && side > 0
  const shoulder = carrying ? 0.28 + swing * 0.2 : 0.11 + swing
  const elbow = style.top === 'sport' ? 0.91 : 0.35
  upper.rotation.set(shoulder, 0, side * 0.11)
  lower.rotation.set(carrying ? -1.53 : swing * 0.5 - elbow, 0, 0)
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
  const body = figure(style, wardrobe)
  const { hips, torso, head, limbs, meshes, ground: shadowGround, map, wear } = body
  const [, shadow] = meshes
  const phone = flipPhone()
  const tumble = tumbler(group, body, style.pack || style.bag)
  group.add(hips, ...meshes)
  hold(phone, limbs[0])
  const height = style.height / 100
  const scale = height / (style.kid ? 188 : 180)
  const stride = style.stride * scale
  group.scale.setScalar(scale)
  let lastActor, lastX, lastTime, yaw, phase, walking, alarm, heardHonk, phoneSide

  function pose(person, time, secondsAway = Infinity, honking = false) {
    const { x, z, velocity, hit } = person
    const direction = Math.sign(velocity)
    const facing = direction * Math.PI / 2
    if (lastActor !== person) heardHonk = false
    heardHonk ||= honking && secondsAway < honkedNoticeSeconds
    const notice = heardHonk ? honkedNoticeSeconds : noticeSeconds
    const panic = heardHonk ? honkedPanicSeconds : panicSeconds
    const fright = style.jumpy ? 1 - smoothstep(secondsAway, panic, notice) : 0
    if (lastActor !== person) {
      phase = (index * 0.38) % 1
      yaw = facing
      walking = person.wait > 0 ? 0 : 1
      alarm = fright
      lastActor = person
      wear((count) => Math.floor(random() * count))
      phoneSide = random() < phoneChance ? -direction : 0
      if (phoneSide) hold(phone, limbs.find(({ side }) => side === phoneSide))
      else phone.removeFromParent()
    } else if (time > lastTime) {
      const distance = Math.abs(x - lastX)
      const dt = time - lastTime
      phase = (phase + distance / stride) % 1
      walking = damp(walking, distance || hit ? 1 : 0, 14, dt)
      alarm = damp(alarm, fright, 16, dt)
      yaw = damp(yaw, facing, 10, dt)
    }
    lastX = x
    lastTime = time
    const angle = phase * 2 * Math.PI
    const shock = phoneSide ? 0 : alarm
    const sway = Math.cos(angle) * walking * (1 - shock)
    const bounce = Math.cos(2 * angle + 0.38)
    const glance = phoneSide ? 0 : smoothstep(Math.sin(time * 1.5 + index * 2.4), 0.6, 1)
    const turn = lerp(glance * 0.58, 1.15, shock) * direction
    const bow = phoneSide ? 0.5 : 0
    hips.position.y = 91.3 - walking * 2.75 * (style.stride / 145) ** 2 * (1 + bounce)
    const lean = (style.stoop ?? 0.045) + 0.016 * bounce * walking
    torso.rotation.set(lean - shock * 0.12, sway * 0.13 - shock * direction * 0.35, -0.043 * Math.sin(angle) * walking)
    head.rotation.set(bow - lean * 0.7, -sway * 0.09 - turn, -torso.rotation.z * 0.8)
    for (const limb of limbs) {
      swingArm(limb, style, sway)
      if (limb.side === phoneSide) reachArm(limb, textingArm(limb.side), 1)
      else reachArm(limb, startledArm(limb.side), shock)
      const cycle = limb.side < 0 ? (phase + 0.5) % 1 : phase
      step(limb, cycle, style, hips.position.y, walking)
    }
    const ground = 0.12 * smoothstep(Math.abs(x), 7.43, 7.95)
    shadowGround.value = ground
    if (hit) {
      tumble(person, yaw, ground)
      return
    }
    group.position.set(x, ground + 0.015, -z)
    group.rotation.set(0, yaw, 0)
  }

  return { group, pose, shadow, map, wear }
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1))
    const item = list[i]
    list[i] = list[other]
    list[other] = item
  }
  return list
}

export function pedestrians(count, random = Math.random, wardrobe) {
  const childCount = Math.round(count * childShare)
  const crowd = shuffle(Array.from({ length: count - childCount }, (_, i) => adults[i % adults.length]), random)
  for (let i = 0; i < childCount; i++) {
    crowd.splice(Math.floor((i + 0.5) * count / childCount), 0, children[i % children.length])
  }
  return crowd.map((style, i) => pedestrian(style, i, random, wardrobe))
}
