import { columns, rows } from './simulation.js'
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

export function dashboard(canvas, image, { speedUnit, speedFactor, speedMax, odometerDivisor }) {
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')
  const wheel = new Path2D(
    'M0 594 L210 462 Q295 276 415 247 L526 193 L543 226 Q777 57 1050 159 Q1382 264 1402 651 L1395 820 H0 Z M422 597 Q578 214 875 235 Q1176 214 1287 594 L1190 581 L888 480 L511 583 Z',
  )
  return (run, shake) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0)
    dial(ctx, 766, 8, run.rpm / 1000, 0.25, 'x1000 r/min')
    const odometer = String(183726 + Math.floor(run.z / odometerDivisor))
    dial(ctx, 1019, speedMax, run.speed * speedFactor, 4, speedUnit, odometer)
    if (Math.abs(run.steer) > 0.01) {
      ctx.save()
      ctx.translate(884, 655)
      ctx.rotate(run.steer * 0.117)
      ctx.translate(-884, -655)
      ctx.clip(wheel, 'evenodd')
      ctx.drawImage(image, 0, 0)
      ctx.restore()
    }
    canvas.style.transform = `translateY(${Math.abs(shake) * 14}%)`
  }
}

export function phone(canvas, image) {
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.filter = 'saturate(0.82) brightness(0.9)'
  ctx.drawImage(image, 0, 0)
  ctx.filter = 'none'
  ctx.translate(228, 171)
  ctx.scale(466 / 460, 455 / 448)
  ctx.beginPath()
  ctx.roundRect(0, 0, 460, 448, 7)
  ctx.clip()
  return (snake) => drawScreen(ctx, snake)
}

function drawScreen(ctx, snake) {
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

export function windshield(canvas) {
  canvas.width = 1600
  canvas.height = 900
  const ctx = canvas.getContext('2d')
  const grain = surface(200, 200)
  for (let i = 0; i < 40000; i++) {
    grain.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'
    grain.fillRect(i % 200, Math.floor(i / 200), 1, 1)
  }
  document.querySelector('#grain').style.backgroundImage = 'url(' + grain.canvas.toDataURL() + ')'
  const stains = surface(1600, 900)
  let wipeAt = Infinity
  function clear() {
    wipeAt = Infinity
    stains.clearRect(0, 0, 1600, 900)
    paint()
  }
  function paint() {
    ctx.clearRect(0, 0, 1600, 900)
    const glow = ctx.createRadialGradient(806, 286, 1, 806, 286, 300)
    glow.addColorStop(0, '#ffe89c61')
    glow.addColorStop(0.4, '#ff9b3914')
    glow.addColorStop(1, '#ff913000')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 1600, 900)
  }
  function blood(x, y, scale, time) {
    wipeAt = time + 2.6
    splatter(stains, x, y, scale)
    paint()
    ctx.drawImage(stains.canvas, 0, 0)
  }
  function wipe(time) {
    if (time < wipeAt) return
    const phase = Math.min(1, (time - wipeAt) / 1.12)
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
      wipeAt = Infinity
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
  return { blood, crack, clear, wipe }
}
