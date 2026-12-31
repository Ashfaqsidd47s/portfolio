import { useEffect, useRef, useState } from "react"
import { profile } from "@/data/profile"
import type { garden } from "./garden"
import radio from "./radio.mp3"

export function Entrance({ phase, enter, active }: { phase: string; enter: () => void; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const model = useRef<ReturnType<typeof garden> | null>(null)
  const timer = useRef(0)
  const pressedAt = useRef(0)
  const drag = useRef<{ x: number; y: number; start: number; chair: boolean; id: number } | null>(null)
  const music = useRef<HTMLAudioElement>(null)
  const [night, setNight] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [status, setStatus] = useState("loading")
  const [holding, hold] = useState(false)
  const [hint, setHint] = useState(false)
  useEffect(() => {
    let disposed = false
    import("./garden")
      .then(({ garden }) => {
        if (disposed) return
        const el = canvas.current!
        model.current = garden(el, Array.from(el.parentElement!.querySelectorAll(".gh-hot")))
        setStatus("ready")
      })
      .catch((error) => {
        console.warn("Could not start the garden", error)
        if (!disposed) setStatus("fallback")
      })
    return () => {
      disposed = true
      model.current?.dispose()
      model.current = null
      clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    if (phase !== "opening") return
    const start = performance.now()
    let frame = 0
    function update(now: number) {
      const t = Math.min(1, (now - start) / 1240)
      model.current?.open(t * t * (3 - 2 * t))
      if (t < 1) frame = requestAnimationFrame(update)
    }
    frame = requestAnimationFrame(update)
    return () => cancelAnimationFrame(frame)
  }, [phase])
  useEffect(() => {
    if (!active || phase !== "cabin") {
      music.current?.pause()
      clearTimeout(timer.current)
    }
  }, [active, phase])
  function cancel() {
    clearTimeout(timer.current)
    hold(false)
  }
  return (
    <div
      className="gh-intro"
      data-night={night}
      data-state={status}
      inert={phase !== "cabin"}
      onWheel={(e) => {
        if (e.deltaY > 6 && active && phase === "cabin") enter()
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement
        const chair = !!target.closest(".gh-chair")
        if (target.closest("button") && !chair) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: e.clientY, chair }
      }}
      onPointerMove={(e) => {
        const p = drag.current
        if (!p || e.pointerId !== p.id) return
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y
        if (p.chair) model.current?.move(dx, dy)
        else if (Math.abs(dx) > Math.abs(dy)) model.current?.turn(dx)
        p.x = e.clientX
        p.y = e.clientY
      }}
      onPointerUp={(e) => {
        const p = drag.current
        if (p && p.id === e.pointerId && !p.chair && p.start - e.clientY > 65) enter()
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null
      }}
    >
      <canvas ref={canvas} aria-label="Garden studio in Dehradun" />
      <button
        className="gh-hot gh-door"
        aria-label="Hold to open Hello World"
        data-holding={holding}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          cancel()
          hold(true)
          pressedAt.current = e.timeStamp
          timer.current = window.setTimeout(enter, 850)
        }}
        onPointerUp={(e) => {
          if (e.timeStamp - pressedAt.current >= 850) enter()
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onClick={(e) => {
          if (!e.detail) enter()
          else setHint(true)
        }}
      >
        <span>Enter My World</span>
        <i />
      </button>
      <button
        className="gh-hot gh-chair"
        aria-label="Drag the chair"
        onKeyDown={(e) => {
          if (!e.key.startsWith("Arrow")) return
          e.preventDefault()
          model.current?.move(
            e.key === "ArrowLeft" ? -12 : e.key === "ArrowRight" ? 12 : 0,
            e.key === "ArrowUp" ? -8 : e.key === "ArrowDown" ? 8 : 0,
          )
        }}
      >
        <span>Drag me around</span>
      </button>
      <button
        className="gh-hot gh-light"
        onClick={() => {
          model.current?.night(!night)
          setNight(!night)
        }}
      >
        <span>{night ? "Make it day" : "Make it night"}</span>
      </button>
      <button
        className="gh-hot gh-radio"
        onClick={() => {
          const a = music.current!
          if (playing) a.pause()
          else void a.play().catch(() => setPlaying(false))
        }}
      >
        <span>{playing ? "Turn off the radio" : "Turn on the radio"}</span>
      </button>
      <audio
        ref={music}
        src={radio}
        loop
        preload="none"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <header>
        <div>
          <b>{profile.name}</b>
          <p>{profile.role}</p>
        </div>
        <b>{profile.location}</b>
      </header>
      {status !== "ready" && (
        <button className="gh-btn gh-loading" onClick={enter}>
          {status === "fallback" ? "Open portfolio map" : "Preparing the garden…"}
        </button>
      )}
      <footer>
        <b>
          {phase === "starting"
            ? "Opening the valley…"
            : holding
              ? "Keep holding…"
              : hint
                ? "Hold the door a little longer"
                : window.matchMedia("(pointer: coarse)").matches
                  ? "Hold the door or swipe up to enter"
                  : "Scroll in or hold the door to enter"}
        </b>
        <p>Drag sideways to turn. Move the chair anywhere.</p>
      </footer>
    </div>
  )
}
