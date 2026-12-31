import { clamp, lerp, noise, rng, smooth } from "./math"

/**
 * The hiker, modelled as clay: soft shapes pressed together, then skinned to a
 * skeleton. Faces -z, stands on y 0, 1.74 m tall. Runs in the worker.
 */
export type V3 = [number, number, number]
export const BONES = [
  ["hips", null, [0, 0.95, 0]],
  ["spine", "hips", [0, 1.08, 0.005]],
  ["chest", "spine", [0, 1.24, 0.01]],
  ["neck", "chest", [0, 1.46, 0.015]],
  ["head", "neck", [0, 1.535, 0.005]],
  ["pack", "chest", [0, 1.4, 0.13]],
  ["armL", "chest", [-0.172, 1.405, 0.012]],
  ["foreL", "armL", [-0.335, 1.18, 0.012]],
  ["handL", "foreL", [-0.468, 0.99, -0.005]],
  ["armR", "chest", [0.172, 1.405, 0.012]],
  ["foreR", "armR", [0.335, 1.18, 0.012]],
  ["handR", "foreR", [0.468, 0.99, -0.005]],
  ["legL", "hips", [-0.095, 0.91, 0.005]],
  ["shinL", "legL", [-0.105, 0.5, -0.005]],
  ["footL", "shinL", [-0.11, 0.1, 0.012]],
  ["legR", "hips", [0.095, 0.91, 0.005]],
  ["shinR", "legR", [0.105, 0.5, -0.005]],
  ["footR", "shinR", [0.11, 0.1, 0.012]],
] as const
export type BoneName = (typeof BONES)[number][0]
const boneIndex = Object.fromEntries(BONES.map(([name], i) => [name, i])) as Record<BoneName, number>

type Lump = { bone: number; d: (x: number, y: number, z: number) => number; lo: V3; hi: V3 }
/** Cloth takes the outfit colour. The rest keep their own. */
export const STUFF = { skin: 0, cloth: 1, outfit: 2, leather: 3, hair: 4, glossy: 5 }
type Part = {
  cell: number
  melt: number
  stuff: number
  colour: number | ((x: number, y: number, z: number) => number)
  fold?: (x: number, y: number, z: number) => number
  lumps: Lump[]
}

/** A tapering limb from a to b. */
function limb(bone: BoneName, a: V3, b: V3, ra: number, rb: number, flat = 1): Lump {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / flat],
    l2 = dx * dx + dy * dy + dz * dz || 1e-9,
    r = Math.max(ra, rb)
  return {
    bone: boneIndex[bone],
    d(x, y, z) {
      const px = x - a[0],
        py = y - a[1],
        pz = (z - a[2]) / flat
      const t = clamp((px * dx + py * dy + pz * dz) / l2)
      return (Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - lerp(ra, rb, t)) * Math.min(1, flat)
    },
    lo: [0, 1, 2].map((i) => Math.min(a[i], b[i]) - r * (i === 2 ? Math.max(1, flat) : 1)) as V3,
    hi: [0, 1, 2].map((i) => Math.max(a[i], b[i]) + r * (i === 2 ? Math.max(1, flat) : 1)) as V3,
  }
}
function ball(bone: BoneName, c: V3, r: V3): Lump {
  const m = Math.min(...r)
  return {
    bone: boneIndex[bone],
    d(x, y, z) {
      const u = (x - c[0]) / r[0],
        v = (y - c[1]) / r[1],
        w = (z - c[2]) / r[2],
        k = Math.sqrt(u * u + v * v + w * w)
      const g = Math.hypot(u / r[0], v / r[1], w / r[2])
      return k < 1e-4 ? -m : (k * (k - 1)) / g
    },
    lo: c.map((n, i) => n - r[i]) as V3,
    hi: c.map((n, i) => n + r[i]) as V3,
  }
}
function slab(bone: BoneName, c: V3, half: V3, round: number, tilt = 0): Lump {
  const cos = Math.cos(tilt),
    sin = Math.sin(tilt),
    reach = Math.hypot(half[1], half[2])
  return {
    bone: boneIndex[bone],
    d(x, y, z) {
      const py = y - c[1],
        pz = z - c[2]
      const a = Math.abs(x - c[0]) - half[0] + round,
        b = Math.abs(py * cos + pz * sin) - half[1] + round,
        e = Math.abs(-py * sin + pz * cos) - half[2] + round
      return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(e, 0)) + Math.min(Math.max(a, b, e), 0) - round
    },
    lo: [c[0] - half[0], c[1] - reach, c[2] - reach],
    hi: [c[0] + half[0], c[1] + reach, c[2] + reach],
  }
}
const both = (make: (side: -1 | 1, tag: "L" | "R") => Lump[]) => [...make(-1, "L"), ...make(1, "R")]
const bone = (name: string, tag: string) => (name + tag) as BoneName

function parts(fine: number): Part[] {
  const next = rng(83)
  const hairs: Lump[] = [
    ball("head", [0, 1.665, 0.028], [0.108, 0.1, 0.116]),
    ball("head", [0, 1.605, 0.06], [0.095, 0.085, 0.078]),
  ]
  // Locks: a crown swept to one side, a loose fringe, a ragged nape.
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4,
      up = 0.15 + (i / 30) * 0.95
    const dir: V3 = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up) + 0.12]
    const from: V3 = [dir[0] * 0.075, 1.655 + dir[1] * 0.07, 0.025 + dir[2] * 0.08],
      long = 0.066 + next() * 0.038
    hairs.push(
      limb(
        "head",
        from,
        [
          from[0] + dir[0] * long + 0.018,
          from[1] + dir[1] * long * 0.62 - 0.02 * Math.cos(up),
          from[2] + dir[2] * long + 0.01,
        ],
        0.03,
        0.005,
      ),
    )
  }
  for (let i = -3; i <= 3; i++)
    hairs.push(
      limb(
        "head",
        [i * 0.024, 1.715, -0.062],
        [i * 0.03 + 0.012, 1.64 + 0.012 * Math.abs(i % 2) - Math.abs(i) * 0.006, -0.112 + Math.abs(i) * 0.012],
        0.026,
        0.006,
      ),
    )
  for (let i = -3; i <= 3; i++)
    hairs.push(
      limb("head", [i * 0.024, 1.575, 0.1], [i * 0.03, 1.505 - 0.012 * (i & 1), 0.106 - Math.abs(i) * 0.008], 0.026, 0.005),
    )
  const creases = (scale: number, much: number) => (x: number, y: number, z: number) =>
    much * noise(x * scale + z * scale * 0.7, y * scale * 1.5 + z * 3)

  return [
    {
      // Head, neck and ears.
      cell: 0.0105 * fine,
      melt: 0.02,
      stuff: STUFF.skin,
      colour: (x, y, z) =>
        y < 1.578 && y > 1.569 && Math.abs(x) < 0.021 && z < -0.05
          ? 0x9c4d3c
          : y > 1.585 && y < 1.612 && Math.abs(x) > 0.05 && z < -0.03
            ? 0xe08d6b
            : 0xe6a67c,
      lumps: [
        ball("head", [0, 1.655, 0.012], [0.094, 0.104, 0.108]),
        ball("head", [0, 1.6, -0.03], [0.074, 0.076, 0.074]),
        limb("head", [0, 1.548, -0.066], [0, 1.556, -0.058], 0.026, 0.026),
        limb("neck", [0, 1.44, 0.016], [0, 1.57, 0.012], 0.05, 0.046),
        limb("head", [0, 1.628, -0.098], [0, 1.606, -0.112], 0.009, 0.012),
        ball("head", [-0.096, 1.615, 0.01], [0.015, 0.028, 0.02]),
        ball("head", [0.096, 1.615, 0.01], [0.015, 0.028, 0.02]),
      ],
    },
    {
      cell: 0.0072 * fine,
      melt: 0,
      stuff: STUFF.glossy,
      colour: (x, y, z) => (y > 1.6355 && z < -0.094 && (x > 0 ? x < 0.04 : x < -0.036) ? 0xfff8ea : 0x2a1c1c),
      lumps: [-1, 1].map((s) => ball("head", [s * 0.0375, 1.628, -0.0905], [0.0125, 0.02, 0.009])),
    },
    {
      cell: 0.0068 * fine,
      melt: 0.004,
      stuff: STUFF.hair,
      colour: 0x241c26,
      lumps: [-1, 1].map((s) => limb("head", [s * 0.021, 1.661, -0.1], [s * 0.056, 1.665, -0.084], 0.0062, 0.0042)),
    },
    {
      cell: 0.0115 * fine,
      melt: 0.012,
      stuff: STUFF.hair,
      colour: (x, y, z) => (noise(x * 34, y * 14 + z * 20) > 0.28 ? 0x44384a : 0x261f2b),
      lumps: hairs,
    },
    {
      // Cream sweater: body and sleeves.
      cell: 0.0165 * fine,
      melt: 0.05,
      stuff: STUFF.cloth,
      colour: (x, y) => (y < 0.995 && Math.abs(x) < 0.3 ? 0xd8cdb6 : 0xf1e8d3),
      fold: creases(17, 0.0085),
      lumps: [
        limb("spine", [0, 1.02, 0.004], [0, 1.14, 0.008], 0.145, 0.145, 0.78),
        limb("chest", [0, 1.2, 0.01], [0, 1.33, 0.012], 0.15, 0.142, 0.8),
        limb("chest", [-0.1, 1.385, 0.012], [0.1, 1.385, 0.012], 0.076, 0.076),
        ...both((s, t) => [
          limb(bone("arm", t), [s * 0.165, 1.4, 0.012], [s * 0.33, 1.185, 0.012], 0.07, 0.058),
          limb(bone("fore", t), [s * 0.335, 1.18, 0.012], [s * 0.44, 1.03, 0], 0.06, 0.053),
          limb(bone("fore", t), [s * 0.443, 1.026, 0], [s * 0.456, 1.007, 0], 0.041, 0.039),
        ]),
      ],
    },
    {
      // Gilet over it, in the outfit colour, with a thick folded collar.
      cell: 0.0165 * fine,
      melt: 0.036,
      stuff: STUFF.outfit,
      colour: (_, y) => (Math.abs(((y - 0.98) * 15) % 1) < 0.13 ? 0xc6c6c6 : 0xffffff),
      fold: (x, y, z) => 0.008 * Math.abs(Math.sin((y - 0.98) * 47)) + 0.006 * noise(x * 20 + z * 16, y * 12),
      lumps: [
        limb("spine", [0, 1.045, 0.006], [0, 1.15, 0.01], 0.166, 0.166, 0.82),
        limb("chest", [0, 1.21, 0.012], [0, 1.325, 0.014], 0.17, 0.162, 0.82),
        limb("chest", [-0.105, 1.392, 0.014], [0.105, 1.392, 0.014], 0.088, 0.088),
        limb("chest", [-0.045, 1.462, 0.03], [0.045, 1.462, 0.03], 0.055, 0.055),
        limb("chest", [-0.062, 1.455, -0.02], [-0.03, 1.42, -0.09], 0.036, 0.026),
        limb("chest", [0.062, 1.455, -0.02], [0.03, 1.42, -0.09], 0.036, 0.026),
      ],
    },
    {
      // Trousers, loose at the knee and rolled at the ankle.
      cell: 0.0165 * fine,
      melt: 0.034,
      stuff: STUFF.cloth,
      colour: (_, y) => (y < 0.215 ? 0x55617a : 0x2b3346),
      fold: creases(19, 0.009),
      lumps: [
        limb("hips", [-0.05, 0.955, 0.006], [0.05, 0.955, 0.006], 0.122, 0.122, 0.92),
        ...both((s, t) => [
          limb(bone("leg", t), [s * 0.09, 0.89, 0.008], [s * 0.106, 0.52, -0.004], 0.095, 0.071),
          limb(bone("shin", t), [s * 0.106, 0.5, -0.004], [s * 0.109, 0.26, 0.01], 0.073, 0.063),
          limb(bone("shin", t), [s * 0.109, 0.2, 0.012], [s * 0.109, 0.182, 0.012], 0.067, 0.067),
        ]),
      ],
    },
    {
      cell: 0.0135 * fine,
      melt: 0.008,
      stuff: STUFF.cloth,
      colour: (_, y) => (y > 0.152 && y < 0.166 ? 0xd9553a : 0xf1e8d3),
      lumps: both((s, t) => [limb(bone("foot", t), [s * 0.11, 0.1, 0.014], [s * 0.11, 0.17, 0.014], 0.044, 0.044)]),
    },
    {
      // Trail shoes: sole, upper, toe cap.
      cell: 0.0125 * fine,
      melt: 0.013,
      stuff: STUFF.leather,
      colour: (_, y, z) =>
        y < 0.033 ? 0xf3ead6 : z < -0.108 ? 0xf0a13a : y > 0.098 ? 0x7c3420 : Math.abs(((z + 0.045) * 26) % 1) < 0.3 && y > 0.07 && z < 0 ? 0xf3ead6 : 0xd9553a,
      lumps: both((s, t) => [
        limb(bone("foot", t), [s * 0.11, 0.055, 0.036], [s * 0.113, 0.046, -0.105], 0.05, 0.046),
        limb(bone("foot", t), [s * 0.11, 0.09, 0.024], [s * 0.111, 0.076, -0.03], 0.047, 0.042),
        slab(bone("foot", t), [s * 0.112, 0.016, -0.038], [0.053, 0.017, 0.122], 0.016),
      ]),
    },
    {
      cell: 0.0095 * fine,
      melt: 0.01,
      stuff: STUFF.skin,
      colour: 0xe6a67c,
      lumps: both((s, t) => [
        limb(bone("hand", t), [s * 0.462, 0.998, -0.002], [s * 0.492, 0.952, -0.006], 0.03, 0.033, 1.15),
        limb(bone("hand", t), [s * 0.495, 0.945, -0.002], [s * 0.516, 0.9, -0.012], 0.03, 0.018, 1.3),
        limb(bone("hand", t), [s * 0.472, 0.97, -0.034], [s * 0.478, 0.93, -0.058], 0.014, 0.011),
      ]),
    },
    {
      // Canvas rucksack with a lid and two pockets.
      cell: 0.015 * fine,
      melt: 0.012,
      stuff: STUFF.leather,
      colour: (_, y, z) => (y > 1.372 ? 0x7e4a26 : z > 0.302 ? 0xc98a43 : 0xa9662f),
      fold: creases(12, 0.006),
      lumps: [
        slab("pack", [0, 1.23, 0.222], [0.135, 0.165, 0.078], 0.055),
        slab("pack", [0, 1.402, 0.216], [0.14, 0.036, 0.09], 0.032, 0.08),
        slab("pack", [0, 1.18, 0.308], [0.09, 0.085, 0.034], 0.028),
        slab("pack", [-0.146, 1.16, 0.222], [0.028, 0.075, 0.05], 0.024),
        slab("pack", [0.146, 1.16, 0.222], [0.028, 0.075, 0.05], 0.024),
      ],
    },
    {
      // Straps and buckles.
      cell: 0.0095 * fine,
      melt: 0.004,
      stuff: STUFF.leather,
      colour: (x, y, z) =>
        z > 0.336 && y < 1.262 && y > 1.232 ? 0xf2c14e : z < -0.12 && y > 1.27 && y < 1.292 && Math.abs(x) > 0.05 ? 0xf2c14e : 0x4e2c1a,
      lumps: [
        slab("pack", [-0.048, 1.31, 0.312], [0.0115, 0.092, 0.012], 0.008, -0.1),
        slab("pack", [0.048, 1.31, 0.312], [0.0115, 0.092, 0.012], 0.008, -0.1),
        slab("pack", [-0.048, 1.245, 0.338], [0.017, 0.013, 0.009], 0.005),
        slab("pack", [0.048, 1.245, 0.338], [0.017, 0.013, 0.009], 0.005),
        ...both((s) => {
          const path: V3[] = [
            [s * 0.09, 1.42, 0.15],
            [s * 0.112, 1.486, 0.075],
            [s * 0.12, 1.49, 0.005],
            [s * 0.122, 1.43, -0.085],
            [s * 0.122, 1.33, -0.136],
            [s * 0.132, 1.22, -0.142],
            [s * 0.168, 1.12, -0.075],
            [s * 0.172, 1.09, 0.05],
            [s * 0.13, 1.09, 0.16],
          ]
          return path.slice(1).map((b, i) => limb("chest", path[i], b, 0.0165, 0.0165))
        }),
      ],
    },
    {
      // Rolled blanket on top, striped.
      cell: 0.0125 * fine,
      melt: 0.004,
      stuff: STUFF.cloth,
      colour: (x) => [0xd9472f, 0xf4c63f, 0xd9472f, 0xf3ead6, 0x2f8f8a][Math.abs(Math.floor((x + 1) * 27)) % 5],
      lumps: [limb("pack", [-0.15, 1.478, 0.215], [0.15, 1.478, 0.215], 0.052, 0.052)],
    },
    {
      // Steel mug swinging from the side pocket.
      cell: 0.0115 * fine,
      melt: 0.003,
      stuff: STUFF.glossy,
      colour: 0x3f7fa8,
      lumps: [limb("pack", [0.19, 1.08, 0.235], [0.19, 1.125, 0.235], 0.034, 0.034)],
    },
  ]
}

const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, i >> 2])
const EDGES = CORNERS.flatMap(([x, y, z], i) =>
  [
    [x, 1],
    [y, 2],
    [z, 4],
  ]
    .filter(([on]) => !on)
    .map(([, step]) => [i, i + step]),
)

/** Surface nets: one vertex in every cell the surface passes through. */
function mesh(part: Part, into: { position: number[]; normal: number[]; colour: number[]; stuff: number[]; skinIndex: number[]; skinWeight: number[]; index: number[] }) {
  const { lumps, cell, melt, fold } = part
  const field = (x: number, y: number, z: number) => {
    let d = 1e9
    for (const l of lumps) {
      const e = l.d(x, y, z)
      if (melt > 0) {
        const h = Math.max(melt - Math.abs(d - e), 0) / melt
        d = Math.min(d, e) - h * h * melt * 0.25
      } else if (e < d) d = e
    }
    return fold ? d + fold(x, y, z) : d
  }
  const pad = cell * 2 + melt * 0.3 + 0.012
  const lo = [0, 1, 2].map((i) => Math.min(...lumps.map((l) => l.lo[i])) - pad),
    size = [0, 1, 2].map((i) => Math.ceil((Math.max(...lumps.map((l) => l.hi[i])) + pad - lo[i]) / cell) + 1)
  const [nx, ny, nz] = size,
    values = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        values[(k * ny + j) * nx + i] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)
  const seen = new Int32Array(nx * ny * nz).fill(-1)
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const at = (c: number) => values[((k + CORNERS[c][2]) * ny + j + CORNERS[c][1]) * nx + i + CORNERS[c][0]]
        let mask = 0
        for (let c = 0; c < 8; c++) if (at(c) < 0) mask |= 1 << c
        if (!mask || mask === 255) continue
        const sum = [0, 0, 0]
        let n = 0
        for (const [a, b] of EDGES) {
          const [u, v] = [at(a), at(b)]
          if (u < 0 === v < 0) continue
          const t = u / (u - v)
          for (let q = 0; q < 3; q++) sum[q] += lerp(CORNERS[a][q], CORNERS[b][q], t)
          n++
        }
        const p = [i, j, k].map((c, q) => lo[q] + (c + sum[q] / n) * cell)
        const e = cell * 0.7
        const g = [
          field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]),
          field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]),
          field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e),
        ]
        const l = Math.hypot(g[0], g[1], g[2]) || 1
        seen[(k * ny + j) * nx + i] = into.position.length / 3
        into.position.push(...p)
        into.normal.push(g[0] / l, g[1] / l, g[2] / l)
        const c = typeof part.colour === "number" ? part.colour : part.colour(p[0], p[1], p[2])
        into.colour.push(c >> 16, (c >> 8) & 255, c & 255)
        into.stuff.push(part.stuff)
        // Follow the nearest shapes, blending where two of them meet.
        const pull = new Map<number, number>()
        for (const lump of lumps) {
          const w = Math.exp(-Math.max(-0.06, lump.d(p[0], p[1], p[2])) / 0.02)
          pull.set(lump.bone, Math.max(pull.get(lump.bone) ?? 0, w))
        }
        const best = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4),
          total = best.reduce((s, b) => s + b[1], 0)
        for (let q = 0; q < 4; q++) {
          into.skinIndex.push(best[q]?.[0] ?? 0)
          into.skinWeight.push(best[q] ? best[q][1] / total : 0)
        }
      }
  const strides = [1, nx, nx * ny]
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = (k * ny + j) * nx + i,
          here = values[o] < 0
        for (let q = 0; q < 3; q++) {
          if (values[o + strides[q]] < 0 === here) continue
          const [u, v] = [strides[(q + 1) % 3], strides[(q + 2) % 3]]
          const [a, b, c, d] = [seen[o - u - v], seen[o - v], seen[o], seen[o - u]]
          if (a < 0 || b < 0 || c < 0 || d < 0) continue
          if (here) into.index.push(a, b, c, a, c, d)
          else into.index.push(a, c, b, a, d, c)
        }
      }
}

export type Sculpture = ReturnType<typeof sculpt>
export function sculpt(fine = 1) {
  const o = { position: [], normal: [], colour: [], stuff: [], skinIndex: [], skinWeight: [], index: [] } as Parameters<
    typeof mesh
  >[1]
  for (const part of parts(fine)) mesh(part, o)
  return {
    position: new Float32Array(o.position),
    normal: new Float32Array(o.normal),
    colour: new Uint8Array(o.colour),
    stuff: new Float32Array(o.stuff),
    skinIndex: new Uint8Array(o.skinIndex),
    skinWeight: new Float32Array(o.skinWeight),
    index: new Uint32Array(o.index),
  }
}
/** Rough stones, shared by the garden and the valley. */
export function stone(seed: number, detail = 14) {
  const position: number[] = [],
    index: number[] = []
  for (let j = 0; j <= detail; j++)
    for (let i = 0; i <= detail * 2; i++) {
      const a = (i / (detail * 2)) * Math.PI * 2,
        b = (j / detail) * Math.PI
      const d = [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)]
      let r = 1 + 0.16 * noise(d[0] * 1.7 + seed * 7, d[2] * 1.7 + d[1] * 2)
      // Sheared faces, like something that split off a cliff.
      const next = rng(seed * 91 + 5)
      for (let q = 0; q < 8; q++) {
        const [u, v] = [next() * Math.PI * 2, next() * 2 - 0.8],
          l = Math.hypot(1, v)
        const n = [Math.cos(u) / l, v / l, Math.sin(u) / l]
        const along = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
        if (along > 0) r = lerp(r, Math.min(r, (0.72 + next() * 0.2) / along), 0.86)
        else next()
      }
      r *= 1 + 0.03 * noise(d[0] * 7, d[2] * 7 + d[1] * 6)
      position.push(d[0] * r, d[1] * r * 0.74 * lerp(1, 0.8, smooth(0, -1, d[1])), d[2] * r)
    }
  const row = detail * 2 + 1
  for (let j = 0; j < detail; j++)
    for (let i = 0; i < detail * 2; i++) {
      const a = j * row + i,
        b = a + row
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  return { position: new Float32Array(position), index }
}
