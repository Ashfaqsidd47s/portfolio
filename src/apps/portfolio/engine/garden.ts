import * as T from "three"
import { doorway, makeDoor } from "./door"
import { Plant, Sheet, leafMaterial } from "./foliage"
import { CLOTH, DISPLAY, GLOW, Kit, METAL, PLASTER, ROCK, TEXT, WOOD, drawing, printed } from "./kit"
import { TAU, clamp, damp, rng, smooth } from "./math"
import { U, contour, paint, release } from "./paint"
import type { Quality } from "./quality"
import { stone } from "./sculpt"

type V = [number, number, number]
const DISC = 3.15,
  RISE = 0.2
/** Where the door stands on the island. */
export const ARCH = { x: 4.15, z: -3.15, turn: -0.42 }
export const LAMP: V = [1.72, 3.62, -3.66]
/** The island is flat in the middle and falls away to the paper. */
const high = (x: number, z: number) => -0.55 * smooth(4.4, 7.6, Math.hypot(x, z * 1.1))
const PAPER = -0.56

const NAVY = "#1b2766",
  BLUE = "#2b4cc4",
  PALE = "#c3cbe8",
  RED = "#f2532f"
const STIPPLE = /* glsl */ `
float grainy(vec2 q, float much){
  vec2 g = q * 44., id = floor(g); float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
  // Dots too small to see turn into their average, so nothing sparkles.
  return mix(step(h, much), much, smoothstep(.7, 2.2, max(fwidth(g.x), fwidth(g.y))) * .7);
}`
/** Pen and dots, as if the desk had been drawn straight on the paper. */
function inked() {
  return paint({
    head: `attribute vec4 aColour; varying vec4 vC; varying vec3 vO;`,
    vertex: `vC = aColour; vO = position;`,
    fragHead: `varying vec4 vC; varying vec3 vO; ${STIPPLE}`,
    fragment: /* glsl */ `
      vec3 a = abs(n); vec2 q = a.y > .6 ? vO.xz : a.x > a.z ? vO.zy : vO.xy;
      float b = texture2D(tBrush, q * .6).r - .5, open = getShadowMask();
      float s = smoothstep(-.15, .75, dot(n, uSun) + b * .3) * mix(.25, 1., open);
      vec3 navy = ink(0x1b2766), pigment = vC.rgb;
      float dots = grainy(q, (1. - s) * .82 + .04);
      col = mix(pigment * (1. + b * .16), mix(navy, pigment * .3, .25), dots);
      col = mix(col, col * 1.12 + .03, smoothstep(.8, 1., n.y) * open);
      col *= mix(1., .3, uNight);
      vec3 to = uLamp.xyz - w; col += pigment * vec3(1.9, 1.05, .42) * uLamp.w / (1. + dot(to, to) * .16) * (.3 + .7 * max(n.y, 0.));
      if (vC.a > 4.5) col = pigment * mix(1., 1.6, uNight);`,
  })
}
/** An outline needs corners that stay joined, so shared places share a normal. */
function edged(g: T.BufferGeometry, width: number) {
  const { position, normal } = g.attributes,
    sums = new Map<string, V>(),
    key = (i: number) => `${Math.round(position.getX(i) * 900)},${Math.round(position.getY(i) * 900)},${Math.round(position.getZ(i) * 900)}`
  for (let i = 0; i < position.count; i++) {
    const s = sums.get(key(i)) ?? [0, 0, 0]
    s[0] += normal.getX(i)
    s[1] += normal.getY(i)
    s[2] += normal.getZ(i)
    sums.set(key(i), s)
  }
  const joined = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const s = sums.get(key(i))!,
      l = Math.hypot(...s) || 1
    joined.set([s[0] / l, s[1] / l, s[2] / l], i * 3)
  }
  const e = new T.BufferGeometry()
  e.setAttribute("position", position)
  e.setAttribute("normal", new T.BufferAttribute(joined, 3))
  e.setIndex(g.index)
  return new T.Mesh(e, contour(0x141d52, width, 160))
}
function drawn(k: Kit, material: T.Material, width = 1.5) {
  const g = new T.Group(),
    m = k.mesh(material)
  g.add(m, edged(m.geometry, width))
  return g
}

function desk(material: T.Material) {
  const k = new Kit(9),
    top = 1.2
  k.box([2.9, 0.09, 1.12], [0, top, 0], BLUE, PLASTER, [0, 0, 0], 0.004)
  // Trestle on the left.
  for (const x of [-1.2, -0.78])
    for (const s of [-1, 1]) k.bar([x + s * 0.02, 0, s * 0.44], [x, top - 0.05, s * 0.12], 0.034, PALE, PLASTER)
  k.box([0.42, 0.05, 0.6], [-0.99, 0.5, 0], BLUE).box([0.05, 0.05, 0.5], [-1.2, 0.86, 0], PALE).box([0.05, 0.05, 0.5], [-0.78, 0.86, 0], PALE)
  // Drawers on the right.
  k.box([0.78, 1.08, 0.94], [0.95, 0.6, 0], "#98a5d8")
  for (const [y, h] of [
    [0.97, 0.24],
    [0.68, 0.26],
    [0.29, 0.42],
  ])
    k.box([0.68, h, 0.04], [0.95, y, 0.48], PALE).ball(0.035, [0.95, y, 0.53], NAVY)
  // Computer: a deep old tube with a face.
  const y = top + 0.045
  k.box([0.62, 0.07, 0.5], [0.02, y + 0.035, -0.2], "#a9b4dc").box([0.74, 0.62, 0.16], [0.02, y + 0.43, -0.04], "#dfe3f4").box([0.6, 0.5, 0.42], [0.02, y + 0.43, -0.3], "#a9b4dc")
  k.box([0.66, 0.05, 0.24], [0.04, y + 0.025, 0.32], "#dfe3f4", PLASTER, [0.06, 0, 0])
  for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) k.box([0.04, 0.022, 0.034], [-0.235 + c * 0.055, y + 0.062 - r * 0.003, 0.245 + r * 0.047], (r * 3 + c) % 13 ? "#8d9ad2" : RED)
  k.box([0.09, 0.035, 0.13], [0.5, y + 0.018, 0.34], "#dfe3f4")
  // Speakers
  for (const s of [-1, 1]) {
    k.box([0.16, 0.36, 0.17], [0.02 + s * 0.52, y + 0.18, -0.12], BLUE)
    k.round(0.05, 0.05, 0.02, [0.02 + s * 0.52, y + 0.12, -0.03], NAVY, PLASTER, [Math.PI / 2, 0, 0]).round(0.03, 0.03, 0.02, [0.02 + s * 0.52, y + 0.26, -0.03], NAVY, PLASTER, [Math.PI / 2, 0, 0])
  }
  // Lamp, books, mug, cube, notes, plant
  k.round(0.1, 0.12, 0.03, [-1.2, y + 0.015, -0.2], RED).bar([-1.2, y, -0.2], [-1.32, y + 0.34, -0.2], 0.014, NAVY).bar([-1.32, y + 0.34, -0.2], [-1.05, y + 0.52, -0.1], 0.014, NAVY)
  k.round(0.035, 0.1, 0.14, [-1.0, y + 0.5, -0.07], RED, PLASTER, [0.3, 0, 0.7])
  k.box([0.4, 0.05, 0.28], [-0.9, y + 0.025, -0.22], RED, PLASTER, [0, 0.12, 0]).box([0.36, 0.05, 0.26], [-0.9, y + 0.075, -0.22], PALE, PLASTER, [0, -0.08, 0]).box([0.33, 0.045, 0.24], [-0.89, y + 0.123, -0.22], BLUE, PLASTER, [0, 0.2, 0])
  k.round(0.06, 0.055, 0.13, [-1.02, y + 0.065, 0.28], BLUE).round(0.05, 0.05, 0.01, [-1.02, y + 0.128, 0.28], NAVY)
  k.box([0.3, 0.012, 0.24], [-0.68, y + 0.006, 0.28], "#ffffff", PLASTER, [0, 0.3, 0]).box([0.26, 0.012, 0.2], [-0.62, y + 0.016, 0.3], RED, PLASTER, [0, -0.2, 0])
  k.round(0.07, 0.055, 0.15, [1.2, y + 0.075, -0.2], RED)
  for (let i = 0; i < 5; i++) k.bar([1.2, y + 0.1, -0.2], [1.2 + Math.sin(i * 1.3) * 0.07, y + 0.36 + (i % 2) * 0.05, -0.2 + Math.cos(i * 1.3) * 0.05], 0.009, i % 2 ? BLUE : RED)
  for (const [i, c] of [PALE, "#ffffff", RED].entries()) k.box([0.13, 0.17, 0.012], [0.86 + i * 0.12, y + 0.09, -0.32 + i * 0.03], c, PLASTER, [-0.2, 0.2 - i * 0.2, 0])
  k.box([0.3, 0.01, 0.21], [0.9, y + 0.006, 0.26], "#ffffff", PLASTER, [0, -0.25, 0])
  // Two small creatures live on top of the monitor.
  for (const [x, c] of [
    [-0.13, BLUE],
    [0.17, "#5b71cf"],
  ] as const) {
    k.ball(0.065, [x, y + 0.79, -0.12], c, PLASTER, [1, 0.95, 1]).ball(0.045, [x, y + 0.86, -0.1], c)
    for (const s of [-1, 1]) k.bar([x + s * 0.025, y + 0.89, -0.1], [x + s * 0.035, y + 0.94, -0.1], 0.014, c, PLASTER, 0.004)
  }
  const g = drawn(k, material)
  const screen = new T.Mesh(
    new T.PlaneGeometry(0.56, 0.42),
    printed(
      drawing(256, 192, (c) => {
        c.fillStyle = "#0f1c55"
        c.fillRect(0, 0, 256, 192)
        const next = rng(5)
        for (let r = 0; r < 10; r++) {
          let x = 18 + [0, 14, 28, 28, 14, 0, 14, 28, 14, 0][r]
          for (let w = 0; w < 2 + next() * 3; w++) {
            const l = 14 + next() * 46
            c.fillStyle = ["#ffffff", "#9fb1ff", "#ff7a59", "#ffffff"][Math.floor(next() * 4)]
            c.fillRect(x, 18 + r * 16, l, 7)
            x += l + 7
          }
        }
      }),
      0.85,
    ),
  )
  screen.position.set(0.02, y + 0.44, 0.046)
  g.add(screen)
  return g
}
function chair(material: T.Material) {
  const k = new Kit(10)
  k.box([0.62, 0.11, 0.58], [0, 0.68, 0], RED, PLASTER, [0, 0, 0], 0.05)
  k.box([0.54, 0.5, 0.09], [0, 1.12, 0.31], RED, PLASTER, [0.16, 0, 0], 0.05)
  k.bar([0, 0.62, 0.22], [0, 1.0, 0.37], 0.03, NAVY, PLASTER).bar([0, 0.2, 0], [0, 0.63, 0], 0.045, "#8d9ad2", PLASTER)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3,
      x = Math.sin(a) * 0.36,
      z = Math.cos(a) * 0.36
    k.bar([0, 0.2, 0], [x, 0.1, z], 0.03, BLUE, PLASTER).ball(0.05, [x, 0.05, z], NAVY)
  }
  return drawn(k, material)
}
function basket(material: T.Material) {
  const k = new Kit(11),
    next = rng(8)
  k.round(0.25, 0.19, 0.5, [0, 0.25, 0], BLUE).round(0.27, 0.27, 0.04, [0, 0.5, 0], NAVY)
  for (const [x, y, z, r] of [
    [0.04, 0.55, 0.03, 0.12],
    [-0.1, 0.54, -0.04, 0.1],
    [0.46, 0.08, 0.2, 0.09],
    [0.3, 0.07, 0.46, 0.08],
  ])
    k.add(new T.IcosahedronGeometry(r, 0), "#ffffff", PLASTER, [x, y, z], [next() * 3, next() * 3, 0])
  return drawn(k, material)
}

/** The round stage the desk stands on. Shade falls on it as dots of ink. */
function table() {
  const g = new T.Group()
  const side = new T.Mesh(new T.CylinderGeometry(DISC, DISC + 0.03, RISE, 72, 1, true), paperish(`pigment = ink(0xf3e8d2);`))
  side.position.y = RISE / 2
  const top = new T.Mesh(
    new T.CircleGeometry(DISC, 72).rotateX(-Math.PI / 2),
    paperish(/* glsl */ `
      float r = length(vO.xz), wob = (texture2D(tBrush, vO.xz * .35).r - .5) * .022;
      pigment = ink(0xfbf1df);
      float px = fwidth(r);
      pigment = mix(pigment, ink(0xf2532f), smoothstep(.022 + px, .02, abs(r + wob - ${(DISC - 0.17).toFixed(2)})));
      pigment = mix(pigment, ink(0x1b2766), smoothstep(.02 + px, .016, abs(r + wob * .6 - ${(DISC - 0.03).toFixed(2)})));`),
  )
  top.position.y = RISE
  side.receiveShadow = top.receiveShadow = true
  side.castShadow = true
  g.add(side, top)
  return g
}
const paperish = (body: string) =>
  paint({
    head: `varying vec3 vO;`,
    vertex: `vO = position;`,
    fragHead: `varying vec3 vO; ${STIPPLE}`,
    fragment: /* glsl */ `
      vec3 pigment; ${body}
      float open = getShadowMask(), b = texture2D(tBrush, vO.xz * .5).r - .5;
      float shade = (1. - open) * step(.5, n.y);
      col = pigment * mix(ink(0xd9c6a4), vec3(1.), n.y > .5 ? 1. : smoothstep(-.2, .7, dot(n, uSun) + b * .3) * .8) * (1. + b * .03);
      col = mix(col, ink(0x3550b8), grainy(vO.xz, shade * .52) * .82 * step(.001, shade));
      col *= mix(vec3(1.), vec3(.17, .2, .33), uNight);
      vec3 to = uLamp.xyz - w; col += pigment * vec3(1.9, 1.05, .42) * uLamp.w / (1. + dot(to, to) * .16) * max(n.y, .1) * .8;`,
  })

/** Greenery all over the island, in as few pieces as possible. */
function tree(q: Quality) {
  const p = new Plant(31),
    crown: V = [0, 4.7, 0]
  p.bark([[0.1, -0.3, 0], [-0.02, 0.5, 0], [0.08, 1.3, 0], [0.02, 2.1, 0]], 0.46, 0.33, 9, 10)
  // Roots gripping the slope.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.4
    p.bark([[Math.cos(a) * 0.12, 0.62, Math.sin(a) * 0.12], [Math.cos(a) * 0.48, 0.16, Math.sin(a) * 0.48], [Math.cos(a) * 1.0, -0.22, Math.sin(a) * 1.0]], 0.2, 0.05, 6, 6)
  }
  const masses: [V, number][] = [
    [[0.1, 6.6, 0], 1.55],
    [[-1.5, 5.9, 0.3], 1.4],
    [[1.6, 5.7, 0.2], 1.4],
    [[0.2, 5.7, 1.5], 1.4],
    [[0, 5.6, -1.5], 1.35],
    [[-2.75, 4.6, 0.3], 1.25],
    [[2.8, 4.5, 0.3], 1.2],
    [[-1.7, 4.5, 1.7], 1.2],
    [[1.5, 4.5, 1.8], 1.2],
    [[-1.7, 4.4, -1.5], 1.15],
    [[1.6, 4.4, -1.5], 1.1],
    [[-3.4, 3.75, 0.8], 0.85],
    [[3.45, 3.6, 0.7], 0.8],
    [[0.1, 4.7, 2.4], 1],
    [[-0.9, 7.4, 0.1], 0.75],
    [[2.5, 3.7, 1.5], 0.7],
    [[-2.5, 3.6, 1.7], 0.72],
  ]
  for (const [c, r] of masses) {
    if (c[1] < 6) p.bark([[0.02, 1.75, 0], [c[0] * 0.4, 1.7 + (c[1] - 1.7) * 0.42, c[2] * 0.4], [c[0] * 0.92, c[1] - r * 0.35, c[2] * 0.92]], 0.21, 0.05, 7, 6)
    p.mass(c, [r, r * 0.84, r], q.name === "low" ? 26 : 40, r * 0.98, crown)
  }
  return plant(p, 0.12)
}
function plant(p: Plant, tint: number, fade = 0) {
  const { material, shadow } = leafMaterial(1, tint, fade)
  const m = new T.Mesh(p.done(), material)
  m.castShadow = m.receiveShadow = true
  m.customDepthMaterial = shadow
  return m
}
const BUSHES: [number, number, number][] = [
  // along the back
  [-5.9, -2.6, 0.75], [-5.2, -3.7, 0.8], [-2.2, -4.9, 0.72], [-1, -5.2, 0.85], [0.3, -5.1, 0.95], [1.5, -5.0, 0.9], [2.7, -4.7, 0.85], [-6.3, -1.4, 0.6],
  // round the wall on the right
  [6.2, -2.6, 0.95], [6.7, -1.3, 0.8], [5.9, -0.3, 0.6], [6.7, 0.3, 0.55],
  // front
  [-4.7, 2.9, 0.55], [-3.8, 3.9, 0.62], [-2.9, 4.5, 0.5], [-5.6, 1.8, 0.42], [4.2, 3.3, 0.55], [5.1, 2.5, 0.7], [5.9, 1.7, 0.55], [1.2, 5.6, 0.5], [0.6, 6.0, 0.36], [2.2, 5.3, 0.36], [3.3, 4.7, 0.4],
]
function bushes(q: Quality) {
  const p = new Plant(12)
  for (const [x, z, r] of BUSHES) {
    const y = high(x, z)
    for (const [ox, oz, k] of [
      [0, 0, 1],
      [0.62, 0.2, 0.68],
      [-0.55, 0.32, 0.72],
    ])
      p.mass([x + ox * r, y + r * 0.45 * k, z + oz * r], [r * k, r * 0.88 * k, r * k], q.name === "low" ? 16 : 26, r * k * 0.95, [x, y, z], Sheet.Broad, -0.3)
  }
  return plant(p, 0.06)
}
const DRIFT = /* glsl */ `float gust = textureLod(tBrush, aAt.xz * .03 - uTime * vec2(.02, .008), 0.).a - .42;`
/** Where grass may grow: on the island, off the paving, the steps and the threshold. */
function grows(x: number, z: number, room = 0) {
  const r = Math.hypot(x, z),
    edge = 6.7 + Math.sin(Math.atan2(z, x) * 5 + 1) * 0.35 + Math.sin(Math.atan2(z, x) * 11) * 0.2
  if (r < 4.32 + room || Math.hypot(x, z * 1.06) > edge) return false
  if (Math.abs(x + 1) < 1.3 + room && z > 3) return false
  const dx = x - ARCH.x,
    dz = z - ARCH.z
  return Math.hypot(dx, dz) > 1.15
}
function turf(q: Quality) {
  const count = q.name === "low" ? 1500 : 3600,
    next = rng(77),
    at = new Float32Array(count * 4),
    look = new Float32Array(count * 3)
  for (let i = 0; i < count; ) {
    const x = (next() - 0.5) * 15,
      z = (next() - 0.5) * 14
    if (!grows(x, z)) continue
    at.set([x, high(x, z) - 0.02, z, next() * TAU], i * 4)
    look.set([0.55 + next() * 0.7, next(), next()], i * 3)
    i++
  }
  // Three blades leaning out of one root.
  const position: number[] = [],
    index: number[] = []
  for (let b = 0; b < 3; b++) {
    const a = b * 2.1,
      o = b * 5
    for (const [side, y] of [
      [-1, 0],
      [1, 0],
      [-0.7, 0.5],
      [0.7, 0.5],
      [0, 1],
    ])
      position.push(Math.cos(a) * 0.02 * side + Math.sin(a) * (0.03 + y * y * 0.13), y * (0.28 + b * 0.05), -Math.sin(a) * 0.02 * side + Math.cos(a) * (0.03 + y * y * 0.13))
    index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4)
  }
  const g = scatter(position, index, { aAt: [at, 4], aLook: [look, 3] }, count)
  const m = new T.Mesh(
    g,
    paint({
      head: `attribute vec4 aAt; attribute vec3 aLook; varying vec3 vC;`,
      vertex: /* glsl */ `
        ${DRIFT} float c = cos(aAt.w), s = sin(aAt.w); vec3 b = position * aLook.x; b.xz = mat2(c, s, -s, c) * b.xz;
        b.x += b.y * b.y * (gust * 2.4 + .16 * sin(uTime * 2.6 + aAt.x * 3.)); p = aAt.xyz + b; n = vec3(0., 1., 0.);
        vC = vec3(aLook.yz, position.y / .36);`,
      fragHead: `varying vec3 vC;`,
      fragment: /* glsl */ `
        vec3 pigment = mix(mix(ink(0x4a7429), ink(0x92a63a), vC.x), ink(0xc0b650), smoothstep(.72, 1., vC.y) * .7) * (.55 + .62 * vC.z);
        col = lit(pigment, n, getShadowMask(), (vC.z - .5) * .5, .2);`,
      options: { side: T.DoubleSide },
    }),
  )
  m.receiveShadow = true
  m.frustumCulled = false
  return m
}
function scatter(position: number[], index: number[], extra: Record<string, [Float32Array, number]>, count: number) {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
  g.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(position.length), 3))
  g.setIndex(index)
  for (const [name, [data, size]] of Object.entries(extra)) g.setAttribute(name, new T.InstancedBufferAttribute(data, size))
  g.instanceCount = count
  return g
}
function flowers(q: Quality) {
  const next = rng(41),
    at: number[] = [],
    look: number[] = []
  const colours = ["#fffdf6", "#fffdf6", "#8fabf0", "#8fabf0", "#f7a8a0", "#ffd9a0", "#b7c7ff"].map((c) => new T.Color(c))
  const put = (x: number, y: number, z: number) => {
    const c = colours[Math.floor(next() * colours.length)]
    at.push(x, y, z, next() * TAU)
    look.push(c.r, c.g, c.b, 0.045 + next() * 0.035)
  }
  const many = q.name === "low" ? 170 : 420
  for (let i = 0; i < many; ) {
    const x = (next() - 0.5) * 15,
      z = (next() - 0.5) * 14
    if (!grows(x, z, 0.1) || (z < 0.5 && next() < 0.6)) continue
    put(x, high(x, z) + 0.2 + next() * 0.16, z)
    i++
  }
  for (const [x, z, r] of BUSHES)
    if (z > 0)
      for (let i = 0; i < r * 26; i++) {
        const a = next() * TAU,
          b = next() * 1.35
        put(x + Math.cos(a) * Math.sin(b) * r * 1.12, high(x, z) + r * 0.45 + Math.cos(b) * r * 1.02, z + Math.sin(a) * Math.sin(b) * r * 1.12)
      }
  const position = [0, 0.03, 0],
    index: number[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU,
      r = i % 2 ? 0.55 : 1
    position.push(Math.cos(a) * r, i % 2 ? 0.05 : 0.22, Math.sin(a) * r)
    index.push(0, 1 + ((i + 1) % 10), 1 + i)
  }
  const m = new T.Mesh(
    scatter(position, index, { aAt: [new Float32Array(at), 4], aLook: [new Float32Array(look), 4] }, at.length / 4),
    paint({
      head: `attribute vec4 aAt, aLook; varying vec4 vC;`,
      vertex: /* glsl */ `
        ${DRIFT} float c = cos(aAt.w), s = sin(aAt.w); vec3 b = position; vC = vec4(aLook.rgb, length(b.xz)); b.xz = mat2(c, s, -s, c) * b.xz;
        // Tip each face towards whoever is looking.
        b = vec3(b.x, b.y - b.z * .55, b.z * .84 + b.y * .4) * aLook.w; p = aAt.xyz + b; p.x += gust * .1; n = normalize(vec3(0., 1., .5));`,
      fragHead: `varying vec4 vC;`,
      fragment: `col = lit(mix(ink(0xf0b93a), vC.rgb, smoothstep(.2, .36, vC.a)), n, mix(1., getShadowMask(), .6), .3 - vC.a * .3, .4);`,
      options: { side: T.DoubleSide },
    }),
  )
  m.frustumCulled = false
  m.receiveShadow = true
  return m
}

function island() {
  const rings = new T.RingGeometry(0.01, 8.6, 96, 18).rotateX(-Math.PI / 2),
    { position } = rings.attributes
  for (let i = 0; i < position.count; i++) position.setY(i, high(position.getX(i), position.getZ(i)))
  rings.computeVertexNormals()
  const m = new T.Mesh(
    rings,
    paint({
      fragment: /* glsl */ `
        float r = length(w.xz * vec2(1., 1.06)), a = atan(w.z, w.x);
        vec4 t = texture2D(tBrush, w.xz * .11), t2 = texture2D(tBrush, w.xz * .31 + .4);
        float edge = 6.95 + sin(a * 5. + 1.) * .35 + sin(a * 11.) * .2 + (t.r - .5) * 1.1 + (t2.r - .5) * .5;
        vec3 pigment = mix(ink(0x78883a), ink(0xa6a14c), smoothstep(.35, .65, t.a + (t2.g - .5) * .5));
        pigment = mix(pigment, ink(0x566f2c), smoothstep(.5, .3, t2.a) * .7);
        float bare = max(smoothstep(-.7, -.05, r - edge), smoothstep(1.35, 1.05, abs(w.x + 1.)) * smoothstep(3.6, 4.2, w.z));
        pigment = mix(pigment, ink(0xb58d58), bare * .85);
        pigment = mix(pigment, ink(0x6c6a35), smoothstep(4.5, 4.1, r) * .6);
        alpha = smoothstep(.12, -.42, r - edge);
        col = lit(pigment, n, getShadowMask(), t2.r - .5, .2);`,
      options: { transparent: true },
    }),
  )
  m.receiveShadow = true
  m.renderOrder = -3
  // Shade that falls past the island lands on the paper.
  const paper = new T.Mesh(
    new T.PlaneGeometry(40, 34).rotateX(-Math.PI / 2),
    paint({
      fragment: /* glsl */ `
        float b = texture2D(tBrush, w.xz * .12).r - .5, r = length(w.xz * vec2(1., 1.1));
        col = mix(ink(0xb79b74), ink(0x0c1430), uNight);
        alpha = (1. - getShadowMask()) * (.42 + b * .2) * smoothstep(12., 9., r) + smoothstep(8.6 + b * 1.4, 5.5, r) * .2;`,
      options: { transparent: true, depthWrite: false },
    }),
  )
  paper.position.y = PAPER
  paper.receiveShadow = true
  paper.renderOrder = -4
  return [paper, m]
}

function paving() {
  const k = new Kit(50),
    { next } = k
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 26 : 22,
      r = ring ? 4.12 : 3.52
    for (let i = 0; i < n; i++) {
      const a = ((i + ring * 0.5) / n) * TAU
      if (ring && next() < 0.24) continue
      const wide = ((r * TAU) / n) * (0.9 + next() * 0.05)
      k.box([wide, 0.12, ring ? 0.46 : 0.6], [Math.sin(a) * r, 0.02 + next() * 0.03, Math.cos(a) * r], ["#dcc4a4", "#cfb594", "#e4cfb2", "#c4ab8e"][Math.floor(next() * 4)], ROCK, [(next() - 0.5) * 0.04, a, (next() - 0.5) * 0.04], 0.1)
    }
  }
  return k.mesh()
}
function steps() {
  const k = new Kit(51)
  for (let i = 0; i < 4; i++) {
    const z = 4.3 + i * 0.58
    k.box([2.1 + i * 0.1, 0.13, 0.56], [-1, 0.04 - i * 0.15, z], ["#b06f3f", "#a8683a", "#b87646", "#a06236"][i], WOOD, [0.02, (i % 2) * 0.03 - 0.015, 0], 0.05)
    k.box([2 + i * 0.1, 0.16, 0.05], [-1, -0.08 - i * 0.15, z + 0.23], "#7a4a29", WOOD)
  }
  return k.mesh()
}
function rocks() {
  const s = stone(3),
    g = new T.BufferGeometry()
  g.setAttribute("position", new T.BufferAttribute(s.position, 3))
  g.setIndex(s.index)
  g.computeVertexNormals()
  const next = rng(19)
  const list: [number, number, number, number][] = [
    [-5.9, 2.5, 0.85, 1], [-7, 3, 0.4, 0.8], [-5.1, 3.6, 0.42, 1], [-5.5, 1.3, 0.35, 1],
    [6.1, 1.0, 0.62, 1], [6.9, 0.7, 0.34, 1], [3.6, 5.2, 0.34, 0.9], [-4.3, 4.9, 0.3, 0.8],
    [-2.3, 4.2, 0.24, 1], [-2.4, 5.1, 0.24, 1], [0.35, 4.3, 0.24, 1], [0.45, 5.0, 0.22, 1], [0.4, 3.75, 0.2, 1],
    [-1.4, 7.2, 0.32, 0.5], [-0.7, 7.9, 0.34, 0.5], [-1.8, 8.7, 0.38, 0.5], [-1.0, 9.6, 0.4, 0.5],
  ]
  for (let i = 0; i < 26; i++) {
    const a = next() * TAU,
      r = 8.2 + next() * 6
    list.push([Math.cos(a) * r, Math.sin(a) * r, 0.07 + next() * 0.13, 0.9])
  }
  const m = new T.InstancedMesh(
    g,
    paint({
      fragment: /* glsl */ `
        vec3 a = abs(n); vec4 t = texture2D(tBrush, (a.y > .6 ? w.xz : a.x > a.z ? w.zy : w.xy) * .4); float b = t.r - .5;
        vec3 pigment = mix(ink(0x8f8471), ink(0xcabca2), smoothstep(-.4, .4, b + (t.g - .5) * .5));
        pigment = mix(pigment, ink(0x9a9a5c), smoothstep(.8, 1., n.y + b * .4) * .35);
        col = lit(pigment, n, getShadowMask(), b, .1);`,
    }),
    list.length,
  )
  const q = new T.Matrix4()
  list.forEach(([x, z, r, flat], i) => {
    q.compose(new T.Vector3(x, Math.max(high(x, z), PAPER) + r * 0.28 * flat, z), new T.Quaternion().setFromEuler(new T.Euler(0, next() * TAU, 0)), new T.Vector3(r, r * 0.86 * flat, r * 0.9))
    m.setMatrixAt(i, q)
  })
  m.castShadow = m.receiveShadow = true
  m.frustumCulled = false
  return m
}

function props() {
  const out: { mesh: T.Object3D; name?: string }[] = []
  // Fence along the back left.
  const fence = new Kit(60),
    line: [number, number][] = [
      [-6.15, 1.05],
      [-5.85, -0.35],
      [-5.35, -1.6],
      [-4.6, -2.75],
    ]
  line.forEach(([x, z], i) => {
    const y = high(x, z)
    fence.box([0.14, 1.12, 0.14], [x, y + 0.5, z], "#7a4c2e", WOOD, [0.03, i * 0.4, 0.04 - i * 0.03], 0.06)
    if (i) {
      const [a, b] = line[i - 1],
        ya = high(a, b)
      for (const h of [0.42, 0.82]) {
        const l = Math.hypot(x - a, z - b)
        fence.box([l + 0.16, 0.11, 0.06], [(x + a) / 2, (y + ya) / 2 + h, (z + b) / 2], "#8f5c38", WOOD, [0, -Math.atan2(z - b, x - a), (fence.next() - 0.5) * 0.09], 0.06)
      }
    }
  })
  out.push({ mesh: fence.mesh() })

  // The smiling board.
  const sign = new T.Group(),
    s = new Kit(61)
  for (const x of [-0.32, 0.32]) s.box([0.11, 1.5, 0.1], [x, 0.66, -0.03], "#7a4c2e", WOOD, [0, 0, x * 0.06], 0.08)
  s.box([1.12, 0.34, 0.08], [0, 1.48, 0.03], "#9a5f37", WOOD, [0, 0, 0.02], 0.08).box([1.16, 0.36, 0.08], [0.01, 1.11, 0.03], "#8b5530", WOOD, [0, 0, -0.015], 0.08)
  s.round(0.27, 0.27, 0.05, [0, 1.3, 0.1], "#f3b93f", PLASTER, [Math.PI / 2, 0, 0], 28)
  for (const x of [-0.09, 0.09]) s.ball(0.034, [x, 1.36, 0.13], "#3b2a20", PLASTER, [1, 1.35, 0.4])
  s.tube([[-0.13, 1.25, 0.13], [-0.07, 1.18, 0.135], [0.02, 1.165, 0.135], [0.13, 1.24, 0.13]], 0.017, 0.017, "#3b2a20", PLASTER, 12, 6)
  sign.add(s.mesh())
  sign.position.set(-5.05, high(-5.05, 2.15), 2.15)
  sign.rotation.y = 0.3
  out.push({ mesh: sign, name: "smile" })

  // Street lamp. Its light is the switch between day and night.
  const lamp = new T.Group(),
    l = new Kit(62),
    iron = "#3f342e"
  l.round(0.15, 0.2, 0.24, [0, 0.1, 0], iron, METAL).round(0.06, 0.085, 4.2, [0, 2.2, 0], iron, METAL).ball(0.1, [0, 4.36, 0], iron, METAL)
  l.round(0.1, 0.1, 0.06, [0, 0.62, 0], iron, METAL).round(0.09, 0.09, 0.05, [0, 3.6, 0], iron, METAL)
  l.tube([[0, 3.62, 0], [-0.3, 4.02, 0.02], [-0.66, 4.18, 0.04], [-0.9, 4.02, 0.05]], 0.035, 0.03, iron, METAL, 16, 7)
  l.tube([[0, 4.12, 0], [-0.24, 4.2, 0.01], [-0.5, 4.16, 0.03]], 0.026, 0.02, iron, METAL, 10, 6)
  l.bar([-0.9, 4.02, 0.05], [-0.9, 3.9, 0.05], 0.014, iron)
  l.round(0.05, 0.24, 0.17, [-0.9, 3.83, 0.05], iron, METAL, [0, 0.4, 0], 6).round(0.13, 0.1, 0.05, [-0.9, 3.3, 0.05], iron, METAL, [0, 0.4, 0], 6)
  for (let i = 0; i < 6; i++) {
    const a = 0.4 + (i / 6) * TAU
    l.bar([-0.9 + Math.sin(a) * 0.12, 3.32, 0.05 + Math.cos(a) * 0.12], [-0.9 + Math.sin(a) * 0.2, 3.76, 0.05 + Math.cos(a) * 0.2], 0.013, iron)
  }
  l.round(0.15, 0.09, 0.36, [-0.9, 3.53, 0.05], "#fff0c4", GLOW, [0, 0.4, 0], 6)
  lamp.add(l.mesh())
  lamp.position.set(LAMP[0] + 0.9, 0, LAMP[2] - 0.05)
  out.push({ mesh: lamp, name: "lamp" })

  // What is left of a garden wall, on the far side of the door.
  const wall = new Kit(63),
    { next } = wall
  for (let r = 0; r < 7; r++) {
    const n = [6, 6, 5, 4, 3, 2, 1][r]
    for (let i = 0; i < n; i++) {
      const x = i * 0.46 + (r % 2) * 0.2
      wall.box([0.44, 0.29, 0.42 + next() * 0.06], [x, 0.12 + r * 0.3, 0], ["#d9c0a0", "#c9af8e", "#e2ccae", "#bda486"][Math.floor(next() * 4)], ROCK, [(next() - 0.5) * 0.05, (next() - 0.5) * 0.07, (next() - 0.5) * 0.04], 0.09)
    }
  }
  wall.box([0.42, 0.28, 0.4], [1.9, 0.08, 0.7], "#d9c0a0", ROCK, [0.1, 0.8, 0.1], 0.1).box([0.4, 0.27, 0.38], [2.75, 0.02, 0.42], "#c9af8e", ROCK, [0, 0.3, 0.3], 0.1)
  const ruin = wall.mesh()
  ruin.position.set(ARCH.x + Math.cos(ARCH.turn) * 1.5, -0.05, ARCH.z - Math.sin(ARCH.turn) * 1.5)
  ruin.rotation.y = ARCH.turn - 0.12
  out.push({ mesh: ruin })

  // Radio on its crate, with a record leaning beside it.
  const radio = new T.Group(),
    c = new Kit(64)
  for (const y of [0.1, 0.27, 0.44]) for (const z of [-0.26, 0.26]) c.box([1.14, 0.15, 0.05], [0, y, z], "#9a6238", WOOD, [0, 0, (c.next() - 0.5) * 0.02], 0.08)
  for (const y of [0.1, 0.27, 0.44]) for (const x of [-0.55, 0.55]) c.box([0.05, 0.15, 0.5], [x, y, 0], "#87532e", WOOD, [0, 0, 0], 0.08)
  c.box([1.14, 0.05, 0.56], [0, 0.53, 0], "#a86d40", WOOD)
  c.box([1.08, 0.62, 0.3], [0, 0.88, 0], "#e2562f", PLASTER, [0, 0, 0], 0.03).box([1.1, 0.13, 0.31], [0, 1.12, 0], "#f3e3c6", PLASTER, [0, 0, 0], 0.03)
  for (const x of [-0.33, 0.33]) {
    c.round(0.2, 0.2, 0.04, [x, 0.82, 0.16], "#f3e3c6", PLASTER, [Math.PI / 2, 0, 0], 24).round(0.165, 0.165, 0.05, [x, 0.82, 0.165], "#3a3338", CLOTH, [Math.PI / 2, 0, 0], 24)
    c.round(0.06, 0.06, 0.06, [x, 0.82, 0.17], "#8a8078", METAL, [Math.PI / 2, 0, 0], 16)
  }
  c.box([0.24, 0.17, 0.03], [0, 0.88, 0.16], "#f3e3c6").box([0.18, 0.1, 0.03], [0, 0.88, 0.17], "#6c7a5a").box([0.24, 0.05, 0.03], [0, 0.71, 0.16], "#3a3338")
  for (let i = 0; i < 6; i++) c.box([0.07, 0.05, 0.08], [-0.24 + i * 0.096, 1.21, 0.04], i === 1 ? "#e2562f" : "#f3e3c6")
  c.bar([-0.5, 1.1, 0], [-0.5, 1.4, 0], 0.028, "#3a3338").bar([0.5, 1.1, 0], [0.5, 1.4, 0], 0.028, "#3a3338").bar([-0.5, 1.4, 0], [0.5, 1.4, 0], 0.036, "#3a3338").bar([0.4, 1.18, -0.1], [0.72, 1.86, -0.12], 0.01, "#b9b0a4")
  radio.add(c.mesh())
  const sleeve = new T.Mesh(
    new T.PlaneGeometry(0.62, 0.62),
    printed(
      drawing(256, 256, (d) => {
        d.fillStyle = "#f6ead2"
        d.fillRect(0, 0, 256, 256)
        d.fillStyle = "#e2562f"
        d.beginPath()
        d.arc(128, 118, 62, 0, 7)
        d.fill()
        d.fillStyle = "#1f2f6b"
        d.font = `22px ${DISPLAY}`
        d.textAlign = "center"
        d.fillText("SLOW SIDE", 128, 226)
      }),
    ),
  )
  sleeve.position.set(-0.92, 0.31, 0.24)
  sleeve.rotation.set(-0.16, 0.12, 0.03)
  sleeve.castShadow = sleeve.receiveShadow = true
  radio.add(sleeve)
  radio.position.set(3.75, 0.0, 1.98)
  radio.rotation.y = -0.16
  out.push({ mesh: radio, name: "radio" })

  // Kilometre stone: zero, because this is home.
  const km = new T.Group(),
    m = new Kit(65)
  m.add(new T.ExtrudeGeometry(tablet(0.36, 0.62), { depth: 0.2, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 14 }), (p) => (p.y > 0.6 ? "#f0a72c" : "#f6eedd"), PLASTER, [0, 0, -0.1])
  km.add(m.mesh())
  const face = new T.Mesh(
    new T.PlaneGeometry(0.66, 0.56),
    printed(
      drawing(256, 220, (d) => {
        d.fillStyle = "#f6eedd"
        d.fillRect(0, 0, 256, 220)
        d.fillStyle = "#2b2430"
        d.textAlign = "center"
        d.font = `600 42px ${TEXT}`
        d.fillText("Dehradun", 128, 62, 236)
        d.font = `92px ${DISPLAY}`
        d.fillText("0", 100, 172)
        d.font = `600 38px ${TEXT}`
        d.fillText("km", 176, 168)
      }),
    ),
  )
  face.position.set(0, 0.3, 0.13)
  face.receiveShadow = true
  km.add(face)
  km.position.set(2.75, high(2.75, 4.05) - 0.02, 4.05)
  km.rotation.set(-0.05, -0.12, 0.05)
  out.push({ mesh: km })
  return out
}
function tablet(half: number, tall: number) {
  const s = new T.Shape()
  s.moveTo(-half, 0)
  s.lineTo(half, 0)
  s.lineTo(half, tall)
  s.absarc(0, tall, half, 0, Math.PI, false)
  s.lineTo(-half, 0)
  return s
}
function swing() {
  const g = new T.Group(),
    k = new Kit(66)
  for (const x of [-0.3, 0.3]) k.bar([x, 0, 0], [x, -2.42, 0], 0.018, "#c9a26a", CLOTH)
  k.box([0.84, 0.07, 0.3], [0, -2.44, 0], "#a86d40", WOOD, [0, 0, 0], 0.08)
  g.add(k.mesh())
  return g
}

/** The sheet of paper itself, and everything pale that is painted far away on it. */
function backdrop() {
  const g = new T.Group()
  const sheet = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { ...U },
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform vec3 uTop, uMid, uLow; uniform sampler2D tBrush; uniform float uNight, uTime;
        void main(){
          float b = texture2D(tBrush, vP * .21).a - .5;
          float r = length(vP * vec2(.8, 1.) + vec2(.35, -.1));
          vec3 col = mix(uTop, uMid, smoothstep(.1, .8, r + b * .3)); col = mix(col, uLow, smoothstep(.7, 1.5, r + b * .3));
          if (uNight > .01) {
            vec2 s = vP * vec2(46., 27.), id = floor(s); float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
            col += smoothstep(.12, .0, length(fract(s) - .5)) * step(.955, h) * (.5 + .5 * sin(uTime * 1.6 + h * 60.)) * uNight * smoothstep(-.1, .5, vP.y) * .7;
          }
          gl_FragColor = vec4(col, 1.);
        }`,
    }),
  )
  sheet.frustumCulled = false
  sheet.renderOrder = -10
  g.add(sheet)

  const quad = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0],
    two = [0, 1, 2, 0, 2, 3]
  const heap = [
    [-9.6, 5.6, -14, 5.2, 0], [7.4, 9.6, -20, 4.8, 1], [13.6, 5.4, -14, 6.4, 2], [-14.5, 1.8, -20, 3.8, 3], [10.4, 2.1, -20, 3.6, 1], [-16, 9.5, -22, 5, 2],
  ]
  const clouds = new T.Mesh(
    scatter(quad, two, { aAt: [new Float32Array(heap.flatMap(([x, y, z, w]) => [x, y, z, w])), 4], aKind: [new Float32Array(heap.map((h) => h[4])), 1] }, heap.length),
    paint({
      head: `attribute vec4 aAt; attribute float aKind; varying vec3 vC;`,
      vertex: /* glsl */ `
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        p = aAt.xyz + r * (position.x * aAt.w + sin(uTime * .05 + aKind * 2.) * .5) + u * position.y * aAt.w * .72; n = vec3(0., 0., 1.); vC = vec3(position.x + .5, position.y, aKind);`,
      uniforms: { tCloud: U.tCloud },
      fragHead: `uniform sampler2D tCloud; varying vec3 vC;`,
      fragment: /* glsl */ `
        float kind = floor(vC.z + .5);
        vec4 c = textureLod(tCloud, (clamp(vC.xy, .01, .99) + vec2(mod(kind, 2.), 1. - floor(kind / 2.))) * .5, 2.6);
        vec2 e = c.rg * 2. - 1.; float b = texture2D(tBrush, vC.xy * .9).r - .5;
        // Soft pastel heaps: light on top, a warm grey belly that melts into the paper.
        float s = smoothstep(-.3, .5, e.y * .35 - e.x * .2 + (vC.y - .3) * 1.7 + b * .35);
        col = mix(mix(uLow * vec3(.83, .8, .79), uTop * 1.05, s), mix(uMid, uTop * 1.5, s), uNight);
        alpha = smoothstep(.15, .85, c.a) * .85 * smoothstep(.08, .3, vC.y);`,
      options: { transparent: true, depthWrite: false },
    }),
  )
  clouds.frustumCulled = false
  clouds.renderOrder = -9
  g.add(clouds)

  const flock = [
    [2.4, 8.9, -9, 0], [3.7, 8.35, -9, 1], [1.3, 8.2, -9, 2], [2.7, 7.7, -9, 3],
  ]
  const birds = new T.Mesh(
    scatter([0, 0, 0.05, 0, 0, -0.05, 0.3, 0.09, -0.02, 0.62, 0, 0.03, -0.3, 0.09, -0.02, -0.62, 0, 0.03, 0.3, 0.04, 0.03, -0.3, 0.04, 0.03], [0, 1, 2, 0, 2, 6, 6, 2, 3, 0, 4, 1, 0, 7, 4, 7, 5, 4], { aAt: [new Float32Array(flock.flat()), 4] }, flock.length),
    paint({
      head: `attribute vec4 aAt;`,
      vertex: /* glsl */ `
        float beat = sin(uTime * (5. + aAt.w * .4) + aAt.w * 2.) * smoothstep(-.2, .5, sin(uTime * .6 + aAt.w * 1.7));
        vec3 b = position * .62; b.y += abs(position.x) * beat * .34; float s = uTime * .11 + aAt.w * .13;
        p = aAt.xyz + b + vec3(sin(s) * 2.6, cos(s * 1.4) * .5 + sin(uTime * .9 + aAt.w) * .08, 0.); n = vec3(0., 1., 0.);`,
      fragment: `col = mix(ink(0x3a322f), uTop * 2., uNight); alpha = .9;`,
      options: { side: T.DoubleSide, transparent: true, depthWrite: false },
    }),
  )
  birds.frustumCulled = false
  birds.renderOrder = -8
  g.add(birds)
  return g
}
/** Small pale trees far out on the paper, each with a brushed shadow. */
function farTrees() {
  const g = new T.Group(),
    p = new Plant(44)
  const at: V[] = [
    [-10.8, -2.2, 0.95],
    [10.9, -5.6, 0.8],
    [-13.4, -10, 0.8],
  ]
  const shade: number[] = []
  for (const [x, z, k] of at) {
    p.bark([[x, PAPER - 0.1, z], [x + 0.05 * k, PAPER + 0.7 * k, z], [x, PAPER + 1.2 * k, z]], 0.08 * k, 0.05 * k, 4, 6)
    for (const [ox, oy, oz, r] of [
      [0, 1.95, 0, 0.62],
      [0.45, 1.55, 0.1, 0.45],
      [-0.45, 1.6, 0.1, 0.48],
      [0, 1.5, 0.4, 0.45],
    ])
      p.mass([x + ox * k, PAPER + oy * k, z + oz * k], [r * k, r * 0.9 * k, r * k], 15, r * k * 1.1, [x, PAPER + 1.4 * k, z])
    shade.push(x + 1.35 * k, PAPER + 0.01, z - 0.95 * k, 2.6 * k)
  }
  const trees = plant(p, 0.35, 0.3)
  trees.castShadow = trees.receiveShadow = false
  const smudge = new T.Mesh(
    scatter([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], [0, 1, 2, 0, 2, 3], { aAt: [new Float32Array(shade), 4] }, at.length),
    paint({
      head: `attribute vec4 aAt; varying vec2 vP;`,
      vertex: `vP = position.xz * 2.; vec2 b = mat2(.82, -.57, .57, .82) * (position.xz * vec2(1., .36)); p = aAt.xyz + vec3(b.x, 0., b.y) * aAt.w; n = vec3(0., 1., 0.);`,
      fragHead: `varying vec2 vP;`,
      fragment: `float b = texture2D(tBrush, w.xz * .5).r - .5; col = mix(ink(0xb79b74), ink(0x0c1430), uNight); alpha = smoothstep(1., .55, length(vP) + b * .8) * .4;`,
      options: { transparent: true, depthWrite: false },
    }),
  )
  smudge.frustumCulled = false
  smudge.renderOrder = -2
  g.add(smudge, trees)
  return g
}
/** Out-of-focus leaves at the bottom of the picture, close to the lens. */
function lens() {
  const next = rng(23),
    at: number[] = [],
    look: number[] = []
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      at.push(side * (1.03 - next() * 0.24), -1.13 + next() * 0.12, 0.17 + next() * 0.14, next() * TAU)
      look.push(next(), side, 0)
    }
  const m = new T.Mesh(
    scatter([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], [0, 1, 2, 0, 2, 3], { aAt: [new Float32Array(at), 4], aLook: [new Float32Array(look), 3] }, at.length / 4),
    new T.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...U, uAspect: { value: 1.6 }, uAway: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec3 aLook; uniform float uAspect, uTime, uAway; varying vec2 vU; varying float vK;
        void main(){ float a = aAt.w + sin(uTime * .7 + aAt.x * 5.) * .06; vec2 b = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aAt.z * 2.2;
          vU = position.xy + .5; vK = aLook.x; gl_Position = vec4(aAt.xy + b / vec2(uAspect, 1.) + vec2(aLook.y * .5, -.5) * uAway, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tLeaf; uniform vec3 uSunColour, uSkyShade; varying vec2 vU; varying float vK;
        void main(){ vec4 l = textureLod(tLeaf, vec2(.003 + vU.x * .494, .503 + vU.y * .494), 4.6);
          vec3 c = mix(vec3(.05, .12, .03), vec3(.22, .36, .06), l.r * .6 + vK * .5) * (uSkyShade + uSunColour) * .8;
          float a = smoothstep(.12, .7, l.a) * smoothstep(.5, .3, length(vU - .5)); gl_FragColor = vec4(c, a * .96); }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 50
  return m
}

/** Overshoots a little and settles, like something set down by hand. */
const settle = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(t * 8.6))

export type Pick = "door" | "lamp" | "radio" | "chair" | "smile" | "disc" | null
export function makeGarden(q: Quality, view: { value: T.Texture | null }) {
  const scene = new T.Scene(),
    shown: { o: T.Object3D; at: number; size: number; rise: boolean }[] = []
  /** Things standing in one place swell into view. Things spread all over rise from the ground. */
  const pop = (o: T.Object3D, at: number, rise = false) => {
    shown.push({ o, at, size: o.scale.x, rise })
    scene.add(o)
    return o
  }
  const targets: { o: T.Object3D; name: Exclude<Pick, null> }[] = []
  scene.add(backdrop(), ...island())
  const front = lens()
  scene.add(front)
  const pen = inked()
  const disc = new T.Group()
  const stage = table()
  disc.add(stage)
  const work = desk(pen)
  work.position.set(0.1, RISE, -0.55)
  const seat = chair(pen)
  seat.position.set(0.35, RISE, 0.85)
  seat.rotation.y = 0.5
  const bin = basket(pen)
  bin.position.set(2.05, RISE, -0.3)
  disc.add(work, seat, bin)
  disc.rotation.y = -0.32
  pop(disc, 0.1)
  pop(paving(), 0.25, true)
  pop(steps(), 0.35, true)
  pop(rocks(), 0.45, true)
  const big = tree(q)
  big.position.set(-3.55, -0.05, -3.35)
  big.scale.setScalar(0.88)
  pop(big, 0.4)
  const ropes = swing()
  ropes.position.set(-4.85, 3.2, -2.35)
  ropes.rotation.y = 0.35
  pop(ropes, 0.95)
  const hedge = bushes(q)
  pop(hedge, 0.55, true)
  pop(turf(q), 0.6, true)
  pop(flowers(q), 0.85, true)
  scene.add(farTrees())
  props().forEach(({ mesh, name }, i) => {
    pop(mesh, 0.62 + i * 0.07, !i)
    if (name) targets.push({ o: mesh, name: name as Exclude<Pick, null> })
  })
  const door = makeDoor("ASHFAQ'S WORLD")
  door.group.position.set(ARCH.x, 0.02, ARCH.z)
  door.group.rotation.y = ARCH.turn
  // The other world, seen through the arch.
  const hole = new T.Mesh(
    doorway(),
    new T.ShaderMaterial({
      uniforms: { tView: view, uSize: { value: new T.Vector2(1, 1) }, uOpen: { value: 0 } },
      vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D tView; uniform vec2 uSize; uniform float uOpen; void main(){ gl_FragColor = vec4(mix(vec3(.02, .05, .06), texture2D(tView, gl_FragCoord.xy / uSize).rgb, uOpen), 1.); }`,
      side: T.DoubleSide,
    }),
  )
  hole.position.z = -0.1
  door.group.add(hole)
  pop(door.group, 0.75)
  targets.push({ o: door.group, name: "door" }, { o: seat, name: "chair" }, { o: stage, name: "disc" }, { o: work, name: "disc" }, { o: bin, name: "disc" })

  // Thin things need more to aim at than their own outline.
  const reachable = (size: V, at: V) => {
    const o = new T.Mesh(new T.BoxGeometry(...size))
    o.position.set(...at)
    o.visible = false
    o.updateMatrixWorld()
    scene.add(o)
    targets.push({ o, name: "lamp" })
  }
  reachable([0.95, 1.2, 0.9], LAMP)
  reachable([0.4, 4.4, 0.4], [LAMP[0] + 0.9, 2.2, LAMP[2]])

  const sun = new T.DirectionalLight(0xffffff, 1)
  sun.castShadow = q.shadow > 0
  if (q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow)
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.03
    Object.assign(sun.shadow.camera, { left: -10.5, right: 10.5, top: 9.5, bottom: -9.5, near: 1, far: 44 })
  }
  sun.target.position.set(0, 1.5, 0)
  scene.add(sun, sun.target)

  let spin = 0,
    turning = true,
    born = -1,
    grin = 0
  const caster = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), 0),
    spot = new T.Vector3()
  return {
    scene,
    door,
    hole,
    disc,
    seat,
    get still() {
      return !turning
    },
    size(w: number, h: number) {
      hole.material.uniforms.uSize.value.set(w, h)
      front.material.uniforms.uAspect.value = w / h
    },
    /** away: 0 looking at the garden, 1 gone through the door. */
    update(dt: number, now: number, away: number, instant = false) {
      if (born < 0) born = now
      const age = instant ? 99 : now - born
      for (const { o, at, size, rise } of shown) {
        const k = Math.max(0.0001, size * settle((age - at) / 1.15))
        o.visible = age > at
        o.scale.set(rise ? 1 : k, k, rise ? 1 : k)
      }
      spin = damp(spin, turning ? 0.055 : 0, 3, dt)
      disc.rotation.y += spin * dt
      ropes.rotation.x = Math.sin(now * 1.15) * 0.09
      grin = Math.max(0, grin - dt * 1.4)
      const smile = targets.find((t) => t.name === "smile")!.o
      smile.rotation.z = Math.sin(grin * 16) * grin * 0.16
      front.material.uniforms.uAway.value = smooth(0, 0.45, away) + (1 - clamp(age / 1.4)) * 0.6
      sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 22)
      return age < 2.6
    },
    turn(by: number) {
      disc.rotation.y += by
      spin = by * 20
    },
    toggleTurn: () => (turning = !turning),
    laugh: () => (grin = 1),
    pick(at: T.Vector2, camera: T.Camera): Pick {
      caster.setFromCamera(at, camera)
      let best: Pick = null,
        near = Infinity
      for (const { o, name } of targets) {
        const hit = caster.intersectObject(o, true)[0]
        if (hit && hit.distance < near) {
          near = hit.distance
          best = name
        }
      }
      return best
    },
    /** Slide the chair over the ground to wherever the pointer is. */
    drag(at: T.Vector2, camera: T.Camera) {
      caster.setFromCamera(at, camera)
      plane.constant = -RISE
      if (!caster.ray.intersectPlane(plane, spot)) return
      const r = Math.hypot(spot.x, spot.z)
      if (r > 5.6) spot.multiplyScalar(5.6 / r)
      if (seat.parent !== scene) scene.attach(seat)
      seat.position.x = damp(seat.position.x, spot.x, 30, 1 / 60)
      seat.position.z = damp(seat.position.z, spot.z, 30, 1 / 60)
      seat.position.y = damp(seat.position.y, RISE + 0.22, 20, 1 / 60)
    },
    drop() {
      const { x, z } = seat.position,
        on = Math.hypot(x, z) < DISC - 0.2
      seat.position.y = on ? RISE : high(x, z) + 0.05
      if (on) disc.attach(seat)
    },
    dispose() {
      release(scene)
      sun.dispose()
    },
  }
}
export type Garden = ReturnType<typeof makeGarden>
