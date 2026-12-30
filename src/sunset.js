import * as T from 'three'
import { dyeFragment, dyePars } from './dyes.js'

export const sunlight = new T.Vector3(0.22, 0.55, -1)

export function sunsetMaterial(map, dyes) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, map })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, dyes)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + dyePars)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + dyeFragment)
      .replace('#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      vec3 toSun = directionalLights[0].direction;
      float edge = pow(1.0 - saturate(dot(normal, toEye)), 2.0);
      float backlight = saturate(-dot(toSun, toEye)) * saturate(dot(normal, toSun) + 0.45);
      outgoingLight += edge * backlight * vec3(1.0, 0.43, 0.13) * (0.9 + diffuseColor.rgb * 3.0);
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
      .replace('#include <common>', '#include <common>\nuniform float fade;\nvarying float vRise;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= 1.0 - fade * smoothstep(0.0, 2.2, vRise);\n#include <opaque_fragment>')
  }
  return material
}
