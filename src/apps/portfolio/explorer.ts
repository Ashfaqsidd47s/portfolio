import * as T from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"

export function explorer() {
  const root = new T.Group(),
    body = new T.Group(),
    board = new T.Group()
  root.add(body, board)
  const materials = new Map<string, T.MeshLambertMaterial>()
  const geometries = new Map<string, T.BufferGeometry>()
  function part(
    g: T.Group,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.03,
  ) {
    if (!materials.has(c)) materials.set(c, new T.MeshLambertMaterial({ color: c }))
    const id = [w, h, d, r].join(",")
    if (!geometries.has(id)) geometries.set(id, new RoundedBoxGeometry(w, h, d, 2, r))
    const m = new T.Mesh(geometries.get(id), materials.get(c))
    g.add(m)
    m.position.set(x, y, z)
    return m
  }
  function joint(g: T.Group, x: number, y: number, z: number) {
    const j = new T.Group()
    j.position.set(x, y, z)
    g.add(j)
    return j
  }
  const jacket = "#1b7459",
    pants = "#202839",
    hair = "#211b26",
    cream = "#fff1d4",
    skin = "#b96f49",
    leather = "#bd6026"
  const torso = joint(body, 0, 0.91, 0)
  part(torso, jacket, 0, 0.27, 0, 0.47, 0.66, 0.32, 0.12)
  part(torso, "#173954", 0, 0.46, 0, 0.52, 0.24, 0.35, 0.096)
  part(torso, jacket, 0, 0, 0, 0.51, 0.23, 0.37, 0.07)
  part(torso, cream, 0, 0.59, 0, 0.36, 0.13, 0.33, 0.064)
  part(torso, skin, 0, 0.795, 0, 0.34, 0.38, 0.33, 0.12)
  part(torso, hair, 0, 0.91, 0.034, 0.39, 0.3, 0.37, 0.1)
  part(torso, hair, -0.06, 1, -0.05, 0.31, 0.135, 0.31, 0.067).rotation.z = 0.19
  part(torso, leather, 0, 0.32, 0.22, 0.36, 0.47, 0.19, 0.076)
  part(torso, "#e59134", 0, 0.4, 0.304, 0.35, 0.17, 0.075)
  part(torso, "#874625", 0, 0.188, 0.31, 0.28, 0.139, 0.057)
  part(torso, "#fff1ba", 0, 0.36, 0.353, 0.073, 0.066, 0.01)
  const limbs = [-1, 1].map((s) => {
    part(torso, skin, s * 0.17, 0.785, 0, 0.054, 0.088, 0.06)
    part(torso, hair, s * 0.072, 0.8, -0.166, 0.027, 0.041, 0.016)
    part(torso, "#643a21", s * 0.122, 0.32, 0.323, 0.026, 0.4, 0.04)
    part(torso, "#ffcf64", s * 0.122, 0.265, 0.35, 0.045, 0.065, 0.024)
    const leg = joint(body, s * 0.119, 0.9, 0),
      shin = joint(leg, 0, -0.395, 0)
    part(leg, pants, 0, -0.19, 0, 0.19, 0.5, 0.221, 0.079)
    part(shin, pants, 0, -0.13, 0, 0.158, 0.342, 0.18, 0.05)
    part(shin, cream, 0, -0.315, 0, 0.135, 0.145, 0.13)
    part(shin, leather, 0, -0.394, -0.041, 0.17, 0.154, 0.28, 0.05)
    part(shin, cream, 0, -0.464, -0.041, 0.18, 0.043, 0.292)
    const arm = joint(torso, s * 0.278, 0.467, 0)
    part(arm, "#173954", 0, -0.04, 0, 0.165, 0.24, 0.19, 0.08)
    part(arm, cream, 0, -0.232, 0, 0.146, 0.36, 0.158, 0.065)
    part(arm, cream, 0, -0.46, -0.033, 0.143, 0.27, 0.148, 0.06).rotation.x = 0.18
    part(arm, skin, 0, -0.627, -0.063, 0.123, 0.158, 0.143, 0.06)
    part(board, "#ffc142", 0, 0.055, s * 0.28, 0.335, 0.11, 0.114)
    return { s, arm, leg, shin }
  })
  part(board, "#b13d1c", 0, 0.126, 0, 0.31, 0.061, 0.91)
  return {
    root,
    pose(roll: number, speed: number, crouch: boolean, skate: boolean, color: string) {
      materials.get(jacket)!.color.set(color)
      board.visible = skate
      const power = Math.min(1, Math.abs(speed) / 2),
        phase = roll * 1.31
      const duck = crouch ? 0.8 : skate ? 0.35 : 0
      body.position.y = (skate ? 0.16 : 0) - 0.74 * (1 - Math.cos(duck)) + 0.036 * power * Math.sin(phase) ** 2
      torso.rotation.x = -duck * 0.88 - 0.095 * power
      for (const { s, arm, leg, shin } of limbs) {
        const swing = s * Math.sin(phase) * power
        arm.rotation.z = s * (skate ? 1.06 : 0.09)
        arm.rotation.x = skate ? 0 : -swing * 0.58 + duck
        leg.rotation.x = duck + (skate ? s * 0.37 : swing * 0.63)
        shin.rotation.x = -duck * 2 - (skate ? 0 : Math.max(0, s * Math.cos(phase)) * power * 0.67)
      }
    },
  }
}
