import { TAU, clamp, fbm, lerp, rng } from "./math"

/**
 * The brushwork behind every surface. Four tiling layers in one texture:
 * R broad dabs, G short dabs, B long dry strokes, A a soft wash.
 * Each layer sits around .5, so a shader can push light either way with it.
 */
export function brushPixels(size = 512) {
  const out = new Uint8Array(size * size * 4)
  const next = rng(77)
  function strokes(
    channel: number,
    count: number,
    long: [number, number],
    wide: [number, number],
    angle: () => number,
    load: number,
  ) {
    const layer = new Float32Array(size * size).fill(0.5)
    for (let s = 0; s < count; s++) {
      const cx = next() * size,
        cy = next() * size,
        a = angle(),
        tone = next()
      const l = lerp(long[0], long[1], next()),
        w = lerp(wide[0], wide[1], next())
      const cos = Math.cos(a),
        sin = Math.sin(a),
        bow = (next() - 0.5) * 0.5,
        hair = next() * 9
      const rx = Math.ceil(Math.abs(cos) * l + Math.abs(sin) * w * 1.3),
        ry = Math.ceil(Math.abs(sin) * l + Math.abs(cos) * w * 1.3)
      for (let y = -ry; y <= ry; y++)
        for (let x = -rx; x <= rx; x++) {
          const u = (x * cos + y * sin) / l,
            v = (-x * sin + y * cos) / w + bow * u * u * 2
          const v2 = v * v
          if (u * u + v2 * v2 > 1) continue
          // The brush runs dry towards the end of a stroke and splits into hairs.
          const split = u > 0.2 ? 0.5 + 0.5 * Math.sin(v * 11 + hair) : 1
          const k = load * (1 - Math.max(0, u) * 0.45 * (1 - split)) * Math.min(1, (1 - Math.abs(v)) * 3)
          const px = (Math.floor(cx + x) + size) % size,
            py = (Math.floor(cy + y) + size) % size
          const i = py * size + px
          layer[i] += (tone - layer[i]) * k
        }
    }
    let mean = 0
    for (const v of layer) mean += v
    mean /= layer.length
    let spread = 0
    for (const v of layer) spread += (v - mean) ** 2
    spread = Math.sqrt(spread / layer.length)
    for (let i = 0; i < layer.length; i++)
      out[i * 4 + channel] = clamp(0.5 + ((layer[i] - mean) / spread) * 0.19) * 255
  }
  const k = size / 512,
    area = k * k
  strokes(0, 1500 * area, [20, 46], [6, 13], () => 0.35 + (next() - 0.5) * 1.5, 0.85)
  strokes(1, 6200 * area, [5, 13], [2.5, 5.5], () => next() * TAU, 0.8)
  strokes(2, 4600 * area, [11, 27], [1.7, 3.4], () => Math.PI / 2 + (next() - 0.5) * 0.5, 0.8)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size
      const at = (a: number, b: number) => fbm(a * 6 + 50, b * 6 + 50, 5)
      const wash = lerp(lerp(at(u, v), at(u - 1, v), u), lerp(at(u, v - 1), at(u - 1, v - 1), u), v)
      out[(y * size + x) * 4 + 3] = clamp(0.5 + wash * 0.95) * 255
    }
  return out
}

/** Four cumulus clouds on one sheet. RG which way the surface faces, B depth, A cover. */
export function cloudPixels(cell = 384) {
  const size = cell * 2
  const out = new Uint8Array(size * size * 4)
  for (let n = 0; n < 4; n++) {
    const next = rng(n * 41 + 9)
    type Puff = { x: number; y: number; z: number; r: number }
    const puffs: Puff[] = []
    const towers = [3, 5, 4, 6][n],
      tall = [1, 0.62, 0.84, 0.42][n]
    for (let i = 0; i < towers; i++) {
      const t = (i + 0.5) / towers + (next() - 0.5) * 0.12
      const swell = Math.sin(clamp(t) * Math.PI) ** 0.8 * (0.65 + next() * 0.35)
      for (let j = 0; j <= 4; j++)
        puffs.push({
          x: 0.17 + t * 0.66 + (next() - 0.5) * 0.09,
          y: 0.13 + (0.14 + 0.52 * tall * swell) * (j / 4) * 0.86,
          z: (next() - 0.5) * 0.12,
          r: (0.142 - 0.0125 * j) * (0.75 + swell * 0.45),
        })
    }
    let from = [...puffs]
    for (const [count, scale] of [
      [17, 0.48],
      [6, 0.46],
    ]) {
      const born: Puff[] = []
      for (const p of from)
        for (let i = 0; i < count; i++) {
          const a = next() * TAU,
            b = next() * 1.3
          const y = p.y + (Math.sin(a) * Math.cos(b) * 0.9 + 0.22) * p.r * 0.93
          if (y < 0.12) continue
          born.push({
            x: p.x + Math.cos(a) * Math.cos(b) * p.r * 0.93,
            y,
            z: p.z + Math.sin(b) * p.r * 0.8,
            r: p.r * scale * (0.6 + next() * 0.6),
          })
        }
      puffs.push(...born)
      from = born
    }
    const depth = new Float32Array(cell * cell).fill(-9),
      nx = new Float32Array(cell * cell),
      ny = new Float32Array(cell * cell),
      cover = new Float32Array(cell * cell)
    for (const p of puffs) {
      const r = p.r * cell,
        cx = p.x * cell,
        cy = (1 - p.y) * cell
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(cell, cy + r); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(cell, cx + r); x++) {
          const u = (x - cx) / r,
            v = (y - cy) / r
          const d = Math.hypot(u, v) * (1 + fbm((x / cell) * 14 + p.x * 40, (y / cell) * 14 + p.y * 40, 3) * 0.28)
          if (d >= 1) continue
          const i = y * cell + x,
            up = Math.sqrt(1 - d * d),
            z = p.z + up * p.r
          cover[i] = Math.max(cover[i], clamp((1 - d) * r * 0.32))
          if (z > depth[i]) {
            depth[i] = z
            // Curl the surface, so no puff is left as a plain disc.
            const curl = fbm((x / cell) * 24 + p.z * 60, (y / cell) * 24, 3),
              fold = fbm((x / cell) * 24, (y / cell) * 24 + p.z * 60 + 5, 3)
            nx[i] = clamp(u * 0.8 + curl * 1.1, -1, 1)
            ny[i] = clamp(-v * 0.8 + fold * 1.1, -1, 1)
          }
        }
    }
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const i = y * cell + x,
          // Flat, ragged underside.
          base = clamp((1 - y / cell - 0.11 + noiseEdge(x / cell, n)) / 0.09),
          sides = clamp(x / cell / 0.05) * clamp((1 - x / cell) / 0.05)
        const o = ((size - 1 - (Math.floor(n / 2) * cell + y)) * size + (n % 2) * cell + x) * 4
        out[o] = (nx[i] * 0.5 + 0.5) * 255
        out[o + 1] = (ny[i] * 0.5 + 0.5) * 255
        out[o + 2] = clamp(0.35 + depth[i] * 2.4) * 255
        out[o + 3] = cover[i] * base * sides * 255
      }
  }
  return out
}
const noiseEdge = (x: number, n: number) => fbm(x * 5, n * 7 + 4, 3) * 0.05
