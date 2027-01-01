import { beforeAll, describe, expect, it } from "vitest"
import { BOOTH, GATE, START, TREE, bakeLand, sample } from "./land"
import { Terrain, newBody, step, type Mode, type Solid, type Wish } from "./player"

let land: ReturnType<typeof bakeLand>, terrain: Terrain
const still: Wish = { x: 0, z: 0, run: false, crouch: false, jump: false }
function put(x: number, z: number, yaw = 0) {
  const b = newBody(x, z, yaw)
  b.y = terrain.floor(x, z)
  return b
}
function go(b: ReturnType<typeof newBody>, wish: Partial<Wish>, seconds: number, mode: Mode = "walk", dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) step(b, { ...still, ...wish }, mode, dt, terrain)
  return b
}

describe("the valley underfoot", () => {
  beforeAll(() => {
    land = bakeLand()
    const solids: Solid[] = []
    for (let i = 0; i < land.trees.length; i += TREE) if (land.trees[i + 5] < 2) solids.push({ x: land.trees[i], z: land.trees[i + 2], r: 0.32 * land.trees[i + 3] + 0.1 })
    terrain = new Terrain(land.heights, land.lines, solids)
  }, 30000)

  it("starts on open ground, walks north and runs faster", () => {
    const walked = go(put(START.x, START.z), { z: -1 }, 2),
      ran = go(put(START.x, START.z), { z: -1, run: true }, 2)
    expect(START.z - walked.z).toBeGreaterThan(3)
    expect(START.z - ran.z).toBeGreaterThan((START.z - walked.z) * 2)
    expect(walked.y).toBeCloseTo(terrain.floor(walked.x, walked.z), 1)
  })
  it("covers the same ground at any frame rate", () => {
    const [a, b] = [1 / 30, 1 / 120].map((dt) => go(put(START.x, START.z), { z: -1, run: true }, 3, "walk", dt))
    expect(Math.abs(a.z - b.z)).toBeLessThan(0.5)
  })
  it("comes back down after a jump", () => {
    const b = put(START.x, START.z)
    step(b, { ...still, jump: true }, "walk", 1 / 60, terrain)
    go(b, {}, 0.3)
    expect(b.y - terrain.floor(b.x, b.z)).toBeGreaterThan(0.6)
    go(b, {}, 1)
    expect(b.ground).toBe(true)
  })
  it("crosses the stream on the bridge", () => {
    const { road, bridge } = land.lines
    for (let i = bridge.from; i <= bridge.to; i++) {
      expect(terrain.floor(road.x[i], road.z[i])).toBeGreaterThan(road.y[i] - 0.01)
      expect(terrain.open(road.x[i], road.z[i], road.y[i])).toBe(true)
    }
    const middle = Math.round((bridge.from + bridge.to) / 2)
    expect(sample(land.heights, road.x[middle], road.z[middle])).toBeLessThan(road.y[middle] - 0.5)
  })
  it("leaves the whole road passable", () => {
    const { road } = land.lines
    for (let i = 0; i < road.n; i++)
      if (Math.abs(road.z[i]) < 235) expect(terrain.open(road.x[i], road.z[i], terrain.floor(road.x[i], road.z[i])), `road at ${road.x[i]}, ${road.z[i]}`).toBe(true)
  })
  it("stops at trees, deep water and the edge of the land", () => {
    const i = Array.from({ length: land.trees.length / TREE }, (_, n) => n * TREE).find((n) => land.trees[n + 5] === 1 && Math.abs(land.trees[n]) < 60)!
    const [x, z, r] = [land.trees[i], land.trees[i + 2], 0.32 * land.trees[i + 3] + 0.1]
    const b = go(put(x, z + 3), { z: -1, run: true }, 2)
    expect(Math.hypot(b.x - x, b.z - z)).toBeGreaterThanOrEqual(r + 0.25)
    const swimmer = go(put(60, 100, Math.PI / 2), { x: 1, run: true }, 40)
    expect(terrain.floor(swimmer.x, swimmer.z)).toBeGreaterThanOrEqual(-0.46)
    expect(swimmer.x).toBeLessThan(241)
  })
  it("lets you up onto the dressing room floor, and through the gate", () => {
    const b = put(BOOTH.x + 1, BOOTH.z + 5)
    go(b, { x: Math.sin(-BOOTH.turn) * -1, z: -Math.cos(BOOTH.turn) }, 1.6)
    expect(b.y).toBeGreaterThan(land.lines.pads[0].y + 0.1)
    expect(terrain.open(GATE.x, GATE.z, terrain.floor(GATE.x, GATE.z))).toBe(true)
  })
  it("rolls to a stop on wheels instead of halting", () => {
    const b = go(put(START.x, START.z), { z: -1 }, 2, "bike")
    const speed = b.speed
    expect(speed).toBeGreaterThan(3)
    go(b, {}, 0.5, "bike")
    expect(b.speed).toBeGreaterThan(speed * 0.4)
    go(b, {}, 9, "bike")
    expect(b.speed).toBeLessThan(0.2)
  })
})
