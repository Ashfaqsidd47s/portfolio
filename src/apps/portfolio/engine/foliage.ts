import * as T from "three"
import { TREE } from "./land"
import { TAU, clamp, lerp, rng } from "./math"
import { U, paint, pixels, shadowOf } from "./paint"
import { limbGeometry } from "./kit"

/** Leaves drawn once on a sheet of four. R how light, G how warm, A cover. */
/** The four quarters of the leaf sheet. */
export const Sheet = { Broad: 0, Needle: 1, Shrub: 2, Fern: 3 } as const
export type Sheet = (typeof Sheet)[keyof typeof Sheet]

export function leafSheet(cell = 512) {
  const size = cell * 2
  const [tone, mask] = [0, 1].map(() => {
    const el = document.createElement("canvas")
    el.width = el.height = size
    return el.getContext("2d", { willReadFrequently: true })!
  })
  tone.fillStyle = "rgb(90,70,0)"
  tone.fillRect(0, 0, size, size)
  mask.fillStyle = "#000"
  mask.fillRect(0, 0, size, size)
  const next = rng(301)
  function leaf(sheet: Sheet, x: number, y: number, angle: number, long: number, wide: number, light: number, warm: number, pointed = true) {
    for (const ctx of [tone, mask]) {
      ctx.save()
      ctx.beginPath()
      ctx.rect((sheet % 2) * cell + 2, Math.floor(sheet / 2) * cell + 2, cell - 4, cell - 4)
      ctx.clip()
      ctx.translate((sheet % 2) * cell + x * cell, Math.floor(sheet / 2) * cell + (1 - y) * cell)
      ctx.rotate(-angle)
      const l = long * cell,
        w = wide * cell
      const half = (dir: number) => {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        if (pointed) {
          ctx.quadraticCurveTo(l * 0.38, w * 1.25 * dir, l, 0)
          ctx.lineTo(0, 0)
        } else ctx.ellipse(l / 2, 0, l / 2, w, 0, 0, Math.PI, dir < 0)
        ctx.fill()
      }
      // Two halves, one catching a little more light than the other.
      for (const dir of [1, -1]) {
        const k = clamp(light + dir * 0.07)
        ctx.fillStyle = ctx === mask ? "#fff" : `rgb(${Math.round(k * 255)},${Math.round(clamp(warm) * 255)},0)`
        half(dir)
      }
      ctx.restore()
    }
  }
  for (const [sheet, count] of [
    [Sheet.Broad, 330],
    [Sheet.Shrub, 380],
  ] as const)
    for (let i = 0; i < count; i++) {
      const t = i / count,
        a = next() * TAU,
        r = Math.sqrt(next()) * 0.4 * (0.8 + 0.2 * Math.sin(a * 5 + sheet))
      const x = 0.5 + Math.cos(a) * r,
        y = 0.5 + Math.sin(a) * r * 0.94
      const small = sheet === Sheet.Shrub ? 0.8 : 1
      leaf(sheet, x, y, a + (next() - 0.5) * 2.6, (0.062 + next() * 0.04) * small, (0.019 + next() * 0.009) * small, 0.14 + t * 0.46 + (y - 0.5) * 0.4 + next() * 0.16, t * 0.8 + next() * 0.2)
    }
  // A deodar spray: needles thick along a stem, thinning to the tip.
  for (let i = 0; i < 1500; i++) {
    const t = next() ** 0.8,
      reach = 0.4 * (1 - t) ** 0.7 + 0.045,
      side = next() < 0.5 ? -1 : 1,
      off = next() ** 0.75 * reach
    leaf(Sheet.Needle, 0.5 + side * off, 0.03 + t * 0.84 + off * 0.32, Math.PI / 2 - side * (0.65 + next() * 0.6), 0.055 + next() * 0.04, 0.0058, 0.2 + next() * 0.34 + (off / reach) * 0.3, off / reach)
  }
  // Fern fronds and long grass, for the feet of walls and stones.
  for (let i = 0; i < 40; i++) {
    const lean = (next() - 0.5) * 0.9,
      tall = 0.42 + next() * 0.48,
      from = 0.5 + (next() - 0.5) * 0.18,
      shade = next() * 0.16
    for (let s = 0; s < 1; s += 0.035) {
      const x = from + lean * s * s * 0.52,
        y = 0.02 + s * tall,
        a = Math.atan2(1, lean * s * 1.04)
      leaf(Sheet.Fern, x, y, a, 0.06, 0.008 * (1.25 - s), 0.2 + s * 0.5 + shade, s * 0.5)
      if (i % 2)
        for (const side of [-1, 1])
          leaf(Sheet.Fern, x, y, a + side * 1.05, 0.075 * Math.sin((0.12 + s * 0.88) * Math.PI) + 0.01, 0.0085, 0.22 + s * 0.45 + shade, 0.3 + s * 0.4)
    }
  }
  const a = tone.getImageData(0, 0, size, size).data,
    b = mask.getImageData(0, 0, size, size).data,
    out = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4,
        o = ((size - 1 - y) * size + x) * 4
      out[o] = a[i]
      out[o + 1] = a[i + 1]
      out[o + 3] = b[i]
    }
  return pixels(out, size, { mips: true })
}

type P3 = [number, number, number]
/** Builds a plant from bark tubes and leaf cards. aTone below 0 marks bark. */
export class Plant {
  position: number[] = []
  normal: number[] = []
  uv: number[] = []
  tone: number[] = []
  index: number[] = []
  next: () => number
  constructor(seed: number) {
    this.next = rng(seed)
  }
  bark(points: P3[], r: number, end: number, steps = 8, sides = 7) {
    const g = limbGeometry(points, r, end, steps, sides),
      start = this.position.length / 3
    this.position.push(...(g.attributes.position.array as Float32Array))
    this.normal.push(...(g.attributes.normal.array as Float32Array))
    for (let i = 0; i < g.attributes.position.count; i++) {
      this.uv.push(0.25, 0.25)
      this.tone.push(-1)
    }
    for (const i of Array.from(g.index!.array)) this.index.push(start + i)
    g.dispose()
  }
  /** along and across are the full edges of the card. */
  card(at: T.Vector3, along: T.Vector3, across: T.Vector3, sheet: Sheet, from: T.Vector3, light: number, hang = 0) {
    const start = this.position.length / 3,
      p = new T.Vector3(),
      n = new T.Vector3()
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      p.copy(at)
        .addScaledVector(across, u - 0.5)
        .addScaledVector(along, hang ? v : v - 0.5)
      p.y -= hang * v * v
      n.subVectors(p, from).normalize()
      this.position.push(p.x, p.y, p.z)
      this.normal.push(n.x, n.y, n.z)
      // The sheet is stored bottom up, so the second row of cells comes first.
      this.uv.push(((sheet % 2) + 0.006 + u * 0.988) / 2, (1 - Math.floor(sheet / 2) + 0.006 + v * 0.988) / 2)
      this.tone.push(light)
    }
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  /** A round mass of leaves, shaded as one shape and as part of the crown. */
  mass(c: P3, r: P3, cards: number, big: number, crown: P3, sheet: Sheet = Sheet.Broad, floor = -0.5) {
    const centre = new T.Vector3(...c),
      whole = new T.Vector3(...crown)
    const out = new T.Vector3(),
      at = new T.Vector3(),
      a = new T.Vector3(),
      b = new T.Vector3()
    for (let i = 0; i < cards; i++) {
      const y = 1 - ((i + 0.5) / cards) * (1 - floor),
        w = Math.sqrt(1 - y * y),
        t = i * 2.39996 + this.next() * 0.5
      out.set(Math.cos(t) * w, y, Math.sin(t) * w)
      const deep = 0.72 + this.next() * 0.3
      at.set(out.x * r[0], out.y * r[1], out.z * r[2]).multiplyScalar(deep).add(centre)
      // Lean each card away from flat, so the outline is ragged from any side.
      a.set(this.next() - 0.5, this.next() - 0.5, this.next() - 0.5).multiplyScalar(1.5).add(out).normalize()
      b.set(this.next() - 0.5, this.next() - 0.5, this.next() - 0.5).cross(a).normalize()
      a.cross(b)
      const s = big * (0.75 + this.next() * 0.5)
      const heart = centre.clone().lerp(whole, 0.42)
      heart.y -= r[1] * 0.35
      this.card(at, a.multiplyScalar(s), b.multiplyScalar(s), sheet, heart, clamp(0.34 + out.y * 0.3 + (deep - 0.85) * 0.7 + (this.next() - 0.3) * 0.34, 0.02, 1))
    }
  }
  done() {
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute("aTone", new T.Float32BufferAttribute(this.tone, 1))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

function deodar() {
  const p = new Plant(3),
    { next } = p
  p.bark([[0, -0.3, 0], [0.04, 2.5, 0], [0, 6, 0.03], [0, 8.4, 0]], 0.22, 0.02, 7, 6)
  const along = new T.Vector3(),
    across = new T.Vector3(),
    at = new T.Vector3(),
    from = new T.Vector3()
  for (let tier = 0; tier < 15; tier++) {
    const t = tier / 14,
      y = 1.15 + t * 7,
      reach = 2.15 * (1 - t) ** 0.8 + 0.42,
      count = Math.round(9 - t * 5)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + tier * 1.3 + (next() - 0.5) * 0.6,
        long = reach * (0.78 + next() * 0.4)
      along.set(Math.cos(a), 0.1 + t * 0.55 - next() * 0.16, Math.sin(a)).normalize().multiplyScalar(long)
      across.set(-Math.sin(a), (next() - 0.5) * 0.75, Math.cos(a)).normalize().multiplyScalar(long * 0.74 + 0.15)
      at.set(0, y + (next() - 0.5) * 0.3, 0)
      from.set(Math.cos(a) * 0.1, y - 1.5 - long * 0.7, Math.sin(a) * 0.1)
      p.card(at, along, across, Sheet.Needle, from, 0.3 + t * 0.34 + next() * 0.26, long * 0.24)
    }
  }
  return p.done()
}
function broadleaf() {
  const p = new Plant(8),
    crown: P3 = [0, 3.7, 0]
  p.bark([[0, -0.3, 0], [0.1, 0.9, 0.05], [-0.02, 2, 0]], 0.27, 0.16, 6, 7)
  const masses: [P3, number][] = [
    [[0, 5.2, 0], 1.35],
    [[1.35, 4.3, 0.5], 1.15],
    [[-1.3, 4.5, 0.35], 1.2],
    [[0.2, 4.2, -1.4], 1.15],
    [[0.1, 4.1, 1.45], 1.1],
    [[1.7, 3.3, -0.7], 0.92],
    [[-1.75, 3.35, -0.6], 0.95],
    [[-0.9, 3.2, 1.5], 0.82],
  ]
  for (const [c, r] of masses) {
    p.bark([[0, 1.7, 0], [c[0] * 0.45, lerp(1.9, c[1], 0.45), c[2] * 0.45], [c[0] * 0.9, c[1] - r * 0.25, c[2] * 0.9]], 0.1, 0.03, 4, 5)
    p.mass(c, [r, r * 0.86, r], 19, r * 1.22, crown)
  }
  return p.done()
}
function shrub() {
  const p = new Plant(5)
  for (const [c, r] of [
    [[0, 0.42, 0], 0.72],
    [[0.62, 0.3, 0.22], 0.52],
    [[-0.55, 0.28, 0.3], 0.55],
    [[0.05, 0.28, -0.6], 0.5],
  ] as [P3, number][])
    p.mass(c, [r, r * 0.82, r], 14, r * 1.25, [0, 0, 0], Sheet.Shrub, -0.25)
  return p.done()
}

/** Leaf colours. kind: 0 deodar, 1 broadleaf, 2 shrub. tint: which tree this is. */
const LEAFY = /* glsl */ `
vec3 leafy(float kind, float tone, float warm, float tint){
  vec3 a = kind < .5 ? mix(ink(0x173b2e), ink(0x5f8d49), tone) : mix(ink(0x2c5220), ink(0xa3b33b), tone);
  vec3 b = kind < .5 ? mix(ink(0x23523a), ink(0x86a04a), tone) : mix(ink(0x41702a), ink(0xccc74f), tone);
  vec3 q = mix(a, b, clamp(tint * .75 + warm * .3, 0., 1.));
  // Burans, the rhododendron that turns these hills red.
  if (kind > .5 && kind < 1.5 && tint > .84) q = mix(q, mix(ink(0x9c2333), ink(0xf0606a), tone), smoothstep(.52, .62, warm));
  return q;
}
`
const CUT = `
  vec4 leaf = texture2D(tLeaf, vU);
  if (vTone >= 0.) {
    // Small, faraway leaves would thin out to nothing without this.
    vec2 k = vU * 1024.; float lod = .5 * log2(max(dot(dFdx(k), dFdx(k)), dot(dFdy(k), dFdy(k))) + 1e-4);
    if (leaf.a * (1. + max(lod, 0.) * .3) < .45) discard;
  }`
const SWAY = /* glsl */ `
  float gust = textureLod(tBrush, root.xz * .006 - uTime * vec2(.022, .009), 0.).a - .42;
  float reach = b.y * b.y * .0032;
  b.x += reach * (gust * 3.4 + .3 * sin(uTime * 1.3 + root.x)) * uWind;
  if (aTone >= 0.) b += n * .045 * sin(uTime * 2.9 + root.x + position.x * 4. + position.y * 3.) * uWind;`

const LEAF_SHADE = /* glsl */ `
  if (vTone < 0.) {
    float b = texture2D(tBrush, vec2(atan(n.x, n.z) * .5, w.y * .16)).b - .5;
    col = lit(mix(ink(0x4d3327), ink(0x8a6447), .5 + b), n, getShadowMask(), b, .1);
  } else {
    float b = texture2D(tBrush, w.xy * .13 + w.z * .07).r - .5;
    float tone = clamp(leaf.r * .72 + vTone * .5 - .16, 0., 1.);
    vec3 pigment = leafy(kind, tone, leaf.g, tint);
    float open = mix(1., getShadowMask(), .78);
    col = lit(pigment, n, open, b * .6 + (leaf.r - .5) * .7, .25);
    // Sun coming through the leaf.
    col += pigment * uSunColour * pow(max(dot(normalize(w - cameraPosition), uSun), 0.), 3.) * leaf.r * .5 * open;
  }`

/** One plant standing by itself, for the garden. uFade pales the ones far off on the paper. */
export function leafMaterial(kind: number, tint: number, fade = 0) {
  const recipe = {
    head: `attribute float aTone; varying vec2 vU; varying float vTone;`,
    vertex: `vec3 root = place[3].xyz, b = p - root; ${SWAY.replaceAll("* 3.4", "* 1.6")} p = root + b; vU = uv; vTone = aTone;`,
    fragHead: `uniform sampler2D tLeaf; uniform float uFade; varying vec2 vU; varying float vTone; ${LEAFY}`,
    cut: CUT,
    uniforms: { uFade: { value: fade } },
  }
  const material = paint({
    ...recipe,
    fragment: `float kind = ${kind.toFixed(1)}, tint = ${tint.toFixed(3)}; ${LEAF_SHADE}
      if (vTone >= 0.) {
        // Close up, every leaf is its own dab: some catch the sun, some fall into blue-green shade.
        float dab = leaf.r * .75 + vTone * .55 + smoothstep(-.3, .9, dot(n, uSun)) * .55 - .62 + (texture2D(tBrush, w.xy * .4 + w.z * .3).r - .5) * .5;
        float open = mix(.5, 1., getShadowMask());
        vec3 deep = ink(0x1f4526), body = ink(0x4f8a2e), sunny = ink(0xb7cf45);
        vec3 leafs = mix(deep, body, smoothstep(.0, .42, dab)); leafs = mix(leafs, sunny, smoothstep(.42, .95, dab * open + leaf.g * .12));
        float wash = mix(1., .2, uNight);
        vec3 to = uLamp.xyz - w;
        col = leafs * mix(.72, 1.06, open) * mix(vec3(1.), vec3(.8, .95, 1.5), uNight) * wash + leafs * vec3(1.9, 1.05, .42) * uLamp.w / (1. + dot(to, to) * .16) * .8;
      }
      col = mix(col, uMid, uFade);`,
    options: { side: T.DoubleSide, alphaToCoverage: true },
  })
  return { material, shadow: shadowOf(recipe) }
}

const NEAR = 72,
  BAND = 9
const PLACED = /* glsl */ `
  float cs = cos(aLook.x), sn = sin(aLook.x); mat2 turn = mat2(cs, sn, -sn, cs);
  vec3 root = aAt.xyz, b = position * aAt.w; b.xz = turn * b.xz; n = normal; n.xz = turn * n.xz;`
/** Near and far pictures of a tree swap by dithering, so nothing pops. */
const DITHER = `float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));`

export class Woods {
  group = new T.Group()
  private near: { geometry: T.InstancedBufferGeometry; at: T.InstancedBufferAttribute; look: T.InstancedBufferAttribute; mesh: T.Mesh }[] = []
  private far: Woods["near"][number]
  private last = new T.Vector3(1e9, 0, 0)
  private sheets: T.WebGLRenderTarget[]
  private trees: Float32Array
  constructor(trees: Float32Array, rock: T.BufferGeometry, renderer: T.WebGLRenderer, shadows: boolean) {
    this.trees = trees
    const make = (g: T.BufferGeometry, m: T.Material, n: number, shadow?: T.Material) => {
      const geometry = new T.InstancedBufferGeometry()
      for (const [name, a] of Object.entries(g.attributes)) geometry.setAttribute(name, a)
      geometry.setIndex(g.index)
      const at = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4),
        look = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3)
      at.setUsage(T.DynamicDrawUsage)
      look.setUsage(T.DynamicDrawUsage)
      geometry.setAttribute("aAt", at)
      geometry.setAttribute("aLook", look)
      geometry.instanceCount = 0
      const mesh = new T.Mesh(geometry, m)
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      if (shadow && shadows) {
        mesh.castShadow = true
        mesh.customDepthMaterial = shadow
      }
      this.group.add(mesh)
      return { geometry, at, look, mesh }
    }
    const recipe = {
      head: `attribute vec4 aAt; attribute vec3 aLook; attribute float aTone; varying vec2 vU, vL; varying float vTone, vAway;`,
      vertex: `${PLACED} ${SWAY} p = root + b; vU = uv; vTone = aTone; vL = aLook.yz; vAway = distance(root.xz, cameraPosition.xz);`,
      fragHead: `uniform sampler2D tLeaf; varying vec2 vU, vL; varying float vTone, vAway; ${LEAFY}`,
      cut: CUT,
    }
    const leaves = paint({
      ...recipe,
      cut: `${DITHER} if (vL.x < 1.5 && grain < smoothstep(${NEAR - BAND}., ${NEAR}., vAway)) discard; ${CUT}`,
      fragment: `float kind = vL.x, tint = vL.y; ${LEAF_SHADE} col = haze(col, w);`,
      options: { side: T.DoubleSide },
    })
    const shadow = shadowOf(recipe)
    const shapes = [deodar(), broadleaf(), shrub()]
    this.near = shapes.map((g) => make(g, leaves, 300, shadow))
    const stoneRecipe = {
      head: `attribute vec4 aAt; attribute vec3 aLook;`,
      vertex: `${PLACED} b *= vec3(1., .72 + aLook.z * .5, .8 + aLook.z * .4); p = root + b + vec3(0., aAt.w * .16, 0.);`,
    }
    this.near.push(
      make(
        rock,
        paint({
          ...stoneRecipe,
          fragment: /* glsl */ `
            vec3 a = abs(n); vec4 t = texture2D(tBrush, (a.y > .6 ? w.xz : a.x > a.z ? w.zy : w.xy) * .16);
            float b = t.r - .5;
            col = mix(ink(0x747080), ink(0xbcb1a2), smoothstep(-.35, .4, b + (t.g - .5) * .5));
            col = mix(col, ink(0x7c9a43), smoothstep(.72, .95, n.y + b * .3) * .7);
            col = haze(lit(col, n, getShadowMask(), b, .06), w);`,
        }),
        420,
        shadowOf(stoneRecipe),
      ),
    )
    this.sheets = photograph(renderer, shapes.slice(0, 2))
    const card = new T.BufferGeometry()
    card.setAttribute("position", new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3))
    card.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(12), 3))
    card.setIndex([0, 1, 2, 0, 2, 3])
    this.far = make(
      card,
      paint({
        head: `attribute vec4 aAt; attribute vec3 aLook; varying vec2 vU, vL; varying vec3 vSide; varying float vAway;`,
        vertex: /* glsl */ `
          vec3 to = normalize(vec3(cameraPosition.x - aAt.x, 0., cameraPosition.z - aAt.z));
          vSide = vec3(to.z, 0., -to.x); float flip = fract(aLook.x) > .5 ? -1. : 1.;
          p = aAt.xyz + (vSide * position.x + vec3(0., position.y, 0.)) * ${FRAME.toFixed(1)} * aAt.w;
          vU = vec2((position.x * flip + .5 + step(.5, aLook.y)) * .5, position.y); vSide *= flip; n = to; vL = aLook.yz;
          vAway = distance(aAt.xz, cameraPosition.xz);`,
        uniforms: { tTone: { value: this.sheets[0].texture }, tFacing: { value: this.sheets[1].texture } },
        fragHead: `uniform sampler2D tTone, tFacing; varying vec2 vU, vL; varying vec3 vSide; varying float vAway; ${LEAFY}`,
        fragment: /* glsl */ `
          ${DITHER} if (grain > smoothstep(${NEAR - BAND}., ${NEAR}., vAway)) discard;
          vec4 a = texture2D(tTone, vU); if (a.a < .38) discard;
          vec3 q = texture2D(tFacing, vU).rgb * 2. - 1.;
          float b = texture2D(tBrush, w.xy * .07 + w.z * .03).r - .5;
          vec3 dir = normalize(vSide * q.x + vec3(0., q.y + .001, 0.) + n * abs(q.z));
          float tone = a.r / a.a;
          vec3 pigment = a.g / a.a > .5 ? ink(0x6b4c37) : leafy(vL.x, tone, a.b / a.a, vL.y);
          float open = mix(texture2D(tOne, onMask(w.xz)).b, 1., beyond(w.xz));
          col = haze(lit(pigment, dir, mix(1., open, .5), b * .6 + (tone - .5) * .6, .25), w);`,
        options: { side: T.DoubleSide },
      }),
      trees.length / TREE,
    )
  }
  update(eye: T.Vector3) {
    if (this.last.distanceToSquared(eye) < 9) return
    this.last.copy(eye)
    const filled = [0, 0, 0, 0],
      trees = this.trees
    let n = 0
    const put = (to: Woods["far"], i: number, a: number) => {
      to.at.setXYZW(i, trees[a], trees[a + 1], trees[a + 2], trees[a + 3])
      to.look.setXYZ(i, trees[a + 4], trees[a + 5], trees[a + 6])
    }
    for (let a = 0; a < trees.length; a += TREE) {
      const d = Math.hypot(trees[a] - eye.x, trees[a + 2] - eye.z),
        kind = trees[a + 5]
      const limit = kind < 2 ? NEAR + 4 : kind === 2 ? 95 : 60 + trees[a + 3] * 90
      if (d < limit && filled[kind] < this.near[kind].at.count) put(this.near[kind], filled[kind]++, a)
      if (kind < 2 && d > NEAR - BAND - 4) put(this.far, n++, a)
    }
    ;[...this.near, this.far].forEach((q, i) => {
      q.geometry.instanceCount = i < 4 ? filled[i] : n
      q.mesh.visible = q.geometry.instanceCount > 0
      q.at.needsUpdate = q.look.needsUpdate = true
    })
  }
  dispose() {
    this.sheets.forEach((s) => s.dispose())
  }
}

const FRAME = 8.8
/** Takes two portraits of each tree, one of its tones and one of its shape. */
function photograph(renderer: T.WebGLRenderer, shapes: T.BufferGeometry[]) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-FRAME / 2, FRAME * 1.5, FRAME, 0, -20, 20)
  const shot = (body: string) =>
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { tLeaf: U.tLeaf },
      vertexShader: `attribute float aTone; varying vec2 vU; varying float vTone; varying vec3 vN; void main(){ vU = uv; vTone = aTone; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D tLeaf; varying vec2 vU; varying float vTone; varying vec3 vN; void main(){ ${CUT} ${body} }`,
    })
  const looks = [
    shot(`gl_FragColor = vTone < 0. ? vec4(.4, 1., 0., 1.) : vec4(clamp(leaf.r * .72 + vTone * .5 - .16, 0., 1.), 0., leaf.g, 1.);`),
    shot(`gl_FragColor = vec4(normalize(vN) * .5 + .5, 1.);`),
  ]
  shapes.forEach((g, i) => {
    const m = new T.Mesh(g)
    m.position.x = i * FRAME
    m.frustumCulled = false
    scene.add(m)
  })
  const before = { target: renderer.getRenderTarget(), colour: renderer.getClearColor(new T.Color()), alpha: renderer.getClearAlpha() }
  const sheets = looks.map((look) => {
    const target = new T.WebGLRenderTarget(1024, 512, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      samples: 4,
    })
    scene.overrideMaterial = look
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(scene, camera)
    look.dispose()
    return target
  })
  renderer.setRenderTarget(before.target)
  renderer.setClearColor(before.colour, before.alpha)
  return sheets
}
