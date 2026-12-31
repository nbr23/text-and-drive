import * as T from 'three'
import { dyeFragment, dyePars } from './dyes.js'

export const sunlight = new T.Vector3(0.22, 0.55, -1)
export const nightUniforms = { night: { value: 0 }, driver: { value: new T.Vector3() } }

const dusk = { start: 30, end: 150 }

const nightPars = `
  uniform float night;
  uniform vec3 driver;
  varying vec3 vPlace;
  vec3 nightLight() {
    float ahead = driver.z - vPlace.z;
    float aside = abs(vPlace.x - driver.x) / (2.4 + max(ahead, 0.0) * 0.24);
    float beam = smoothstep(1.0, 9.0, ahead) * exp(-ahead / 38.0) * (1.0 - smoothstep(0.25, 1.0, aside));
    beam *= 1.0 - smoothstep(0.9, 4.0, vPlace.y);
    return vec3(0.1, 0.12, 0.21) + beam * vec3(1.15, 1.0, 0.76);
  }
`

export function nightfall(time) {
  return T.MathUtils.smoothstep(time, dusk.start, dusk.end)
}

function trackPlace(shader) {
  Object.assign(shader.uniforms, nightUniforms)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + nightPars)
}

export function streetMaterial(map) {
  const material = new T.MeshBasicMaterial({ vertexColors: true, alphaTest: 0.4, map })
  material.onBeforeCompile = (shader) => {
    trackPlace(shader)
    shader.uniforms.glow = { value: map?.userData.glow ?? 0 }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lamp;\nvarying float vLamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float glow;\nvarying float vLamp;')
      .replace('#include <opaque_fragment>', `
        outgoingLight *= mix(vec3(1.0), nightLight(), night * (1.0 - max(vLamp, glow)));
        #include <opaque_fragment>
      `)
  }
  return material
}

export function brightenAtNight(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = nightUniforms.night
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 + 3.0 * night;\n#include <opaque_fragment>')
  }
  return material
}

export function lampGlowMaterial(map) {
  const material = new T.MeshBasicMaterial({
    vertexColors: true, map, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = nightUniforms.night
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night;')
      .replace('#include <fog_fragment>', `
        float haze = fogDensity * vFogDepth;
        gl_FragColor.a *= night * exp(-haze * haze);
      `)
  }
  return material
}

export function sunsetMaterial(map, dyes) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, map })
  material.onBeforeCompile = (shader) => {
    trackPlace(shader)
    Object.assign(shader.uniforms, dyes)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + dyePars)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + dyeFragment)
      .replace('#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      vec3 toSun = directionalLights[0].direction;
      float edge = pow(1.0 - saturate(dot(normal, toEye)), 2.0);
      float backlight = saturate(-dot(toSun, toEye)) * saturate(dot(normal, toSun) + 0.45);
      outgoingLight += (1.0 - night) * edge * backlight * vec3(1.0, 0.43, 0.13) * (0.9 + diffuseColor.rgb * 3.0);
      outgoingLight += night * nightLight() * diffuseColor.rgb;
      #include <opaque_fragment>
    `)
  }
  return material
}

export function shadowMaterial(ground, opacity = 0.8, fade = 0.45) {
  const material = new T.MeshBasicMaterial({
    color: 0x190f15, transparent: true, opacity, depthWrite: false, side: T.DoubleSide,
    stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilRef: 0, stencilZPass: T.IncrementStencilOp,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = nightUniforms.night
    shader.uniforms.ground = ground
    shader.uniforms.sunlight = { value: sunlight }
    shader.uniforms.fade = { value: fade }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float ground;\nuniform vec3 sunlight;\nvarying float vRise;')
      .replace('#include <project_vertex>', `
        vec4 planted = modelMatrix * vec4(transformed, 1.0);
        vRise = max(0.0, planted.y - ground);
        planted.xyz -= sunlight * vRise / sunlight.y;
        planted.y = ground + 0.037;
        vec4 mvPosition = viewMatrix * planted;
        gl_Position = projectionMatrix * mvPosition;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float fade;\nuniform float night;\nvarying float vRise;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= (1.0 - fade * smoothstep(0.0, 2.2, vRise)) * (1.0 - 0.6 * night);\n#include <opaque_fragment>')
  }
  return material
}
