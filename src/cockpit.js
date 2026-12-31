import { MathUtils, Vector2 } from 'three'
import { columns, handActions, rows, tickLength } from './simulation.js'
import { surface } from './street.js'

function dial(ctx, center, max, value, step, unit, odometer) {
  ctx.save()
  ctx.translate(center, 395)
  const fill = ctx.createRadialGradient(0, 35, 15, 0, 0, 121)
  fill.addColorStop(0, '#221a14')
  fill.addColorStop(1, '#090808')
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(0, 0, 121, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffdda9'
  ctx.font = '21px barlow-condensed'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const angle = (v) => (v / max) * 4.24 + 2.59
  for (let i = 0; i <= max; i += step) {
    const a = angle(i)
    const major = i % (odometer ? 20 : 1) === 0
    ctx.save()
    ctx.rotate(a)
    if (!odometer && i >= 6) ctx.fillStyle = '#ff3818'
    ctx.fillRect(103, major ? -2 : -1, major ? 13 : 8, major ? 4 : 2)
    ctx.restore()
    if (major) ctx.fillText(String(i), Math.cos(a) * 84, Math.sin(a) * 84)
  }
  ctx.font = '18px barlow-condensed'
  ctx.fillText(unit, 0, 44)
  if (odometer) {
    ctx.fillStyle = '#080606'
    ctx.fillRect(-47, 61, 94, 23)
    ctx.fillStyle = '#ffb456'
    ctx.font = '17px monospace'
    ctx.fillText(odometer, 0, 74)
  }
  ctx.rotate(angle(value))
  ctx.shadowBlur = 9
  ctx.shadowColor = '#ff1a00'
  ctx.fillStyle = '#ff3219'
  ctx.beginPath()
  ctx.moveTo(-10, -3)
  ctx.lineTo(112, 0)
  ctx.lineTo(-10, 3)
  ctx.fill()
  ctx.fillStyle = '#130f0d'
  ctx.beginPath()
  ctx.arc(0, 0, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

const wheelCenter = [884, 655]
const grip = [500, 290]
const stalkReach = [-30, 255]
const wheelRim = 'M341 639 A526 522 0 0 1 1393 639 V820 H341 Z M422 597 Q578 214 875 235 Q1176 214 1287 594 L1190 581 L888 480 L511 583 Z'
const rimOverFinger = 'M470 312 L484 294 L510 262 L540 235 L570 218 L600 250 L540 300 L480 322 Z'

export function handReach({ busy }, action) {
  if (busy?.action !== action) return 0
  const progress = 1 - busy.ticks / handActions[action].ticks
  return MathUtils.smoothstep(progress, 0, 0.3) * (1 - MathUtils.smoothstep(progress, 0.68, 1))
}

// Firefox sometimes falls to about 90 fps when a canvas is drawn into another one every frame, so keep the result as a bitmap.
function shadedImage(image) {
  const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
  const shaded = { source: image, darken }
  let bitmap
  function darken(night) {
    bitmap?.close()
    bitmap = null
    if (night) {
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'copy'
      ctx.drawImage(image, 0, 0)
      ctx.globalAlpha = night
      ctx.globalCompositeOperation = 'source-atop'
      ctx.fillStyle = '#080a18b8'
      ctx.fillRect(0, 0, image.width, image.height)
      bitmap = ctx.canvas.transferToImageBitmap()
    }
    shaded.source = bitmap ?? image
  }
  return shaded
}

export function dashboard(canvas, dashImage, handImage, { speedUnit, speedFactor, speedMax, odometerDivisor }) {
  canvas.width = dashImage.width
  canvas.height = dashImage.height
  const image = shadedImage(dashImage)
  const hand = shadedImage(handImage)
  const ctx = canvas.getContext('2d')
  const wheel = new Path2D(wheelRim)
  const fingerRim = new Path2D(rimOverFinger)
  const held = new Vector2()
  const center = new Vector2(...wheelCenter)

  function drawWheel(angle, area) {
    ctx.save()
    ctx.translate(...wheelCenter)
    ctx.rotate(angle)
    ctx.translate(-center.x, -center.y)
    ctx.clip(area, 'evenodd')
    ctx.drawImage(image.source, 0, 0)
    ctx.restore()
  }

  function drawHand(angle, reach) {
    held.set(...grip).rotateAround(center, angle * (1 - reach))
    const { width, height } = canvas
    ctx.save()
    ctx.translate(stalkReach[0] * reach, height + stalkReach[1] * reach)
    ctx.scale(held.x / grip[0], (height - held.y) / (height - grip[1]))
    ctx.drawImage(hand.source, 0, -height, width, height)
    ctx.restore()
    if (reach < 0.25) drawWheel(angle, fingerRim)
  }

  function draw(run, shake) {
    const angle = run.steer * 0.117
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image.source, 0, 0)
    dial(ctx, 766, 8, run.rpm / 1000, 0.25, 'x1000 r/min')
    const odometer = String(183726 + Math.floor(run.z / odometerDivisor))
    dial(ctx, 1019, speedMax, run.speed * speedFactor, 4, speedUnit, odometer)
    if (Math.abs(run.steer) > 0.01) drawWheel(angle, wheel)
    drawHand(angle, handReach(run, 'wipe'))
    canvas.style.transform = `translateY(${Math.abs(shake) * 14}%)`
  }

  return { draw, darkenings: [image.darken, hand.darken] }
}

function keypad(phone) {
  const pad = surface(660, 440)
  pad.translate(-300, -630)
  pad.save()
  pad.translate(922, 0)
  pad.scale(-1, 1)
  pad.drawImage(phone, 0, 0)
  pad.restore()
  pad.font = 'bold 45px sans-serif'
  pad.fillStyle = '#b5ce2d'
  pad.textAlign = 'center'
  for (const [digit, y] of [['3', 896], ['6', 982]]) {
    pad.drawImage(phone, 422, 876, 20, 42, 583, y - 23, 44, 46)
    pad.fillText(digit, 605, y + 16)
  }
  pad.drawImage(phone, 690, 1035, 170, 150, 696, 840, 156, 167)
  pad.globalCompositeOperation = 'destination-in'
  pad.filter = 'blur(8px)'
  pad.fill(new Path2D('M484 774 H705 V850 H837 V993 H703 V1018 H484 Z'))
  pad.filter = 'none'
  pad.globalCompositeOperation = 'destination-over'
  pad.drawImage(phone, 0, 0)
  return pad.canvas
}

function thumbSprite(phone) {
  const thumb = surface(480, 320)
  thumb.translate(-440, -744)
  const outline = new Path2D(
    'M495 908 Q495 874 522 857 L652 790 Q672 779 699 788 L823 834 Q915 852 915 931 Q835 993 785 991 Q716 989 685 954 Q658 975 559 969 Q499 966 495 908 Z',
  )
  thumb.save()
  thumb.shadowColor = '#070200db'
  thumb.shadowOffsetY = 16
  thumb.shadowBlur = 30
  thumb.fillStyle = thumb.createPattern(phone, 'no-repeat')
  thumb.fill(outline)
  thumb.restore()
  const blend = thumb.createLinearGradient(752, 933, 861, 957)
  blend.addColorStop(0, '#fff')
  blend.addColorStop(1, '#fff0')
  thumb.globalCompositeOperation = 'destination-in'
  thumb.fillStyle = blend
  thumb.fillRect(440, 744, 480, 320)
  return thumb.canvas
}

export function phone(canvas, image) {
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.filter = 'saturate(0.82) brightness(0.9)'
  ctx.drawImage(image, 0, 0)
  ctx.filter = 'none'
  const base = surface(canvas.width, canvas.height)
  base.drawImage(canvas, 0, 0)
  const darkness = ctx.createRadialGradient(461, 398, 200, 461, 398, 620)
  darkness.addColorStop(0, '#1c2c10a0')
  darkness.addColorStop(1, '#070916c4')
  const pad = keypad(canvas)
  const thumb = thumbSprite(canvas)
  const hover = new Vector2(520, 744)
  const tip = hover.clone()
  const palm = new Vector2(850, 950)
  const originalSpan = new Vector2(300, 60)
  const span = new Vector2()
  let tap
  let night = 0
  let shown = []
  function dim() {
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = night
    ctx.fillStyle = darkness
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  function darken(level) {
    night = level
    ctx.save()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(base.canvas, 0, 0)
    dim()
    ctx.restore()
    drawThumb()
    screen(...shown)
  }
  function screen(snake, showHead = true) {
    shown = [snake, showHead]
    ctx.save()
    ctx.translate(228, 171)
    ctx.scale(466 / 460, 455 / 448)
    ctx.beginPath()
    ctx.roundRect(0, 0, 460, 448, 7)
    ctx.clip()
    drawScreen(ctx, snake, showHead)
    ctx.restore()
  }
  function press([dx, dy]) {
    tap = { from: tip.clone(), to: new Vector2(500 + dx * 64, 748 + dy * 55), time: 0 }
  }
  function drawThumb() {
    span.subVectors(palm, tip)
    const reach = span.length() / originalSpan.length()
    ctx.save()
    ctx.beginPath()
    ctx.rect(300, 630, pad.width, pad.height)
    ctx.clip()
    ctx.clearRect(300, 630, pad.width, pad.height)
    ctx.drawImage(pad, 300, 630)
    ctx.translate(tip.x, tip.y)
    ctx.rotate(span.angle() - originalSpan.angle())
    ctx.drawImage(thumb, 0, 0, 161, 320, -110, -146, 161, 320)
    ctx.drawImage(thumb, 160, 0, 320, 320, 50, -146, 320 * reach, 320)
    ctx.resetTransform()
    dim()
    ctx.restore()
  }
  function reset() {
    if (!tap) return
    tap = null
    tip.copy(hover)
    drawThumb()
  }
  function animate(delta) {
    if (!tap) return
    tap.time += delta
    const reach = MathUtils.smoothstep(tap.time, 0, 0.07)
    const release = MathUtils.smoothstep(tap.time, 0.14, 0.26)
    if (release === 1) return reset()
    tip.lerpVectors(tap.from, tap.to, reach).lerp(hover, release)
    drawThumb()
  }
  drawThumb()
  return { screen, press, animate, reset, darken }
}

function drawScreen(ctx, snake, showHead) {
  const background = ctx.createLinearGradient(0, 0, 0, 448)
  background.addColorStop(0, '#c9f670')
  background.addColorStop(0.48, '#b6e84e')
  background.addColorStop(1, '#a5d643')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 460, 448)
  if (!snake) return
  ctx.fillStyle = '#223315'
  ctx.font = '40px silkscreen'
  ctx.fillText('SNAKE', 19, 52)
  ctx.textAlign = 'right'
  ctx.fillText(String(snake.score).padStart(3, '0'), 439, 52)
  ctx.textAlign = 'left'
  ctx.strokeStyle = '#263513'
  ctx.lineWidth = 6
  ctx.strokeRect(15, 75, 430, 346)
  ctx.save()
  ctx.translate(20, 80)
  for (let x = 0; x < columns; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = '#31411a0b'
      ctx.fillRect(x * 21 + 1, y * 21 + 1, 19, 19)
    }
  }
  ctx.fillStyle = '#203010'
  snake.body.forEach(([x, y], i) => {
    if (!i && !showHead) return
    ctx.fillRect(x * 21, y * 21, 20, 20)
    if (!i) {
      const [dx, dy] = snake.direction
      ctx.fillStyle = '#c1ed62'
      for (const s of [1, -1])
        ctx.fillRect(x * 21 + 8 + 4 * dx + s * 5 * dy, y * 21 + 8 + 4 * dy + s * 5 * dx, 4, 4)
      ctx.fillStyle = '#203010'
    }
  })
  ctx.translate(snake.food[0] * 21, snake.food[1] * 21)
  ctx.fillRect(2, 1, 17, 21)
  ctx.fillRect(-2, 5, 25, 13)
  ctx.fillRect(10, -4, 5, 8)
  ctx.fillRect(14, -8, 7, 5)
  ctx.restore()
  ctx.fillStyle = '#1629050e'
  for (let i = 0; i < 448; i += 4) ctx.fillRect(0, i, 460, 1)
}

const autoWipeDelay = 2.6
const wipeSeconds = handActions.wipe.ticks * tickLength

function grainImage(light, dark) {
  const grain = surface(200, 200)
  for (let i = 0; i < 40000; i++) {
    grain.fillStyle = Math.random() < 0.5 ? `rgb(255 255 255 / ${light})` : `rgb(0 0 0 / ${dark})`
    grain.fillRect(i % 200, Math.floor(i / 200), 1, 1)
  }
  return `url(${grain.canvas.toDataURL()})`
}

export function windshield(canvas) {
  canvas.width = 1600
  canvas.height = 900
  const ctx = canvas.getContext('2d')
  const { style } = document.querySelector('#grain')
  style.setProperty('--grain', grainImage(0.02, 0.035))
  style.setProperty('--replay-grain', grainImage(0.052, 0.094))
  const stains = surface(1600, 900)
  let wipedAt = -Infinity
  let autoWipeAt = Infinity
  function clear() {
    wipedAt = -Infinity
    autoWipeAt = Infinity
    stains.clearRect(0, 0, 1600, 900)
    paint()
  }
  function paint() {
    ctx.clearRect(0, 0, 1600, 900)
  }
  function blood(x, y, scale, time) {
    autoWipeAt = time + autoWipeDelay
    splatter(stains, x, y, scale)
    paint()
    ctx.drawImage(stains.canvas, 0, 0)
  }
  function isWiping() {
    return wipedAt !== -Infinity
  }
  function isWipeDue(time) {
    return !isWiping() && time >= autoWipeAt
  }
  function wipe(time) {
    wipedAt = time
    autoWipeAt = Infinity
  }
  function animate(time) {
    if (!isWiping()) return
    const phase = Math.min(1, (time - wipedAt) / wipeSeconds)
    const angle = Math.PI + 2.37 * Math.sin(phase * Math.PI) ** 2
    paint()
    for (const x of [550, 1020]) {
      stains.save()
      stains.globalCompositeOperation = 'destination-out'
      stains.beginPath()
      stains.moveTo(x, 655)
      stains.arc(x, 655, 624, Math.PI, angle)
      stains.fill()
      stains.restore()
    }
    ctx.drawImage(stains.canvas, 0, 0)
    if (phase === 1) {
      wipedAt = -Infinity
      return
    }
    for (const x of [550, 1020]) {
      ctx.save()
      ctx.translate(x, 655)
      ctx.rotate(angle)
      ctx.fillStyle = '#171418'
      ctx.fillRect(0, -5, 359, 10)
      ctx.fillRect(131, -8, 493, 16)
      ctx.fillStyle = '#6c5550'
      ctx.fillRect(131, -8, 493, 2)
      ctx.fillStyle = '#0c0a0e'
      ctx.fillRect(295, -12, 116, 24)
      ctx.restore()
    }
  }
  function splatter(ctx, x, y, scale) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    for (let i = 0; i < 690; i++) {
      const a = Math.random() * Math.PI * 2,
        d = Math.random() ** 2 * 380
      const r = 1 + Math.random() ** 5 * (23 - d * 0.057)
      ctx.fillStyle = ['#6d0100bf', '#990800bb', '#3b0003eb', '#bf1105ab'][i % 4]
      const px = Math.cos(a) * d,
        py = 0.68 * Math.sin(a) * d
      ctx.beginPath()
      for (let j = 0; j < 18; j++) {
        const theta = (j * Math.PI) / 9
        const radius = r * (0.69 + 0.49 * Math.random())
        const u = Math.cos(theta) * radius * (1 + d * 0.009),
          v = Math.sin(theta) * radius
        ctx.lineTo(px + u * Math.cos(a) - v * Math.sin(a), py + u * Math.sin(a) + v * Math.cos(a))
      }
      ctx.fill()
      if (r > 9 && i % 6 === 0) {
        ctx.beginPath()
        ctx.ellipse(px, py + 40, r * 0.39, 45 + Math.random() * 66, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }
  function crack(x, y) {
    for (let i = 0; i < 28; i++) {
      let a = Math.random() * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let r = 5; r < Math.random() * 1200 + 60; r += 18) {
        a += (Math.random() - 0.5) * 0.08
        const px = x + r * Math.cos(a),
          py = y + r * Math.sin(a)
        ctx.lineTo(px, py)
        if (Math.random() < 0.3) {
          ctx.lineTo(px + Math.cos(a + 1) * 47, py + Math.sin(a + 1) * 47)
          ctx.moveTo(px, py)
        }
      }
      ctx.lineWidth = Math.random() * 2 + 0.4
      ctx.strokeStyle = '#fff5e3ba'
      ctx.stroke()
    }
  }
  clear()
  return { blood, crack, clear, wipe, isWiping, isWipeDue, animate }
}
