import * as T from "three"

// Local forward is -Z. All lengths in metres.
export function bicycle() {
  const group = new T.Group()
  const rider = new T.Group()
  const black = "#202039",
    blue = "#184471",
    orange = "#fc5128",
    silver = "#dfebd8",
    skin = "#c17b4d"
  const rod = new T.CylinderGeometry(1, 1, 1, 8)
  const ball = new T.SphereGeometry(0.5, 12, 8)
  const cube = new T.BoxGeometry()
  const mats = new Map<string, T.MeshLambertMaterial>()
  function mesh(c: string, geo: T.BufferGeometry, x: number, y: number, z: number, parent = group) {
    if (!mats.has(c)) mats.set(c, new T.MeshLambertMaterial({ color: c }))
    const m = new T.Mesh(geo, mats.get(c)!)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function part(c: string, x: number, y: number, z: number, w: number, h: number, d: number, round = false) {
    const m = mesh(c, round ? ball : cube, x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  const up = new T.Vector3(0, 1, 0)
  function link(m: T.Mesh, a: T.Vector3, b: T.Vector3, r: number) {
    const offset = b.clone().sub(a)
    m.scale.set(r, offset.length(), r)
    m.quaternion.setFromUnitVectors(up, offset.normalize())
    m.position.copy(a).lerp(b, 0.5)
  }
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  function bar(c: string, a: T.Vector3, b: T.Vector3, r: number) {
    const m = mesh(c, rod, 0, 0, 0)
    link(m, a, b, r)
    return m
  }
  const wheels = [-0.58, 0.58].map((z) => {
    const w = new T.Group()
    w.position.set(0, 0.37, z)
    group.add(w)
    mesh(black, new T.TorusGeometry(0.33, 0.044, 7, 32), 0, 0, 0, w).rotation.y = Math.PI / 2
    mesh(silver, new T.TorusGeometry(0.297, 0.012, 4, 32), 0, 0, 0, w).rotation.y = Math.PI / 2
    for (let j = 0; j < 8; j++) {
      const spoke = mesh("#84889a", rod, 0, 0, 0, w)
      spoke.scale.set(0.005, 0.6, 0.005)
      spoke.rotation.x = (Math.PI * j) / 8
    }
    mesh("#f5a72d", cube, 0, 0.23, 0, w).scale.set(0.026, 0.04, 0.084)
    return w
  })
  const crank = v(0, 0.36, 0.03),
    seat = v(0, 0.93, 0.2),
    fork = v(0, 0.94, -0.44)
  for (const a of [seat, fork]) bar("#ffad1a", a, crank, 0.044)
  bar("#ffad1a", seat, fork, 0.036)
  bar(black, fork, v(0, 1.12, -0.5), 0.03)
  bar(black, v(-0.44, 1.12, -0.5), v(0.44, 1.12, -0.5), 0.026)
  part(black, 0, 0.96, 0.19, 0.24, 0.094, 0.32, true)
  part("#ff3231", 0, 0.83, 0.34, 0.12, 0.075, 0.06)
  for (const sign of [-1, 1]) {
    const hub = v(sign * 0.073, 0.37, 0.58)
    bar(blue, hub, seat, 0.022)
    bar(blue, hub, crank, 0.022)
    bar(blue, v(sign * 0.07, 0.37, -0.58), fork, 0.033)
    const arm = group.children.length
    const elbow = v(sign * 0.34, 1.22, -0.19)
    bar(orange, v(sign * 0.17, 1.46, -0.09), elbow, 0.085)
    bar(orange, elbow, v(sign * 0.386, 1.12, -0.5), 0.07)
    part(black, sign * 0.38, 1.12, -0.5, 0.137, 0.137, 0.14, true)
    rider.add(...group.children.slice(arm))
  }
  part("#784124", 0, 0.863, 0.64, 0.408, 0.17, 0.375)
  for (let i = 0; i < 3; i++)
    part(["#c37538", "#96502a", "#c07949"][i], 0, 0.8 + 0.07 * i, 0.64, 0.424, 0.058, 0.39)
  for (const s of [-1, 1]) {
    part("#995528", s * 0.175, 0.62, 0.543, 0.134, 0.343, 0.326)
    part("#ca8046", s * 0.175, 0.749, 0.543, 0.151, 0.113, 0.343)
    part("#613828", s * 0.175, 0.683, 0.72, 0.035, 0.125, 0.021)
    part("#e2be77", s * 0.175, 0.657, 0.731, 0.037, 0.035, 0.009)
  }
  part("#f16928", 0, 1.062, 0.64, 0.274, 0.202, 0.238, true)
  part("#feefd1", 0, 1.108, 0.64, 0.278, 0.05, 0.249, true)
  const torso = group.children.length
  part(blue, 0, 1, 0.16, 0.39, 0.21, 0.29, true)
  part(orange, 0, 1.27, 0.04, 0.49, 0.67, 0.42, true).rotation.x = -0.45
  // Canvas pack with roll, flap, straps and brass buckles
  part("#143f45", 0, 1.357, 0.246, 0.42, 0.45, 0.21).rotation.x = -0.42
  part("#31777a", 0, 1.438, 0.322, 0.414, 0.155, 0.09).rotation.x = -0.42
  for (const s of [-1, 1]) part("#ffc064", s * 0.133, 1.36, 0.37, 0.041, 0.088, 0.041)
  bar("#f8b739", v(-0.25, 1.59, 0.158), v(0.25, 1.59, 0.158), 0.067)
  part("#ffb82b", 0, 1.58, -0.135, 0.44, 0.16, 0.41, true)
  part(skin, 0, 1.79, -0.16, 0.446, 0.46, 0.44, true)
  part("#321f2a", 0, 1.82, -0.083, 0.466, 0.43, 0.41, true)
  for (const sign of [-1, 1]) {
    part(black, sign * 0.094, 1.78, -0.36, 0.03, 0.05, 0.025)
    part(skin, sign * 0.22, 1.78, -0.16, 0.063, 0.088, 0.084, true)
  }
  part(orange, 0, 1.964, -0.153, 0.55, 0.32, 0.553, true)
  part("#ff8a2a", 0, 1.916, -0.308, 0.52, 0.073, 0.49, true)
  part("#ffdb85", 0, 2.123, -0.154, 0.081, 0.064, 0.081, true)
  const legs = [-1, 1].map((s) => {
    const hip = v(s * 0.112, 1.005, 0.155)
    const upper = mesh(blue, rod, 0, 0, 0),
      lower = mesh("#1c3051", rod, 0, 0, 0)
    const foot = part(silver, 0, 0, 0, 0.14, 0.112, 0.251, true)
    const pedal = mesh(black, rod, 0, 0, 0)
    const joint = part(blue, 0, 0, 0, 0.166, 0.166, 0.166, true)
    return (roll: number) => {
      const angle = roll * 0.49
      const ankle = v(s * 0.14, 0.438 + s * 0.148 * Math.cos(angle), 0.032 + s * 0.148 * Math.sin(angle))
      // Two equal leg segments intersect on the perpendicular bisector.
      const d = ankle.clone().sub(hip)
      const knee = hip
        .clone()
        .lerp(ankle, 0.5)
        .addScaledVector(v(0, -d.z, d.y).normalize(), Math.sqrt(Math.max(0, 0.39 ** 2 - d.lengthSq() / 4)))
      knee.x += s * 0.048
      link(upper, hip, knee, 0.088)
      link(lower, knee, ankle, 0.067)
      joint.position.copy(knee)
      foot.position.copy(ankle)
      foot.position.z -= 0.039
      link(pedal, crank, v(ankle.x, ankle.y - 0.06, ankle.z), 0.024)
    }
  })
  function pedal(roll: number) {
    wheels.forEach((w) => {
      w.rotation.x = -roll
    })
    legs.forEach((update) => update(roll))
  }
  rider.add(...group.children.slice(torso))
  group.add(rider)
  return { group, pedal, rider, jacket: mats.get(orange)! }
}
