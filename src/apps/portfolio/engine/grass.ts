import * as T from "three"
import { rng } from "./math"
import { GROUND, MEADOW, paint } from "./paint"

/**
 * Grass is a square of blades that travels with the hiker. Each blade keeps
 * its place in the world: when it falls off one edge it comes back at the other.
 */
type Ring = { mesh: T.Mesh; middle: T.Vector2; ahead: number; count: number }
const FIELD = /* glsl */ `
attribute vec4 aSeed; uniform vec2 uMiddle; uniform vec3 uField;
varying vec3 vTint; varying float vUp, vOpen;`

const place = (body: string) => /* glsl */ `
  float L = uField.x;
  vec2 g = mod(aSeed.xy * L - uMiddle, L) - L * .5 + uMiddle;
  float off = length(g - uMiddle);
  vec4 one = textureLod(tOne, onMask(g), 0.), two = textureLod(tTwo, onMask(g), 0.);
  vec4 wash = textureLod(tBrush, g * .021, 0.);
  float grow = (1. - smoothstep(.28, .62, two.r + (wash.r - .5) * .35)) * smoothstep(L * .5, L * .4, off) * smoothstep(uField.y, uField.y + 4., off + aSeed.w * 3.);
  float cs = cos(aSeed.z * 6.283), sn = sin(aSeed.z * 6.283); mat2 turn = mat2(cs, sn, -sn, cs);
  float y = groundAt(g);
  ${body}`

export class Grass {
  group = new T.Group()
  private rings: Ring[] = []
  constructor(near: number, far: number, flowers: number, shadows: boolean) {
    this.ring(near, 30, 0, 0.62, 6, shadows)
    this.ring(far, 124, 10, 1.05, 38, false)
    this.flowers(flowers)
  }
  private seeds(count: number, seed: number) {
    const next = rng(seed)
    return new T.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, next), 4)
  }
  private ring(count: number, width: number, inner: number, tall: number, ahead: number, shadows: boolean) {
    // A tuft of three blades, each a narrow ribbon bent under its own weight.
    const position: number[] = [],
      index: number[] = [],
      next = rng(17)
    for (let b = 0; b < 4; b++) {
      const a = b * 1.75 + next(),
        x = (next() - 0.5) * 0.34,
        z = (next() - 0.5) * 0.34,
        h = 0.62 + next() * 0.46,
        lean = 0.12 + next() * 0.34,
        start = position.length / 3
      const [cos, sin] = [Math.cos(a), Math.sin(a)]
      for (const [t, w] of [
        [0, 1],
        [0.36, 0.94],
        [0.7, 0.62],
        [1, 0],
      ])
        for (const s of w ? [-1, 1] : [0])
          position.push(x + cos * s * w - sin * lean * t * t, t * h, z + sin * s * w + cos * lean * t * t)
      for (const q of [0, 2]) index.push(start + q, start + q + 1, start + q + 2, start + q + 1, start + q + 3, start + q + 2)
      index.push(start + 4, start + 5, start + 6)
    }
    // Widths were left at 1 above, and are scaled about each blade in the shader.
    const g = new T.InstancedBufferGeometry()
    const spine: number[] = []
    for (let b = 0; b < 4; b++)
      for (let k = 0; k < 7; k++) {
        const j = (b * 7 + (k === 6 ? 6 : Math.floor(k / 2) * 2)) * 3,
          m = k === 6 ? j : j + 3
        spine.push((position[j] + position[m]) / 2, (position[j + 2] + position[m + 2]) / 2)
      }
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
    g.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(position.length), 3))
    g.setAttribute("aSpine", new T.Float32BufferAttribute(spine, 2))
    g.setAttribute("aSeed", this.seeds(count, width))
    g.setIndex(index)
    g.instanceCount = count
    const middle = new T.Vector2()
    const wide = inner ? 0.07 : 0.027
    const m = paint({
      head: `${GROUND}${MEADOW}${FIELD} attribute vec2 aSpine;`,
      uniforms: { uMiddle: { value: middle }, uField: { value: new T.Vector3(width, inner, tall) } },
      vertex: place(/* glsl */ `
        float dab = wash.r - .5;
        float high = uField.z * (.52 + .5 * aSeed.w + smoothstep(.4, .68, wash.a) * .5) * grow;
        vec3 b = position; b.xz = aSpine + (b.xz - aSpine) * ${wide.toFixed(3)};
        b.xz = turn * b.xz; b.y *= high;
        float gust = textureLod(tBrush, g * .0085 - uTime * vec2(.03, .012), 0.).a - .4;
        float flutter = sin(uTime * 3.1 + g.x * .9 + aSeed.z * 8.) * .05;
        vec2 bow = vec2(.95, .32) * (max(gust, -.05) * 1.9 + flutter) * uWind;
        // Blades step aside for the hiker.
        vec2 from = g - uHero.xz; float close = smoothstep(.95, .12, length(from)) * smoothstep(1.4, .2, abs(uHero.y - y));
        bow += normalize(from + .001) * close * 1.5;
        p = vec3(g.x, y - .03, g.y) + vec3(b.x, b.y * (1. - close * .5), b.z);
        p.xz += bow * position.y * position.y * high;
        if (grow < .05) p = vec3(0., -99., 0.);
        vTint = meadow(g, y, dab) * (.86 + .32 * aSeed.w);
        vUp = position.y; vOpen = one.b * mix(.8, 1., one.a);
        n = normalize(vec3(one.r * 2. - 1., 1.25, one.g * 2. - 1.));`),
      fragHead: `varying vec3 vTint; varying float vUp, vOpen;`,
      fragment: /* glsl */ `
        vec3 pigment = vTint * (.52 + .74 * vUp) + vec3(.06, .055, 0.) * vUp * vUp;
        float open = vOpen * getShadowMask();
        col = lit(pigment, n, open, (vUp - .45) * .55, .2);
        // The sun shines through the tips.
        col += pigment * uSunColour * pow(max(dot(normalize(w - cameraPosition), uSun), 0.), 3.) * vUp * open * .6;
        col = haze(col, w);`,
      options: { side: T.DoubleSide },
    })
    this.keep(new T.Mesh(g, m), middle, ahead, count, shadows)
  }
  private flowers(count: number) {
    // Five petals round a yellow eye.
    const position = [0, 0.02, 0],
      index: number[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2,
        r = i % 2 ? 0.42 : 1
      position.push(Math.cos(a) * r, i % 2 ? 0.06 : 0.2, Math.sin(a) * r)
      index.push(0, 1 + ((i + 1) % 10), 1 + i)
    }
    const g = new T.InstancedBufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3))
    g.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(position.length), 3))
    g.setAttribute("aSeed", this.seeds(count, 5))
    g.setIndex(index)
    g.instanceCount = count
    const middle = new T.Vector2()
    const m = paint({
      head: `${GROUND}${FIELD}`,
      uniforms: { uMiddle: { value: middle }, uField: { value: new T.Vector3(52, 0, 1) } },
      vertex: place(/* glsl */ `
        float bed = textureLod(tBrush, g * .013 + .4, 0.).a;
        grow *= step(.47 - aSeed.w * .07, bed);
        vec3 b = position; vUp = length(b.xz); b.xz = turn * b.xz; b *= .06 + .042 * aSeed.w;
        float gust = textureLod(tBrush, g * .0085 - uTime * vec2(.03, .012), 0.).a - .42;
        p = vec3(g.x + gust * .34, y + .3 + .34 * aSeed.w * wash.a, g.y) + b;
        if (grow < .4) p = vec3(0., -99., 0.);
        float c = fract(aSeed.w * 7. + floor(bed * 13.) * .37);
        vTint = c < .42 ? vec3(.95, .93, .86) : c < .62 ? vec3(.95, .68, .08) : c < .82 ? vec3(.32, .4, .88) : vec3(.9, .3, .4);
        vOpen = one.b; n = vec3(0., 1., 0.);`),
      fragHead: `varying vec3 vTint; varying float vUp, vOpen;`,
      fragment: `vec3 pigment = mix(vec3(.92, .56, .05), vTint, smoothstep(.2, .38, vUp)); col = haze(lit(pigment, n, vOpen * getShadowMask(), (vUp - .5) * .4, .2), w);`,
      options: { side: T.DoubleSide },
    })
    this.keep(new T.Mesh(g, m), middle, 12, count, false)
  }
  private keep(mesh: T.Mesh, middle: T.Vector2, ahead: number, count: number, shadows: boolean) {
    mesh.frustumCulled = false
    mesh.receiveShadow = shadows
    this.group.add(mesh)
    this.rings.push({ mesh, middle, ahead, count })
  }
  /** Fewer blades when the machine is struggling. */
  thin(k: number) {
    for (const r of this.rings) (r.mesh.geometry as T.InstancedBufferGeometry).instanceCount = Math.round(r.count * k)
  }
  update(x: number, z: number, look: T.Vector3) {
    const l = Math.hypot(look.x, look.z) || 1
    for (const r of this.rings) r.middle.set(x + (look.x / l) * r.ahead, z + (look.z / l) * r.ahead)
  }
}
