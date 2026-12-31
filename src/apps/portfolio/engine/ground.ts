import * as T from "three"
import { FALLS, GRID, HALF, STEP, sample, type Line, type Lines } from "./land"
import { rng } from "./math"
import { U, paint } from "./paint"

/** Rock, turf and snow, shared by the land you walk on and the peaks you don't. */
const EARTH = /* glsl */ `
vec3 rock(vec3 w, vec3 n, float dab, float fine){
  vec3 a = abs(n); vec2 q = a.y > .75 ? w.xz : a.x > a.z ? w.zy : w.xy;
  float bed = texture2D(tBrush, vec2(q.x * .011, q.y * .05 + q.x * .006)).r - .5;
  vec3 g = mix(ink(0x565361), ink(0x9d9189), smoothstep(-.32, .36, dab + bed * .6));
  g = mix(g, ink(0xb7a48f), smoothstep(.16, .42, fine + bed * .5) * .55);
  return g * (1. + fine * .2);
}
vec3 earth(vec3 w, vec3 n, float dab, float fine){
  vec3 g = meadow(w.xz, w.y, dab);
  // Forest seen from too far to count the trees.
  float wood = smoothstep(16., 60., w.y) * smoothstep(300., 190., w.y + dab * 90.) * beyond(w.xz);
  g = mix(g, mix(ink(0x24482f), ink(0x54803d), smoothstep(-.25, .3, fine)), wood * smoothstep(-.28, .1, dab) * .85);
  g = mix(g, rock(w, n, dab, fine), smoothstep(.83, .69, n.y + dab * .14 + fine * .05));
  float line = w.y + dab * 130. + fine * 60. + (n.y - .6) * 290.;
  return mix(g, vec3(.92, .95, 1.), smoothstep(228., 256., line) * smoothstep(.26, .44, n.y + dab * .26));
}
`

const CELLS = 32,
  CHUNKS = (GRID - 1) / CELLS

export class Ground {
  group = new T.Group()
  private tiles: { mesh: T.Mesh; x: number; z: number; level: number }[] = []
  private levels: T.BufferAttribute[]
  constructor(heights: Float32Array) {
    const side = CELLS + 3
    // Coarser patterns of triangles over the same corners, for further away.
    this.levels = [1, 2, 4].map((step) => {
      const rows = [0]
      for (let i = 0; i <= CELLS; i += step) rows.push(i + 1)
      rows.push(side - 1)
      const index: number[] = []
      for (let j = 0; j < rows.length - 1; j++)
        for (let i = 0; i < rows.length - 1; i++) {
          const a = rows[j] * side + rows[i],
            b = rows[j] * side + rows[i + 1],
            c = rows[j + 1] * side + rows[i],
            d = rows[j + 1] * side + rows[i + 1]
          index.push(a, c, b, b, c, d)
        }
      return new T.BufferAttribute(new Uint16Array(index), 1)
    })
    const material = paint({
      fragHead: EARTH,
      fragment: /* glsl */ `
        vec2 m = onMask(w.xz); vec4 one = texture2D(tOne, m), two = texture2D(tTwo, m);
        n.xz = one.rg * 2. - 1.; n.y = sqrt(max(.02, 1. - dot(n.xz, n.xz)));
        float r = length(w - cameraPosition);
        vec3 a = abs(n); vec2 q = a.y > .62 ? w.xz : a.x > a.z ? w.zy : w.xy;
        vec4 b = texture2D(tBrush, q * .052), b2 = texture2D(tBrush, q * .012 + .37);
        float dab = mix(b.r, b2.r, smoothstep(25., 170., r)) - .5, fine = mix(b.g, texture2D(tBrush, q * .021).g, smoothstep(40., 200., r)) - .5;
        col = earth(w, n, dab, fine);
        col = mix(col, mix(ink(0x8a6a44), ink(0xc4a475), smoothstep(-.3, .35, dab + fine * .5)), smoothstep(.36, .62, two.g + dab * .5));
        col = mix(col, mix(ink(0xd6bd8a), ink(0xeedfb6), smoothstep(-.3, .3, dab + fine * .3)), smoothstep(.4, .6, two.b + dab * .3));
        // Pebbles and wet stones where water runs.
        float wet = smoothstep(.0, .12, two.a);
        col = mix(col, mix(ink(0x5f6a63), ink(0xa49c86), smoothstep(-.2, .3, fine)), wet * .7) * mix(1., .8, wet);
        float open = one.b * getShadowMask();
        // Where no blades reach, the turf itself is drawn in short strokes.
        col *= 1. + fine * .3 * smoothstep(.7, .3, two.r);
        vec3 bent = normalize(n + vec3(dab, 0., fine) * (.18 + .4 * smoothstep(.85, .6, n.y)));
        col = haze(lit(col, bent, open, dab * .8 + fine * .5, .16) * mix(.66, 1., one.a), w);`,
    })
    for (let cz = 0; cz < CHUNKS; cz++)
      for (let cx = 0; cx < CHUNKS; cx++) {
        const position = new Float32Array(side * side * 3),
          normal = new Float32Array(side * side * 3)
        for (let j = 0; j < side; j++)
          for (let i = 0; i < side; i++) {
            const skirt = i === 0 || j === 0 || i === side - 1 || j === side - 1
            const gx = cx * CELLS + Math.min(CELLS, Math.max(0, i - 1)),
              gz = cz * CELLS + Math.min(CELLS, Math.max(0, j - 1)),
              o = (j * side + i) * 3
            position[o] = gx * STEP - HALF
            position[o + 1] = heights[gz * GRID + gx] - (skirt ? 5 : 0)
            position[o + 2] = gz * STEP - HALF
            normal[o + 1] = 1
          }
        const g = new T.BufferGeometry()
        g.setAttribute("position", new T.BufferAttribute(position, 3))
        g.setAttribute("normal", new T.BufferAttribute(normal, 3))
        g.setIndex(this.levels[2])
        g.computeBoundingSphere()
        const mesh = new T.Mesh(g, material)
        mesh.receiveShadow = true
        this.group.add(mesh)
        this.tiles.push({
          mesh,
          x: (cx + 0.5) * CELLS * STEP - HALF,
          z: (cz + 0.5) * CELLS * STEP - HALF,
          level: 2,
        })
      }
  }
  update(eye: T.Vector3) {
    for (const t of this.tiles) {
      const d = Math.hypot(t.x - eye.x, t.z - eye.z),
        level = d < 118 ? 0 : d < 235 ? 1 : 2
      if (level === t.level) continue
      t.level = level
      t.mesh.geometry.setIndex(this.levels[level])
    }
  }
}

export function peaks({ position, index }: { position: Float32Array; index: Uint32Array }) {
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.BufferAttribute(position, 3))
  g.setIndex(new T.BufferAttribute(index, 1))
  g.computeVertexNormals()
  const m = new T.Mesh(
    g,
    paint({
      fragHead: EARTH,
      fragment: /* glsl */ `
        vec3 a = abs(n); vec2 q = a.y > .6 ? w.xz : a.x > a.z ? w.zy : w.xy;
        float r = length(w - cameraPosition), k = smoothstep(260., 620., r);
        float dab = mix(texture2D(tBrush, q * .012 + .37).r, texture2D(tBrush, q * .0052).r, k) - .5;
        float fine = mix(texture2D(tBrush, q * .021).g, texture2D(tBrush, q * .0125 + .2).r, k) - .5;
        col = earth(w, n, dab * .8 + fine * .35, fine);
        vec3 bent = normalize(n + vec3(dab, fine * .4, fine) * .62);
        col = haze(lit(col, bent, 1., dab + fine * .4, .12), w);`,
    }),
  )
  m.frustumCulled = false
  return m
}

/** A strip laid along a line. uv is metres across and metres along. */
function ribbon(line: Line, across: number[], from = 0, to = line.n - 1, lift = 0, sag = 0) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    n = across.length
  for (let i = from; i <= to; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(line.n - 1, i + 1)
    const dx = line.x[b] - line.x[a],
      dz = line.z[b] - line.z[a],
      l = Math.hypot(dx, dz) || 1
    for (const s of across) {
      position.push(line.x[i] - (dz / l) * s, line.y[i] + lift - sag * s * s, line.z[i] + (dx / l) * s)
      uv.push(s, line.s[i])
    }
    if (i < to)
      for (let k = 0; k < n - 1; k++) {
        const o = (i - from) * n + k
        index.push(o, o + 1, o + n, o + 1, o + n + 1, o + n)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
export const ROAD_HALF = 3.5
export function road(lines: Lines) {
  const m = new T.Mesh(
    ribbon(lines.road, [-4.7, -3.5, -1.8, 0, 1.8, 3.5, 4.7], 0, lines.road.n - 1, 0.05, 0.0045),
    paint({
      head: `varying vec2 vR;`,
      vertex: `vR = uv; p.y += min(1.2, length(p - cameraPosition) * .0022); if (n.y < 0.) n = -n;`,
      fragHead: `varying vec2 vR;`,
      fragment: /* glsl */ `
        vec4 b = texture2D(tBrush, vec2(vR.x * .06, vR.y * .021)), b2 = texture2D(tBrush, w.xz * .11);
        float dab = b.r - .5, fine = b2.g - .5, x = abs(vR.x);
        if (x > 3.95 + dab * .9 + fine * .5) discard;
        col = mix(ink(0x666a78), ink(0x92949e), smoothstep(-.35, .4, dab + fine * .3));
        col *= 1. + .1 * exp(-pow((x - 1.7) / .5, 2.));
        col = mix(col, ink(0x9a8c69), smoothstep(3.35, 3.95, x + dab * .5) * .85);
        float px = fwidth(vR.x) + .01, worn = smoothstep(-.42, -.2, fine + dab * .3);
        col = mix(col, ink(0xeba32b), smoothstep(.08 + px, .08, abs(vR.x)) * worn * .95);
        col = mix(col, ink(0xf4f0e6), smoothstep(.085 + px, .085, abs(x - 3.05)) * step(fract(vR.y / 6.5), .5) * worn * .94);
        col = haze(lit(col, n, texture2D(tOne, onMask(w.xz)).b * getShadowMask(), dab, .1), w);`,
      options: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: T.DoubleSide },
    }),
  )
  m.receiveShadow = true
  return m
}

const WATER = /* glsl */ `
/** flow: which way it runs, metres a second. deep: 0 to 1. */
vec3 water(vec3 w, vec2 flow, float deep, float foam, float stretch){
  vec3 v = normalize(cameraPosition - w); float r = length(cameraPosition - w);
  vec2 along = length(flow) > .01 ? normalize(flow) : vec2(0., 1.);
  vec2 q = vec2(dot(w.xz, vec2(-along.y, along.x)), dot(w.xz, along) - uTime * length(flow));
  vec4 a = texture2D(tBrush, q * vec2(.1, .1 / stretch)), b = texture2D(tBrush, q * vec2(.031, .031 / stretch) + uTime * .006);
  float calm = smoothstep(260., 20., r);
  vec2 rip = (vec2(a.r, a.g) - .5) * .32 * calm + (vec2(b.g, b.r) - .5) * .26;
  vec3 n = normalize(vec3(rip.x, 1., rip.y));
  vec3 body = mix(ink(0x58c2bd), ink(0x1c86ad), smoothstep(0., .55, deep + (b.r - .5) * .22));
  body = mix(body, ink(0x155f98), smoothstep(.5, 1., deep + (b.g - .5) * .3));
  vec3 c = lit(body, vec3(0., 1., 0.), 1., b.r - .5, .3);
  float fres = .06 + .7 * pow(1. - max(dot(v, n), 0.), 3.5);
  vec3 up = reflect(-v, n); up.y = abs(up.y);
  c = mix(c, skyAt(normalize(up)), clamp(fres, 0., .8));
  // Light on the crests, laid on in separate strokes.
  c += uSunColour * smoothstep(.71, .8, a.r * .6 + b.g * .42) * .3 * calm;
  c += uGlow * pow(max(dot(reflect(-v, n), uSun), 0.), 90.) * .9;
  float edge = smoothstep(.42, .62, foam + (a.g - .5) * .55 + (b.r - .5) * .3);
  return mix(c, vec3(.93, .97, 1.) * (uSkyShade + uSunColour * .62), edge * .92);
}
`
export function lake() {
  const g = new T.CircleGeometry(1500, 48).rotateX(-Math.PI / 2)
  const m = new T.Mesh(
    g,
    paint({
      fragHead: WATER,
      fragment: /* glsl */ `
        float far = beyond(w.xz), deep = mix(texture2D(tTwo, onMask(w.xz)).a, 1., far);
        float lap = sin(uTime * .9 + w.z * .12 + deep * 26.) * .5 + .5;
        float foam = (1. - far) * (smoothstep(.27, .2, deep) * .55 + smoothstep(.36, .3, deep) * lap * .4);
        col = haze(water(w, vec2(-.25, .12), deep, foam, 2.6), w);`,
    }),
  )
  m.position.y = -0.04
  m.frustumCulled = false
  return m
}
export function stream(lines: Lines) {
  const m = new T.Mesh(
    ribbon(lines.stream, [-3.4, -1.7, 0, 1.7, 3.4], 0, lines.stream.n - 10),
    paint({
      head: `varying vec2 vR;`,
      vertex: `vR = uv; p.y += .03 * sin(uv.y * 1.3 - uTime * 3.);`,
      fragHead: `varying vec2 vR; ${WATER}`,
      fragment: /* glsl */ `
        float x = abs(vR.x), rush = texture2D(tBrush, vec2(vR.x * .12, vR.y * .035 - uTime * .075)).r;
        float foam = smoothstep(1.3, 2.7, x) * .42 + smoothstep(.52, .8, rush) * .5 + smoothstep(9., 0., vR.y) * .7;
        col = haze(water(w, vec2(1.7, .1), .22 + .2 * smoothstep(2.2, .4, x), foam, 3.4), w);`,
      options: { side: T.DoubleSide },
    }),
  )
  return m
}
export function waterfall(heights: Float32Array, lines: Lines) {
  // The sheet clings to the rock: find where the cliff reaches each height.
  const base = lines.stream.y[0] - 0.3,
    position: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    next = rng(2)
  let x = FALLS.x + 5,
    top = base
  const rows = 34
  const brow = Math.max(...Array.from({ length: 22 }, (_, i) => sample(heights, FALLS.x - i, FALLS.z)))
  for (let j = 0; j <= rows; j++) {
    const y = base + (brow - base - 1) * (j / rows)
    while (sample(heights, x, FALLS.z) < y && x > -120) x -= 0.25
    top = Math.max(top, y)
    for (let i = 0; i <= 6; i++) {
      const s = i / 6 - 0.5,
        wide = 4.4 - (j / rows) * 1.7
      position.push(x + 1.5 - Math.abs(s) * 1.4, y, FALLS.z + s * wide + (next() - 0.5) * 0.1)
      uv.push(s, y)
    }
    if (j < rows)
      for (let i = 0; i < 6; i++) {
        const o = j * 7 + i
        index.push(o, o + 7, o + 1, o + 1, o + 7, o + 8)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return new T.Mesh(
    g,
    paint({
      head: `varying vec2 vR;`,
      vertex: `vR = uv;`,
      fragHead: `varying vec2 vR;`,
      fragment: /* glsl */ `
        float a = texture2D(tBrush, vec2(vR.x * .9, vR.y * .022 + uTime * .34)).b, b = texture2D(tBrush, vec2(vR.x * 1.9 + .3, vR.y * .05 + uTime * .62)).b;
        float k = a * .6 + b * .4;
        if (abs(vR.x) + (k - .5) * .5 > .46) discard;
        vec3 body = mix(ink(0x5aa6c8), vec3(.95, .98, 1.), smoothstep(.36, .6, k));
        col = haze(body * (uSkyShade * 1.05 + uSunColour * .58), w);`,
      options: { side: T.DoubleSide },
    }),
  )
}

export function sky() {
  const m = new T.Mesh(
    new T.SphereGeometry(10, 32, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { ...U },
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD;
        uniform float uTime, uEvening, uNight; uniform vec3 uSun, uTop, uMid, uLow, uGlow; uniform sampler2D tBrush;
        void main(){
          vec3 d = normalize(vD); float y = max(d.y, 0.);
          vec3 col = mix(uLow, uMid, smoothstep(0., .25, y)); col = mix(col, uTop, smoothstep(.12, .74, y));
          float g = max(dot(d, uSun), 0.);
          col += uGlow * (pow(g, 9.) * (.1 + uEvening * .32 * (1. - uNight * .7)) + pow(g, 170.) * .5);
          // Wisps: the wash, pulled out sideways.
          vec2 q = d.xz / (y + .22);
          float a = texture2D(tBrush, q * vec2(.05, .16) + uTime * .0004).a * .6 + texture2D(tBrush, q * vec2(.13, .4) - uTime * .0006).a * .4;
          float wisp = smoothstep(.54, .82, a) * smoothstep(.05, .3, d.y) * .42;
          if (uNight > .01) {
            vec2 s = vec2(atan(d.x, d.z) * 46., d.y * 62.), id = floor(s);
            float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
            float star = smoothstep(.13 * h, 0., length(fract(s) - .5 - (vec2(fract(h * 71.), fract(h * 37.)) - .5) * .6)) * step(.72, h);
            col += star * (.55 + .45 * sin(uTime * (1. + h * 3.) + h * 40.)) * smoothstep(.02, .3, d.y) * (1. - wisp) * uNight;
            col = mix(col, vec3(1.25, 1.2, 1.05), smoothstep(.99955, .99966, dot(d, uSun)) * uNight);
          }
          col = mix(col, uLow * 1.02 + uGlow * uEvening * .2, wisp);
          col *= 1. + (texture2D(tBrush, q * .22).r - .5) * .05;
          gl_FragColor = vec4(col, 1.);
        }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 5
  return m
}
/** Big slow cumulus, standing behind the peaks and over the lake. */
export function clouds() {
  const next = rng(61),
    at: number[] = [],
    kind: number[] = []
  const heap: [number, number, number, number, number][] = [
    [0.5, 1420, 95, 820, 1],
    [0.86, 1350, 60, 700, 0],
    [-0.55, 1420, 150, 860, 0],
    [0.2, 1450, 215, 760, 2],
    [1.35, 1300, 50, 620, 2],
    [-1.1, 1400, 170, 720, 1],
    [-0.16, 1460, 260, 700, 1],
    [1.9, 1300, 90, 760, 0],
    [2.7, 1350, 160, 800, 1],
    [-2.2, 1380, 180, 780, 2],
    [-2.9, 1300, 150, 640, 0],
    [0.66, 1180, 250, 330, 3],
    [-0.33, 1100, 330, 300, 3],
    [1.12, 1160, 290, 360, 3],
  ]
  for (const [a, r, y, w, k] of heap) {
    at.push(Math.sin(a) * r, y, -Math.cos(a) * r, w)
    kind.push(k, next() * 6.3)
  }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3))
  g.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(12), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute("aAt", new T.InstancedBufferAttribute(new Float32Array(at), 4))
  g.setAttribute("aKind", new T.InstancedBufferAttribute(new Float32Array(kind), 2))
  g.instanceCount = heap.length
  const m = new T.Mesh(g, cloudMaterial())
  m.frustumCulled = false
  m.renderOrder = 6
  return m
}
function cloudMaterial() {
  return paint({
    head: `attribute vec4 aAt; attribute vec2 aKind; varying vec3 vC; varying vec2 vS;`,
    vertex: /* glsl */ `
      vec3 o = aAt.xyz; o.x += sin(uTime * .004 + aKind.y) * 60.;
      vec3 to = normalize(vec3(cameraPosition.x - o.x, 0., cameraPosition.z - o.z)), side = vec3(to.z, 0., -to.x);
      p = o + side * position.x * aAt.w + vec3(0., (position.y - .16) * aAt.w, 0.);
      n = to; vS = side.xz; vC = vec3(position.x + .5, position.y, aKind.x);`,
    fragHead: `uniform sampler2D tCloud; varying vec3 vC; varying vec2 vS;`,
    fragment: /* glsl */ `
      vec2 b = texture2D(tBrush, vC.xy * 1.9 + vC.z * .31).rg - .5;
      vec2 q = vC.xy + b * .012;
      float kind = floor(vC.z + .5);
      vec4 c = texture2D(tCloud, (clamp(q, .004, .996) + vec2(mod(kind, 2.), 1. - floor(kind / 2.))) * .5);
      if (c.a < .01) discard;
      vec2 e = c.rg * 2. - 1.;
      vec3 r = normalize(vec3(e.x * .85 + (q.x - .5) * .7, e.y * .85 + (q.y - .3) * .9, .62));
      vec3 dir = normalize(vec3(vS.x * r.x, 0., vS.y * r.x) + vec3(0., r.y, 0.) + n * r.z);
      // Painted clouds are always brightest at the top of each heap, wherever the sun is.
      float s = smoothstep(-.24, .5, dot(dir, uSun) * .55 + e.y * .42 + (q.y - .4) * .5 + b.x * .3 + (c.b - .62) * .6);
      vec3 dark = mix(uMid * .5 + uAir * .42, uAir, .35 + .4 * c.b) * (1. - .16 * smoothstep(.5, .12, q.y));
      col = mix(dark, mix(vec3(1.02, 1.01, 1.), uSunColour * vec3(.74, .92, 1.2), uEvening), s);
      col = mix(col, uAir, .1 + .24 * smoothstep(.34, .1, q.y));
      alpha = smoothstep(.06, .5, c.a + b.y * .3 * (1. - c.a));`,
    options: { transparent: true, depthWrite: false },
  })
}
