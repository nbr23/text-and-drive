import { replayRun, rulesVersion } from './replay.js'
import { tickLength } from './simulation.js'

const turns = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']
const actions = ['wipe', 'honk']
const firstTurn = 6
const firstAction = firstTurn + turns.length
const firstGas = firstAction + actions.length
const codeCount = firstGas + 3
const headerSize = 12
const maxInputs = 65535
const maxTicks = 3600 / tickLength
export const maxPseudoLength = 3
export const maxReplayBytes = headerSize + maxPseudoLength + 4 * maxInputs
export const maxLinkLength = 2048

function checkLimits(ticks, count) {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > maxTicks || count > maxInputs) {
    throw new Error('Replay exceeds the supported limits')
  }
}

function inputCode({ turn, action, steer, brake, gas }) {
  if (turn) return firstTurn + turns.indexOf(turn)
  if (action) return firstAction + actions.indexOf(action)
  return steer + 1 + (gas ? firstGas : brake ? 3 : 0)
}

function checkPseudo(pseudo) {
  if (typeof pseudo !== 'string' || pseudo.length > maxPseudoLength || /[^A-Z0-9]/.test(pseudo)) {
    throw new Error('Invalid replay name')
  }
}

export function encodeReplay({ rulesVersion, seed, ticks, inputs, pseudo = '' }, split = false) {
  checkLimits(ticks, inputs.length)
  checkPseudo(pseudo)
  const inputStart = headerSize + pseudo.length
  const bytes = new Uint8Array(inputStart + inputs.length * 4)
  const header = new DataView(bytes.buffer)
  header.setUint8(0, rulesVersion)
  header.setUint32(1, seed)
  header.setUint32(5, ticks)
  header.setUint16(9, inputs.length)
  header.setUint8(11, pseudo.length)
  for (let i = 0; i < pseudo.length; i++) bytes[headerSize + i] = pseudo.charCodeAt(i)
  let index = inputStart + (split ? inputs.length : 0)
  let previous = 0
  for (const [i, input] of inputs.entries()) {
    const code = inputCode(input)
    let value = input.tick - previous
    if (split) bytes[inputStart + i] = code
    else value = (value << 4) | code
    previous = input.tick
    while (value >= 128) {
      bytes[index++] = (value & 127) | 128
      value >>>= 7
    }
    bytes[index++] = value
  }
  return bytes.slice(0, index)
}

export function decodeReplay(bytes, split = false) {
  if (bytes.length < headerSize || bytes.length > maxReplayBytes) throw new Error('Invalid replay size')
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (header.getUint8(0) !== rulesVersion) throw new Error('Unsupported replay rules version')
  const seed = header.getUint32(1)
  const ticks = header.getUint32(5)
  const count = header.getUint16(9)
  checkLimits(ticks, count)
  const inputStart = headerSize + header.getUint8(11)
  if (inputStart > bytes.length) throw new Error('Truncated replay name')
  const pseudo = String.fromCharCode(...bytes.subarray(headerSize, inputStart))
  checkPseudo(pseudo)
  let index = inputStart + (split ? count : 0)
  let tick = 0
  let driving = 1
  const inputs = []
  for (let i = 0; i < count; i++) {
    let value = 0
    let shift = 0
    let byte
    do {
      if (index >= bytes.length || shift >= 28) throw new Error('Invalid replay input')
      byte = bytes[index++]
      value |= (byte & 127) << shift
      shift += 7
    } while (byte & 128)
    if (shift > 7 && byte === 0) throw new Error('Invalid replay input')
    tick += split ? value : value >>> 4
    const code = split ? bytes[inputStart + i] : value & 15
    if (tick >= ticks || code >= codeCount) throw new Error('Invalid replay input')
    const previous = inputs.at(-1)
    if (tick === previous?.tick && !previous.turn && !previous.action) throw new Error('Invalid input order')
    if (code < firstTurn || code >= firstGas) {
      if (code === driving) throw new Error('Redundant driving input')
      driving = code
      inputs.push({ tick, steer: code % 3 - 1, brake: code >= 3 && code < firstTurn, gas: code >= firstGas })
    } else if (code < firstAction) {
      inputs.push({ tick, turn: turns[code - firstTurn] })
    } else {
      inputs.push({ tick, action: actions[code - firstAction] })
    }
  }
  if (index !== bytes.length) throw new Error('Unexpected trailing replay data')

  const recording = { rulesVersion, seed, ticks, inputs, pseudo }
  const replay = replayRun(recording)
  for (let i = 0; i < ticks; i++) replay.step()
  return recording
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

async function transform(bytes, stream, limit) {
  let length = 0
  const chunks = []
  await new Blob([bytes]).stream().pipeThrough(stream).pipeTo(new WritableStream({
    write(chunk) {
      length += chunk.length
      if (length > limit) throw new Error('Replay exceeds the supported limits')
      chunks.push(chunk)
    },
  }))
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
}

export async function replayLink(base, recording) {
  const bytes = encodeReplay(recording)
  let payload = bytes.length <= maxLinkLength ? base64url(bytes) : null
  try {
    const stream = new CompressionStream('deflate-raw')
    const compressed = await transform(encodeReplay(recording, true), stream, maxLinkLength)
    const candidate = '~' + base64url(compressed)
    if (!payload || candidate.length < payload.length) payload = candidate
  } catch {}
  if (!payload) return null
  const url = new URL(base)
  url.search = ''
  url.hash = 'replay=' + payload
  return url.href.length <= maxLinkLength ? url.href : null
}

export async function decodeReplayLink(hash) {
  if (hash.length > maxLinkLength) throw new Error('Invalid replay link')
  const match = /^#replay=(~?)([\w-]+)$/.exec(hash)
  if (!match) throw new Error('Invalid replay link')
  const [, compressed, payload] = match
  const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  if (base64url(bytes) !== payload) throw new Error('Invalid replay encoding')
  if (!compressed) return decodeReplay(bytes)
  const inflated = await transform(bytes, new DecompressionStream('deflate-raw'), maxReplayBytes)
  return decodeReplay(inflated, true)
}
