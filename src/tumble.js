import * as T from 'three'

const { lerp, smoothstep } = T.MathUtils
const landing = 0.8
const fastImpact = 12
const quarter = Math.PI / 2
const sampledVertices = 7
const up = new T.Vector3(0, 1, 0)
const sideways = new T.Vector3(1, 0, 0)

const sprawls = [
  {
    faceDown: true, waist: 0.14, neck: 1.15,
    near: { arm: [2.2, 1.4, -1.3], leg: [0.62, 1.35, 1.25] }, far: { arm: [0.3, -0.5, -0.35], leg: [0.12, 0.6, 0.15] },
  },
  {
    faceDown: true, waist: -0.1, neck: -1.1,
    near: { arm: [2.75, 0.3, -0.35], leg: [0.3, 0.7, 0.2] }, far: { arm: [1.25, -1.4, -1.2], leg: [0.2, 1.2, 0.7] },
  },
  {
    faceDown: false, waist: -0.16, neck: 0.8,
    near: { arm: [1.9, 1.45, -1.1], leg: [0.55, 1.4, 1.35] }, far: { arm: [0.75, -0.2, -0.15], leg: [0.1, 0.7, 0.1] },
  },
  {
    faceDown: false, waist: 0.12, neck: -0.7,
    near: { arm: [1.35, 0.2, -0.2], leg: [-0.12, 0.5, 0.15] }, far: { arm: [2.5, 1.4, -0.8], leg: [0.42, 0.9, 0.5] },
  },
]

function turned(x, y, z) {
  return new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'ZYX'))
}

function limpPose({ faceDown, waist, neck, near, far }, mirror) {
  const limb = (side) => {
    const { arm: [raise, armTwist, elbow], leg: [spread, legTwist, knee] } = side === mirror ? near : far
    return {
      upper: turned(0, side * armTwist, side * raise),
      lower: turned(elbow, 0, 0),
      thigh: turned(0, side * legTwist, side * spread),
      shin: turned(knee, 0, 0),
      foot: turned(faceDown ? 1.1 : 0.6, 0, 0),
    }
  }
  return {
    faceDown,
    torso: turned(0, 0, mirror * waist),
    head: turned(0.1, mirror * neck, 0),
    limbs: { [-1]: limb(-1), 1: limb(1) },
  }
}

const poses = sprawls.flatMap((sprawl) => [limpPose(sprawl, 1), limpPose(sprawl, -1)])
const faceDownPoses = poses.filter(({ faceDown }) => faceDown)

function lowestPoint(group, mesh) {
  const point = new T.Vector3()
  let lowest = Infinity
  group.updateMatrixWorld(true)
  for (let i = 0; i < mesh.geometry.attributes.position.count; i += sampledVertices) {
    lowest = Math.min(lowest, mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y)
  }
  return lowest
}

export function tumbler(group, { hips, torso, head, limbs, meshes: [mesh] }, backLoaded) {
  const heading = new T.Quaternion()
  const flip = new T.Quaternion()
  const roll = new T.Quaternion()
  const pelvis = new T.Vector3()
  let settled = null
  let contact = 0

  return function tumble(person, yaw, ground) {
    const { x, z, velocity, hit, impactSpeed } = person
    const direction = Math.sign(velocity)
    const seed = Math.floor(Math.abs(velocity) * 1e5)
    const choices = backLoaded ? faceDownPoses : poses
    const pose = choices[seed % choices.length]
    const fast = impactSpeed > fastImpact
    const flight = Math.min(1, hit / landing)
    const limp = smoothstep(hit, 0, landing)
    torso.quaternion.slerp(pose.torso, limp)
    head.quaternion.slerp(pose.head, limp)
    for (const limb of limbs) {
      for (const [bone, target] of Object.entries(pose.limbs[limb.side])) limb[bone].quaternion.slerp(target, limp)
    }
    heading.setFromAxisAngle(up, ((seed % 97) / 96 - 0.5) * 1.6 * flight)
    flip.setFromAxisAngle(sideways, (fast ? 5 : 1) * quarter * flight)
    roll.setFromAxisAngle(up, lerp(yaw, pose.faceDown ? 0 : direction * Math.PI, limp))
    group.quaternion.copy(heading).multiply(flip).multiply(roll)
    pelvis.set(0, hips.position.y * group.scale.y, 0)
    const fall = pelvis.y * (1 - flight ** 2) + (fast ? 7 : 3.2) * flight * (1 - flight)
    pelvis.applyQuaternion(group.quaternion)
    group.position.set(x - direction * hit * 2 - pelvis.x, ground + fall - pelvis.y, -z - pelvis.z)
    if (settled !== person) contact = lowestPoint(group, mesh) - group.position.y
    settled = hit === 1 ? person : null
    const bounce = 0.1 * Math.sin(Math.PI * Math.max(0, hit - landing) / (1 - landing))
    group.position.y = Math.max(group.position.y, ground + 0.015 - contact + bounce)
  }
}
