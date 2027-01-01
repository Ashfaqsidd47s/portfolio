import * as T from "three"
import { rng } from "./math"
import { paint } from "./paint"

/** What a surface is made of, which decides how the brush treats it. */
export const PLASTER = 0,
  WOOD = 1,
  ROCK = 2,
  METAL = 3,
  CLOTH = 4,
  GLOW = 5
type V = [number, number, number]

/** Collects boxes, tubes and turned shapes into one mesh with hand-worn edges. */
export class Kit {
  position: number[] = []
  normal: number[] = []
  colour: number[] = []
  face: number[] = []
  index: number[] = []
  next: () => number
  constructor(seed = 1) {
    this.next = rng(seed)
  }
  private frame = new T.Matrix4()
  /** Everything added inside fn is placed relative to here. */
  at(x: number, y: number, z: number, turn: number, fn: () => void) {
    const before = this.frame.clone()
    this.frame.multiply(new T.Matrix4().makeRotationY(turn).setPosition(x, y, z))
    fn()
    this.frame.copy(before)
  }
  private tint(c: string | number, much = 0.05) {
    const q = new T.Color(c),
      k = 1 + (this.next() - 0.5) * 2 * much
    return [q.r * k, q.g * k, q.b * k].map((n) => Math.max(0, Math.min(1, n)))
  }
  box(size: V, at: V, c: string | number, stuff = PLASTER, rot: V = [0, 0, 0], loose = 0.012) {
    const m = new T.Matrix4().compose(
      new T.Vector3(...at),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      new T.Vector3(1, 1, 1),
    )
    m.premultiply(this.frame)
    const [w, h, d] = size.map((n) => n / 2)
    const tint = this.tint(c),
      wobble = Math.min(...size) * loose * 3
    const corners = Array.from({ length: 8 }, (_, i) =>
      new T.Vector3(
        (i & 1 ? w : -w) + (this.next() - 0.5) * wobble,
        (i & 2 ? h : -h) + (this.next() - 0.5) * wobble,
        (i & 4 ? d : -d) + (this.next() - 0.5) * wobble,
      ).applyMatrix4(m),
    )
    const sides: [number, number, number, number, number, number][] = [
      [1, 5, 7, 3, d, h],
      [4, 0, 2, 6, d, h],
      [6, 2, 3, 7, d, w],
      [0, 4, 5, 1, d, w],
      [5, 4, 6, 7, w, h],
      [0, 1, 3, 2, w, h],
    ]
    const n = new T.Vector3(),
      e = new T.Vector3()
    for (const [a, b, cc, dd, u, v] of sides) {
      const start = this.position.length / 3
      n.subVectors(corners[b], corners[a]).cross(e.subVectors(corners[dd], corners[a])).normalize()
      // sides are listed clockwise from outside
      n.multiplyScalar(-1)
      ;[a, b, cc, dd].forEach((q, i) => {
        this.position.push(corners[q].x, corners[q].y, corners[q].z)
        this.normal.push(n.x, n.y, n.z)
        this.colour.push(...tint, stuff)
        this.face.push(i === 1 || i === 2 ? u * 2 : 0, i > 1 ? v * 2 : 0, u * 2, v * 2)
      })
      this.index.push(start, start + 2, start + 1, start, start + 3, start + 2)
    }
    return this
  }
  add(geometry: T.BufferGeometry, c: string | number | ((p: T.Vector3) => string | number), stuff = PLASTER, at: V = [0, 0, 0], rot: V = [0, 0, 0], scale: V = [1, 1, 1]) {
    const m = new T.Matrix4().compose(
      new T.Vector3(...at),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      new T.Vector3(...scale),
    )
    m.premultiply(this.frame)
    const normals = new T.Matrix3().getNormalMatrix(m),
      start = this.position.length / 3
    const p = new T.Vector3(),
      n = new T.Vector3(),
      { position, normal } = geometry.attributes
    const flat = typeof c === "function" ? null : this.tint(c)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      const tint = flat ?? this.tint((c as (p: T.Vector3) => string | number)(p), 0)
      p.applyMatrix4(m)
      n.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize()
      this.position.push(p.x, p.y, p.z)
      this.normal.push(n.x, n.y, n.z)
      this.colour.push(...tint, stuff)
      this.face.push(0, 0, 0, 0)
    }
    const idx = geometry.index
    for (let i = 0; i < (idx ? idx.count : position.count); i++) this.index.push(start + (idx ? idx.getX(i) : i))
    geometry.dispose()
    return this
  }
  /** Turned shape: radii at the top and bottom. */
  round(top: number, bottom: number, tall: number, at: V, c: string | number, stuff = PLASTER, rot: V = [0, 0, 0], sides = 16) {
    return this.add(new T.CylinderGeometry(top, bottom, tall, sides), c, stuff, at, rot)
  }
  ball(r: number, at: V, c: string | number, stuff = PLASTER, scale: V = [1, 1, 1]) {
    return this.add(new T.SphereGeometry(r, 16, 12), c, stuff, at, [0, 0, 0], scale)
  }
  /** A straight round bar between two places. */
  bar(a: V, b: V, r: number, c: string | number, stuff = METAL, end = r) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b),
      g = new T.CylinderGeometry(end, r, p.distanceTo(q), 8)
    const turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize())
    g.applyMatrix4(new T.Matrix4().compose(p.clone().lerp(q, 0.5), turn, new T.Vector3(1, 1, 1)))
    return this.add(g, c, stuff)
  }
  /** A bent tube through several places, tapering from r to end. */
  tube(points: V[], r: number, end: number, c: string | number, stuff = WOOD, steps = 12, sides = 8) {
    return this.add(limbGeometry(points, r, end, steps, sides), c, stuff)
  }
  done() {
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute("aColour", new T.Float32BufferAttribute(this.colour, 4))
    g.setAttribute("aFace", new T.Float32BufferAttribute(this.face, 4))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
  mesh(material: T.Material = solid()) {
    const m = new T.Mesh(this.done(), material)
    m.castShadow = m.receiveShadow = true
    return m
  }
}
export function limbGeometry(points: V[], r: number, end: number, steps = 12, sides = 8) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  const g = new T.TubeGeometry(curve, steps, 1, sides)
  const { position, normal } = g.attributes
  const centre = new T.Vector3()
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, centre)
    const wide = r + (end - r) * (i / steps) ** 0.8
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      position.setXYZ(
        k,
        centre.x + normal.getX(k) * wide,
        centre.y + normal.getY(k) * wide,
        centre.z + normal.getZ(k) * wide,
      )
    }
  }
  return g
}

const SOLID_HEAD = `attribute vec4 aColour, aFace; varying vec4 vC, vF; varying vec3 vO;`
let shared: T.ShaderMaterial | null = null
export function solid(extra: { uniforms?: Record<string, T.IUniform>; fresh?: boolean } = {}) {
  if (shared && !extra.fresh) return shared
  const m = paint({
    head: SOLID_HEAD,
    vertex: `vC = aColour; vF = aFace; vO = position;`,
    fragHead: `varying vec4 vC, vF; varying vec3 vO;`,
    uniforms: extra.uniforms,
    fragment: /* glsl */ `
      float kind = floor(vC.a + .5);
      vec3 pigment = vC.rgb, a = abs(n);
      vec2 q = a.y > .6 ? vO.xz : a.x > a.z ? vO.zy : vO.xy;
      bool panel = vF.z > 0.;
      // Grain follows the length of a plank.
      if (kind == 1. && panel) q = (vF.z > vF.w ? vF.yx : vF.xy) * vec2(1.9, .32) + vC.rg * 7.;
      vec4 t = texture2D(tBrush, q * (kind == 2. ? .3 : .24)), t2 = texture2D(tBrush, q * .9 + .3);
      float b = (kind == 1. ? t.b : t.r) - .5, f = t2.g - .5;
      pigment *= 1. + b * (kind == 2. ? .5 : kind == 1. ? .5 : .2) + f * .14;
      if (kind == 2.) pigment = mix(pigment, pigment * vec3(.82, .97, .74), smoothstep(.1, .4, t2.a - .4));
      if (panel) {
        // Edges wear pale where hands and weather reach them.
        vec2 e = min(vF.xy, vF.zw - vF.xy);
        float d = min(e.x, e.y) + f * .012, px = fwidth(d) * .8;
        if (vF.z < 40.) pigment = mix(pigment, pigment * 1.45 + .025, smoothstep(.02 + px, .003, d) * .6 * smoothstep(50., 12., length(w - cameraPosition)));
      }
      if (kind == 5.) col = pigment * mix(1.05, 2.4, uEvening) * (1. + b * .2);
      else {
        col = lit(pigment, n, getShadowMask(), b * .7 + f * .3, kind == 3. ? .02 : .1);
        if (kind == 3.) {
          vec3 h = normalize(normalize(cameraPosition - w) + uSun);
          col += uSunColour * smoothstep(.86, .97, dot(n, h) + b * .05) * .32;
        }
      }
      col = haze(col, w);`,
  })
  if (!extra.fresh) shared = m
  return m
}
/** Forget the shared material once the app closes. */
export const resetKit = () => {
  shared?.dispose()
  shared = null
}

/** A flat panel with a drawing on it, lit like everything else. */
export function printed(map: T.Texture, glow = 0) {
  return paint({
    head: `varying vec2 vU;`,
    vertex: `vU = uv;`,
    uniforms: { map: { value: map }, uGlowing: { value: glow } },
    fragHead: `uniform sampler2D map; uniform float uGlowing; varying vec2 vU;`,
    fragment: /* glsl */ `
      vec3 pigment = texture2D(map, vU).rgb;
      float b = texture2D(tBrush, vU * .7 + .1).r - .5;
      col = haze(mix(lit(pigment * (1. + b * .16), n, getShadowMask(), b * .5, .3), pigment * 1.15, uGlowing), w);`,
  })
}
export function drawing(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas")
  el.width = w
  el.height = h
  draw(el.getContext("2d")!)
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export const DISPLAY = `"Bowlby One", Impact, sans-serif`
export const TEXT = `"Familjen Grotesk Variable", system-ui, sans-serif`
