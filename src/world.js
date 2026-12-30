import * as T from 'three'
import { followerSpeed, forwardRange, maxPedestrians, maxTraffic, mirrorRange, playerHalfLength, tickLength, vehicleSizes } from './simulation.js'
import { streets } from './street.js'
import { pedestrians } from './pedestrians.js'
import { sunlight } from './sunset.js'
import { vehicleFleet } from './vehicles.js'

const alarmingOffset = 3.5
const shadowRange = 90

function assignModels(models, actors) {
  for (const model of models) {
    if (!actors.includes(model.actor)) model.actor = null
  }
  for (const actor of actors) {
    if (models.some((model) => model.actor === actor)) continue
    const [model] = models.splice(models.findIndex((model) => !model.actor), 1)
    model.actor = actor
    models.push(model)
  }
}

function secondsAway(run, person) {
  const distance = person.z - run.z
  if (distance < 0 || Math.abs(person.x - run.x) > alarmingOffset) return Infinity
  return distance / Math.max(run.speed, 1)
}

function rearView(renderer, scene, mirror) {
  const camera = new T.PerspectiveCamera(11, 4, 0.1, mirrorRange)
  const ctx = mirror.getContext('2d')
  const canvas = renderer.domElement
  return ({ x, z, steer }, shake) => {
    const { width, height } = mirror
    camera.position.set(x, 1.32 + shake, -z)
    camera.rotation.set(-0.032, Math.PI - steer * 0.1, 0, 'YXZ')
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

function tickBlend() {
  let marks = new Map()
  function mark(run) {
    const { x, z, steer, rearGap, followerX } = run
    marks = new Map([[run, { x, z, steer, rearGap, followerX }]])
    for (const actor of [...run.traffic, ...run.pedestrians]) marks.set(actor, { x: actor.x, z: actor.z })
  }
  function blend(actor, lag) {
    const from = marks.get(actor) ?? actor
    const amount = Math.min(1, lag / tickLength)
    return (key) => T.MathUtils.lerp(from[key], actor[key], amount)
  }
  return { mark, blend }
}

export function world(canvas, walls, billboards, wardrobe, mirror) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true })
  const camera = new T.PerspectiveCamera(62, 1, 0.08, forwardRange)
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xf1bb98, 0.009)
  const sun = new T.DirectionalLight(0xffb36a, 6)
  sun.position.copy(sunlight)
  scene.add(sun, new T.HemisphereLight(0xffe8e0, 0xa48ca0, 3.15))
  const fleet = vehicleFleet()
  const drawMirror = rearView(renderer, scene, mirror)
  const follower = fleet.moving('sedan', true)
  const followerReach = playerHalfLength + vehicleSizes[follower.name].length / 2
  const cars = Array.from({ length: maxTraffic }, () => new T.Group())
  const positionStreet = streets(scene, walls, billboards, fleet)
  const people = pedestrians(maxPedestrians, Math.random, wardrobe)
  const { mark, blend } = tickBlend()
  scene.add(follower, ...cars, ...people.map((p) => p.group))
  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 16),
    new T.MeshBasicMaterial({ color: 0x190f15, transparent: true, opacity: 0.7, depthWrite: false }),
    cars.length + 1,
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
  for (const { map } of people) renderer.initTexture(map)
  renderer.compile(scene, camera)
  return {
    resize,
    mark,
    draw(run, shake) {
      const player = blend(run, run.lag)
      const view = { x: player('x'), z: player('z'), steer: player('steer') }
      camera.position.set(view.x, 1.43 + shake + 0.008 * Math.sin(view.z * 1.3), -view.z - 0.12)
      camera.rotation.set(
        -0.013 * run.brakeDive,
        -view.steer * 0.14,
        view.steer * 0.043 + shake * 0.1,
        'YXZ',
      )
      positionStreet(run)
      shadows.count = 0
      follower.rotation.y = Math.PI - Math.atan2(run.followerVx, followerSpeed)
      positionCar(follower, follower.name, player('followerX'), view.z - player('rearGap') - followerReach)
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
        positionCar(mesh, car.model, car.x, blend(car, run.lag)('z'))
      })
      assignModels(people, run.pedestrians)
      for (const { group, pose, shadow: silhouette, actor } of people) {
        group.visible = Boolean(actor && actor.z - run.z < forwardRange)
        if (!group.visible) continue
        silhouette.visible = Math.abs(actor.z - run.z) < shadowRange
        pose(actor, run.time, secondsAway(run, actor))
        const place = blend(actor, run.lag)
        group.position.x += place('x') - actor.x
        group.position.z -= place('z') - actor.z
      }
      shadows.instanceMatrix.needsUpdate = true
      drawMirror(view, shake)
      renderer.render(scene, camera)
    },
  }
}
