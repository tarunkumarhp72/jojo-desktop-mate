// Generates the tray icon and the installer icon without any external image dependency.
// Run with: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'resources')
mkdirSync(outDir, { recursive: true })

function crc32(buf) {
  let c
  const table = []
  for (let n = 0; n < 256; n++) {
    c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (const byte of buf) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function inRect(u, v, x0, y0, w, h) {
  return u >= x0 && u <= x0 + w && v >= y0 && v <= y0 + h
}

function inRoundRect(u, v, x0, y0, x1, y1, r) {
  if (u < x0 || v < y0 || u > x1 || v > y1) return false
  const cx = Math.min(Math.max(u, x0 + r), x1 - r)
  const cy = Math.min(Math.max(v, y0 + r), y1 - r)
  return (u - cx) ** 2 + (v - cy) ** 2 <= r * r
}

// Stacked geometric "jo. / jo" mark on a dark charcoal tile.
function inJojoMark(u, v) {
  // 10x10 normalized grid mapped into [0.12, 0.88]
  const gx = (u - 0.12) / 0.76 * 10
  const gy = (v - 0.12) / 0.76 * 10
  if (gx < 0 || gx > 10 || gy < 0 || gy > 10) return false

  // Top "j" dot
  if (inRect(gx, gy, 1.5, 0.2, 1.2, 1.1)) return true
  // Top "j" vertical stem + bottom-left foot
  if (inRect(gx, gy, 1.5, 1.7, 1.2, 3.3)) return true
  if (inRect(gx, gy, 0.3, 3.8, 2.4, 1.2)) return true
  // Top "o" hollow square
  const inTopOOuter = inRect(gx, gy, 3.3, 1.7, 3.8, 3.3)
  const inTopOInner = inRect(gx, gy, 4.5, 2.7, 1.4, 1.3)
  if (inTopOOuter && !inTopOInner) return true
  // Top "." dot
  if (inRect(gx, gy, 7.7, 3.8, 1.2, 1.2)) return true

  // Bottom "j" stem + bottom-left foot
  if (inRect(gx, gy, 3.3, 5.7, 1.2, 3.8)) return true
  if (inRect(gx, gy, 2.1, 8.3, 2.4, 1.2)) return true
  // Bottom "o" hollow square
  const inBotOOuter = inRect(gx, gy, 5.1, 5.7, 3.8, 3.8)
  const inBotOInner = inRect(gx, gy, 6.3, 6.9, 1.4, 1.4)
  if (inBotOOuter && !inBotOInner) return true

  return false
}

function draw(size) {
  const px = Buffer.alloc(size * size * 4)
  const ss = 4

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let tileCount = 0
      let borderCount = 0
      let markCount = 0

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size
          const v = (y + (sy + 0.5) / ss) / size

          if (!inRoundRect(u, v, 0.04, 0.04, 0.96, 0.96, 0.16)) continue
          tileCount++
          if (!inRoundRect(u, v, 0.065, 0.065, 0.935, 0.935, 0.14)) borderCount++
          if (inJojoMark(u, v)) markCount++
        }
      }

      const total = ss * ss
      const t = tileCount / total
      const b = borderCount / total
      const m = markCount / total

      // Neutral charcoal tile (#242426) with subtle rim (#3b3b40) and crisp white mark (#f5f5f5)
      let r = 36 * (1 - b) + 60 * b
      let g = 36 * (1 - b) + 60 * b
      let bl = 38 * (1 - b) + 64 * b

      r = r * (1 - m) + 245 * m
      g = g * (1 - m) + 245 * m
      bl = bl * (1 - m) + 245 * m

      const i = (y * size + x) * 4
      px[i] = Math.round(r)
      px[i + 1] = Math.round(g)
      px[i + 2] = Math.round(bl)
      px[i + 3] = Math.round(255 * t)
    }
  }
  return encodePng(size, size, px)
}

writeFileSync(join(outDir, 'tray.png'), draw(32))
writeFileSync(join(outDir, 'icon.png'), draw(256))
console.log('wrote resources/tray.png and resources/icon.png')
