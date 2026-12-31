import * as T from 'three'
import { randomSource } from './simulation.js'
import { surface } from './street.js'
import { nightUniforms } from './sunset.js'

export const overlayLayer = 1
const sun = { x: 0.5638, y: 0.8605, core: 0.0083, reach: 0.055 }

function nightSky(image) {
  const ctx = surface(1086, 362)
  const { width, height } = ctx.canvas
  ctx.drawImage(image, 0, 0, width, height)
  const center = [sun.x * width, sun.y * height]
  const patch = ctx.createRadialGradient(...center, sun.core * width, ...center, sun.reach * width)
  patch.addColorStop(0, '#ff9320')
  patch.addColorStop(1, '#ff932000')
  ctx.fillStyle = patch
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'saturation'
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'multiply'
  const shade = ctx.createLinearGradient(0, 0, 0, height)
  shade.addColorStop(0, '#13172a')
  shade.addColorStop(0.6, '#262b43')
  shade.addColorStop(1, '#4b475b')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'lighter'
  const random = randomSource(7)
  for (let i = 0; i < 420; i++) {
    const y = random() ** 1.6 * 300
    const size = 0.8 + random() ** 5 * 1.4
    ctx.fillStyle = `rgb(225 232 255 / ${(0.4 + random() * 0.6) * (1 - y / 330)})`
    ctx.fillRect(random() * width, y, size, size)
  }
  for (let i = 0; i < 34; i++) {
    ctx.fillStyle = '#ffc873b0'
    ctx.fillRect(514 + random() * 40, 339 + random() * 9, 1, 1)
  }
  return ctx.canvas
}

function skyTexture(source) {
  const map = new T.Texture(source)
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

function screenQuad(options) {
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    vertexShader: `
      varying vec2 vScreen;
      void main() {
        vec2 place = (modelMatrix * vec4(position, 1.0)).xy;
        vScreen = vec2(place.x + 1.0, 1.0 - place.y) / 2.0;
        gl_Position = vec4(place, 1.0, 1.0);
      }
    `,
    depthWrite: false,
    ...options,
  }))
  quad.frustumCulled = false
  return quad
}

export function skyBackdrop(image, mirrorCamera) {
  const uniforms = {
    night: nightUniforms.night,
    sunsetMap: { value: skyTexture(image) },
    nightMap: { value: skyTexture(nightSky(image)) },
    steer: { value: 0 },
    behind: { value: false },
  }
  const backdrop = screenQuad({
    uniforms,
    fragmentShader: `
      uniform float night;
      uniform sampler2D sunsetMap;
      uniform sampler2D nightMap;
      uniform float steer;
      uniform bool behind;
      varying vec2 vScreen;
      const mat3 muted = mat3(0.725, 0.075, 0.075, 0.25, 0.9, 0.25, 0.025, 0.025, 0.675);
      const mat3 pink = mat3(0.967, -0.043, 0.523, 0.583, 0.856, -0.288, -0.55, 0.187, 0.764);
      void main() {
        vec3 color;
        vec2 place = vec2((vScreen.x + 0.219) / 1.28 + steer * 0.05, (vScreen.y + 0.16) / 0.56);
        if (behind) {
          float height = min(vScreen.y / 0.34, 1.0);
          vec3 evening = mix(vec3(0.506, 0.58, 0.596), vec3(1.0, 0.808, 0.639), height);
          color = mix(evening, mix(vec3(0.047, 0.063, 0.125), vec3(0.114, 0.125, 0.212), height), night);
        } else if (place.y > 1.0) {
          color = mix(vec3(1.0, 0.651, 0.463), vec3(0.09, 0.102, 0.18), night);
        } else {
          vec2 map = vec2(place.x, 1.0 - place.y);
          color = muted * texture2D(sunsetMap, map).rgb;
          float away = length((place - vec2(${sun.x}, ${sun.y})) * vec2(1.0, 1.0 / 3.0));
          float cover = clamp((${sun.reach} - away) / ${sun.reach - sun.core}, 0.0, 1.0);
          color = mix(color, muted * vec3(1.0, 0.576, 0.125), cover * min(1.0, night * 5.0));
          color = mix(color, clamp(pink * color, 0.0, 1.0), 4.0 * night * (1.0 - night));
          color = mix(color, texture2D(nightMap, map).rgb, night);
        }
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
  backdrop.renderOrder = 1
  backdrop.onBeforeRender = (renderer, scene, camera) => {
    uniforms.behind.value = camera === mirrorCamera
    backdrop.material.uniformsNeedUpdate = true
  }
  const glare = screenQuad({
    uniforms: { night: nightUniforms.night },
    transparent: true,
    depthTest: false,
    fragmentShader: `
      uniform float night;
      varying vec2 vScreen;
      void main() {
        float away = length((vScreen - vec2(0.504, 0.318)) / vec2(0.1875, 0.3333));
        vec4 inner = mix(vec4(1.0, 0.91, 0.612, 0.38), vec4(1.0, 0.608, 0.224, 0.078), away / 0.4);
        vec4 outer = mix(vec4(1.0, 0.608, 0.224, 0.078), vec4(1.0, 0.569, 0.2, 0.0), (away - 0.4) / 0.6);
        vec4 color = away < 0.4 ? inner : outer;
        gl_FragColor = vec4(color.rgb, max(0.0, color.a * (1.0 - 2.5 * night)));
      }
    `,
  })
  glare.position.set(0.008, 0.364, 0)
  glare.scale.set(0.375, 0.6667, 1)
  glare.renderOrder = 10
  glare.layers.set(overlayLayer)
  return {
    group: new T.Group().add(backdrop, glare),
    update(steer) {
      uniforms.steer.value = steer
      glare.visible = nightUniforms.night.value < 0.4
    },
  }
}
