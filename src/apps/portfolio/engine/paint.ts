import * as T from "three"
import { GRID, HALF, MASK, SIZE, SUN } from "./land"

/**
 * The house style. Light never fades smoothly here: a brush texture pushes the
 * edge between sun and shade about, shadows are coloured rather than dark, and
 * distance is painted as air. Every material in the scene is built from this.
 */
const v3 = (x = 0, y = 0, z = 0) => ({ value: new T.Vector3(x, y, z) })
const hold = () => ({ value: null as T.Texture | null })

export const U = {
  uTime: { value: 0 },
  uSun: v3(...SUN),
  uSunColour: v3(),
  uSkyShade: v3(),
  uLowShade: v3(),
  uTop: v3(),
  uMid: v3(),
  uLow: v3(),
  uAir: v3(),
  uGlow: v3(),
  uEvening: { value: 0 },
  uNight: { value: 0 },
  uHaze: { value: 0.0007 },
  uWind: { value: 1 },
  uHero: v3(),
  uOutfit: v3(1, 1, 1),
  /** The one warm lamp that matters after dark: where it hangs, and how strong. */
  uLamp: { value: new T.Vector4(0, 0, 0, 0) },
  tBrush: hold(),
  tLeaf: hold(),
  tCloud: hold(),
  tHeight: hold(),
  tOne: hold(),
  tTwo: hold(),
}

export type Hour = "day" | "evening" | "night" | "studio" | "studioNight"
const c = (hex: string, k = 1) => {
  const q = new T.Color(hex)
  return new T.Vector3(q.r * k, q.g * k, q.b * k)
}
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const COLOURS = ["uSunColour", "uSkyShade", "uLowShade", "uTop", "uMid", "uLow", "uAir", "uGlow"] as const
type Look = { sun: T.Vector3; evening: number; night: number; haze: number } & Record<(typeof COLOURS)[number], T.Vector3>
export const LOOKS: Record<Hour, Look> = {
  day: {
    sun: v(...SUN),
    evening: 0,
    night: 0,
    haze: 0.00062,
    uSunColour: v(1.1, 0.98, 0.76),
    uSkyShade: v(0.34, 0.45, 0.65),
    uLowShade: v(0.23, 0.29, 0.32),
    uTop: c("#1150a4"),
    uMid: c("#2f87d2"),
    uLow: c("#a9d6ec"),
    uAir: c("#98c6e4"),
    uGlow: c("#fff1cc"),
  },
  evening: {
    sun: v(0.86, 0.27, 0.42).normalize(),
    evening: 1,
    night: 0,
    haze: 0.00062,
    uSunColour: v(1.42, 0.76, 0.41),
    uSkyShade: v(0.38, 0.38, 0.6),
    uLowShade: v(0.24, 0.2, 0.32),
    uTop: c("#2f4f94"),
    uMid: c("#8f86ab"),
    uLow: c("#ffc48a"),
    uAir: c("#c8a09c"),
    uGlow: c("#ffb868", 1.2),
  },
  night: {
    sun: v(0.52, 0.6, 0.36).normalize(),
    evening: 1,
    night: 1,
    haze: 0.0008,
    uSunColour: v(0.21, 0.28, 0.43),
    uSkyShade: v(0.09, 0.125, 0.24),
    uLowShade: v(0.045, 0.06, 0.12),
    uTop: c("#060d26"),
    uMid: c("#13234e"),
    uLow: c("#2d4476"),
    uAir: c("#1c2e58"),
    uGlow: c("#8eaadd", 0.5),
  },
  // The garden sits on warm paper, so its shadows lean green and brown.
  studio: {
    sun: v(-0.52, 0.74, 0.44).normalize(),
    evening: 0,
    night: 0,
    haze: 0,
    uSunColour: v(1.02, 0.93, 0.73),
    uSkyShade: v(0.4, 0.42, 0.44),
    uLowShade: v(0.24, 0.24, 0.2),
    uTop: c("#fff8ea"),
    uMid: c("#f8ead6"),
    uLow: c("#efdac0"),
    uAir: c("#f1e4d0"),
    uGlow: c("#fff1cc"),
  },
  studioNight: {
    sun: v(-0.52, 0.74, 0.44).normalize(),
    evening: 1,
    night: 1,
    haze: 0,
    uSunColour: v(0.17, 0.22, 0.36),
    uSkyShade: v(0.13, 0.16, 0.29),
    uLowShade: v(0.07, 0.085, 0.16),
    uTop: c("#1a2546"),
    uMid: c("#141d3a"),
    uLow: c("#0f162e"),
    uAir: c("#141d3a"),
    uGlow: c("#8eaadd", 0.5),
  },
}
/** Set the light, either one look or somewhere on the way between two. */
export function setLook(from: Hour, to: Hour = from, k = 1) {
  const a = LOOKS[from],
    b = LOOKS[to]
  for (const key of COLOURS) U[key].value.lerpVectors(a[key], b[key], k)
  U.uSun.value.lerpVectors(a.sun, b.sun, k).normalize()
  U.uEvening.value = a.evening + (b.evening - a.evening) * k
  U.uNight.value = a.night + (b.night - a.night) * k
  U.uHaze.value = a.haze + (b.haze - a.haze) * k
}

const f = (n: number) => n.toFixed(5)
export const COMMON = /* glsl */ `
uniform float uTime, uEvening, uNight, uHaze, uWind;
uniform vec3 uSun, uSunColour, uSkyShade, uLowShade, uTop, uMid, uLow, uAir, uGlow, uHero, uOutfit; uniform vec4 uLamp;
uniform sampler2D tBrush, tOne, tTwo;
vec3 ink(int h){ vec3 q = vec3(float((h >> 16) & 255), float((h >> 8) & 255), float(h & 255)) / 255.; return q * q * (q * .305 + .682) + q * .0125; }
vec2 onMask(vec2 w){ return (w + ${f(HALF)}) / ${f(SIZE)}; }
float beyond(vec2 w){ vec2 d = abs(w); return smoothstep(${f(HALF - 8)}, ${f(HALF - 1)}, max(d.x, d.y)); }
`
/** Reading the ground from a vertex shader. */
export const GROUND = /* glsl */ `
uniform highp sampler2D tHeight;
float cellAt(ivec2 i){ return texelFetch(tHeight, clamp(i, ivec2(0), ivec2(${GRID - 1})), 0).r; }
float groundAt(vec2 w){
  vec2 g = clamp((w + ${f(HALF)}) * .5, 0., ${f(GRID - 1.01)}); ivec2 i = ivec2(g); vec2 k = fract(g);
  return mix(mix(cellAt(i), cellAt(i + ivec2(1,0)), k.x), mix(cellAt(i + ivec2(0,1)), cellAt(i + ivec2(1,1)), k.x), k.y);
}
`
/** The colour of grass anywhere, so blades and the ground under them agree. */
export const MEADOW = /* glsl */ `
vec3 meadow(vec2 w, float y, float dab){
  float a = texture2D(tBrush, w * .0023).a, b = texture2D(tBrush, w * .0095 + .3).a;
  vec3 g = mix(ink(0x5a9434), ink(0x86b144), smoothstep(.36, .62, b + dab * .3));
  g = mix(g, ink(0xb9b95c), smoothstep(.52, .74, a * .6 + b * .4 + dab * .16) * .8);
  g = mix(g, ink(0x3b753a), smoothstep(.47, .3, a + dab * .16) * .78);
  return mix(g, ink(0x7d9b52), smoothstep(60., 140., y) * .6);
}
`
export const LIGHT = /* glsl */ `
/** open: how much sun arrives. brush: -.5 to .5. soft: how wide the edge of a shadow is. */
vec3 lit(vec3 paint, vec3 n, float open, float brush, float soft){
  float s = smoothstep(0., .3 + soft, dot(n, uSun) + brush * (.36 + soft * .3)) * open;
  vec3 low = mix(uLowShade, uSkyShade, n.y * .5 + .5);
  vec3 to = uLamp.xyz - vW; float far = dot(to, to);
  float warm = uLamp.w / (1. + far * .16) * smoothstep(-.35, .8, dot(n, to) / sqrt(far + .01) + brush * .4);
  return paint * (low * (1. + brush * .18) + uSunColour * s * (.92 + brush * .24) + vec3(1.9, 1.05, .42) * warm);
}
vec3 skyAt(vec3 d){
  float y = max(d.y, 0.);
  vec3 s = mix(uLow, uMid, smoothstep(0., .25, y));
  s = mix(s, uTop, smoothstep(.12, .74, y));
  float g = max(dot(d, uSun), 0.);
  return s + uGlow * (pow(g, 9.) * (.1 + uEvening * .32 * (1. - uNight * .7)) + pow(g, 170.) * .5);
}
/** Air between here and there. It lies in the valley and thins out higher up. */
vec3 haze(vec3 col, vec3 w){
  vec3 d = w - cameraPosition; float r = length(d);
  float k = 1. - exp(-pow(r * uHaze * (1. + uEvening * .6), 1.25) * exp(-max(w.y - 40., 0.) * .0012));
  vec3 air = uAir + uGlow * pow(max(dot(d / max(r, .01), uSun), 0.), 5.) * (.05 + uEvening * .4);
  return mix(col, air, min(k, .92));
}
`

type Recipe = {
  head?: string
  vertex?: string
  fragHead?: string
  /** Runs first. The place to discard, shared with the shadow pass. */
  cut?: string
  fragment: string
  uniforms?: Record<string, T.IUniform>
  options?: T.ShaderMaterialParameters
}
/** One painted material. p and n are the world position and normal; set col. */
export function paint({ head = "", vertex = "", fragHead = "", cut = "", fragment, uniforms = {}, options = {} }: Recipe) {
  return new T.ShaderMaterial({
    lights: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.lights), ...U, ...uniforms },
    vertexShader: /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vW, vN;
${COMMON}${head}
void main(){
  vec3 objectNormal = normal;
  vec3 transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  mat4 place = modelMatrix;
  #ifdef USE_INSTANCING
    place = modelMatrix * instanceMatrix;
  #endif
  vec3 p = (place * vec4(transformed, 1.)).xyz;
  vec3 n = normalize(mat3(place) * objectNormal);
  ${vertex}
  vW = p; vN = n;
  vec4 worldPosition = vec4(p, 1.);
  vec4 mvPosition = viewMatrix * worldPosition;
  vec3 transformedNormal = mat3(viewMatrix) * n;
  #include <shadowmap_vertex>
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: /* glsl */ `
#include <common>
uniform bool receiveShadow;
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vW, vN;
${COMMON}${MEADOW}${LIGHT}${fragHead}
void main(){
  vec3 w = vW, n = normalize(vN), col = vec3(1.);
  float alpha = 1.;
  ${cut}
  ${fragment}
  gl_FragColor = vec4(clamp(col, 0., 6.), clamp(alpha, 0., 1.));
}`,
    ...options,
  })
}
/** The matching material for the shadow pass, for shapes a shader moves or cuts. */
export function shadowOf({ head = "", vertex = "", fragHead = "", cut = "", uniforms = {} }: Omit<Recipe, "fragment">) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...U, ...uniforms },
    vertexShader: /* glsl */ `
varying vec3 vW, vN;
${COMMON}${head}
void main(){
  mat4 place = modelMatrix;
  #ifdef USE_INSTANCING
    place = modelMatrix * instanceMatrix;
  #endif
  vec3 p = (place * vec4(position, 1.)).xyz; vec3 n = normal;
  ${vertex}
  vW = p; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vW, vN;
${COMMON}${fragHead}
void main(){ ${cut} gl_FragColor = vec4(1.); }`,
  })
}

/** Dark contour drawn by the inside of a slightly swollen copy. */
export function contour(colour = 0x2a1f2b, width = 1.5, reach = 26) {
  return new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { ...U, uInk: { value: new T.Color(colour) }, uWidth: { value: width } },
    vertexShader: /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
${COMMON}
uniform float uWidth; varying float vFar;
void main(){
  vec3 objectNormal = normal; vec3 transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec3 p = (modelMatrix * vec4(transformed, 1.)).xyz, n = normalize(mat3(modelMatrix) * objectNormal);
  float far = length(p - cameraPosition); vFar = far;
  // A hand never presses evenly.
  float press = .65 + .7 * textureLod(tBrush, position.xy * 1.7 + position.z, 0.).a;
  p += n * uWidth * .00115 * far * press * smoothstep(${reach.toFixed(1)}, ${(reach * 0.35).toFixed(1)}, far);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */ `${COMMON}
uniform vec3 uInk; varying float vFar;
void main(){ if (vFar > ${reach.toFixed(1)}) discard; gl_FragColor = vec4(uInk * (.35 + uSkyShade), 1.); }`,
  })
}

export function pixels(data: Uint8Array | Float32Array, size: number, how: { repeat?: boolean; mips?: boolean } = {}) {
  const real = data instanceof Float32Array
  const t = new T.DataTexture(
    data as Float32Array<ArrayBuffer>,
    size,
    size,
    real ? T.RedFormat : T.RGBAFormat,
    real ? T.FloatType : T.UnsignedByteType,
  )
  t.magFilter = real ? T.NearestFilter : T.LinearFilter
  t.minFilter = real ? T.NearestFilter : how.mips ? T.LinearMipmapLinearFilter : T.LinearFilter
  t.generateMipmaps = !!how.mips
  t.wrapS = t.wrapT = how.repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping
  t.anisotropy = how.mips ? 4 : 1
  t.needsUpdate = true
  return t
}
export { MASK }

/** Frees everything a branch of the scene holds on the graphics card. */
export function release(root: T.Object3D) {
  const shared = new Set<T.Texture | null>([U.tBrush.value, U.tLeaf.value, U.tCloud.value, U.tHeight.value, U.tOne.value, U.tTwo.value])
  root.traverse((o) => {
    const m = o as T.Mesh
    m.geometry?.dispose()
    for (const mat of [m.material ?? [], m.customDepthMaterial ?? []].flat() as T.ShaderMaterial[]) {
      for (const u of Object.values(mat.uniforms ?? {}))
        if ((u?.value as T.Texture)?.isTexture && !shared.has(u.value as T.Texture)) (u.value as T.Texture).dispose()
      mat.dispose()
    }
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
  })
}
