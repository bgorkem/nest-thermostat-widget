import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const buildDir = join(root, 'build')
mkdirSync(buildDir, { recursive: true })

const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  CRC_TABLE[n] = c >>> 0
}

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const name = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, crc])
}

function png(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function mix(out, index, red, green, blue, alpha) {
  if (alpha <= 0) return
  const dstA = out[index + 3] / 255
  const srcA = alpha / 255
  const next = srcA + dstA * (1 - srcA)
  if (next <= 0) return
  out[index] = Math.round((red * srcA + out[index] * dstA * (1 - srcA)) / next)
  out[index + 1] = Math.round((green * srcA + out[index + 1] * dstA * (1 - srcA)) / next)
  out[index + 2] = Math.round((blue * srcA + out[index + 2] * dstA * (1 - srcA)) / next)
  out[index + 3] = Math.round(next * 255)
}

function coverage(distance) {
  if (distance <= -0.8) return 255
  if (distance >= 0.8) return 0
  return Math.round((0.8 - distance) * (255 / 1.6))
}

function icon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const center = (size - 1) / 2
  const radius = size * 0.22
  const half = size * 0.5 - size * 0.08
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x - center
      const py = y - center
      const qx = Math.abs(px) - half + radius
      const qy = Math.abs(py) - half + radius
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
      const inside = Math.min(Math.max(qx, qy), 0)
      const dist = outside + inside - radius
      const alpha = coverage(dist)
      const t = y / size
      const red = Math.round(255 * (1 - t) + 232 * t)
      const green = Math.round(176 * (1 - t) + 98 * t)
      const blue = Math.round(64 * (1 - t) + 16 * t)
      mix(rgba, (y * size + x) * 4, red, green, blue, alpha)
    }
  }
  paintThermometer(rgba, size, 255, 255, 255, 255)
  return png(size, size, rgba)
}

function tray(size, red, green, blue) {
  const rgba = Buffer.alloc(size * size * 4)
  paintThermometer(rgba, size, red, green, blue, 255)
  return png(size, size, rgba)
}

function paintThermometer(rgba, size, red, green, blue, alpha) {
  const cx = (size - 1) / 2
  const bulbR = size * 0.17
  const bulbY = size * 0.72
  const stemHalf = size * 0.065
  const stemTop = size * 0.16
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const bulbDist = Math.hypot(x - cx, y - bulbY) - bulbR
      const capDist = Math.hypot(x - cx, y - stemTop) - stemHalf
      const stemDist =
        y < stemTop || y > bulbY
          ? 8
          : Math.abs(x - cx) - stemHalf
      const dist = Math.min(bulbDist, capDist, stemDist)
      mix(rgba, (y * size + x) * 4, red, green, blue, Math.round((coverage(dist) / 255) * alpha))
    }
  }
}

writeFileSync(join(buildDir, 'icon.png'), icon(512))
writeFileSync(join(buildDir, 'trayTemplate.png'), tray(22, 0, 0, 0))
writeFileSync(join(buildDir, 'trayTemplate@2x.png'), tray(44, 0, 0, 0))
writeFileSync(join(buildDir, 'tray.png'), tray(22, 196, 80, 0))
