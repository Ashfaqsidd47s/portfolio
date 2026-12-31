import { useEffect, useRef } from "react"
import type { Stage } from "./engine/stage"
import { BOOTH, GATE, HALF } from "./engine/land"

/** The painted chart as a picture, made once and shared by both maps. */
const painted = new WeakMap<Uint8ClampedArray<ArrayBuffer>, HTMLCanvasElement>()
function picture(chart: Uint8ClampedArray<ArrayBuffer>) {
  const ready = painted.get(chart)
  if (ready) return ready
  const size = Math.sqrt(chart.length / 4),
    el = document.createElement("canvas")
  el.width = el.height = size
  el.getContext("2d")!.putImageData(new ImageData(chart, size, size), 0, 0)
  painted.set(chart, el)
  return el
}

/** round: follows the hiker. Otherwise the whole valley. */
export function Chart({ stage, round = false, live }: { stage: Stage | null; round?: boolean; live: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current,
      c = el?.getContext("2d")
    if (!el || !c || !stage) return
    let frame = 0,
      last = 0
    function paint(now: number) {
      if (live) frame = requestAnimationFrame(paint)
      if (live && now - last < 32) return
      last = now
      const chart = stage!.chart()
      if (!el || !c || !chart) return
      const box = el.clientWidth,
        dpr = Math.min(devicePixelRatio, 2),
        size = Math.round(box * dpr)
      if (!size) return
      if (el.width !== size) el.width = el.height = size
      const { x, z, yaw, view } = stage!.where()
      // Pixels to a metre, and which part of the world is in the middle.
      const span = round ? 118 : HALF * 1.44,
        k = size / span,
        cx = round ? x : 0,
        cz = round ? z : 30
      const at = (mx: number, mz: number): [number, number] => [(mx - cx) * k + size / 2, (mz - cz) * k + size / 2]
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.imageSmoothingQuality = "high"
      c.fillStyle = "#7a7468"
      c.fillRect(0, 0, size, size)
      const [ox, oy] = at(-HALF, -HALF)
      c.drawImage(picture(chart), ox, oy, HALF * 2 * k, HALF * 2 * k)
      const u = size / (round ? 100 : 170)
      c.lineWidth = u * 1.1
      c.strokeStyle = "#fffdf4"
      for (const [mx, mz, colour] of [
        [BOOTH.x, BOOTH.z, "#d6402f"],
        [GATE.x, GATE.z, "#2f8f8a"],
      ] as const) {
        const [px, py] = at(mx, mz)
        c.beginPath()
        c.arc(px, py, u * 3.6, 0, 7)
        c.fillStyle = colour
        c.fill()
        c.stroke()
      }
      const [px, py] = at(x, z)
      c.translate(px, py)
      c.rotate(view)
      const cone = c.createLinearGradient(0, 0, 0, -u * 24)
      cone.addColorStop(0, "rgba(255,255,255,.62)")
      cone.addColorStop(1, "rgba(255,255,255,0)")
      c.fillStyle = cone
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(-u * 13, -u * 24)
      c.lineTo(u * 13, -u * 24)
      c.fill()
      c.rotate(yaw - view)
      c.beginPath()
      c.moveTo(0, -u * 7)
      c.lineTo(u * 5, u * 5.4)
      c.lineTo(0, u * 2.8)
      c.lineTo(-u * 5, u * 5.4)
      c.closePath()
      c.fillStyle = "#f2532f"
      c.fill()
      c.stroke()
    }
    frame = requestAnimationFrame(paint)
    return () => cancelAnimationFrame(frame)
  }, [stage, round, live])
  return <canvas ref={canvas} className="gh-chart" role="img" aria-label="Map of the valley with your position" />
}
