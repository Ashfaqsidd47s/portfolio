export type Point = { x: number; z: number }
export const start = { x: 3.2, z: 25 }
export const doorway = { x: 5.51, z: 31.6 }
export const booth = { x: 7.25, z: 12 }
export const trails = [
  [
    { x: 0, z: 34 },
    { x: 0, z: 19 },
    { x: -1, z: 13 },
    { x: -4, z: 8 },
    { x: -7, z: 4 },
    { x: -8, z: -1 },
    { x: -8, z: -14 },
    { x: -5, z: -19 },
    { x: -1, z: -21 },
  ],
]
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
export const riverZ = -9
export const bridges = [-8]
export const hill = (x: number, z: number) => {
  const outside = Math.max(0, Math.abs(x) - 21, Math.abs(z - 6) - 32)
  return (
    0.36 * Math.sin(x * 0.22) * Math.cos(z * 0.21) +
    0.25 * Math.sin(0.27 * z) +
    outside * (0.115 + 0.054 * Math.sin(x * 0.16 + z * 0.1))
  )
}
export function floor(x: number, z: number) {
  // Grade the approach gradually where the road crosses the river.
  const approach = clamp(1 - Math.abs(x - bridges[0]) / 7, 0, 1)
  const bank = clamp((Math.abs(z - riverZ) - 3) / (3 + 7 * approach), 0, 1)
  return hill(x, z) * bank + 0.22 * (1 - bank)
}

export function roadDistance(p: Point) {
  let d = Infinity
  for (const line of trails)
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i],
        dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      d = Math.min(d, Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz))
    }
  return d
}

export type Obstacle = Point & { r: number }
export function canRide(x: number, z: number, trees: Obstacle[]) {
  if (Math.abs(x - doorway.x) < 1.22 && Math.abs(z - doorway.z) < 0.37) return false
  if (Math.abs(x - booth.x) < 2.4 && Math.abs(z - booth.z) < 1.35) return false
  if (Math.abs(x) > 21 || z > 34 || z < -23) return false
  if (Math.abs(z - riverZ) < 3.4 && !bridges.some((b) => Math.abs(x - b) < 1.65)) return false
  return !trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < t.r * t.r)
}
export function riderState() {
  return { ...start, yaw: 0, speed: 0, roll: 0 }
}
export type Rider = ReturnType<typeof riderState>
export function advance(p: Rider, dt: number, pedal: number, turn: number, trees: Obstacle[], pace = 9) {
  p.yaw += turn * dt * 2.15
  const target = pedal > 0 ? pedal * pace : pedal * pace * 0.52
  p.speed += (target - p.speed) * (1 - Math.exp(-dt * (pace < 6 ? 14 : pedal === 0 ? 4 : 3)))
  const dx = Math.sin(p.yaw) * p.speed * dt,
    dz = -Math.cos(p.yaw) * p.speed * dt
  const x = p.x,
    z = p.z
  if (canRide(x + dx, z, trees)) p.x += dx
  if (canRide(p.x, z + dz, trees)) p.z += dz
  const moved = Math.hypot(p.x - x, p.z - z)
  p.roll += (Math.sign(p.speed) * moved) / 0.37
  return moved
}
