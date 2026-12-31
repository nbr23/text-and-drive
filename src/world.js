import * as T from 'three'
import { followerSpeed, forwardRange, maxTraffic, mirrorRange, playerHalfLength, tickLength, vehicleSizes } from './simulation.js'
import { streets } from './street.js'
import { crowdSize, pedestrians } from './pedestrians.js'
import { overlayLayer, skyBackdrop } from './sky.js'
import { nightfall, nightUniforms, sunlight } from './sunset.js'
import { vehicleFleet } from './vehicles.js'

const alarmingOffset = 3.5
const shadowRange = 90
const day = { fog: 0xf1bb98, sun: 0xffb36a, sunStrength: 6, air: 0xffe8e0, floor: 0xa48ca0, airStrength: 3.15 }
const night = { fog: 0x171a2e, sun: 0x8fa4d8, sunStrength: 0.35, air: 0x7f92c8, floor: 0x3c3a52, airStrength: 0.35 }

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

function sceneRenderer(canvas) {
  return new T.WebGLRenderer({ canvas, antialias: true, stencil: true })
}

// The mirror has its own renderer because copying it out of the main WebGL canvas stalls Firefox for about 8 ms a frame.
function rearView(scene, canvas) {
  const renderer = sceneRenderer(canvas)
  const camera = new T.PerspectiveCamera(11, 4, 0.1, mirrorRange)
  return {
    renderer,
    camera,
    draw({ x, z, steer }, shake) {
      camera.position.set(x, 1.32 + shake, -z)
      camera.rotation.set(-0.032, Math.PI - steer * 0.1, 0, 'YXZ')
      renderer.render(scene, camera)
    },
  }
}

function lighting(scene) {
  scene.fog = new T.FogExp2(day.fog, 0.009)
  const sun = new T.DirectionalLight(day.sun, day.sunStrength)
  sun.position.copy(sunlight)
  const air = new T.HemisphereLight(day.air, day.floor, day.airStrength)
  scene.add(sun, air)
  const shades = [[scene.fog.color, 'fog'], [sun.color, 'sun'], [air.color, 'air'], [air.groundColor, 'floor']]
    .map(([color, key]) => [color, new T.Color(day[key]), new T.Color(night[key])])
  return (darkness) => {
    nightUniforms.night.value = darkness
    for (const [color, from, to] of shades) color.lerpColors(from, to, darkness)
    sun.intensity = T.MathUtils.lerp(day.sunStrength, night.sunStrength, darkness)
    air.intensity = T.MathUtils.lerp(day.airStrength, night.airStrength, darkness)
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

export function world(canvas, walls, billboards, wardrobe, mirror, skyImage) {
  const renderer = sceneRenderer(canvas)
  const camera = new T.PerspectiveCamera(62, 1, 0.08, forwardRange)
  const scene = new T.Scene()
  const light = lighting(scene)
  const fleet = vehicleFleet()
  const rear = rearView(scene, mirror)
  const sky = skyBackdrop(skyImage, rear.camera)
  camera.layers.enable(overlayLayer)
  const follower = fleet.moving('sedan', true)
  const followerReach = playerHalfLength + vehicleSizes[follower.name].length / 2
  const cars = Array.from({ length: maxTraffic }, () => new T.Group())
  const positionStreet = streets(scene, walls, billboards, fleet)
  const people = pedestrians(crowdSize, Math.random, wardrobe)
  const { mark, blend } = tickBlend()
  scene.add(sky.group, follower, ...cars, ...people.map((p) => p.group))
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const scale = Math.min(1.25, 1800 / w, devicePixelRatio)
    renderer.setSize(w * scale, h * scale, false)
    const mirrorHeight = Math.round(mirror.clientWidth * scale / 4)
    rear.renderer.setSize(mirrorHeight * 4, mirrorHeight, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[9] = -0.25
  }
  resize()
  for (const [target, view] of [[renderer, camera], [rear.renderer, rear.camera]]) {
    for (const { map } of people) target.initTexture(map)
    target.compile(scene, view)
  }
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
      light(nightfall(run.time))
      nightUniforms.driver.value.copy(camera.position)
      sky.update(view.steer)
      positionStreet(run)
      follower.rotation.y = Math.PI - Math.atan2(run.followerVx, followerSpeed)
      follower.position.set(player('followerX'), 0, player('rearGap') + followerReach - view.z)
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
        mesh.position.set(car.x, 0, -blend(car, run.lag)('z'))
        mesh.getObjectByName('brakeLights').visible = Boolean(car.braking)
      })
      assignModels(people, run.pedestrians)
      for (const { group, pose, shadow: silhouette, actor } of people) {
        group.visible = Boolean(actor && actor.z - run.z < forwardRange)
        if (!group.visible) continue
        silhouette.visible = Math.abs(actor.z - run.z) < shadowRange
        pose(actor, run.time, secondsAway(run, actor), run.busy?.action === 'honk')
        const place = blend(actor, run.lag)
        group.position.x += place('x') - actor.x
        group.position.z -= place('z') - actor.z
      }
      rear.draw(view, shake)
      renderer.render(scene, camera)
    },
  }
}
