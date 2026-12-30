import * as T from 'three'
import { complexions, hats, satchels, washes } from './looks.js'

const slots = 7

function skinEdges({ top, shorts }) {
  const sleeve = top === 'sport' ? 0 : top === 'tee' || top === 'polo' ? 0.438 : 2
  const leg = !shorts ? 2 : top === 'sport' ? 0.278 : 0.448
  return new T.Vector2(sleeve, leg)
}

export function dyeing(style) {
  const { fabric: [top, bottom, trim], looks } = washes[style.outfit]
  const satchel = satchels[style.pack ?? style.bag]
  const hat = hats[style.hatColor]
  const { natural, looks: features } = complexions[style.outfit]
  const fabrics = Array.from([top, bottom, trim, satchel?.fabric, hat?.fabric, ...natural], (color) => new T.Color(color ?? 0xffffff))
  const uniforms = {
    skinEdges: { value: skinEdges(style) },
    whiskers: { value: Number(Boolean(style.beard || style.moustache)) },
    bald: { value: Number(style.cut === 'bald') },
    fabrics: { value: fabrics },
    dyes: { value: fabrics.map((color) => color.clone()) },
    dyed: { value: new Array(slots).fill(0) },
  }
  function wear(pick) {
    const choose = (options = []) => options[pick(options.length + 1) - 1]
    const [dyedTop, dyedBottom, dyedTrim] = choose(looks) ?? []
    const [skin, hair] = choose(features) ?? []
    const colors = [dyedTop, dyedBottom, dyedTrim, choose(satchel?.looks), choose(hat?.looks), skin, hair]
    colors.forEach((color, slot) => {
      const change = (color ?? null) !== null
      if (change) uniforms.dyes.value[slot].set(color)
      uniforms.dyed.value[slot] = Number(change)
    })
  }
  return { uniforms, wear }
}

export const dyePars = `
uniform vec2 skinEdges;
uniform float whiskers;
uniform float bald;
uniform vec3 fabrics[7];
uniform vec3 dyes[7];
uniform float dyed[7];

float luma(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

float likeness(vec3 texel, vec3 fabric) {
  return dot(texel, fabric) / (length(texel) * length(fabric) + 0.0001);
}

vec3 redye(vec3 texel, vec3 fabric, vec3 dye, float loose) {
  float shade = luma(texel) / luma(fabric);
  vec3 stray = texel - fabric * shade;
  float sameHue = smoothstep(0.84, 0.94, likeness(texel, fabric));
  float sameTone = smoothstep(0.1, 0.2, shade) * (1.0 - smoothstep(2.2, 3.2, shade));
  float cloth = max(loose, sameHue * sameTone);
  return mix(texel, max(dye * shade + stray * 0.3, 0.0), cloth);
}

vec3 skinTone(vec3 texel) {
  float flesh = smoothstep(0.86, 0.94, likeness(texel, fabrics[5]));
  return mix(texel, texel * dyes[5] / fabrics[5], flesh);
}

float hairiness(vec3 texel, vec2 at, bool front, bool side) {
  vec3 axis = sqrt(fabrics[6]) - sqrt(fabrics[5]);
  float hair = smoothstep(0.42, 0.72, dot(sqrt(texel) - sqrt(fabrics[5]), axis) / dot(axis, axis));
  bool face = front ? abs(at.x - 0.5) < 0.36 : side && at.x < 0.36;
  if (!front && !side && bald < 0.5 && abs(at.x - 0.5) < 0.4 && at.y < 0.6) return 1.0;
  float bare = max(bald, smoothstep(0.27, 0.29, at.y)) * (1.0 - whiskers * smoothstep(0.5, 0.54, at.y));
  return face ? hair * (1.0 - bare) : hair;
}

vec3 headDye(vec3 texel, vec2 at, bool front, bool side) {
  float shade = luma(texel) / luma(fabrics[6]);
  vec3 haired = dyes[6] * min(shade, 1.6);
  return mix(skinTone(texel), haired, hairiness(texel, at, front, side));
}
`

export const dyeFragment = `
vec2 atlasCell = vec2(vMapUv.x * 6.0, (1.0 - vMapUv.y) * 2.0);
vec2 cellSpot = fract(atlasCell);
vec3 texel = diffuseColor.rgb;
bool upperRow = atlasCell.y < 1.0;
bool sleeve = atlasCell.x > 4.0;
if (atlasCell.x < 2.0) {
  bool leftCell = atlasCell.x < 1.0;
  if (dyed[5] > 0.5) {
    diffuseColor.rgb = !upperRow && !leftCell ? skinTone(texel) : headDye(texel, cellSpot, upperRow && leftCell, upperRow && !leftCell);
  }
} else if (atlasCell.x > 5.0) {
  if (upperRow && dyed[4] > 0.5) diffuseColor.rgb = redye(texel, fabrics[4], dyes[4], 1.0);
  if (!upperRow && dyed[3] > 0.5) diffuseColor.rgb = redye(texel, fabrics[3], dyes[3], 0.0);
} else if (upperRow && sleeve && cellSpot.y > skinEdges.x) {
  if (dyed[5] > 0.5) diffuseColor.rgb = skinTone(texel);
} else if (!upperRow && !sleeve && cellSpot.y > skinEdges.y) {
  if (dyed[5] > 0.5 && cellSpot.y < 0.795) diffuseColor.rgb = skinTone(texel);
} else if (upperRow && !sleeve && dyed[2] > 0.5 && likeness(texel, fabrics[2]) > likeness(texel, fabrics[0])) {
  diffuseColor.rgb = redye(texel, fabrics[2], dyes[2], 0.0);
} else if (upperRow && dyed[0] > 0.5) {
  diffuseColor.rgb = redye(texel, fabrics[0], dyes[0], 0.0);
} else if (!upperRow && !sleeve && dyed[1] > 0.5) {
  diffuseColor.rgb = redye(texel, fabrics[1], dyes[1], 1.0);
}
`
