// Generates the tray icon and the installer icon without any image dependency.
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

// A droplet on a rounded emerald tile.
function draw(size) {
  const px = Buffer.alloc(size * size * 4)
  const ss = 3 // supersampling

  const inTile = (x, y) => {
    const pad = size * 0.04
    const r = size * 0.26
    const x0 = pad
    const y0 = pad
    const x1 = size - pad
    const y1 = size - pad
    if (x < x0 || y < y0 || x > x1 || y > y1) return false
    const cx = Math.min(Math.max(x, x0 + r), x1 - r)
    const cy = Math.min(Math.max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
  }

  const inDroplet = (x, y) => {
    const u = x / size
    const v = y / size
    const headR = 0.155
    const headX = 0.5
    const headY = 0.63
    if ((u - headX) ** 2 + (v - headY) ** 2 <= headR ** 2) return true
    // triangle from the tip to the head's widest points
    const tipY = 0.26
    const leftX = headX - headR * 0.92
    const rightX = headX + headR * 0.92
    const baseY = headY - headR * 0.35
    if (v > baseY || v < tipY) return false
    const t = (v - tipY) / (baseY - tipY)
    const left = headX + (leftX - headX) * t
    const right = headX + (rightX - headX) * t
    return u >= left && u <= right
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let tile = 0
      let drop = 0
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px1 = x + (sx + 0.5) / ss
          const py1 = y + (sy + 0.5) / ss
          if (inTile(px1, py1)) tile += 1
          if (inDroplet(px1, py1)) drop += 1
        }
      }
      const total = ss * ss
      const t = tile / total
      const d = drop / total

      const g = y / size
      const base = [14 + g * 20, 120 - g * 40, 104 - g * 30]
      const r = base[0] * (1 - d) + 245 * d
      const gg = base[1] * (1 - d) + 252 * d
      const b = base[2] * (1 - d) + 250 * d
      const i = (y * size + x) * 4
      px[i] = Math.round(r)
      px[i + 1] = Math.round(gg)
      px[i + 2] = Math.round(b)
      px[i + 3] = Math.round(255 * Math.max(t, d * t))
    }
  }
  return encodePng(size, size, px)
}

writeFileSync(join(outDir, 'tray.png'), draw(32))
writeFileSync(join(outDir, 'icon.png'), draw(256))
console.log('wrote resources/tray.png and resources/icon.png')
