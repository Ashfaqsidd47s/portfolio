import { useCallback, useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  Bike,
  DoorOpen,
  Map,
  X,
  RotateCcw,
  Menu,
  ChevronsUp,
  PersonStanding,
  Footprints,
  ArrowUpFromLine,
  Shirt,
} from "lucide-react"
import type { AppProps } from "@/os/registry/apps"

import { Entrance } from "./Entrance"
import { MapDrawing } from "./guide"
import { clamp } from "./trails"
import type { createRide } from "./ride"
import "./portfolio.css"

type Panel = "map" | "menu" | "outfit" | null
const arrows = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"]
const moves: Record<string, string> = { KeyW: "ArrowUp", KeyA: "ArrowLeft", KeyS: "ArrowDown", KeyD: "ArrowRight" }

export default function Portfolio({ isFocused, isVisible, isPhone }: AppProps) {
  const stick = useRef<HTMLButtonElement>(null)
  const [mode, setMode] = useState(0)
  const [crouched, setCrouched] = useState(false)
  const [sprinting, setSprinting] = useState(false)
  const [outfit, setOutfit] = useState("#1b7459")
  const canvas = useRef<HTMLCanvasElement>(null),
    pin = useRef<SVGGElement>(null)
  const engine = useRef<ReturnType<typeof createRide> | null>(null)
  const [phase, setPhase] = useState<"cabin" | "starting" | "opening" | "ride">("cabin")
  const [fallback, setFallback] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [near, setNear] = useState<"outfit" | "garden" | null>(null)
  const [moved, setMoved] = useState(false)

  const dialog = useRef<HTMLDivElement>(null)
  const mapPin = useRef<SVGGElement>(null)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const input = useRef({
    turn: 0,
    pedal: 0,
    orbit: 0,
    pitch: 0,
    zoom: 1,
    mode: 0,
    sprint: false,
    crouch: false,
    color: "#1b7459",
    jump: false,
  })
  const keys = useRef(new Set<string>())
  const active = isVisible && isFocused
  const riding = phase === "ride"
  const interactive = active && riding && panel === null && !fallback
  const starting = phase === "starting"
  const gear = useCallback((next: number) => {
    input.current.mode = next
    setMode(next)
    input.current.crouch = false
    setCrouched(false)
    engine.current?.refresh()
  }, [])
  const restart = useCallback(() => {
    gear(0)
    input.current.sprint = false
    setSprinting(false)
    engine.current?.go()
    setMoved(false)
    setPanel(null)
  }, [gear])
  function press(key: string, on: boolean) {
    const held = keys.current
    if (on) {
      held.add(key)
      setMoved(true)
    } else held.delete(key)
    input.current.turn = Number(held.has("ArrowRight")) - Number(held.has("ArrowLeft"))
    input.current.pedal = Number(held.has("ArrowUp")) - Number(held.has("ArrowDown"))
  }
  function enter() {
    if (phase === "cabin") setPhase("starting")
  }
  const reset = useCallback(() => {
    setPanel(null)
    setMoved(false)
    gear(0)
    input.current.sprint = false
    setSprinting(false)
    setFallback(false)
    setPhase("cabin")
  }, [gear])
  const closePanel = useCallback(() => {
    if (!fallback) setPanel(null)
    else if (panel === "map") reset()
    else setPanel("map")
  }, [fallback, panel, reset])

  useEffect(
    () => () => {
      engine.current?.dispose()
      engine.current = null
    },
    [],
  )
  useEffect(() => {
    if (!starting) return
    let cancelled = false
    async function begin() {
      try {
        const { createRide } = await import("./ride")
        if (cancelled) return
        engine.current ??= createRide(
          canvas.current!,

          pin.current!,
          input.current,
          setNear,
        )
        engine.current.go()
        setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "ride" : "opening")
      } catch (error) {
        if (cancelled) return
        console.warn("Portfolio could not start the 3D ride", error)
        setFallback(true)
        setPhase("ride")
        setPanel("map")
      }
    }
    void begin()
    return () => {
      cancelled = true
    }
  }, [starting])
  useEffect(() => {
    if (phase !== "opening") return
    const id = window.setTimeout(() => setPhase("ride"), 1550)
    return () => window.clearTimeout(id)
  }, [phase])
  useEffect(() => {
    engine.current?.run(interactive)
    function release() {
      keys.current.clear()
      input.current.pedal = 0
      input.current.turn = 0
      if (stick.current) stick.current.style.transform = ""
      drag.current = null
      engine.current?.drag(false)
    }
    window.addEventListener("blur", release)
    return () => {
      window.removeEventListener("blur", release)
      release()
    }
  }, [interactive])
  useEffect(() => {
    if (!active) return
    function keydown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      if (interactive && !e.repeat) {
        if (e.code === "KeyB") gear(input.current.mode === 1 ? 0 : 1)
        if (e.code === "KeyV") gear(input.current.mode === 2 ? 0 : 2)
        if (e.code === "KeyC" && input.current.mode === 0) {
          setCrouched((input.current.crouch = !input.current.crouch))
          engine.current?.refresh()
        }
        if (e.code === "Space" && !(e.target as HTMLElement)?.closest("button,a")) {
          e.preventDefault()
          input.current.jump = true
        }
        if (e.key === "Shift") setSprinting((input.current.sprint = true))
        if (e.code === "Escape") setPanel("menu")
      }
      if ((e.target as HTMLElement)?.closest("input,textarea,[contenteditable=true]")) return
      const key = moves[e.code] || e.code
      if (phase === "cabin" && key === "Enter" && !(e.target as HTMLElement)?.closest("a,button")) {
        e.preventDefault()
        setPhase("starting")
        return
      }
      if (!riding) return
      if (key === "Escape" && panel !== null) {
        e.preventDefault()
        closePanel()
        return
      }
      if (key === "KeyM") {
        e.preventDefault()
        if (!e.repeat) setPanel(panel === "map" && !fallback ? null : "map")
      }
      if (!interactive) return
      if (arrows.includes(key)) {
        e.preventDefault()
        press(key, true)
      }
      if (near && key === "KeyE" && !e.repeat) {
        e.preventDefault()
        if (near === "garden") reset()
        else setPanel("outfit")
      }
      if (key === "KeyR" && !e.repeat) {
        restart()
      }
    }
    function keyup(e: KeyboardEvent) {
      if (e.key === "Shift") setSprinting((input.current.sprint = false))
      if (arrows.includes(moves[e.code] || e.code)) press(moves[e.code] || e.code, false)
    }
    window.addEventListener("keydown", keydown, true)
    window.addEventListener("keyup", keyup)
    return () => {
      window.removeEventListener("keydown", keydown, true)
      window.removeEventListener("keyup", keyup)
    }
  }, [active, phase, riding, interactive, near, panel, fallback, closePanel, gear, restart, reset])
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    el.scrollTop = 0
    el.querySelector("button")?.focus({ preventScroll: true })
    if (panel === "map" && pin.current)
      mapPin.current?.setAttribute("transform", pin.current.getAttribute("transform") || "")
  }, [panel])
  return (
    <div className="gh-root" data-phase={phase} data-phone={isPhone}>
      <canvas
        ref={canvas}
        className="gh-world"
        aria-label="Explore Garhwal on foot or by bicycle"
        onWheel={(e) => {
          if (!interactive || e.ctrlKey) return
          const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
          input.current.zoom = clamp(input.current.zoom * Math.exp(delta * 0.0012), 0.51, 1.55)
          engine.current?.refresh()
        }}
        onPointerDown={(e) => {
          if (!interactive) return
          e.currentTarget.setPointerCapture(e.pointerId)
          engine.current?.drag(true)
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          const p = drag.current
          if (!p || p.id !== e.pointerId) return
          input.current.orbit -= (e.clientX - p.x) * 0.008
          input.current.pitch = clamp(input.current.pitch + (e.clientY - p.y) * 0.015, -0.63, 4.5)
          p.x = e.clientX
          p.y = e.clientY
        }}
        onLostPointerCapture={() => {
          drag.current = null
          engine.current?.drag(false)
        }}
      />
      {!riding && <Entrance phase={phase} active={active} enter={enter} />}
      <section inert={panel !== null} className="gh-hud" hidden={!riding || fallback}>
        <button className="gh-circle gh-menu" aria-label="Open menu" onClick={() => setPanel("menu")}>
          <Menu />
        </button>
        <button className="gh-mini" onClick={() => setPanel("map")} aria-label="Open trail map">
          <MapDrawing ref={pin} />
        </button>
        <div className="gh-gear">
          <button
            className="gh-circle"
            title="Bicycle (B)"
            aria-label="Bicycle"
            aria-pressed={mode === 1}
            onClick={() => gear(mode === 1 ? 0 : 1)}
          >
            <Bike />
          </button>
          <button
            className="gh-circle"
            title="Skateboard (V)"
            aria-label="Skateboard"
            aria-pressed={mode === 2}
            onClick={() => gear(mode === 2 ? 0 : 2)}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              stroke="currentColor"
              fill="none"
              strokeWidth="2.3"
              strokeLinecap="round"
            >
              <path d="M2 7Q4 11 7 11H17Q20 11 22 7" />
              <circle cx="7" cy="16" r="1.5" />
              <circle cx="17" cy="16" r="1.5" />
            </svg>
          </button>
          <button
            className="gh-circle"
            title="Walk"
            aria-label="Walk"
            aria-pressed={mode === 0}
            onClick={() => gear(0)}
          >
            <Footprints />
          </button>
        </div>
        {near ? (
          <button className="gh-btn gh-prompt" onClick={() => (near === "garden" ? reset() : setPanel("outfit"))}>
            {near === "garden" ? "Return to garden" : "Try on an outfit"} <ArrowRight size={16} />
          </button>
        ) : (
          !moved && (
            <div className="gh-hint">
              {isPhone
                ? "Try on a jacket in the dressing room ahead on your right."
                : "WASD to walk, Shift to run, drag to look"}
            </div>
          )
        )}
        <div
          className="gh-stick"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setMoved(true)
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            const rect = e.currentTarget.getBoundingClientRect()
            const x = e.clientX - rect.left - rect.width / 2,
              y = e.clientY - rect.top - rect.height / 2
            const radius = rect.width * 0.31,
              scale = Math.max(radius, Math.hypot(x, y))
            stick.current!.style.transform =
              "translate(" + (x * radius) / scale + "px," + (y * radius) / scale + "px)"
            input.current.pedal = -y / scale
            input.current.turn = x / scale
          }}
          onLostPointerCapture={() => {
            if (stick.current) stick.current.style.transform = ""
            input.current.turn = input.current.pedal = 0
          }}
        >
          <button
            ref={stick}
            aria-label="Movement joystick"
            onClick={(e) => {
              if (e.detail === 0) {
                press("ArrowUp", true)
                window.setTimeout(() => press("ArrowUp", false), 400)
              }
            }}
          />
        </div>
        <div className="gh-actions">
          <button
            className="gh-circle"
            title="Crouch (C)"
            aria-label="Crouch"
            aria-pressed={crouched}
            onClick={() => {
              if (mode) gear(0)
              setCrouched((input.current.crouch = !input.current.crouch))
              engine.current?.refresh()
            }}
          >
            <PersonStanding />
          </button>
          <button
            className="gh-circle"
            title="Jump (Space)"
            aria-label="Jump"
            onClick={() => {
              input.current.jump = true
            }}
          >
            <ArrowUpFromLine />
          </button>
          <button
            className="gh-circle"
            title="Sprint (Shift)"
            aria-label="Sprint"
            aria-pressed={sprinting}
            onClick={() => setSprinting((input.current.sprint = !input.current.sprint))}
          >
            <ChevronsUp />
          </button>
        </div>
      </section>
      {panel !== null && (
        <div
          className="gh-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePanel()
          }}
        >
          <div
            role="dialog"
            className="gh-guide"
            ref={dialog}
            aria-label={panel === "outfit" ? "Dressing room" : panel === "menu" ? "Valley menu" : "Valley map"}
          >
            <div>
              <div className="gh-bar">
                <h2>
                  {panel === "outfit" ? "Dressing room" : panel === "menu" ? "Garhwal Himalayas" : "First valley"}
                </h2>
                <button aria-label="Close" onClick={closePanel}>
                  <X size={21} />
                </button>
              </div>
              {panel === "menu" ? (
                <>
                  <p>Walk through the meadow or cycle along the winding road to the footbridge.</p>
                  <p>
                    {isPhone
                      ? "Use the joystick to move and turn. Drag the scenery to look around."
                      : "Walk with WASD or the arrow keys. Drag to look around. Use Shift to run, Space to jump, C to crouch and E to interact. Press B for the bike or V for the skateboard."}
                  </p>
                  <button className="gh-btn" onClick={() => setPanel("map")}>
                    <Map size={18} /> Valley map
                  </button>
                  <button className="gh-btn" onClick={restart}>
                    <RotateCcw size={18} /> Restart
                  </button>
                  <button className="gh-btn" onClick={reset}>
                    <DoorOpen size={18} /> Back to garden
                  </button>
                </>
              ) : panel === "outfit" ? (
                <>
                  <p>Choose a jacket for your trip.</p>
                  {Object.entries({
                    "Deodar green": "#1b7459",
                    "Sunset orange": "#ed6022",
                    "Glacier blue": "#2169cb",
                    "Rhododendron red": "#bd1f46",
                  }).map(([name, c]) => (
                    <button
                      key={name}
                      className="gh-btn"
                      onClick={() => {
                        gear(0)
                        input.current.color = c
                        setOutfit(c)
                        setPanel(null)
                      }}
                    >
                      <Shirt fill={c} />
                      {name}
                      {outfit === c ? " ✓" : ""}
                    </button>
                  ))}
                </>
              ) : (
                <div className="gh-atlas">
                  <MapDrawing ref={mapPin} />
                  <div>
                    {fallback ? (
                      <p>
                        This device couldn’t start WebGL 2. Open the file in a browser with hardware acceleration
                        to walk through the valley.
                      </p>
                    ) : (
                      <>
                        <p>Follow the river to the wooden bridge. The snowy peaks are to the north.</p>
                        <button className="gh-btn" onClick={restart}>
                          <RotateCcw size={17} /> Meadow
                        </button>
                        <button
                          className="gh-btn"
                          onClick={() => {
                            engine.current?.go(true)
                            setPanel("outfit")
                            setMoved(true)
                          }}
                        >
                          <Shirt size={17} /> Dressing room
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
