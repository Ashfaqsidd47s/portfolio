import { TAU, clamp, fbm, lerp, noise, ridged, rng, smooth } from "./math"

/**
 * The first valley, in metres. North is -z, east is +x, water is at y 0.
 * Everything here is plain numbers, so the same functions serve the worker that
 * bakes the ground, the player who walks on it and the tests.
 */
export const SIZE = 512
export const HALF = SIZE / 2
export const STEP = 2
export const GRID = SIZE / STEP + 1
export const MASK = 512

export const START = { x: 1.5, z: 147, yaw: 0 }
export const GATE = { x: 1.5, z: 157, turn: 0 }
export const BOOTH = { x: 13, z: 120, turn: -0.28 }
export const FALLS = { x: -71, z: 62 }

const ROAD: [number, number][] = [
  [-6, 262],
  [-7, 226],
  [-8, 190],
  [-7, 160],
  [-9, 132],
  [-18, 104],
  [-28, 80],
  [-29, 58],
  [-20, 36],
  [-3, 17],
  [12, -6],
  [16, -32],
  [6, -60],
  [-12, -86],
  [-14, -112],
  [2, -140],
  [26, -164],
  [40, -196],
  [44, -232],
  [46, -262],
]
const STREAM: [number, number][] = [
  [-69, 62],
  [-60, 61],
  [-46, 56],
  [-29, 58],
  [-10, 64],
  [12, 65],
  [36, 58],
  [60, 57],
  [84, 62],
  [112, 60],
]

export type Line = { x: Float32Array; y: Float32Array; z: Float32Array; s: Float32Array; n: number }
/** A Catmull-Rom curve, walked in short even steps. */
export function trace(points: [number, number][], step = 1.5): Line {
  const at = (i: number) => points[clamp(i, 0, points.length - 1)]
  const out: [number, number][] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step))
    for (let j = 0; j < n; j++) {
      const t = j / n
      out.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t),
        ) as [number, number],
      )
    }
  }
  out.push(at(points.length - 1))
  const n = out.length
  const line = {
    x: new Float32Array(n),
    y: new Float32Array(n),
    z: new Float32Array(n),
    s: new Float32Array(n),
    n,
  }
  out.forEach(([x, z], i) => {
    line.x[i] = x
    line.z[i] = z
    if (i) line.s[i] = line.s[i - 1] + Math.hypot(x - out[i - 1][0], z - out[i - 1][1])
  })
  return line
}
/** Nearest place on a line: how far off it, and how high the line is there. */
export function nearest(line: Line, x: number, z: number) {
  let best = Infinity,
    at = 0
  for (let i = 0; i < line.n; i++) {
    const d = (x - line.x[i]) ** 2 + (z - line.z[i]) ** 2
    if (d < best) {
      best = d
      at = i
    }
  }
  let d = Math.sqrt(best),
    y = line.y[at]
  for (const j of [at - 1, at]) {
    if (j < 0 || j > line.n - 2) continue
    const dx = line.x[j + 1] - line.x[j],
      dz = line.z[j + 1] - line.z[j]
    const t = clamp(((x - line.x[j]) * dx + (z - line.z[j]) * dz) / (dx * dx + dz * dz))
    const off = Math.hypot(x - line.x[j] - dx * t, z - line.z[j] - dz * t)
    if (off <= d) {
      d = off
      y = lerp(line.y[j], line.y[j + 1], t)
    }
  }
  return { d, y, i: at }
}

export const shore = (z: number) =>
  106 - 52 * Math.exp(-(((z + 48) / 78) ** 2)) + 6 * Math.sin(z * 0.045) + 3.5 * Math.sin(z * 0.11 + 1)
const cliffAt = (z: number) =>
  -66 +
  9 * Math.sin(z * 0.021 + 0.4) +
  5 * Math.sin(z * 0.06 + 2) +
  6 * fbm(z * 0.04, 3.7, 3) -
  9 * Math.exp(-(((z - FALLS.z) / 9) ** 2))

/** The valley before anyone built a road through it. */
function wild(x: number, z: number) {
  let y =
    12 + 3 * fbm(x * 0.013 + 4, z * 0.013, 3) + 1.1 * fbm(x * 0.045, z * 0.045 + 8, 3) + smooth(60, 190, z) * 3
  // Down to the lake, over a small lip of beach.
  const inland = shore(z) - x
  y = inland > 0 ? 0.1 + inland * 0.035 * (1 - smooth(6, 60, inland)) + y * smooth(4, 74, inland) : inland * 0.24
  y = Math.max(-11, y)
  // West: a wall of rock, then forest shelves above it.
  const wall = cliffAt(z) - x
  if (wall > -12) {
    const rough = 4.5 * fbm(x * 0.07, z * 0.09, 3)
    y += 44 * smooth(-3, 17, wall + rough) + 21 * smooth(26, 46, wall + rough * 2) + Math.max(0, wall - 18) * 0.3
    y += smooth(-2, 12, wall) * (ridged(x * 0.035, z * 0.05, 4) - 0.35) * lerp(15, 5, smooth(16, 40, wall))
  }
  // North: wooded shoulders. South: the hills the road comes over.
  const north = -z - 146 + 14 * Math.sin(x * 0.021) + 10 * fbm(x * 0.02, 7, 2)
  const gap = smooth(6, 44, Math.abs(x - 44))
  y += smooth(0, 105, north) * (54 + 34 * ridged(x * 0.014, z * 0.014, 3)) * lerp(0.35, 1, gap) * smooth(-60, 40, inland)
  const south = z - 186
  y += smooth(0, 74, south) * (30 + 22 * ridged(x * 0.013 + 5, z * 0.013, 3)) * lerp(0.12, 1, smooth(5, 46, Math.abs(x + 6)))
  return y
}

export type Pad = { x: number; z: number; r: number; y: number }
export type Lines = { road: Line; stream: Line; pads: Pad[]; bridge: { from: number; to: number } }

/** Road, stream and building plots, with the heights they settle at. */
export function layout(): Lines {
  const road = trace(ROAD),
    stream = trace(STREAM)
  const raw = Array.from({ length: road.n }, (_, i) => Math.max(2.2, wild(road.x[i], road.z[i])))
  const reach = 14
  for (let i = 0; i < road.n; i++) {
    let sum = 0,
      total = 0
    for (let j = -reach; j <= reach; j++) {
      const k = reach + 1 - Math.abs(j)
      sum += raw[clamp(i + j, 0, road.n - 1)] * k
      total += k
    }
    road.y[i] = sum / total
  }
  let level = Infinity
  for (let i = 0; i < stream.n; i++) {
    const ground = wild(stream.x[i], stream.z[i])
    level = Math.min(level, Math.max(0.02, (i < 8 ? 12.5 : ground) - 1.5))
    stream.y[i] = level
  }
  for (let pass = 0; pass < 4; pass++)
    for (let i = 1; i < stream.n - 1; i++) stream.y[i] = (stream.y[i - 1] + stream.y[i] * 2 + stream.y[i + 1]) / 4
  const pads = [
    { ...BOOTH, r: 5.5 },
    { ...GATE, r: 4 },
  ].map(({ x, z, r }) => ({ x, z, r, y: wild(x, z) }))
  let from = road.n,
    to = 0
  for (let i = 0; i < road.n; i++)
    if (nearest(stream, road.x[i], road.z[i]).d < 7.2) {
      from = Math.min(from, i)
      to = Math.max(to, i)
    }
  return { road, stream, pads, bridge: { from, to } }
}

function heightAt(x: number, z: number, lines: Lines) {
  let y = wild(x, z)
  for (const p of lines.pads) y = lerp(p.y, y, smooth(p.r, p.r + 7, Math.hypot(x - p.x, z - p.z)))
  if (Math.abs(x) < 80) {
    const road = nearest(lines.road, x, z)
    y = lerp(road.y - 0.1, y, smooth(4.6, 15, road.d))
  }
  if (x > -76 && z > 36 && z < 84) {
    const water = nearest(lines.stream, x, z)
    y = Math.min(y, lerp(water.y - 0.85, y + 1, smooth(1.7, 8.5, water.d)))
  }
  return y
}

export function sample(heights: Float32Array, x: number, z: number) {
  const u = clamp((x + HALF) / STEP, 0, GRID - 1.001),
    v = clamp((z + HALF) / STEP, 0, GRID - 1.001)
  const i = Math.floor(u),
    j = Math.floor(v),
    s = u - i,
    t = v - j,
    k = j * GRID + i
  return lerp(
    lerp(heights[k], heights[k + 1], s),
    lerp(heights[k + GRID], heights[k + GRID + 1], s),
    t,
  )
}
export function slope(heights: Float32Array, x: number, z: number, e = 1.2): [number, number, number] {
  const nx = sample(heights, x - e, z) - sample(heights, x + e, z),
    nz = sample(heights, x, z - e) - sample(heights, x, z + e),
    l = Math.hypot(nx, 2 * e, nz)
  return [nx / l, (2 * e) / l, nz / l]
}

export const SUN: [number, number, number] = (() => {
  const v = [0.66, 0.6, 0.46],
    l = Math.hypot(...v)
  return [v[0] / l, v[1] / l, v[2] / l]
})()

/** x, y, z, scale, turn, kind, tone. Kinds: 0 deodar, 1 broadleaf, 2 bush, 3 boulder. */
export const TREE = 7

function plant(heights: Float32Array, lines: Lines) {
  const next = rng(311),
    out: number[] = []
  const cell = 5.4
  for (let gz = -HALF + 3; gz < HALF - 3; gz += cell)
    for (let gx = -HALF + 3; gx < HALF - 3; gx += cell) {
      const x = gx + next() * cell,
        z = gz + next() * cell,
        [luck, size, turn, tone] = [next(), next(), next() * TAU, next()]
      const y = sample(heights, x, z)
      if (y < 0.7) continue
      const [, up] = slope(heights, x, z, 2)
      if (lines.pads.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 5)) continue
      const road = Math.abs(x) < 80 ? nearest(lines.road, x, z).d : 99
      const water = x > -80 && z > 30 && z < 90 ? nearest(lines.stream, x, z).d : 99
      if (road < 6.2 || water < 3.4) continue
      const clump = fbm(x * 0.02 + 9, z * 0.02, 3)
      const wall = cliffAt(z) - x
      // Open grass in the middle, forest thickening towards every edge.
      const forest = clamp(
        smooth(-118, -165, z) * 0.62 +
          smooth(178, 215, z) * 0.55 +
          smooth(34, 60, wall) * 0.7 +
          smooth(-24, -6, wall) * 0.25 +
          smooth(0.12, 0.36, clump) * 0.3,
      )
      // Keep the first view clear, from the gate to the lake and the peaks.
      const view = z < 160 && z > -40 && Math.abs(x - 10 - (147 - z) * 0.16) < 17 + (147 - z) * 0.2
      const open = view ? 0.05 : 1
      if (up > 0.74 && luck < forest * 0.62 * open) {
        const high = smooth(20, 70, y) + (z < -120 ? 0.5 : 0)
        const kind = next() < 0.42 + high * 0.5 ? 0 : 1
        out.push(x, y - 0.12, z, (kind ? 0.72 : 0.8) + size * 0.62, turn, kind, tone)
      } else if (up > 0.7 && luck > 0.955 - forest * 0.06 && (!view || luck > 0.985))
        out.push(x, y - 0.05, z, 0.7 + size * 0.75, turn, 2, tone)
      else if (luck > 0.9 && luck < 0.9 + (up < 0.8 ? 0.055 : 0.014) + (water < 8 ? 0.1 : 0))
        out.push(x, y - 0.1, z, 0.35 + size * size * (up < 0.8 ? 2.2 : 1), turn, 3, tone)
    }
  // Stones along the stream, and a few boulders that frame the start.
  for (let i = 6; i < lines.stream.n - 4; i += 1) {
    const side = next() < 0.5 ? -1 : 1,
      j = Math.min(i + 1, lines.stream.n - 1)
    const dx = lines.stream.x[j] - lines.stream.x[i],
      dz = lines.stream.z[j] - lines.stream.z[i],
      l = Math.hypot(dx, dz)
    const off = side * (2 + next() * 1.8),
      x = lines.stream.x[i] - (dz / l) * off,
      z = lines.stream.z[i] + (dx / l) * off
    if (nearest(lines.road, x, z).d < 5.4) continue
    out.push(x, sample(heights, x, z) - 0.12, z, 0.22 + next() ** 2 * 0.75, next() * TAU, 3, next())
  }
  return new Float32Array(out)
}

export type Land = ReturnType<typeof bakeLand>
export function bakeLand() {
  const lines = layout()
  const heights = new Float32Array(GRID * GRID)
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) heights[j * GRID + i] = heightAt(i * STEP - HALF, j * STEP - HALF, lines)
  const trees = plant(heights, lines)
  // How much sky each tree takes from the ground beside it.
  const shade = new Float32Array(MASK * MASK).fill(1)
  for (let i = 0; i < trees.length; i += TREE) {
    const kind = trees[i + 5],
      s = trees[i + 3]
    const r = kind === 0 ? 2.5 * s : kind === 1 ? 3.7 * s : kind === 2 ? 1.2 * s : 1.1 * s,
      tall = kind === 0 ? 5 * s : kind === 1 ? 4.6 * s : 0.4
    const cx = trees[i] - (SUN[0] / SUN[1]) * tall * 0.75,
      cz = trees[i + 2] - (SUN[2] / SUN[1]) * tall * 0.75
    for (let z = Math.floor(cz - r - 1); z <= cz + r + 1; z++)
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const [u, v] = [x + HALF, z + HALF]
        if (u < 0 || v < 0 || u >= MASK || v >= MASK) continue
        const d = Math.hypot(x - cx, z - cz) / r
        shade[v * MASK + u] *= 1 - 0.72 * smooth(1.05, 0.35, d)
      }
  }
  const one = new Uint8Array(MASK * MASK * 4),
    two = new Uint8Array(MASK * MASK * 4)
  for (let v = 0; v < MASK; v++)
    for (let u = 0; u < MASK; u++) {
      const x = ((u + 0.5) / MASK) * SIZE - HALF,
        z = ((v + 0.5) / MASK) * SIZE - HALF,
        o = (v * MASK + u) * 4
      const y = sample(heights, x, z),
        [nx, ny, nz] = slope(heights, x, z)
      // Walk towards the sun. Whatever is in the way takes light, softly.
      let open = 1
      if (y > -2)
        for (let t = 3; t < 150 && open > 0; t *= 1.22) {
          const high = y + 0.5 + (SUN[1] / Math.hypot(SUN[0], SUN[2])) * t,
            l = Math.hypot(SUN[0], SUN[2])
          const px = x + (SUN[0] / l) * t,
            pz = z + (SUN[2] / l) * t
          if (Math.abs(px) > HALF || Math.abs(pz) > HALF) break
          open = Math.min(open, clamp(0.5 + ((high - sample(heights, px, pz)) / t) * 7))
        }
      let hollow = 0
      for (const r of [5, 12])
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU
          hollow += clamp((sample(heights, x + Math.cos(a) * r, z + Math.sin(a) * r) - y) / r, 0, 1.4)
        }
      one[o] = (nx * 0.5 + 0.5) * 255
      one[o + 1] = (nz * 0.5 + 0.5) * 255
      one[o + 2] = open * shade[o / 4] * 255
      one[o + 3] = clamp(1 - hollow / 9) * 255
      const road = Math.abs(x) < 90 ? nearest(lines.road, x, z).d : 99
      const water = x > -80 && z > 36 && z < 84 ? nearest(lines.stream, x, z).d : 99
      const inland = shore(z) - x
      let dirt = smooth(6.8, 4.2, road) * 0.8 + smooth(4.6, 2, water) * 0.55
      for (const p of lines.pads) dirt = Math.max(dirt, smooth(p.r + 1.8, p.r - 2.4, Math.hypot(x - p.x, z - p.z)) * 0.9)
      // A trodden line from the gate to the dressing room.
      const path = nearestOn(x, z, [GATE.x, GATE.z - 2], [BOOTH.x - 2, BOOTH.z + 4])
      dirt = Math.max(dirt, smooth(1.5, 0.3, path + noise(x * 0.3, z * 0.3) * 0.5) * 0.62)
      const sand = smooth(13, 5, inland + 3 * noise(x * 0.09, z * 0.09)) * smooth(3.4, 1.5, y)
      two[o] = clamp(Math.max(smooth(0.84, 0.72, ny), dirt * 1.15, sand * 1.4, smooth(5.8, 4.6, road), smooth(0.5, 0.1, y))) * 255
      two[o + 1] = clamp(dirt) * 255
      two[o + 2] = clamp(sand) * 255
      two[o + 3] = clamp(Math.max(smooth(1, -3.5, y), smooth(3.4, 1.6, water) * 0.35)) * 255
    }
  return { heights, one, two, trees, lines, chart: chart(heights, one, two, trees, lines) }
}
function nearestOn(x: number, z: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}

/** The same ground as a small painted map for the corner of the screen. */
function chart(heights: Float32Array, one: Uint8Array, two: Uint8Array, trees: Float32Array, lines: Lines) {
  const out = new Uint8ClampedArray(MASK * MASK * 4)
  const put = (i: number, c: number[], k: number) => {
    for (let q = 0; q < 3; q++) out[i + q] = lerp(out[i + q], c[q], k)
  }
  for (let v = 0; v < MASK; v++)
    for (let u = 0; u < MASK; u++) {
      const i = (v * MASK + u) * 4,
        x = u - HALF,
        z = v - HALF,
        y = sample(heights, x, z)
      const light = 0.8 + (one[i] / 255 - 0.5) * 1.1 + (one[i + 1] / 255 - 0.5) * 0.5
      const wash = noise(x * 0.06, z * 0.06) * 0.5 + noise(x * 0.2, z * 0.2) * 0.25
      out[i] = 158
      out[i + 1] = 193
      out[i + 2] = 102
      out[i + 3] = 255
      put(i, [196, 208, 124], clamp(0.4 + wash))
      put(i, [138, 134, 140], smooth(0.8, 0.62, Math.sqrt(Math.max(0, 1 - (one[i] / 127.5 - 1) ** 2 - (one[i + 1] / 127.5 - 1) ** 2))))
      put(i, [235, 217, 168], two[i + 2] / 255)
      for (let q = 0; q < 3; q++) out[i + q] *= clamp(light, 0.6, 1.16)
      if (y < 0) put(i, y < -3 ? [58, 142, 190] : [104, 186, 210], smooth(0.2, -0.3, y))
    }
  const dot = (x: number, z: number, r: number, c: number[], k = 1) => {
    for (let b = Math.floor(z - r); b <= z + r; b++)
      for (let a = Math.floor(x - r); a <= x + r; a++) {
        if (a < -HALF || b < -HALF || a >= HALF || b >= HALF) continue
        put(((b + HALF) * MASK + a + HALF) * 4, c, clamp(r + 0.5 - Math.hypot(a - x, b - z)) * k)
      }
  }
  for (let i = 0; i < lines.stream.n; i++) dot(lines.stream.x[i], lines.stream.z[i], 2.2, [96, 178, 208])
  for (let i = 0; i < trees.length; i += TREE)
    if (trees[i + 5] < 2) dot(trees[i], trees[i + 2], 2.4 * trees[i + 3], trees[i + 5] ? [94, 138, 62] : [62, 108, 74], 0.8)
  for (let i = 0; i < lines.road.n; i++) dot(lines.road.x[i], lines.road.z[i], 4.2, [255, 250, 236])
  for (let i = 0; i < lines.road.n; i++) dot(lines.road.x[i], lines.road.z[i], 3, [126, 128, 142])
  return out
}

/** Peaks around the valley: one ring that starts exactly at the edge of the land. */
export function bakePeaks(heights: Float32Array, around = 460, deep = 70) {
  const position = new Float32Array((around + 1) * (deep + 1) * 3)
  const index = new Uint32Array(around * deep * 6)
  let p = 0
  for (let j = 0; j <= deep; j++)
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * TAU,
        dx = Math.sin(a),
        dz = -Math.cos(a)
      const t = j / deep,
        edge = (HALF - 1) / Math.max(Math.abs(dx), Math.abs(dz))
      const r = lerp(edge, 1500, t ** 1.35),
        x = dx * r,
        z = dz * r
      // Highest in the north, where the road is heading. Low across the lake.
      const north = smooth(-0.15, 0.85, -dz),
        lake = smooth(0.35, 0.95, dx) * smooth(0.95, 0.3, Math.abs(dz + 0.15))
      // Bend the noise with itself, so ridges wander and branch like real ones.
      const wx = x + fbm(x * 0.0032 + 7, z * 0.0032, 3) * 150,
        wz = z + fbm(x * 0.0032, z * 0.0032 + 9, 3) * 150
      const crest = ridged(wx * 0.00135 + 2.3, wz * 0.00135 + 0.6, 6),
        folds = ridged(wx * 0.0062, wz * 0.0062 + 3, 4)
      const out = r - edge
      const foot = smooth(30 + lake * 210, 620 + lake * 260, out)
      const tall = lerp(205, 335, north) * lerp(1, 0.62, lake) * (dx < -0.2 ? 1.1 : 1)
      let y = foot * tall * (0.2 + crest) + foot * folds * lerp(46, 74, north) + smooth(0, 110, out) * 9 * fbm(x * 0.012, z * 0.012, 3)
      y *= 1 - smooth(980, 1500, r) * 0.45
      const from = sample(heights, dx * edge, dz * edge)
      y += lerp(from, -16 * lake, smooth(0, lerp(300, 60, lake), out))
      position[p++] = x
      position[p++] = j ? y : from - 0.4
      position[p++] = z
    }
  let q = 0
  for (let j = 0; j < deep; j++)
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i,
        b = a + around + 1
      index.set([a, a + 1, b, a + 1, b + 1, b], q)
      q += 6
    }
  return { position, index }
}
