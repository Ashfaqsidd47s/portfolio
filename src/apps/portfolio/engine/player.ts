import { BOOTH, HALF, sample, slope, nearest, type Lines } from "./land"
import { clamp, damp, turnTo } from "./math"

export type Solid = { x: number; z: number; r: number }
export type Mode = "walk" | "bike" | "skate"
export type Wish = { x: number; z: number; run: boolean; crouch: boolean; jump: boolean }
export type Body = {
  x: number
  y: number
  z: number
  vx: number
  vz: number
  vy: number
  yaw: number
  speed: number
  ground: boolean
  turning: number
}
export const newBody = (x: number, z: number, yaw = 0): Body => ({ x, y: 0, z, vx: 0, vz: 0, vy: 0, yaw, speed: 0, ground: true, turning: 0 })

const CELL = 8,
  SELF = 0.3
export const PACE = {
  walk: { go: 2.1, run: 5.4 },
  bike: { go: 7.2, run: 11.5 },
  skate: { go: 5.2, run: 8 },
}
/** Deepest water anyone will wade into. */
const WADE = -0.45

/** Where feet can go. No graphics in here, so it can be tested on its own. */
export class Terrain {
  private cells = new Map<number, Solid[]>()
  private heights: Float32Array
  private lines: Lines
  constructor(heights: Float32Array, lines: Lines, solids: Solid[]) {
    this.heights = heights
    this.lines = lines
    for (const s of solids) {
      const reach = s.r + SELF + 0.2
      for (let i = Math.floor((s.x - reach) / CELL); i <= Math.floor((s.x + reach) / CELL); i++)
        for (let j = Math.floor((s.z - reach) / CELL); j <= Math.floor((s.z + reach) / CELL); j++) {
          const key = i * 4096 + j
          if (!this.cells.has(key)) this.cells.set(key, [])
          this.cells.get(key)!.push(s)
        }
    }
  }
  floor(x: number, z: number) {
    let y = sample(this.heights, x, z)
    const { road, bridge, pads } = this.lines
    if (x > -44 && x < -14 && z > 40 && z < 80) {
      const r = nearest(road, x, z)
      if (r.d < 4.1 && r.i >= bridge.from - 2 && r.i <= bridge.to + 2) y = Math.max(y, r.y + 0.05)
    }
    const dx = x - BOOTH.x,
      dz = z - BOOTH.z,
      c = Math.cos(BOOTH.turn),
      s = Math.sin(BOOTH.turn)
    if (Math.abs(dx * c - dz * s) < 2.75 && Math.abs(dx * s + dz * c - 0.35) < 2.45) y = Math.max(y, pads[0].y + 0.17)
    return y
  }
  open(x: number, z: number, y: number) {
    if (Math.abs(x) > HALF - 16 || Math.abs(z) > HALF - 16) return false
    const floor = this.floor(x, z)
    if (floor < WADE) return false
    // Too steep to climb. Coming down is always allowed.
    if (floor > y + 0.02 && floor > sample(this.heights, x, z) - 0.01) return slope(this.heights, x, z)[1] > 0.7
    return true
  }
  near(x: number, z: number) {
    return this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? []
  }
}

/** Returns how hard the landing was, or 0. */
export function step(b: Body, wish: Wish, mode: Mode, dt: number, land: Terrain) {
  const want = Math.min(1, Math.hypot(wish.x, wish.z)),
    pace = PACE[mode]
  const top = (wish.crouch && mode === "walk" ? 1.2 : wish.run ? pace.run : pace.go) * want
  const before = b.yaw
  if (mode === "walk") {
    const grip = b.ground ? 11 : 2.2,
      k = want ? 1 / Math.hypot(wish.x, wish.z) : 0
    b.vx = damp(b.vx, wish.x * k * top, grip, dt)
    b.vz = damp(b.vz, wish.z * k * top, grip, dt)
    if (want > 0.05) b.yaw += turnTo(b.yaw, Math.atan2(wish.x, -wish.z)) * (1 - Math.exp(-dt * 11))
  } else {
    // Wheels roll where they point, and only turn while they roll.
    let along = b.vx * Math.sin(b.yaw) - b.vz * Math.cos(b.yaw)
    if (want > 0.05) {
      const off = turnTo(b.yaw, Math.atan2(wish.x, -wish.z))
      b.yaw += clamp(off, -1, 1) * dt * (1.1 + 1.5 * clamp(along / 4)) * (mode === "skate" ? 1.3 : 1)
      along = damp(along, top * clamp(1.25 - Math.abs(off) * 0.55, 0.25, 1), 1.5, dt)
    } else along = damp(along, 0, mode === "skate" ? 0.55 : 0.85, dt)
    b.vx = Math.sin(b.yaw) * along
    b.vz = -Math.cos(b.yaw) * along
  }
  b.turning = damp(b.turning, turnTo(before, b.yaw) / Math.max(dt, 1e-3), 8, dt)

  const [sx, sz] = [b.x, b.z]
  // Short hops, so nothing is ever stepped over at speed.
  const hops = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vz) * dt) / 0.18))
  for (let h = 0; h < hops; h++) {
    const [dx, dz] = [(b.vx * dt) / hops, (b.vz * dt) / hops]
    if (land.open(b.x + dx, b.z + dz, b.y)) {
      b.x += dx
      b.z += dz
    } else if (land.open(b.x + dx, b.z, b.y)) b.x += dx
    else if (land.open(b.x, b.z + dz, b.y)) b.z += dz
    for (const s of land.near(b.x, b.z)) {
      const [ox, oz] = [b.x - s.x, b.z - s.z],
        d = Math.hypot(ox, oz) || 1e-3,
        gap = s.r + SELF - d
      if (gap <= 0) continue
      const [nx, nz] = [b.x + (ox / d) * gap, b.z + (oz / d) * gap]
      if (land.open(nx, nz, b.y + 1)) {
        b.x = nx
        b.z = nz
      } else {
        b.x -= dx
        b.z -= dz
      }
    }
  }
  const real = Math.hypot(b.x - sx, b.z - sz) / Math.max(dt, 1e-4)
  if (real < Math.hypot(b.vx, b.vz) * 0.5) {
    b.vx = (b.x - sx) / Math.max(dt, 1e-4)
    b.vz = (b.z - sz) / Math.max(dt, 1e-4)
  }
  b.speed = Math.min(real, pace.run * 1.1)

  const floor = land.floor(b.x, b.z)
  let landed = 0
  if (b.ground) {
    if (wish.jump) {
      b.vy = mode === "walk" ? 5.3 : 4.2
      b.ground = false
      b.y += b.vy * dt
    } else if (floor < b.y - 0.45) {
      b.ground = false
      b.vy = 0
    } else b.y = damp(b.y, floor, 22, dt)
  }
  if (!b.ground) {
    b.vy -= 14.5 * dt
    b.y += b.vy * dt
    if (b.y <= floor && b.vy <= 0) {
      landed = clamp(-b.vy / 9, 0.15, 1)
      b.y = floor
      b.vy = 0
      b.ground = true
    }
  }
  return landed
}
