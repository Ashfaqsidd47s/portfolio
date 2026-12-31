import type { WebGLRenderer } from "three"

/** grass: tufts near, tufts far, flowers. life: how many small moving things. */
export type Quality = {
  name: "low" | "mid" | "high"
  grass: [number, number, number]
  shadow: number
  samples: number
  dpr: number
  outline: boolean
  bloom: boolean
  life: number
  fine: boolean
}
export const LEVELS: Record<Quality["name"], Quality> = {
  low: { name: "low", grass: [2400, 2600, 200], shadow: 0, samples: 0, dpr: 1, outline: false, bloom: false, life: 0.4, fine: false },
  mid: { name: "mid", grass: [7200, 7600, 800], shadow: 1024, samples: 2, dpr: 1.25, outline: true, bloom: true, life: 0.8, fine: true },
  high: { name: "high", grass: [14500, 14000, 1500], shadow: 2048, samples: 4, dpr: 1.75, outline: true, bloom: true, life: 1, fine: true },
}

export function pickQuality(renderer: WebGLRenderer): Quality {
  const asked = new URLSearchParams(location.search).get("quality")
  if (asked === "low" || asked === "mid" || asked === "high") return LEVELS[asked]
  const gl = renderer.getContext()
  const info = gl.getExtension("WEBGL_debug_renderer_info")
  const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  const nav = navigator as Navigator & { deviceMemory?: number }
  const touch = matchMedia("(hover: none), (pointer: coarse)").matches,
    cores = nav.hardwareConcurrency ?? 4,
    memory = nav.deviceMemory ?? (touch ? 4 : 8)
  if (/swiftshader|llvmpipe|software|basic render/i.test(card) || memory <= 2 || cores <= 2) return LEVELS.low
  if (touch) return cores >= 6 && /apple|adreno \(tm\) [678]|mali-g[67]\d|immortalis|xclipse/i.test(card) ? LEVELS.mid : LEVELS.low
  if (/rtx|radeon rx|radeon pro|geforce gtx 1[06-9]|quadro|apple m\d|arc\(tm\) [ab]\d/i.test(card)) return LEVELS.high
  return /hd graphics [2-5]\d{2,3}\b|mali|adreno|powervr/i.test(card) || memory < 4 ? LEVELS.low : LEVELS.mid
}

/** Watches frame times and gives up sharpness, then grass, before smoothness. */
export class Governor {
  scale = 1
  blades = 1
  private ms = 16
  private slow = 0
  private quick = 0
  private rest = 1.5
  private raises = 0
  private changed: () => void
  constructor(changed: () => void) {
    this.changed = changed
  }
  /** Frames after a pause or a heavy load say nothing about the machine. */
  settle(seconds = 1.5) {
    this.rest = Math.max(this.rest, seconds)
    this.slow = this.quick = 0
  }
  frame(dt: number) {
    if (dt > 0.3) return this.settle()
    this.ms += (dt * 1000 - this.ms) * 0.06
    if (this.rest > 0) {
      this.rest -= dt
      return
    }
    if (this.ms > 21.5) {
      this.slow += dt
      this.quick = 0
    } else {
      this.slow = Math.max(0, this.slow - dt)
      this.quick = this.ms < 17.8 ? this.quick + dt : 0
    }
    if (this.slow > 0.9) {
      if (this.scale > 0.78) this.scale -= 0.12
      else if (this.blades > 0.45) this.blades -= 0.2
      else if (this.scale > 0.56) this.scale -= 0.1
      else return this.settle(6)
    } else if (this.quick > 12 && this.scale < 1 && this.raises < 2) {
      this.raises++
      this.scale = Math.min(1, this.scale + 0.12)
    } else return
    this.settle(1.2)
    this.changed()
  }
}
