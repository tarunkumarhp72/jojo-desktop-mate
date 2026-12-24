import type { ScreenEffect } from '@shared/types'
import { fork, type Fork } from '../lib/fork'

/** What moves over the click-through window that covers the screen: snow, or a festival's own effect. */

/** 30 frames a second is smooth enough and halves the work of a full-screen window. */
const FRAME_MS = 1000 / 30

const canvas = document.querySelector('canvas')!
const context = canvas.getContext('2d')!
let width = 0
let height = 0

/** Draws one frame. `now` and `seconds` are the time and the time since the last frame. */
type Painter = (now: number, seconds: number) => void

const between = (from: number, to: number): number => from + Math.random() * (to - from)
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]
/** So many things for each square pixel of screen, up to a limit. */
const amount = (area: number, most: number): number => Math.min(most, Math.round((width * height) / area))

function sprite(stops: [number, string][]): HTMLCanvasElement {
  const image = document.createElement('canvas')
  image.width = image.height = 64
  const paint = image.getContext('2d')!
  const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, color] of stops) glow.addColorStop(at, color)
  paint.fillStyle = glow
  paint.fillRect(0, 0, 64, 64)
  return image
}

function snow(): Painter {
  // White with a faint blue rim, so flakes also show on a white document.
  const flake = sprite([
    [0, 'rgba(255,255,255,1)'],
    [0.5, 'rgba(255,255,255,0.95)'],
    [0.68, 'rgba(150,182,222,0.5)'],
    [1, 'rgba(150,182,222,0)']
  ])
  const flakes = Array.from({ length: amount(10_000, 360) }, () => {
    // Near flakes are bigger, faster and rarer than far ones.
    const depth = Math.random() ** 2
    return {
      x: Math.random() * width,
      // Everything starts above the screen, so the snowfall builds up instead of popping in.
      y: -Math.random() * height,
      radius: 2.5 + depth * 5.5,
      fall: 55 + depth * 95,
      sway: between(8, 30),
      phase: between(0, Math.PI * 2)
    }
  })
  return (now, seconds) => {
    for (const item of flakes) {
      item.y += item.fall * seconds
      if (item.y > height + item.radius) {
        item.y = -item.radius
        item.x = Math.random() * width
      }
      const x = item.x + Math.sin(now / 1400 + item.phase) * item.sway
      context.globalAlpha = Math.min(1, 0.55 + item.radius / 12)
      context.drawImage(flake, x - item.radius, item.y - item.radius, item.radius * 2, item.radius * 2)
    }
  }
}

/** Sparks from a bonfire, rising from the bottom of the screen. */
function embers(): Painter {
  const spark = sprite([
    [0, 'rgba(255,236,170,1)'],
    [0.25, 'rgba(255,170,50,1)'],
    [0.5, 'rgba(235,90,20,0.75)'],
    [1, 'rgba(220,60,10,0)']
  ])
  const create = (y: number) => ({
    x: Math.random() * width,
    y,
    radius: 3.5 + Math.random() ** 2 * 7,
    rise: between(45, 130),
    sway: between(10, 34),
    phase: between(0, Math.PI * 2),
    // How high it gets before it burns out.
    reach: between(0.35, 0.95) * height
  })
  const sparks = Array.from({ length: amount(9000, 260) }, () => create(height + Math.random() * height))
  return (now, seconds) => {
    sparks.forEach((item, i) => {
      item.y -= item.rise * seconds
      const left = 1 - (height - item.y) / item.reach
      if (left <= 0) {
        sparks[i] = create(height + 10)
        return
      }
      const x = item.x + Math.sin(now / 900 + item.phase) * item.sway
      const flicker = 0.75 + 0.25 * Math.sin(now / 90 + item.phase * 7)
      const size = item.radius * (0.5 + left * 0.5)
      context.globalAlpha = Math.min(1, left * 2) * flicker
      context.drawImage(spark, x - size, item.y - size, size * 2, size * 2)
    })
  }
}

function rain(): Painter {
  const drops = Array.from({ length: amount(9000, 300) }, () => {
    const depth = Math.random()
    return { x: Math.random() * (width + 200), y: -Math.random() * height, long: 12 + depth * 20, fall: 620 + depth * 520, thick: 0.9 + depth * 1.1 }
  })
  return (_now, seconds) => {
    context.lineCap = 'round'
    for (const item of drops) {
      item.y += item.fall * seconds
      item.x -= item.fall * seconds * 0.16
      if (item.y > height + item.long) {
        item.y = -item.long
        item.x = Math.random() * (width + 200)
      }
      // A light core in a darker line shows on any wallpaper.
      for (const [color, thick] of [['rgba(70,120,180,0.42)', item.thick + 1], ['rgba(214,234,255,0.75)', item.thick * 0.6]] as const) {
        context.strokeStyle = color
        context.lineWidth = thick
        context.beginPath()
        context.moveTo(item.x, item.y)
        context.lineTo(item.x + item.long * 0.16, item.y - item.long)
        context.stroke()
      }
    }
  }
}

/** Rain with a strike now and then, away from the middle where people work. */
function storm(): Painter {
  const paintRain = rain()
  let bolt: { shape: Fork; age: number } | null = null
  let wait = 1.6
  const trace = (points: [number, number][]): void => {
    context.beginPath()
    points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)))
    context.stroke()
  }
  return (now, seconds) => {
    if (bolt) {
      bolt.age += seconds
      const t = bolt.age / 0.85
      // Bright, a dip, bright again, gone.
      const light = t < 0.16 ? 1 : t < 0.26 ? 0.25 : t < 0.46 ? 0.95 : Math.max(0, 1 - (t - 0.46) / 0.54)
      const [x] = bolt.shape.trunk[0]
      const glow = context.createRadialGradient(x, 0, 0, x, 0, height * 0.55)
      glow.addColorStop(0, `rgba(214,228,255,${0.5 * light})`)
      glow.addColorStop(1, 'rgba(160,185,255,0)')
      context.fillStyle = glow
      context.fillRect(x - height * 0.55, 0, height * 1.1, height * 0.55)
      context.lineCap = context.lineJoin = 'round'
      for (const [color, thick] of [[`rgba(80,110,230,${0.22 * light})`, 20], [`rgba(150,180,255,${0.5 * light})`, 9], [`rgba(255,255,255,${light})`, 3.4]] as const) {
        context.strokeStyle = color
        context.lineWidth = thick
        trace(bolt.shape.trunk)
        context.lineWidth = thick * 0.5
        bolt.shape.branches.forEach(trace)
      }
      if (t >= 1) {
        bolt = null
        wait = between(3, 7)
      }
    } else if ((wait -= seconds) <= 0) {
      const side = Math.random() < 0.5 ? between(0.04, 0.28) : between(0.72, 0.96)
      bolt = { shape: fork(width * side, -6, height * between(0.6, 0.9)), age: 0 }
    }
    paintRain(now, seconds)
  }
}

/** Petals or leaves, turning over as they come down. */
function falling(colors: string[], size: number): Painter {
  const list = Array.from({ length: amount(19_000, 170) }, (_, i) => ({
    x: Math.random() * width,
    y: -Math.random() * height,
    size: between(7, 13) * size,
    fall: between(38, 88),
    sway: between(24, 64),
    phase: between(0, Math.PI * 2),
    spin: between(-1.2, 1.2),
    color: colors[i % colors.length]
  }))
  return (now, seconds) => {
    for (const item of list) {
      item.y += item.fall * seconds
      if (item.y > height + 16) {
        item.y = -16
        item.x = Math.random() * width
      }
      context.save()
      context.translate(item.x + Math.sin(now / 1200 + item.phase) * item.sway, item.y)
      context.rotate(item.phase + (now / 1000) * item.spin)
      context.scale(0.35 + 0.65 * Math.abs(Math.sin(now / 800 + item.phase)), 1)
      context.fillStyle = item.color
      context.strokeStyle = 'rgba(90,50,20,0.25)'
      context.lineWidth = 0.8
      context.beginPath()
      context.moveTo(0, -item.size)
      context.quadraticCurveTo(item.size * 0.9, -item.size * 0.2, 0, item.size)
      context.quadraticCurveTo(-item.size * 0.9, -item.size * 0.2, 0, -item.size)
      context.fill()
      context.stroke()
      context.restore()
    }
  }
}

/** Clouds of Holi powder that burst from the bottom and drift apart. */
function gulal(): Painter {
  const puffs = ['236,63,140', '42,157,240', '246,195,18', '54,180,92', '142,68,201'].map((color) =>
    sprite([
      [0, `rgba(${color},0.75)`],
      [0.45, `rgba(${color},0.38)`],
      [1, `rgba(${color},0)`]
    ])
  )
  const create = (wait: number) => {
    const [x, y, image] = [Math.random() * width, height * between(0.35, 1.05), pick(puffs)]
    return {
      image,
      age: -wait,
      life: between(3.2, 5),
      bits: Array.from({ length: 11 }, () => ({ x, y, vx: between(-120, 120), vy: between(-150, 20), size: between(34, 96) }))
    }
  }
  const clouds = Array.from({ length: amount(230_000, 9) }, (_, i) => create(i * 0.55))
  return (_now, seconds) => {
    clouds.forEach((cloud, i) => {
      cloud.age += seconds
      if (cloud.age < 0) return
      if (cloud.age > cloud.life) {
        clouds[i] = create(between(0.1, 1.2))
        return
      }
      const part = cloud.age / cloud.life
      // Out fast, then hanging in the air.
      const spread = 1 - (1 - part) ** 3
      context.globalAlpha = Math.min(1, part * 9) * (1 - part) ** 1.3
      for (const bit of cloud.bits) {
        const size = bit.size * (0.4 + spread)
        context.drawImage(cloud.image, bit.x + bit.vx * spread * 1.3 - size, bit.y + bit.vy * spread * 1.3 - size, size * 2, size * 2)
      }
    })
  }
}

/** Petals in saffron, white and green. */
function petals(): Painter {
  const colors: [string, string][] = [
    ['#ff8a1f', '#d96a08'],
    ['#ffffff', '#b9c2cf'],
    ['#1a8f4a', '#0c6a32']
  ]
  const list = Array.from({ length: amount(17_000, 200) }, (_, i) => ({
    x: Math.random() * width,
    y: -Math.random() * height,
    size: between(6, 12),
    fall: between(50, 105),
    sway: between(18, 48),
    phase: between(0, Math.PI * 2),
    spin: between(-1.4, 1.4),
    color: colors[i % 3]
  }))
  return (now, seconds) => {
    context.lineWidth = 1
    for (const item of list) {
      item.y += item.fall * seconds
      if (item.y > height + 14) {
        item.y = -14
        item.x = Math.random() * width
      }
      context.save()
      context.translate(item.x + Math.sin(now / 1100 + item.phase) * item.sway, item.y)
      context.rotate(item.phase + (now / 1000) * item.spin)
      // Turning over makes it look thin for a moment.
      context.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(now / 700 + item.phase)))
      context.globalAlpha = 0.95
      context.beginPath()
      context.moveTo(-item.size, 0)
      context.quadraticCurveTo(-item.size * 0.1, -item.size * 0.85, item.size, 0)
      context.quadraticCurveTo(-item.size * 0.1, item.size * 0.85, -item.size, 0)
      context.fillStyle = item.color[0]
      context.strokeStyle = item.color[1]
      context.fill()
      context.stroke()
      context.restore()
    }
  }
}

function fireworks(): Painter {
  const palettes = [
    ['#ffcf4a', '#ff9d1e'],
    ['#ff5470', '#ff9db0'],
    ['#3fa9ff', '#9bd4ff'],
    ['#37c978', '#a8efc4'],
    ['#b06cff', '#dcc0ff']
  ]
  interface Shell {
    x: number
    y: number
    top: number
    colors: string[]
  }
  interface Spark {
    x: number
    y: number
    vx: number
    vy: number
    age: number
    life: number
    color: string
  }
  const shells: Shell[] = []
  let sparks: Spark[] = []
  let next = 0
  const burst = ({ x, y, colors }: Shell): void => {
    const count = 64
    const speed = between(190, 290)
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.1
      // Two rings, so the burst has depth.
      const reach = speed * (i % 2 ? between(0.92, 1.05) : between(0.35, 0.75))
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * reach,
        vy: Math.sin(angle) * reach,
        age: 0,
        life: between(1.1, 1.8),
        color: colors[i % 2]
      })
    }
  }
  return (now, seconds) => {
    if (now > next && shells.length < 3) {
      shells.push({ x: between(0.1, 0.9) * width, y: height, top: between(0.12, 0.42) * height, colors: pick(palettes) })
      next = now + between(450, 1000)
    }
    context.lineCap = 'round'
    for (let i = shells.length - 1; i >= 0; i--) {
      const shell = shells[i]
      const climb = Math.max(140, (shell.y - shell.top) * 2.2)
      context.globalAlpha = 0.9
      context.strokeStyle = shell.colors[0]
      context.lineWidth = 3
      context.beginPath()
      context.moveTo(shell.x, shell.y)
      context.lineTo(shell.x, shell.y + Math.min(46, climb * 0.06))
      context.stroke()
      shell.y -= climb * seconds
      if (shell.y <= shell.top + 6) {
        burst(shell)
        shells.splice(i, 1)
      }
    }
    sparks = sparks.filter((item) => item.age < item.life)
    const drag = 0.2 ** seconds
    for (const item of sparks) {
      const [x, y] = [item.x, item.y]
      item.vx *= drag
      item.vy = item.vy * drag + 60 * seconds
      item.x += item.vx * seconds
      item.y += item.vy * seconds
      item.age += seconds
      const left = 1 - item.age / item.life
      context.globalAlpha = Math.min(1, left * 1.8)
      context.strokeStyle = item.color
      context.lineWidth = 1.2 + left * 2
      context.beginPath()
      context.moveTo(x - (item.x - x) * 1.6, y - (item.y - y) * 1.6)
      context.lineTo(item.x, item.y)
      context.stroke()
    }
  }
}

/** Paper kites on long strings, for Makar Sankranti. */
function kites(): Painter {
  const colors: [string, string][] = [
    ['#e5383b', '#ffd166'],
    ['#1f7fd1', '#ffffff'],
    ['#f29f05', '#7b2cbf'],
    ['#2a9d5c', '#ffe08a'],
    ['#d6336c', '#8ce0ff'],
    ['#6a3fc9', '#ffb84d']
  ]
  const count = Math.max(5, Math.min(12, Math.round(width / 190)))
  const list = Array.from({ length: count }, (_, i) => ({
    x: ((i + between(0.25, 0.75)) / count) * width,
    y: between(0.1, 0.5) * height,
    size: between(26, 48),
    phase: between(0, Math.PI * 2),
    color: colors[i % colors.length],
    // They climb into view one after the other.
    delay: between(0, 1.6)
  }))
  const began = performance.now()
  return (now) => {
    for (const kite of list) {
      const t = now / 1000
      const rise = Math.min(1, Math.max(0, (now - began) / 1000 - kite.delay) / 3)
      const up = 1 - (1 - rise) ** 3
      const x = kite.x + Math.sin(t * 0.55 + kite.phase) * 60 + Math.sin(t * 1.3 + kite.phase * 2) * 14
      const y = height + kite.size * 2 - up * (height + kite.size * 2 - kite.y) + Math.cos(t * 0.8 + kite.phase) * 26
      const lean = Math.sin(t * 0.55 + kite.phase + 1.2) * 0.32
      const s = kite.size
      const [main, accent] = kite.color

      context.globalAlpha = 0.45
      context.strokeStyle = '#8a94a3'
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(x, y)
      context.quadraticCurveTo(x - 60, (y + height) / 2, kite.x - 140, height)
      context.stroke()

      context.save()
      context.globalAlpha = 0.95
      context.translate(x, y)
      context.rotate(lean)
      context.fillStyle = main
      context.beginPath()
      context.moveTo(0, -s)
      context.lineTo(s * 0.92, 0)
      context.lineTo(0, s)
      context.lineTo(-s * 0.92, 0)
      context.closePath()
      context.fill()
      context.fillStyle = accent
      context.beginPath()
      context.moveTo(0, -s)
      context.lineTo(s * 0.92, 0)
      context.lineTo(0, 0)
      context.closePath()
      context.moveTo(0, s)
      context.lineTo(-s * 0.92, 0)
      context.lineTo(0, 0)
      context.closePath()
      context.fill()
      // The bamboo spine and bow.
      context.strokeStyle = 'rgba(70,45,20,0.6)'
      context.lineWidth = 1.4
      context.beginPath()
      context.moveTo(0, -s)
      context.lineTo(0, s)
      context.moveTo(-s * 0.92, 0)
      context.quadraticCurveTo(0, -s * 0.72, s * 0.92, 0)
      context.stroke()
      context.fillStyle = main
      context.beginPath()
      context.moveTo(0, s * 0.92)
      context.lineTo(s * 0.26, s * 1.34)
      context.lineTo(-s * 0.26, s * 1.34)
      context.closePath()
      context.fill()
      context.restore()
    }
  }
}

/** A picture as big as the screen that is painted once. */
function backdrop(draw: (paint: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  draw(image.getContext('2d')!)
  return image
}

function wash(paint: CanvasRenderingContext2D, stops: [number, string][]): void {
  const sky = paint.createLinearGradient(0, 0, 0, height)
  for (const [at, color] of stops) sky.addColorStop(at, color)
  paint.fillStyle = sky
  paint.fillRect(0, 0, width, height)
}

function ridge(paint: CanvasRenderingContext2D, base: number, tall: number, color: string, shift: number): void {
  paint.fillStyle = color
  paint.beginPath()
  paint.moveTo(0, height)
  for (let x = 0; x <= width + 20; x += 20) {
    const u = (x / width) * Math.PI * 2 + shift
    paint.lineTo(x, height - base - tall * (0.5 + 0.32 * Math.sin(u * 1.1) + 0.18 * Math.sin(u * 2.7 + 1)))
  }
  paint.lineTo(width, height)
  paint.fill()
}

/** Comes up slowly, so the screen does not change colour with a jump. */
function dawnOf(began: number, now: number, ms: number): number {
  const t = Math.min(1, Math.max(0, (now - began) / ms))
  return t * t * (3 - 2 * t)
}

/** Evening light over the work on screen, a low sun, and birds on their way home. */
function sunset(): Painter {
  const sky = backdrop((paint) => {
    wash(paint, [
      [0, 'rgba(38,32,84,0.62)'],
      [0.38, 'rgba(122,52,104,0.5)'],
      [0.68, 'rgba(232,100,62,0.55)'],
      [0.9, 'rgba(255,170,72,0.72)'],
      [1, 'rgba(255,190,96,0.8)']
    ])
    // Long thin clouds, lit from below.
    for (let i = 0; i < 9; i++) {
      const [x, y] = [((i * 0.37 + 0.08) % 1) * width, height * (0.2 + ((i * 0.23) % 0.42))]
      const long = width * (0.1 + ((i * 0.17) % 0.14))
      const cloud = paint.createRadialGradient(0, 0, 0, 0, 0, long)
      cloud.addColorStop(0, 'rgba(255,196,150,0.42)')
      cloud.addColorStop(1, 'rgba(255,170,130,0)')
      paint.save()
      paint.translate(x, y)
      paint.scale(1, 0.055)
      paint.fillStyle = cloud
      paint.fillRect(-long, -long, long * 2, long * 2)
      paint.restore()
    }
  })
  const hills = backdrop((paint) => {
    ridge(paint, height * 0.05, height * 0.1, 'rgba(110,44,70,0.72)', 0.6)
    ridge(paint, 0, height * 0.095, 'rgba(58,26,54,0.86)', 2.4)
  })
  const sun = sprite([
    [0, 'rgba(255,246,214,1)'],
    [0.3, 'rgba(255,226,140,1)'],
    [0.34, 'rgba(255,196,96,0.6)'],
    [1, 'rgba(255,150,70,0)']
  ])
  const birds = Array.from({ length: 11 }, (_, i) => {
    // A loose V behind the first bird.
    const row = Math.ceil(i / 2)
    return {
      back: row * 42 + between(-6, 6),
      side: (i % 2 ? 1 : -1) * row * 17 + between(-4, 4),
      size: between(8, 12),
      phase: between(0, 6)
    }
  })
  const began = performance.now()
  return (now) => {
    const light = dawnOf(began, now, 2600)
    const t = (now - began) / 1000
    context.globalAlpha = light
    context.drawImage(sky, 0, 0)
    const reach = height * 0.34
    const x = width * 0.68
    const y = height * (0.7 + Math.min(0.12, t * 0.005))
    context.drawImage(sun, x - reach, y - reach, reach * 2, reach * 2)
    context.strokeStyle = 'rgba(44,22,48,0.9)'
    context.lineCap = 'round'
    const lead = ((t * 58) % (width + 700)) - 200
    for (const bird of birds) {
      const bx = lead - bird.back
      const by = height * 0.3 + bird.side + Math.sin(t * 0.7 + bird.phase) * 5 - lead * 0.05
      const flap = Math.sin(t * 7 + bird.phase) * bird.size * 0.55
      context.lineWidth = bird.size * 0.2
      context.beginPath()
      context.moveTo(bx - bird.size, by - flap)
      context.quadraticCurveTo(bx - bird.size * 0.35, by - bird.size * 0.35, bx, by)
      context.quadraticCurveTo(bx + bird.size * 0.35, by - bird.size * 0.35, bx + bird.size, by - flap)
      context.stroke()
    }
    context.drawImage(hills, 0, 0)
  }
}

/** For a shift that ends late: moon and stars. */
function night(): Painter {
  const sky = backdrop((paint) => {
    wash(paint, [
      [0, 'rgba(8,12,38,0.76)'],
      [0.6, 'rgba(22,34,82,0.66)'],
      [1, 'rgba(52,72,132,0.62)']
    ])
    const [x, y, r] = [width * 0.76, height * 0.2, Math.min(width, height) * 0.055]
    const glow = paint.createRadialGradient(x, y, r * 0.6, x, y, r * 5)
    glow.addColorStop(0, 'rgba(255,246,214,0.4)')
    glow.addColorStop(1, 'rgba(255,246,214,0)')
    paint.fillStyle = glow
    paint.fillRect(0, 0, width, height)
    // A crescent: the full moon without the part a second circle covers.
    const moon = document.createElement('canvas')
    moon.width = moon.height = Math.ceil(r * 2)
    const cut = moon.getContext('2d')!
    cut.fillStyle = '#fff4d2'
    cut.beginPath()
    cut.arc(r, r, r, 0, Math.PI * 2)
    cut.fill()
    cut.globalCompositeOperation = 'destination-out'
    cut.beginPath()
    cut.arc(r * 0.55, r * 0.8, r * 0.88, 0, Math.PI * 2)
    cut.fill()
    paint.drawImage(moon, x - r, y - r)
  })
  const hills = backdrop((paint) => {
    ridge(paint, height * 0.05, height * 0.1, 'rgba(20,28,66,0.8)', 0.6)
    ridge(paint, 0, height * 0.095, 'rgba(8,12,34,0.9)', 2.4)
  })
  const stars = Array.from({ length: amount(16_000, 150) }, () => ({
    x: Math.random() * width,
    y: Math.random() ** 1.4 * height * 0.78,
    size: between(0.8, 2.3),
    phase: between(0, 6),
    speed: between(0.8, 2.2)
  }))
  const began = performance.now()
  return (now) => {
    const light = dawnOf(began, now, 2600)
    context.globalAlpha = light
    context.drawImage(sky, 0, 0)
    context.fillStyle = '#ffffff'
    for (const star of stars) {
      context.globalAlpha = light * (0.55 + 0.45 * Math.sin((now / 1000) * star.speed + star.phase))
      context.beginPath()
      context.arc(star.x, star.y, star.size, 0, Math.PI * 2)
      context.fill()
    }
    context.globalAlpha = light
    context.drawImage(hills, 0, 0)
  }
}

function confetti(): Painter {
  const colors = ['#ffcf3f', '#ff5d7a', '#3fb0ff', '#3ecf8e', '#b47bff', '#ff9447']
  const pieces = Array.from({ length: amount(12_000, 220) }, () => ({
    x: Math.random() * width,
    y: -Math.random() * height * 1.1,
    wide: between(6, 11),
    tall: between(9, 16),
    fall: between(95, 190),
    sway: between(10, 34),
    phase: between(0, Math.PI * 2),
    spin: between(-3, 3),
    turn: between(2.5, 6),
    color: pick(colors)
  }))
  return (now, seconds) => {
    context.globalAlpha = 0.95
    for (const item of pieces) {
      item.y += item.fall * seconds
      if (item.y > height + 20) {
        item.y = -20
        item.x = Math.random() * width
      }
      context.save()
      context.translate(item.x + Math.sin(now / 800 + item.phase) * item.sway, item.y)
      context.rotate(item.phase + (now / 1000) * item.spin)
      context.scale(1, Math.cos((now / 1000) * item.turn + item.phase))
      context.fillStyle = item.color
      context.fillRect(-item.wide / 2, -item.tall / 2, item.wide, item.tall)
      context.restore()
    }
  }
}

const EFFECTS: Record<ScreenEffect, () => Painter> = {
  snow,
  fireworks,
  embers,
  kites,
  petals,
  sunset,
  night,
  confetti,
  rain,
  storm,
  blossom: () => falling(['#f7a8c6', '#fbd0df', '#f7cf4d'], 0.7),
  leaves: () => falling(['#d9782d', '#efb23d', '#b8502a'], 1),
  gulal
}
/** `?show=sunset,confetti` paints both, the first one at the back. */
const effects = (new URLSearchParams(location.search).get('show') ?? '')
  .split(',')
  .flatMap((name) => (name in EFFECTS ? [EFFECTS[name as ScreenEffect]] : []))

let painters: Painter[] = []
function resize(): void {
  width = canvas.width = window.innerWidth
  height = canvas.height = window.innerHeight
  painters = effects.map((start) => start())
}

let last = performance.now()
function frame(now: number): void {
  requestAnimationFrame(frame)
  if (now - last < FRAME_MS - 2) return
  const seconds = Math.min(0.1, (now - last) / 1000)
  last = now
  context.globalAlpha = 1
  context.clearRect(0, 0, width, height)
  for (const paint of painters) paint(now, seconds)
}

resize()
window.addEventListener('resize', resize)
requestAnimationFrame(frame)
