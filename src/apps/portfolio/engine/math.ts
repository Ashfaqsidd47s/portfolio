/** Small, dependency-free maths shared by the page, the worker and the tests. */
export const TAU = Math.PI * 2
export const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Frame-rate independent easing towards a target. */
export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)
/** The shortest way round from one heading to another. */
export const turnTo = (from: number, to: number) => {
  const d = (to - from) % TAU
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GRADIENTS = Array.from({ length: 16 }, (_, i) => [Math.cos((i * TAU) / 16), Math.sin((i * TAU) / 16)])
const PERM = (() => {
  const next = rng(4021)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  return new Uint8Array([...p, ...p])
})()

/** Gradient noise, roughly -1 to 1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    a = i & 255,
    b = j & 255
  const corner = (di: number, dj: number) => {
    const g = GRADIENTS[PERM[PERM[a + di] + ((b + dj) & 255)] & 15]
    return g[0] * (u - di) + g[1] * (v - dj)
  }
  const s = u * u * u * (u * (u * 6 - 15) + 10),
    t = v * v * v * (v * (v * 6 - 15) + 10)
  return 1.5 * lerp(lerp(corner(0, 0), corner(1, 0), s), lerp(corner(0, 1), corner(1, 1), s), t)
}
export function fbm(x: number, y: number, octaves = 4) {
  let sum = 0,
    gain = 0.5
  for (let i = 0; i < octaves; i++) {
    sum += noise(x + i * 17.3, y - i * 9.1) * gain
    x *= 2.03
    y *= 2.03
    gain *= 0.5
  }
  return sum
}
/** Sharp crests, broad hollows. 0 to about 1. */
export function ridged(x: number, y: number, octaves = 5) {
  let sum = 0,
    gain = 0.5,
    total = 0,
    carry = 1
  for (let i = 0; i < octaves; i++) {
    const crest = Math.max(0, 1 - Math.abs(noise(x + i * 31.7, y + i * 11.9)) * 1.3) ** 2 * carry
    carry = clamp(crest * 1.9)
    sum += crest * gain
    total += gain
    gain *= 0.52
    x *= 2.07
    y *= 2.07
  }
  return sum / total
}
