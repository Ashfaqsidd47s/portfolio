import { describe, it, expect } from "vitest"
import { booth, advance, canRide, bridges, riverZ, riderState, trails, roadDistance } from "./trails"

describe("Garhwal trail", () => {
  it("starts next to the trail and rolls north when moving forward", () => {
    const p = riderState()
    expect(roadDistance(p)).toBeGreaterThan(2)
    for (let i = 0; i < 80; i++) advance(p, 1 / 60, 1, 0, [])
    expect(p.z).toBeCloseTo(16, 0)
    expect(p.roll).toBeGreaterThan(0)
  })
  it("allows walking to the dressing room but stops at the entrance", () => {
    const p = { ...riderState(), x: booth.x }
    for (let i = 0; i < 240; i++) advance(p, 1 / 60, 1, 0, [], 3.7)
    expect(p.z - booth.z).toBeGreaterThanOrEqual(1.35)
    expect(p.z - booth.z).toBeLessThan(1.45)
    expect(canRide(booth.x, booth.z + 2.6, [])).toBe(true)
  })
  it("keeps riders on the bridges and clear of the dressing room and trees", () => {
    for (const x of bridges) expect(canRide(x, riverZ, [])).toBe(true)
    expect(canRide(0, riverZ, [])).toBe(false)
    expect(canRide(0, 5, [{ x: 0.25, z: 5, r: 0.8 }])).toBe(false)
  })
  it("leaves every trail segment passable", () => {
    for (const path of trails)
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i]
        for (let j = 0; j <= 40; j++)
          expect(canRide(a.x + ((b.x - a.x) * j) / 40, a.z + ((b.z - a.z) * j) / 40, [])).toBe(true)
      }
  })
  it("allows steering away from the river without rolling through it", () => {
    const p = { ...riderState(), z: riverZ + 3.4 }
    for (let i = 0; i < 60; i++) advance(p, 1 / 60, 1, 0, [])
    expect(p.roll).toBe(0)
    for (let i = 0; i < 60; i++) advance(p, 1 / 60, 1, 1, [])
    expect(p.x).toBeGreaterThan(1)
  })
})
