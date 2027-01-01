import * as T from "three"
import { DOOR, makeDoor } from "./door"
import { Grass } from "./grass"
import { Ground, lake, peaks, road, sky, stream, waterfall, clouds } from "./ground"
import { CLOTH, DISPLAY, GLOW, Kit, METAL, PLASTER, ROCK, WOOD, drawing, printed } from "./kit"
import { BOOTH, GATE, SUN, sample, type Lines, type Pad } from "./land"
import type { Made } from "./maker.worker"
import { rng } from "./math"
import { U, paint, release } from "./paint"
import { Woods } from "./foliage"
import { stone } from "./sculpt"
import type { Quality } from "./quality"
import type { Solid } from "./player"

type V = [number, number, number]
const local = (at: { x: number; z: number; turn: number }, x: number, z: number) => ({
  x: at.x + x * Math.cos(at.turn) + z * Math.sin(at.turn),
  z: at.z - x * Math.sin(at.turn) + z * Math.cos(at.turn),
})

/** Everything on the far side of the door. Built in steps so the page never stalls. */
export function* buildValley(made: Made["land"], renderer: T.WebGLRenderer, q: Quality) {
  const scene = new T.Scene()
  const solids: Solid[] = []
  const { heights, lines, trees } = made
  const ground = new Ground(heights)
  scene.add(ground.group, peaks(made.peaks))
  yield
  scene.add(road(lines), lake(), stream(lines), waterfall(heights, lines), sky(), clouds())
  yield
  const s = stone(3)
  const rock = new T.BufferGeometry()
  rock.setAttribute("position", new T.BufferAttribute(s.position, 3))
  rock.setIndex(s.index)
  rock.computeVertexNormals()
  const woods = new Woods(trees, rock, renderer, q.shadow > 0)
  scene.add(woods.group)
  yield
  const grass = new Grass(q.grass[0], q.grass[1], q.grass[2], q.shadow > 0)
  scene.add(grass.group)
  yield
  scene.add(booth(lines.pads[0], solids))
  yield
  scene.add(roadside(lines, heights, solids))
  const gate = makeDoor("ASHFAQ'S GARDEN", false)
  gate.group.position.set(GATE.x, lines.pads[1].y + 0.02, GATE.z)
  gate.group.rotation.y = GATE.turn
  gate.open(0.35)
  scene.add(gate.group)
  for (const side of [-1, 1]) {
    const p = local(GATE, side * (DOOR.w / 2 + 0.2), 0)
    solids.push({ ...p, r: 0.34 })
  }
  const life = new Life(q.life)
  scene.add(life.group)
  yield
  for (let i = 0; i < trees.length; i += 7) {
    const kind = trees[i + 5],
      size = trees[i + 3]
    if (kind < 2) solids.push({ x: trees[i], z: trees[i + 2], r: 0.32 * size + 0.1 })
    else if (kind === 3 && size > 0.6) solids.push({ x: trees[i], z: trees[i + 2], r: size * 0.82 })
  }

  const sun = new T.DirectionalLight(0xffffff, 1)
  sun.castShadow = q.shadow > 0
  if (q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow)
    sun.shadow.bias = -0.00025
    sun.shadow.normalBias = 0.05
    const e = q.shadow > 1024 ? 40 : 28
    Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 220 })
  }
  scene.add(sun, sun.target)
  const middle = new T.Vector3()
  return {
    scene,
    solids,
    grass,
    woods,
    life,
    gate,
    gateY: lines.pads[1].y + 0.02,
    /** eye: the camera. at: whoever the picture is about. */
    update(eye: T.Vector3, at: T.Vector3, look: T.Vector3) {
      ground.update(eye)
      woods.update(eye)
      grass.update(at.x, at.z, look)
      // Move the shadow in whole texels, or its edges crawl as you walk.
      const grain = 80 / Math.max(1, q.shadow)
      middle.copy(at).addScaledVector(look, 14)
      middle.set(...([middle.x, middle.y, middle.z].map((n) => Math.round(n / grain / 8) * grain * 8) as V))
      sun.target.position.copy(middle)
      sun.position.copy(middle).addScaledVector(U.uSun.value.y > 0.1 ? U.uSun.value : new T.Vector3(...SUN), 110)
    },
    dispose() {
      woods.dispose()
      release(scene)
      sun.dispose()
    },
  }
}
export type Valley = Extract<ReturnType<ReturnType<typeof buildValley>["next"]>, { done: true }>["value"]

function booth(pad: Pad, solids: Solid[]) {
  const group = new T.Group()
  group.position.set(pad.x, pad.y + 0.04, pad.z)
  group.rotation.y = BOOTH.turn
  const k = new Kit(27)
  const [w, d, h] = [5.4, 3.7, 2.75]
  for (let i = 0; i < 11; i++)
    k.box([w / 11 - 0.012, 0.16, d + 1.1], [-w / 2 + (i + 0.5) * (w / 11), 0.05, 0.35], ["#a9764a", "#b98253", "#9c6b42"][i % 3], WOOD)
  k.box([w, h, 0.14], [0, h / 2, -d / 2], "#f1e2c5", PLASTER)
  k.box([w - 0.2, 0.92, 0.05], [0, 0.6, -d / 2 + 0.09], "#b5452f", PLASTER)
  for (let i = 0; i < 10; i++) k.box([0.035, 0.92, 0.03], [-w / 2 + 0.3 + i * 0.53, 0.6, -d / 2 + 0.12], "#8f3322", WOOD)
  k.box([w - 0.2, 0.07, 0.09], [0, 1.09, -d / 2 + 0.12], "#f6ecd8", WOOD)
  for (const s of [-1, 1]) {
    k.box([0.13, h, d], [s * (w / 2 - 0.06), h / 2, 0], "#ead9ba", PLASTER)
    k.box([0.05, 0.92, d - 0.2], [s * (w / 2 - 0.15), 0.6, 0], "#b5452f", PLASTER)
    k.box([0.24, h + 0.16, 0.24], [s * (w / 2 - 0.05), h / 2, d / 2], "#f8f1e2", WOOD)
    k.box([0.05, h - 0.1, d], [s * (w / 2 + 0.03), h / 2, 0], "#2f7f7a", WOOD)
    // Curtains, gathered in folds and tied back.
    for (let i = 0; i < 6; i++) {
      const x = s * (w / 2 - 0.26 - i * 0.105)
      k.round(0.06, 0.075, 2.36, [x, 1.32, d / 2 - 0.02 + (i % 2) * 0.05], i % 2 ? "#f7a531" : "#e2502a", CLOTH, [0, 0, 0], 9)
    }
    k.box([0.68, 0.09, 0.2], [s * (w / 2 - 0.5), 1.12, d / 2 + 0.01], "#f6d36b", CLOTH)
  }
  k.box([w + 0.5, 0.15, d + 0.75], [0, h + 0.1, 0.08], "#f8f1e2", WOOD, [0.03, 0, 0])
  k.box([w + 0.62, 0.07, d + 0.9], [0, h + 0.21, 0.08], "#c9402b", METAL, [0.03, 0, 0])
  for (let i = 0; i < 18; i++) k.box([0.05, 0.045, d + 0.9], [-w / 2 - 0.2 + i * 0.345, h + 0.26, 0.08], "#dd5539", METAL, [0.03, 0, 0])
  // Rail of jackets, mirror, stool, rug.
  k.bar([-2.15, 1.98, -1.05], [-0.55, 1.98, -1.05], 0.024, "#4a3f38")
  for (const x of [-2.15, -0.55]) k.bar([x, 1.98, -1.05], [x, 0.1, -1.05], 0.026, "#4a3f38")
  for (const [i, c] of ["#1f8a6b", "#f2a02c", "#3470c9", "#c62f49", "#f3ead6", "#6a4fa3"].entries()) {
    const x = -2 + i * 0.255
    k.box([0.085, 0.72, 0.42], [x, 1.5, -1.05], c, CLOTH, [0, 0.12, 0], 0.09)
    k.box([0.075, 0.5, 0.12], [x, 1.55, -0.8], c, CLOTH, [0.16, 0.12, 0], 0.09)
    k.bar([x, 1.98, -1.05], [x, 1.86, -1.05], 0.011, "#8a8a8a")
  }
  k.box([1.06, 2.12, 0.09], [1.35, 1.24, -1.62], "#8c5a34", WOOD, [-0.06, 0, 0])
  k.box([0.7, 0.07, 0.42], [0.2, 0.5, -1.2], "#c98f55", WOOD)
  for (const x of [-0.06, 0.46]) for (const z of [-1.34, -1.06]) k.bar([x, 0.5, z], [x, 0.1, z], 0.025, "#7a5236", WOOD)
  for (const [i, c] of ["#d9553a", "#3f5fb0", "#e9b233"].entries()) k.box([0.42 - i * 0.05, 0.07, 0.3], [0.2, 0.57 + i * 0.07, -1.2], c, CLOTH, [0, i * 0.2, 0])
  for (const [r, c, y] of [
    [1.02, "#b8402c", 0.137],
    [0.86, "#f3ead6", 0.143],
    [0.72, "#c9402b", 0.149],
    [0.3, "#e9b233", 0.155],
  ] as const)
    k.round(r, r, 0.012, [0.3, y, 0.35], c, CLOTH, [0, 0, 0], 40)
  // Hat shelf.
  k.box([1.5, 0.05, 0.24], [0.02, 2.06, -1.66], "#8c5a34", WOOD)
  for (const [i, c] of ["#c9473a", "#e9b233", "#2f6f8f"].entries()) {
    k.ball(0.14, [-0.45 + i * 0.46, 2.14, -1.64], c, CLOTH, [1, 0.72, 1])
    k.round(0.2, 0.2, 0.018, [-0.45 + i * 0.46, 2.1, -1.6], c, CLOTH)
  }
  const wire: V[] = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14 - 0.5
    return [t * (w - 0.3), 2.46 + t * t * 1.1 - 0.12, d / 2 + 0.12]
  })
  k.tube(wire, 0.012, 0.012, "#4a3f38", METAL, 40, 5)
  for (let i = 1; i < 14; i++) k.ball(0.045, [wire[i][0], wire[i][1] - 0.07, wire[i][2]], "#ffe3a1", GLOW, [1, 1.25, 1])
  k.box([3.1, 0.86, 0.1], [0, h + 0.8, d / 2 + 0.22], "#5e4330", WOOD)
  for (const s of [-1.1, 1.1]) k.box([0.1, 0.5, 0.08], [s, h + 0.35, d / 2 + 0.16], "#5e4330", WOOD)
  group.add(k.mesh())
  const board = drawing(1024, 256, (c) => {
    c.fillStyle = "#f3ead6"
    c.fillRect(0, 0, 1024, 256)
    c.strokeStyle = "#5e4330"
    c.lineWidth = 6
    c.strokeRect(16, 16, 992, 224)
    c.textAlign = "center"
    c.textBaseline = "middle"
    c.font = `112px ${DISPLAY}`
    c.fillStyle = "#d9553a"
    c.fillText("Dressing Room", 518, 138, 940)
    c.fillStyle = "#1f2f6b"
    c.fillText("Dressing Room", 512, 131, 940)
  })
  const sign = new T.Mesh(new T.PlaneGeometry(2.9, 0.7), printed(board))
  sign.position.set(0, h + 0.8, d / 2 + 0.28)
  sign.receiveShadow = true
  const mirror = new T.Mesh(
    new T.PlaneGeometry(0.88, 1.92),
    paint({
      fragment: /* glsl */ `
        vec3 v = normalize(w - cameraPosition); float b = texture2D(tBrush, w.xy * .3 + w.z * .2).r - .5;
        float streak = smoothstep(.1, .16, sin((w.x - w.z) * 5. + w.y * 4.));
        col = haze(mix(vec3(.3, .36, .4), skyAt(reflect(v, n)), .42) * (.85 + streak * .12 + b * .12), w);`,
    }),
  )
  mirror.position.set(1.35, 1.24, -1.565)
  mirror.rotation.x = -0.06
  group.add(sign, mirror)
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.35)
    for (let i = 0; i <= n; i++)
      solids.push({ ...local(BOOTH, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n), r: 0.22 })
  }
  wall(-w / 2, -d / 2, w / 2, -d / 2)
  wall(-w / 2, -d / 2, -w / 2, d / 2)
  wall(w / 2, -d / 2, w / 2, d / 2)
  wall(-2.2, -1.05, -0.5, -1.05)
  return group
}

function roadside(lines: Lines, heights: Float32Array, solids: Solid[]) {
  const group = new T.Group(),
    k = new Kit(41),
    { road: r, bridge } = lines
  const side = (i: number, off: number) => {
    const a = Math.max(0, i - 1),
      b = Math.min(r.n - 1, i + 1),
      dx = r.x[b] - r.x[a],
      dz = r.z[b] - r.z[a],
      l = Math.hypot(dx, dz)
    return { x: r.x[i] - (dz / l) * off, z: r.z[i] + (dx / l) * off, turn: Math.atan2(dx, dz) }
  }
  // White stones along the edge, like every hill road here.
  for (let i = 8; i < r.n - 8; i += 6) {
    if (i > bridge.from - 4 && i < bridge.to + 4) continue
    for (const off of i % 12 === 2 ? [4.5, -4.5] : [4.5]) {
      const p = side(i, off),
        y = sample(heights, p.x, p.z)
      k.at(p.x, y, p.z, p.turn, () => {
        k.box([0.2, 0.86, 0.2], [0, 0.36, 0], "#f4eee0", ROCK, [0, 0, (k.next() - 0.5) * 0.08], 0.06)
        k.box([0.215, 0.13, 0.215], [0, 0.62, 0], "#d9553a", PLASTER)
      })
      solids.push({ x: p.x, z: p.z, r: 0.16 })
    }
  }
  // Stone bridge with low parapets.
  for (let i = bridge.from - 2; i <= bridge.to + 2; i++)
    for (const s of [-1, 1]) {
      const p = side(i, s * 4.15)
      k.at(p.x, r.y[i], p.z, p.turn, () => {
        k.box([0.5, 0.82, 1.62], [0, 0.22, 0], ["#a79d92", "#b8ab98", "#968e88"][i % 3], ROCK, [0, 0, 0], 0.03)
        k.box([0.62, 0.13, 1.6], [0, 0.69, 0], "#cfc3ae", ROCK)
      })
      for (const q of [-0.4, 0.4])
        solids.push({ x: p.x + Math.sin(p.turn) * q, z: p.z + Math.cos(p.turn) * q, r: 0.4 })
    }
  for (let i = bridge.from - 1; i <= bridge.to + 1; i++) {
    const p = side(i, 0)
    k.at(p.x, r.y[i] - 0.3, p.z, p.turn, () => k.box([8.4, 0.5, 1.62], [0, 0, 0], "#8d857f", ROCK))
  }
  for (const i of [bridge.from, bridge.to]) {
    const p = side(i, 0)
    k.at(p.x, r.y[i] - 2.3, p.z, p.turn, () => k.box([8.1, 3.8, 1.3], [0, 0, 0], "#8d857f", ROCK, [0, 0, 0], 0.02))
  }
  // A kilometre stone, then a board where the road leaves the gate.
  const at = side(66, 5.5)
  k.at(at.x, sample(heights, at.x, at.z), at.z, at.turn + Math.PI, () => {
    k.box([0.62, 0.6, 0.26], [0, 0.26, 0], "#f4eee0", ROCK)
    k.add(new T.CylinderGeometry(0.31, 0.31, 0.27, 24, 1, false, 0, Math.PI), "#f2b52e", PLASTER, [0, 0.56, 0], [Math.PI / 2, -Math.PI / 2, 0])
  })
  group.add(k.mesh())

  // Prayer flags strung over the stream, waving.
  const colours = ["#3f74c7", "#f5f0e4", "#d8412f", "#3f9a5b", "#f1b92f"].map((c) => new T.Color(c))
  const position: number[] = [],
    tint: number[] = [],
    hang: number[] = [],
    index: number[] = []
  const poles = new Kit(9)
  const lineUp = (a: V, b: V, sag: number) => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.62),
      wire: V[] = []
    const on = (t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
    for (let i = 0; i <= 24; i++) wire.push(on(i / 24))
    poles.tube(wire, 0.014, 0.014, "#6b5a48", CLOTH, 40, 4)
    for (let i = 0; i < n; i++) {
      const start = position.length / 3,
        c = colours[i % 5]
      for (let v = 0; v <= 3; v++)
        for (let u = 0; u <= 3; u++) {
          const p = on((i + 0.12 + (u / 3) * 0.76) / n)
          position.push(p[0], p[1] - (v / 3) * 0.44, p[2])
          tint.push(c.r, c.g, c.b)
          hang.push(v / 3, i)
          if (u < 3 && v < 3) {
            const o = start + v * 4 + u
            index.push(o, o + 4, o + 1, o + 1, o + 4, o + 5)
          }
        }
    }
  }
  const post = (x: number, z: number, tall: number): V => {
    const y = sample(heights, x, z)
    poles.bar([x, y - 0.4, z], [x, y + tall, z], 0.075, "#7a573c", WOOD, 0.05)
    solids.push({ x, z, r: 0.14 })
    return [x, y + tall - 0.08, z]
  }
  const a = post(-19, 51, 4.6),
    b = post(-15.5, 71, 4.8),
    c = post(-2, 73, 4.2)
  lineUp(a, b, 1.1)
  lineUp(b, c, 0.8)
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
  g.setAttribute("aTint", new T.Float32BufferAttribute(tint, 3))
  g.setAttribute("aHang", new T.Float32BufferAttribute(hang, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  group.add(
    poles.mesh(),
    new T.Mesh(
      g,
      paint({
        head: `attribute vec3 aTint; attribute vec2 aHang; varying vec3 vC;`,
        vertex: `float s = sin(uTime * 3.4 + p.x * 1.7 + p.z * 2.1 - aHang.x * 2. + aHang.y); p += vec3(.24, .06, -.05) * aHang.x * s * uWind; p.x += aHang.x * .13; n = normalize(n + vec3(0., 0., s * .4 * aHang.x)); vC = aTint;`,
        fragHead: `varying vec3 vC;`,
        fragment: `float b = texture2D(tBrush, w.xy * .4).r - .5; n = gl_FrontFacing ? n : -n; col = haze(lit(vC * (1. + b * .3), n, 1., b, .5) + vC * uSunColour * .16, w);`,
        options: { side: T.DoubleSide },
      }),
    ),
  )
  return group
}

/** Small things that move: pollen, butterflies, kites overhead, dust at the heels. */
export class Life {
  group = new T.Group()
  private dust: { at: T.InstancedBufferAttribute; go: T.InstancedBufferAttribute; n: number }
  constructor(much: number) {
    const instanced = (position: number[], index: number[], attributes: Record<string, [Float32Array, number]>, count: number, m: T.Material, order = 0) => {
      const g = new T.InstancedBufferGeometry()
      g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
      g.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(position.length), 3))
      g.setIndex(index)
      for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new T.InstancedBufferAttribute(data, size))
      g.instanceCount = count
      const mesh = new T.Mesh(g, m)
      mesh.frustumCulled = false
      mesh.renderOrder = order
      this.group.add(mesh)
      return g
    }
    const seeds = (n: number, seed: number): [Float32Array, number] => [Float32Array.from({ length: n * 4 }, rng(seed)), 4]
    const quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
      two = [0, 1, 2, 0, 2, 3]
    const kites = Math.round(16 * much)
    instanced(
      [0, 0, 0.5, 0, 0, -0.45, 1.1, 0, -0.05, 2.3, 0, -0.4, -1.1, 0, -0.05, -2.3, 0, -0.4],
      [0, 1, 2, 2, 1, 3, 0, 4, 1, 4, 5, 1],
      { aSeed: seeds(kites, 1) },
      kites,
      paint({
        head: `attribute vec4 aSeed;`,
        vertex: /* glsl */ `
          float s = uTime * (.08 + .03 * aSeed.y) + aSeed.z * 6.28; float R = 30. + 46. * aSeed.w;
          vec3 o = vec3(-6. + cos(s) * R, 52. + 24. * aSeed.y + sin(uTime * .5 + aSeed.w * 9.) * 1.6, 34. + sin(s) * R);
          vec2 d = vec2(-sin(s), cos(s));
          float up = abs(position.x) * (.12 + sin(uTime * 8. + aSeed.y * 30.) * .32 * smoothstep(.1, .8, sin(uTime * .7 + aSeed.w * 20.))) * .5;
          vec3 b = position * .62; p = o + vec3(d.x, 0., d.y) * b.z + vec3(d.y, .22, -d.x) * b.x + vec3(0., up, 0.); n = vec3(0., 1., 0.);`,
        fragment: `col = haze(vec3(.06, .055, .09) * (uSkyShade + uSunColour * .5) * 1.4, w);`,
        options: { side: T.DoubleSide },
      }),
    )
    const wings = Math.round(18 * much)
    instanced(
      [0, 0, -0.5, 0, 0, 0.5, 1, 0, 0.75, 0.85, 0, -0.6, -1, 0, 0.75, -0.85, 0, -0.6],
      [0, 1, 2, 0, 2, 3, 0, 4, 1, 0, 5, 4],
      { aSeed: seeds(wings, 2) },
      wings,
      paint({
        head: `attribute vec4 aSeed; varying vec3 vC; varying float vX;`,
        vertex: /* glsl */ `
          float L = 30.; vec2 home = aSeed.xy * L + vec2(sin(uTime * .31 + aSeed.z * 9.), cos(uTime * .23 + aSeed.w * 9.)) * 5.;
          vec2 g = mod(home - uHero.xz, L) - L * .5 + uHero.xz;
          float a = uTime * .7 * (aSeed.z - .5) * 3. + aSeed.w * 6.28, f = abs(sin(uTime * 13. + aSeed.y * 40.)) * 1.25;
          vec3 b = vec3(position.x * cos(f), abs(position.x) * sin(f), position.z) * .042;
          p = vec3(g.x, uHero.y + .9 + .5 * sin(uTime * 1.7 + aSeed.w * 20.) + .25 * sin(uTime * 4.1 + aSeed.x * 9.), g.y) + vec3(b.x * cos(a) + b.z * sin(a), b.y, -b.x * sin(a) + b.z * cos(a));
          if (textureLod(tTwo, onMask(g), 0.).r > .5 || uEvening > .6) p = vec3(0., -99., 0.);
          vC = aSeed.z < .4 ? vec3(.96, .62, .1) : aSeed.z < .7 ? vec3(.93, .92, .85) : vec3(.3, .5, .95); vX = abs(position.x); n = vec3(0., 1., 0.);`,
        fragHead: `varying vec3 vC; varying float vX;`,
        fragment: `col = vC * mix(1., .45, step(.8, vX)) * (uSkyShade + uSunColour * .7);`,
        options: { side: T.DoubleSide },
      }),
    )
    const motes = Math.round(130 * much)
    instanced(
      quad,
      two,
      { aSeed: seeds(motes, 3) },
      motes,
      paint({
        head: `attribute vec4 aSeed; varying vec2 vP; varying float vA;`,
        vertex: /* glsl */ `
          float L = 46.; vec3 c = cameraPosition;
          vec3 q = vec3(aSeed.x * L + uTime * (1. + aSeed.w), aSeed.y * 9. + sin(uTime * .6 + aSeed.z * 20.), aSeed.z * L + uTime * .4 + sin(uTime * .4 + aSeed.x * 20.) * 2.);
          vec3 o = vec3(mod(q.x - c.x, L) - L * .5 + c.x, c.y - 3.2 + q.y, mod(q.z - c.z, L) - L * .5 + c.z);
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          p = o + (r * position.x + u * position.y) * mix(.019, .036, uEvening) * (.6 + aSeed.w); vP = position.xy;
          float d = distance(o, c); vA = smoothstep(1.2, 4., d) * smoothstep(L * .5, L * .3, d) * mix(.5, .4 + .6 * sin(uTime * 2. + aSeed.w * 40.), uEvening);`,
        fragHead: `varying vec2 vP; varying float vA;`,
        fragment: `float d = 1. - length(vP); if (d <= 0.) discard; col = mix(vec3(1., .98, .9), vec3(1.7, 1.2, .4), uEvening); alpha = d * vA;`,
        options: { transparent: true, depthWrite: false },
      }),
      8,
    )
    const puffs = 40
    const g = instanced(
      quad,
      two,
      { aAt: [new Float32Array(puffs * 4).fill(-999), 4], aGo: [new Float32Array(puffs * 4), 4] },
      puffs,
      paint({
        head: `attribute vec4 aAt, aGo; varying vec2 vP; varying float vA;`,
        vertex: /* glsl */ `
          float k = (uTime - aAt.w) / aGo.w; vP = position.xy; vA = k > 0. && k < 1. ? (1. - k) * (1. - k) : 0.;
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          p = aAt.xyz + aGo.xyz * aGo.w * (1. - pow(1. - clamp(k, 0., 1.), 2.)) * .5 + (r * position.x + u * position.y) * (.07 + .3 * k);
          if (vA <= 0.) p = vec3(0., -99., 0.);`,
        fragHead: `varying vec2 vP; varying float vA;`,
        fragment: /* glsl */ `
          float b = texture2D(tBrush, vP * .16 + w.xz * .1).r - .5, d = 1. - length(vP) + b * .7; if (d <= 0.) discard;
          col = mix(ink(0xe9dfc4), vec3(1.), .3) * (uSkyShade + uSunColour * .62); alpha = smoothstep(0., .5, d) * vA * .55;`,
        options: { transparent: true, depthWrite: false },
      }),
      9,
    )
    this.dust = { at: g.attributes.aAt as T.InstancedBufferAttribute, go: g.attributes.aGo as T.InstancedBufferAttribute, n: 0 }
  }
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, life = 0.7) {
    const { at, go } = this.dust,
      i = this.dust.n++ % at.count
    at.setXYZW(i, x, y, z, U.uTime.value)
    go.setXYZW(i, vx, vy, vz, life)
    at.needsUpdate = go.needsUpdate = true
  }
}
