import { brushPixels, cloudPixels } from "./brush"
import { bakeLand, bakePeaks } from "./land"
import { sculpt } from "./sculpt"

/** Everything that takes real arithmetic happens here, off the page's thread. */
export type Made = {
  brush: { brush: Uint8Array; cloud: Uint8Array }
  land: ReturnType<typeof bakeLand> & { peaks: ReturnType<typeof bakePeaks> }
  hero: ReturnType<typeof sculpt>
}
const send = (kind: keyof Made, data: unknown) => {
  const buffers = new Set<ArrayBuffer>()
  const gather = (v: unknown) => {
    if (ArrayBuffer.isView(v)) buffers.add(v.buffer as ArrayBuffer)
    else if (v && typeof v === "object") Object.values(v).forEach(gather)
  }
  gather(data)
  ;(self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage({ kind, data }, [...buffers])
}
self.onmessage = (e: MessageEvent<{ want: keyof Made; fine: boolean }>) => {
  const { want, fine } = e.data
  if (want === "brush") send("brush", { brush: brushPixels(), cloud: cloudPixels() })
  if (want === "hero") send("hero", sculpt(fine ? 1 : 1.35))
  if (want === "land") {
    const land = bakeLand()
    send("land", { ...land, peaks: fine ? bakePeaks(land.heights) : bakePeaks(land.heights, 260, 36) })
  }
}
