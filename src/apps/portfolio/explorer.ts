import * as T from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { createRng } from "@/os/kernel/rng"

type Section = [number, number, number, number?]

// Each joint has a local rest pose. Dimensions are metres, facing down -Z.
export function explorer() {
  const root = new T.Group()
  function joint(parent: T.Group, x = 0, y = 0, z = 0) {
    const o = new T.Group()
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  const body = joint(root),
    board = joint(root),
    torso = joint(body, 0, 0.933),
    head = joint(torso, 0, 0.78, -0.015)
  const { next } = createRng(83)
  const navy = "#153950",
    pants = "#222838",
    cream = "#f4f2e4",
    skin = "#e6a374",
    hair = "#161521",
    green = "#1b7459",
    hide = "#683818",
    tan = "#b4692d",
    brass = "#ffbf50"
  const base = new T.MeshLambertMaterial({ vertexColors: true })
  const cloth = new T.MeshLambertMaterial({ color: green, vertexColors: true })
  const parts = new Map<T.Group, T.Mesh[]>()
  function piece(g: T.Group, c: string, geo: T.BufferGeometry, x: number, y: number, z: number) {
    const tint = new T.Color(c === green ? "#ffffff" : c)
    const a = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < a.length; i += 3) tint.toArray(a, i)
    geo.setAttribute("color", new T.BufferAttribute(a, 3))
    const m = new T.Mesh(geo, c === green ? cloth : base)
    m.position.set(x, y, z)
    if (!parts.has(g)) parts.set(g, [])
    parts.get(g)!.push(m)
    return m
  }
  function box(
    g: T.Group,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.012,
  ) {
    return piece(g, c, new RoundedBoxGeometry(w, h, d, 1, r), x, y, z)
  }
  function oval(g: T.Group, c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    return piece(g, c, new T.SphereGeometry(1, 14, 10).scale(w, h, d), x, y, z)
  }
  function profile(g: T.Group, c: string, rings: Section[], fold = 0) {
    const points: number[] = [],
      faces: number[] = []
    const n = 20
    rings.forEach(([y, w, d, offset = 0], i) => {
      for (let j = 0; j < n; j++) {
        const a = (j * Math.PI * 2) / n,
          f = 1 + fold * Math.sin(5 * a + 0.45 * i)
        points.push(w * Math.sin(a) * f, y + fold * 0.17 * Math.sin(3 * a + i), d * Math.cos(a) * f + offset)
        if (i) {
          const k = (i - 1) * n + j,
            l = (i - 1) * n + ((j + 1) % n)
          faces.push(k, l, k + n, l, l + n, k + n)
        }
      }
    })
    const geometry = new T.BufferGeometry()
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3))
    geometry.setIndex(faces)
    geometry.computeVertexNormals()
    return piece(g, c, geometry, 0, 0, 0)
  }
  profile(
    torso,
    cream,
    [
      [-0.025, 0, 0],
      [0, 0.208, 0.156],
      [0.064, 0.235, 0.154],
      [0.112, 0.213, 0.14],
      [0.295, 0.22, 0.151],
      [0.389, 0.247, 0.16],
      [0.48, 0.23, 0.13],
      [0.54, 0.11, 0.095],
    ],
    0.036,
  )
  profile(
    torso,
    navy,
    [
      [0.352, 0.239, 0.158],
      [0.39, 0.254, 0.17],
      [0.49, 0.255, 0.14],
      [0.545, 0.173, 0.104],
      [0.571, 0.075, 0.085],
    ],
    0.023,
  )
  oval(torso, skin, 0, 0.598, 0, 0.082, 0.119, 0.077)
  oval(torso, cream, 0, 0.537, 0.068, 0.217, 0.099, 0.152)
  box(torso, "#b2c0bb", 0, 0.205, -0.153, 0.012, 0.301, 0.012)
  profile(
    torso,
    green,
    [
      [-0.07, 0.233, 0.182],
      [-0.015, 0.254, 0.186],
      [0.064, 0.253, 0.154],
      [0.084, 0.21, 0.153],
    ],
    0.04,
  )
  // Sleeves of the tied overshirt fall behind the thighs.
  const tails = joint(torso, 0, 0, 0.103)
  profile(
    tails,
    green,
    [
      [-0.278, 0.23, 0.081, 0.064],
      [-0.25, 0.274, 0.09, 0.064],
      [-0.083, 0.253, 0.109, 0.036],
      [0.02, 0.22, 0.077, 0.027],
    ],
    0.085,
  )
  oval(torso, green, 0, 0.008, -0.168, 0.073, 0.046, 0.042)
  for (const s of [-1, 1]) {
    oval(torso, cream, s * 0.113, 0.553, -0.064, 0.084, 0.065, 0.117).rotation.z = s * 0.29
    box(torso, green, s * 0.055, -0.113, -0.181, 0.071, 0.284, 0.032).rotation.z = s * 0.245
    box(torso, hide, s * 0.175, 0.324, -0.124, 0.048, 0.469, 0.045).rotation.z = -s * 0.116
    box(torso, hide, s * 0.15, 0.521, 0.008, 0.061, 0.067, 0.29, 0.029)
    box(torso, "#102134", s * 0.045, 0.375, -0.168, 0.009, 0.197, 0.012).rotation.z = s * 0.081
    box(torso, brass, s * 0.178, 0.256, -0.149, 0.051, 0.024, 0.014)
  }
  // Face, individually tapered locks and a swept fringe.
  profile(head, skin, [
    [-0.179, 0.027, 0.064, -0.059],
    [-0.143, 0.097, 0.115, -0.03],
    [-0.072, 0.142, 0.149, -0.011],
    [0.029, 0.151, 0.157],
    [0.12, 0.13, 0.122],
    [0.165, 0, 0],
  ])
  oval(head, skin, 0, -0.052, -0.162, 0.013, 0.018, 0.012)
  oval(head, "#70372b", 0, -0.096, -0.155, 0.022, 0.004, 0.005)
  for (const s of [-1, 1]) {
    oval(head, skin, s * 0.147, -0.042, -0.001, 0.03, 0.045, 0.024)
    oval(head, "#302027", s * 0.058, -0.031, -0.154, 0.013, 0.022, 0.007)
    oval(head, "#fff6d8", s * 0.058 - 0.003, -0.021, -0.16, 0.004, 0.005, 0.003)
    oval(head, hair, s * 0.061, 0.011, -0.15, 0.036, 0.007, 0.007).rotation.z = s * 0.115
  }
  oval(head, hair, 0, 0.082, 0.028, 0.173, 0.158, 0.176)
  oval(head, hair, 0, 0.008, 0.083, 0.152, 0.16, 0.124)
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4,
      front = Math.cos(a) < -0.35
    const r = 0.14 + next() * 0.021,
      h = (front ? 0.123 : 0.256) + next() * 0.046
    const lock = piece(
      head,
      i % 4 ? "#171624" : "#29293c",
      new T.ConeGeometry(0.037 + next() * 0.022, h, 7).translate(0, h * 0.5, 0),
      Math.sin(a) * r * 0.83,
      0.16 + next() * 0.038,
      Math.cos(a) * r * 0.83 + 0.019,
    )
    lock.rotation.set(0.19 * Math.cos(a), 0, Math.PI + 0.18 * Math.sin(a) + next() * 0.19)
  }
  for (let i = -3; i <= 3; i++) {
    const fringe = piece(
      head,
      i % 2 ? "#201e30" : hair,
      new T.ConeGeometry(0.04, 0.139 - 0.015 * Math.cos(i * 2), 7),
      i * 0.038,
      0.107,
      -0.155 + 0.005 * i * i,
    )
    fringe.rotation.set(-0.25, 0, Math.PI + 0.23 + 0.16 * Math.sin(i))
  }
  for (let i = 0; i < 9; i++) {
    const m = piece(
      head,
      i % 3 ? hair : "#26263a",
      new T.ConeGeometry(0.055, 0.156, 7),
      next() * 0.22 - 0.11,
      0.189 + next() * 0.023,
      next() * 0.135 - 0.054,
    )
    m.rotation.z = -0.61 - next() * 0.68
    m.rotation.x = next() - 0.5
  }
  // Leather satchel, water bottle, hanging strap and rolled blanket.
  box(torso, hide, 0, 0.31, 0.226, 0.353, 0.464, 0.188, 0.058)
  box(torso, "#87502c", 0, 0.307, 0.285, 0.325, 0.421, 0.095, 0.038)
  box(torso, tan, 0.024, 0.253, 0.34, 0.19, 0.2, 0.078, 0.028)
  box(torso, "#d3883e", 0.024, 0.309, 0.367, 0.202, 0.091, 0.044, 0.02)
  box(torso, hide, 0.024, 0.271, 0.397, 0.041, 0.107, 0.013)
  box(torso, brass, 0.024, 0.26, 0.403, 0.029, 0.035, 0.01)
  for (const s of [-1, 1]) {
    box(torso, hide, s * 0.127, 0.332, 0.345, 0.024, 0.36, 0.018)
    box(torso, brass, s * 0.127, 0.165, 0.36, 0.037, 0.027, 0.014)
  }
  for (let i = 0; i < 9; i++)
    piece(
      torso,
      [0, 8, 3, 5].includes(i) ? brass : "#c84024",
      new T.CylinderGeometry(0.047, 0.047, 0.044, 12),
      0.044 * (i - 4),
      0.481,
      0.321,
    ).rotation.z = Math.PI / 2
  for (let i = 0; i < 6; i++)
    piece(
      torso,
      ["#3fb6a3", cream, "#e05d35", cream, "#337d9e", hide][i],
      new T.CylinderGeometry(0.042, 0.042, 0.034, 10),
      -0.17,
      0.225 + 0.033 * i,
      0.32,
    )
  const limbs = [-1, 1].map((s) => {
    const leg = joint(body, s * 0.107, 0.918),
      shin = joint(leg, 0, -0.423)
    profile(
      leg,
      pants,
      [
        [-0.478, 0.068, 0.074],
        [-0.43, 0.092, 0.093],
        [-0.374, 0.086, 0.086],
        [-0.17, 0.101, 0.107],
        [0.011, 0.104, 0.12],
        [0.066, 0.084, 0.08],
      ],
      0.048,
    )
    profile(
      shin,
      pants,
      [
        [-0.291, 0.078, 0.083],
        [-0.259, 0.078, 0.087],
        [-0.214, 0.069, 0.079],
        [-0.119, 0.088, 0.086],
        [0, 0.089, 0.094],
        [0.057, 0.067, 0.078],
      ],
      0.051,
    )
    box(shin, "#495161", 0, -0.271, 0, 0.164, 0.067, 0.168, 0.025)
    oval(shin, cream, 0, -0.349, 0, 0.055, 0.118, 0.062)
    box(shin, "#90411e", 0, -0.403, -0.032, 0.148, 0.136, 0.243, 0.042)
    box(shin, tan, 0, -0.424, -0.096, 0.149, 0.097, 0.162, 0.043)
    box(shin, "#e0d2ad", 0, -0.463, -0.046, 0.155, 0.042, 0.267, 0.016)
    box(shin, "#33212a", 0, -0.484, -0.046, 0.155, 0.022, 0.267)
    const arm = joint(torso, s * 0.254, 0.449),
      elbow = joint(arm, 0, -0.297, 0)
    oval(arm, navy, 0, -0.049, 0, 0.094, 0.132, 0.111)
    profile(
      arm,
      cream,
      [
        [-0.35, 0.057, 0.07],
        [-0.29, 0.084, 0.084],
        [-0.264, 0.077, 0.075],
        [-0.156, 0.081, 0.091],
        [-0.086, 0.087, 0.097],
      ],
      0.05,
    )
    profile(
      elbow,
      cream,
      [
        [-0.269, 0.055, 0.055],
        [-0.218, 0.085, 0.083],
        [-0.185, 0.078, 0.079],
        [-0.146, 0.087, 0.085],
        [-0.037, 0.081, 0.085],
        [0.018, 0.069, 0.07],
      ],
      0.053,
    )
    oval(elbow, navy, 0, -0.264, 0, 0.063, 0.055, 0.065)
    oval(elbow, skin, 0, -0.339, -0.009, 0.043, 0.082, 0.053)
    oval(elbow, skin, -s * 0.024, -0.327, -0.057, 0.021, 0.048, 0.021).rotation.x = 0.43
    box(board, "#ffc142", 0, 0.055, s * 0.28, 0.335, 0.108, 0.113)
    return { s, leg, shin, arm, elbow }
  })
  box(board, "#b13d1c", 0, 0.126, 0, 0.31, 0.061, 0.91)
  // Bake the fine details into a single draw per joint and fabric.
  for (const [g, meshes] of parts) {
    for (const mat of [base, cloth]) {
      const geometries = meshes
        .filter((m) => m.material === mat)
        .map((m) => {
          m.updateMatrix()
          const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry
          geo.deleteAttribute("uv")
          return geo.applyMatrix4(m.matrix)
        })
      if (geometries.length) {
        const mesh = new T.Mesh(mergeGeometries(geometries), mat)
        mesh.castShadow = mesh.receiveShadow = true
        g.add(mesh)
      }
    }
  }
  return {
    root,
    pose(roll: number, speed: number, crouch: boolean, skate: boolean, color: string) {
      cloth.color.set(color)
      board.visible = skate
      const power = Math.min(1, Math.abs(speed) / 2.1),
        phase = roll * 1.25
      const duck = crouch ? 0.8 : skate ? 0.35 : 0,
        run = T.MathUtils.smoothstep(Math.abs(speed), 3.2, 6)
      body.position.y = (skate ? 0.16 : 0) - 0.817 * (1 - Math.cos(duck)) + 0.034 * power * Math.sin(phase) ** 2
      torso.rotation.x = -duck * 0.83 - (0.084 + 0.125 * run) * power
      torso.rotation.y = 0.12 * Math.sin(phase) * power
      head.rotation.y = -torso.rotation.y * 0.8
      head.rotation.x = -torso.rotation.x * 0.7
      tails.rotation.x = -0.16 * power - 0.12 * Math.sin(phase * 2) * power
      for (const { s, arm, leg, shin, elbow } of limbs) {
        const swing = s * Math.sin(phase) * power
        arm.rotation.z = s * (skate ? 1.08 : 0.087)
        arm.rotation.x = skate ? 0 : -swing * 0.58 + duck * 0.55 - run * 0.28
        elbow.rotation.x = 0.135 + run * 0.91 + power * 0.14
        leg.rotation.x = duck + (skate ? s * 0.33 : swing * (0.52 + 0.18 * run))
        shin.rotation.x = -duck * 2 - (skate ? 0 : Math.max(0, s * Math.cos(phase)) * power * (0.75 + 0.47 * run))
      }
    },
  }
}
