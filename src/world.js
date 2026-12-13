import * as T from 'three'
import { followerSpeed, maxPedestrians, maxTraffic, mirrorRange, playerHalfLength, vehicleSizes } from './simulation.js'
import { box, batch, streets } from './street.js'
import { vehicleFleet } from './vehicles.js'

const rounded = new T.SphereGeometry(0.53, 10, 8)
const tapered = new T.CylinderGeometry(0.54, 0.405, 1, 9)

function part(parent, x, y, z, w, h, d, color, geometry = rounded) {
  const mesh = box(parent, x, y, z, w, h, d, color)
  mesh.geometry = geometry
  return mesh
}

function pedestrian(index) {
  const group = new T.Group()
  const torso = new T.Group()
  const shirt = [0xde3b24, 0x349991, 0xedc98c, 0x466688, 0xa53844][index % 5]
  const skin = [0xe4a077, 0x915441, 0xeab585][index % 3]
  const pants = index % 2 ? 0x333043 : 0x35435c
  part(torso, 0, 0.934, 0, 0.388, 0.31, 0.29, pants)
  part(torso, 0, 1.21, 0, 0.43, 0.5, 0.32, shirt, tapered)
  part(torso, 0, 1.435, 0, 0.477, 0.18, 0.33, shirt)
  part(torso, 0, 1.549, 0, 0.161, 0.16, 0.145, skin, tapered)
  part(torso, 0, 1.698, 0, 0.236, 0.315, 0.267, skin)
  const hair = index % 3 ? 0x281e1f : 0x5e3727
  part(torso, 0, 1.78, -0.022, 0.26, 0.194, 0.274, hair)
  part(torso, 0, 1.704, -0.074, 0.25, 0.228, 0.16, hair)
  part(torso, 0, 1.68, 0.13, 0.051, 0.069, 0.058, skin)
  part(torso, 0, 1.623, 0.113, 0.071, 0.012, 0.031, 0x612e24)
  for (const side of [-1, 1]) {
    part(torso, 0.113 * side, 1.683, 0, 0.046, 0.08, 0.05, skin)
    part(torso, 0.054 * side, 1.719, 0.119, 0.045, 0.022, 0.026, 0x2b2021)
  }
  if (index % 2) {
    part(torso, 0, 1.796, -0.01, 0.28, 0.19, 0.32, 0x33262c)
    part(torso, 0, 1.775, 0.147, 0.28, 0.034, 0.24, 0x33262c)
  }
  group.add(batch(torso))
  const limbs = [-1, 1].map((side) => {
    const arm = new T.Group()
    part(arm, 0, -0.103, 0, 0.177, 0.321, 0.209, shirt)
    part(arm, 0, -0.148, 0, 0.155, 0.207, 0.178, shirt, tapered)
    part(arm, 0, -0.28, 0, 0.113, 0.188, 0.137, skin)
    part(arm, 0, -0.436, 0.068, 0.116, 0.29, 0.135, skin, tapered).rotation.x = -0.48
    part(arm, 0, -0.595, 0.15, 0.106, 0.164, 0.132, skin)
    arm.position.set(side * 0.222, 1.43, 0)
    const leg = new T.Group()
    part(leg, 0, -0.193, 0, 0.185, 0.474, 0.218, pants, tapered)
    leg.position.set(side * 0.094, 0.88, 0)
    const knee = new T.Group()
    part(knee, 0, 0, 0, 0.156, 0.14, 0.168, pants)
    part(knee, 0, -0.184, 0, 0.158, 0.404, 0.187, pants, tapered)
    part(knee, 0, -0.39, 0.046, 0.168, 0.15, 0.322, 0x231f29)
    part(knee, 0, -0.442, 0.046, 0.176, 0.045, 0.34, 0x887364)
    knee.position.y = -0.414
    batch(leg).add(batch(knee))
    group.add(batch(arm), leg)
    return { side, arm, leg, knee }
  })
  return { group, limbs }
}

function assignModels(models, actors) {
  for (const model of models) {
    if (!actors.includes(model.actor)) model.actor = null
  }
  for (const actor of actors) {
    if (!models.some((model) => model.actor === actor)) models.find((model) => !model.actor).actor = actor
  }
}

function rearView(renderer, scene, mirror) {
  const camera = new T.PerspectiveCamera(11, 4, 0.1, mirrorRange)
  const ctx = mirror.getContext('2d')
  const canvas = renderer.domElement
  return (run, shake) => {
    const { width, height } = mirror
    camera.position.set(run.x, 1.32 + shake, -run.z)
    camera.rotation.set(-0.032, Math.PI - run.steer * 0.1, 0, 'YXZ')
    renderer.setScissorTest(true)
    renderer.setScissor(0, 0, width, height)
    renderer.setViewport(0, 0, width, height)
    renderer.render(scene, camera)
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, canvas.width, canvas.height)
  }
}

export function world(canvas, walls, mirror) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  const camera = new T.PerspectiveCamera(62, 1, 0.08, 265)
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xf1bb98, 0.009)
  const fleet = vehicleFleet()
  const drawMirror = rearView(renderer, scene, mirror)
  const follower = fleet.moving('sedan', true)
  const followerReach = playerHalfLength + vehicleSizes[follower.name].length / 2
  const cars = Array.from({ length: maxTraffic }, () => new T.Group())
  const positionStreet = streets(scene, walls, fleet)
  const people = Array.from({ length: maxPedestrians }, (_, i) => pedestrian(i))
  scene.add(follower, ...cars, ...people.map((p) => p.group))
  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 16),
    new T.MeshBasicMaterial({ color: 0x190f15, transparent: true, opacity: 0.7, depthWrite: false }),
    cars.length + people.length + 1,
  )
  shadows.frustumCulled = false
  const shape = new T.Object3D()
  shape.rotation.x = -Math.PI / 2
  scene.add(shadows)
  function shadow(x, z, w, d) {
    shape.position.set(x, 0.037, -z)
    shape.scale.set(w, d, 1)
    shape.updateMatrix()
    shadows.setMatrixAt(shadows.count++, shape.matrix)
  }
  function positionCar(mesh, model, x, z) {
    const { width, length } = vehicleSizes[model]
    mesh.position.set(x, 0, -z)
    shadow(x, z - 1, width / 2 + 0.32, length / 2 + 1.32)
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const scale = Math.min(1.25, 1800 / w, devicePixelRatio)
    renderer.setSize(w * scale, h * scale, false)
    mirror.height = Math.round(mirror.clientWidth * scale / 4)
    mirror.width = mirror.height * 4
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[9] = -0.25
  }
  resize()
  return {
    resize,
    draw(run, shake) {
      camera.position.set(run.x, 1.43 + shake + 0.008 * Math.sin(run.z * 1.3), -run.z - 0.12)
      camera.rotation.set(
        run.brake ? -0.025 * T.MathUtils.smoothstep(run.speed, 0, 4) : 0,
        -run.steer * 0.14,
        run.steer * 0.043 + shake * 0.1,
        'YXZ',
      )
      positionStreet(run)
      shadows.count = 0
      follower.rotation.y = Math.PI - Math.atan2(run.followerVx, followerSpeed)
      positionCar(follower, follower.name, run.followerX, run.z - run.rearGap - followerReach)
      assignModels(cars, run.traffic)
      cars.forEach((mesh) => {
        const car = mesh.actor
        mesh.visible = Boolean(car)
        if (!car) return
        if (mesh.userData.car !== car || mesh.children[0].name !== car.model) {
          mesh.clear().add(fleet.moving(car.model, car.velocity < 0))
          mesh.rotation.y = car.velocity < 0 ? 0 : Math.PI
          mesh.userData.car = car
        }
        positionCar(mesh, car.model, car.x, car.z)
      })
      assignModels(people, run.pedestrians)
      people.forEach(({ group, limbs, actor: person }, i) => {
        if (!person) {
          group.visible = false
          return
        }
        const t = person.hit,
          sign = Math.sign(person.velocity)
        group.visible = person.z - run.z < 115
        if (!group.visible) return
        const x = person.x - sign * t * 2
        shadow(x, person.z - 0.94, 0.38, 1.29)
        const phase = (person.x * 5.1 + i) * sign
        const height = (1 - t) * (0.03 * Math.abs(Math.sin(phase)) + 8 * t) + 0.2 * t
        group.position.set(x, height, -person.z)
        group.rotation.set(t * 2.5 * Math.PI, (sign * Math.PI) / 2, 0)
        for (const { side, arm, leg, knee } of limbs) {
          const swing = Math.sin(phase) * side
          arm.rotation.x = (swing * 0.51 - 0.14 + t * 5) * (1 - t)
          leg.rotation.x = (-swing * 0.49 - 0.1 + t * side * 3) * (1 - t)
          knee.rotation.x = (Math.max(0, Math.cos(phase) * side) * 0.62 + 0.14) * (1 - t)
        }
      })
      shadows.instanceMatrix.needsUpdate = true
      drawMirror(run, shake)
      renderer.render(scene, camera)
    },
  }
}
