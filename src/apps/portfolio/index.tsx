import { useCallback, useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  ArrowUpFromLine,
  Bike,
  ChevronsUp,
  DoorOpen,
  Footprints,
  Map as MapIcon,
  Menu,
  Moon,
  PersonStanding,
  RotateCcw,
  Shirt,
  Sun,
  Sunset,
  X,
} from "lucide-react"
import type { AppProps } from "@/os/registry/apps"
import { profile } from "@/data/profile"

import type { Pick } from "./engine/garden"
import type { Hour } from "./engine/paint"
import type { Mode } from "./engine/player"
import type { Near, Phase, Stage } from "./engine/stage"
import { Chart } from "./guide"
import radio from "./radio.mp3"
import "./portfolio.css"

type Panel = "map" | "menu" | "outfit" | null
const OUTFITS = {
  "Deodar green": "#1b7459",
  "Sunset orange": "#ed6022",
  "Glacier blue": "#2169cb",
  "Rhododendron red": "#bd1f46",
}
const HOURS = [
  ["day", "Day", Sun],
  ["evening", "Evening", Sunset],
  ["night", "Night", Moon],
] as const
const MOVES: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
}
const typing = (e: Event) => !!(e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]")
const pressing = (e: Event) => !!(e.target as HTMLElement)?.closest?.("button,a")

export default function Portfolio({ isFocused, isVisible, isPhone }: AppProps) {
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    veil = useRef<HTMLDivElement>(null),
    tag = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDivElement>(null),
    stick = useRef<HTMLButtonElement>(null),
    music = useRef<HTMLAudioElement>(null)
  const keys = useRef(new Set<string>())
  const drag = useRef<{ id: number; x: number; y: number; sx: number; sy: number; on: Pick; moved: boolean } | null>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState<Phase>("loading")
  const [failed, setFailed] = useState(false)
  const [near, setNear] = useState<Near>(null)
  const [hover, setHover] = useState<Pick>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [mode, setModeState] = useState<Mode>("walk")
  const [crouched, setCrouched] = useState(false)
  const [sprinting, setSprinting] = useState(false)
  const [outfit, setOutfit] = useState<string>(OUTFITS["Deodar green"])
  const [hour, setHour] = useState<Hour>("day")
  const [playing, setPlaying] = useState(false)
  const [moved, setMoved] = useState(false)

  const active = isVisible && isFocused && !failed
  const inValley = phase === "valley"
  const playable = active && inValley && panel === null

  useEffect(() => {
    let current: Stage | null = null,
      gone = false
    import("./engine/stage")
      .then(({ createStage }) => {
        if (gone) return
        current = createStage({
          canvas: canvas.current!,
          veil: veil.current!,
          onPhase: setPhase,
          onNear: setNear,
          onHover: setHover,
          onFail: (error) => {
            console.warn("Portfolio could not keep its picture going", error)
            setFailed(true)
          },
        })
        const box = root.current!
        current.resize(box.clientWidth, box.clientHeight)
        if (import.meta.env.DEV) Object.assign(window, { portfolioStage: current })
        setStage(current)
      })
      .catch((error) => {
        console.warn("Portfolio could not start in 3D", error)
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      setStage(null)
      current?.dispose()
    }
  }, [attempt])
  useEffect(() => {
    if (!stage || !root.current) return
    const box = root.current,
      seen = new ResizeObserver(() => stage.resize(box.clientWidth, box.clientHeight))
    seen.observe(box)
    return () => seen.disconnect()
  }, [stage])
  useEffect(() => stage?.run(active), [stage, active])
  useEffect(() => stage?.setOutfit(outfit), [stage, outfit])
  useEffect(() => stage?.setHour(hour), [stage, hour])
  useEffect(() => stage?.setMode(mode), [stage, mode])
  useEffect(() => stage?.hold("crouch", crouched), [stage, crouched])
  useEffect(() => stage?.hold("run", sprinting), [stage, sprinting])
  useEffect(() => {
    if (!active || !(phase === "garden" || phase === "waiting")) music.current?.pause()
  }, [active, phase])

  const gear = useCallback((next: Mode) => {
    setModeState((now) => (now === next ? "walk" : next))
    setCrouched(false)
  }, [])
  const settle = useCallback(() => {
    setModeState("walk")
    setCrouched(false)
    setSprinting(false)
    setPanel(null)
  }, [])
  const leave = useCallback(() => {
    settle()
    setMoved(false)
    stage?.leave()
  }, [stage, settle])
  const go = useCallback(
    (where: "start" | "booth") => {
      settle()
      stage?.go(where)
    },
    [stage, settle],
  )
  const steer = useCallback(() => {
    let [x, z] = [0, 0]
    for (const k of keys.current) {
      x += MOVES[k][0]
      z += MOVES[k][1]
    }
    stage?.steer(Math.sign(x), Math.sign(z))
  }, [stage])

  // Let go of everything when the window loses the hiker.
  useEffect(() => {
    function release() {
      keys.current.clear()
      steer()
      if (stick.current) stick.current.style.transform = ""
      drag.current = null
      setSprinting(false)
    }
    if (!playable) release()
    window.addEventListener("blur", release)
    return () => window.removeEventListener("blur", release)
  }, [playable, steer])

  useEffect(() => {
    if (!active) return
    function down(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(e)) return
      if (panel !== null) {
        if (e.key === "Escape" || (e.code === "KeyM" && panel === "map")) {
          e.preventDefault()
          setPanel(null)
        }
        return
      }
      if (phase === "garden") {
        if (e.key === "Enter" && !pressing(e)) {
          e.preventDefault()
          stage?.enter()
        }
        return
      }
      if (!inValley) return
      if (e.code in MOVES) {
        e.preventDefault()
        keys.current.add(e.code)
        setMoved(true)
        steer()
        return
      }
      if (e.repeat) return
      if (e.key === "Shift") setSprinting(true)
      else if (e.code === "Space" && !pressing(e)) {
        e.preventDefault()
        stage?.jump()
      } else if (e.code === "KeyB") gear("bike")
      else if (e.code === "KeyV") gear("skate")
      else if (e.code === "KeyC") setCrouched((c) => !c && mode === "walk")
      else if (e.code === "KeyM") setPanel("map")
      else if (e.code === "KeyR") go("start")
      else if (e.code === "KeyE" && near === "garden") leave()
      else if (e.code === "KeyE" && near) setPanel("outfit")
      else if (e.key === "Escape") setPanel("menu")
      else return
      if (e.key !== "Shift") e.preventDefault()
    }
    function up(e: KeyboardEvent) {
      if (e.key === "Shift") setSprinting(false)
      if (keys.current.delete(e.code)) steer()
    }
    window.addEventListener("keydown", down, true)
    window.addEventListener("keyup", up)
    return () => {
      window.removeEventListener("keydown", down, true)
      window.removeEventListener("keyup", up)
    }
  }, [active, inValley, phase, panel, near, mode, stage, gear, go, leave, steer])
  useEffect(() => {
    dialog.current?.querySelector("button")?.focus({ preventScroll: true })
  }, [panel])

  const night = hour === "night"
  const toggleRadio = () => {
    const a = music.current!
    if (playing) a.pause()
    else void a.play().catch(() => setPlaying(false))
  }
  function act(on: Pick) {
    if (on === "door") stage?.enter()
    else if (on === "lamp") setHour(night ? "day" : "night")
    else if (on === "radio") toggleRadio()
    else if (on === "smile") stage?.garden.laugh()
    else if (on === "disc") stage?.garden.toggleTurn()
  }
  const labels: Record<NonNullable<Pick>, string> = {
    door: "Open the door",
    lamp: night ? "Make it day" : "Make it night",
    radio: playing ? "Turn off the radio" : "Turn on the radio",
    chair: "Take me anywhere",
    smile: "Hi!",
    disc: "",
  }
  const inGarden = phase === "garden" || phase === "waiting"
  const where = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * canvas.current!.clientWidth, ((e.clientY - r.top) / r.height) * canvas.current!.clientHeight]
  }

  return (
    <div
      ref={root}
      className="gh-root"
      data-phase={phase}
      data-phone={isPhone}
      data-night={night && !inValley}
      data-hover={inGarden && hover && hover !== "disc" ? hover : undefined}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas
        key={attempt}
        ref={canvas}
        className="gh-world"
        aria-label={inValley ? "A Himalayan valley you can walk through" : "A garden studio in Dehradun with a painted door"}
        onWheel={(e) => {
          if (e.ctrlKey || !active) return
          const by = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
          if (phase === "garden" && by > 6) stage?.enter()
          else if (inValley) stage?.zoom(by * 0.0011)
        }}
        onPointerDown={(e) => {
          if (!active || !stage || drag.current || e.button > 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const on = phase === "garden" ? stage.garden.pick(...where(e)) : null
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on, moved: false }
        }}
        onPointerMove={(e) => {
          if (!stage) return
          const d = drag.current
          if (!d) {
            if (phase === "garden" && e.pointerType === "mouse") {
              const [x, y] = where(e)
              stage.garden.hover(x, y)
              if (tag.current) tag.current.style.transform = `translate(${x}px, ${y}px)`
            }
            return
          }
          if (d.id !== e.pointerId) return
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y
          if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return
          d.moved = true
          d.x = e.clientX
          d.y = e.clientY
          if (inValley) stage.orbit(dx, dy)
          else if (phase === "garden") {
            if (d.on === "chair") stage.garden.drag(...where(e))
            else stage.garden.turn(dx)
          }
        }}
        onPointerUp={(e) => {
          const d = drag.current
          if (!d || d.id !== e.pointerId || phase !== "garden") return
          if (!d.moved) act(d.on)
          else if (e.pointerType !== "mouse" && d.on !== "chair" && d.sy - e.clientY > 70 && Math.abs(e.clientX - d.sx) < 60) stage?.enter()
        }}
        onPointerLeave={() => !drag.current && setHover(null)}
        onLostPointerCapture={() => {
          if (drag.current?.on === "chair" && drag.current.moved) stage?.garden.drop()
          drag.current = null
        }}
      />
      <div ref={veil} className="gh-veil" />

      <section className="gh-intro" inert={!inGarden} data-shown={inGarden || phase === "loading"}>
        <header>
          <div>
            <b>{profile.name}</b>
            <p>{profile.role}</p>
          </div>
          <b>{profile.location}</b>
        </header>
        <footer>
          <button onClick={() => stage?.enter()} disabled={phase !== "garden"}>
            {phase === "loading" ? "Painting the garden…" : phase === "waiting" ? "Finding the key…" : isPhone ? "Tap the door to come in" : "Scroll to come in"}
          </button>
          <p>
            {isPhone
              ? "Drag to turn, tap the lamp for night. Take the chair anywhere"
              : "Drag to turn, click to stop, click a lamp for night. Take the chair anywhere"}
          </p>
        </footer>
        <div className="gh-tag" ref={tag} data-shown={!!hover && !!labels[hover] && phase === "garden"}>
          <span>{hover ? labels[hover] : ""}</span>
        </div>
        <div className="gh-quiet">
          <button onClick={() => act("lamp")}>{labels.lamp}</button>
          <button onClick={toggleRadio}>{labels.radio}</button>
        </div>
      </section>
      <audio ref={music} src={radio} loop preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />

      <section className="gh-hud" inert={panel !== null || !inValley} data-shown={inValley}>
        <button className="gh-circle gh-menu" aria-label="Open menu" onClick={() => setPanel("menu")}>
          <Menu />
        </button>
        <button className="gh-mini" onClick={() => setPanel("map")} aria-label="Open the map">
          <Chart stage={stage} round live={playable} />
        </button>
        <div className="gh-gear">
          <button className="gh-circle" title="Bicycle (B)" aria-label="Bicycle" aria-pressed={mode === "bike"} onClick={() => gear("bike")}>
            <Bike />
          </button>
          <button className="gh-circle" title="Skateboard (V)" aria-label="Skateboard" aria-pressed={mode === "skate"} onClick={() => gear("skate")}>
            <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round">
              <path d="M2 7Q4 11 7 11H17Q20 11 22 7" />
              <circle cx="7" cy="16" r="1.5" />
              <circle cx="17" cy="16" r="1.5" />
            </svg>
          </button>
          <button className="gh-circle" title="On foot" aria-label="On foot" aria-pressed={mode === "walk"} onClick={() => gear("walk")}>
            <Footprints />
          </button>
        </div>
        {near ? (
          <button className="gh-btn gh-prompt" onClick={() => (near === "garden" ? leave() : setPanel("outfit"))}>
            {!isPhone && <kbd>E</kbd>}
            {near === "garden" ? "Back to the garden" : "Try on an outfit"} <ArrowRight size={16} />
          </button>
        ) : (
          !moved && inValley && <div className="gh-hint">{isPhone ? "Use the stick to walk, drag to look around" : "WASD to walk, Shift to run, drag to look around"}</div>
        )}
        <div
          className="gh-stick"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setMoved(true)
          }}
          onPointerMove={(e) => {
            if (!stage || !e.currentTarget.hasPointerCapture(e.pointerId)) return
            const box = e.currentTarget.getBoundingClientRect()
            const x = e.clientX - box.left - box.width / 2,
              y = e.clientY - box.top - box.height / 2,
              radius = box.width * 0.31,
              scale = Math.max(radius, Math.hypot(x, y))
            stick.current!.style.transform = `translate(${(x * radius) / scale}px, ${(y * radius) / scale}px)`
            stage.steer(x / scale, -y / scale)
          }}
          onLostPointerCapture={() => {
            if (stick.current) stick.current.style.transform = ""
            steer()
          }}
        >
          <button ref={stick} aria-label="Movement joystick" tabIndex={-1} />
        </div>
        <div className="gh-actions">
          <button
            className="gh-circle"
            aria-label="Crouch"
            aria-pressed={crouched}
            onClick={() => {
              setModeState("walk")
              setCrouched((c) => !c)
            }}
          >
            <PersonStanding />
          </button>
          <button className="gh-circle" aria-label="Jump" onClick={() => stage?.jump()}>
            <ArrowUpFromLine />
          </button>
          <button className="gh-circle" aria-label="Run" aria-pressed={sprinting} onClick={() => setSprinting((s) => !s)}>
            <ChevronsUp />
          </button>
        </div>
      </section>

      {panel !== null && inValley && (
        <div className="gh-backdrop" data-side={panel === "outfit"} onClick={(e) => e.target === e.currentTarget && setPanel(null)}>
          <div role="dialog" className="gh-guide" ref={dialog} aria-label={panel === "outfit" ? "Dressing room" : panel === "menu" ? "Menu" : "Map"}>
            <div className="gh-bar">
              <h2>{panel === "outfit" ? "Dressing room" : panel === "menu" ? "Garhwal Himalayas" : "First valley"}</h2>
              <button aria-label="Close" onClick={() => setPanel(null)}>
                <X size={21} />
              </button>
            </div>
            {panel === "menu" ? (
              <>
                <p>
                  {isPhone
                    ? "Use the stick to move and drag the scenery to look around."
                    : "Walk with WASD or the arrow keys and drag to look around. Shift runs, Space jumps, C crouches, E does whatever is nearby. B takes the bicycle, V the skateboard."}
                </p>
                <div className="gh-hours" role="group" aria-label="Time of day">
                  {HOURS.map(([id, name, Icon]) => (
                    <button key={id} aria-pressed={hour === id} onClick={() => setHour(id)}>
                      <Icon size={18} /> {name}
                    </button>
                  ))}
                </div>
                <div className="gh-row">
                  <button className="gh-btn" onClick={() => setPanel("map")}>
                    <MapIcon size={17} /> Map
                  </button>
                  <button className="gh-btn" onClick={() => go("start")}>
                    <RotateCcw size={17} /> Start again
                  </button>
                  <button className="gh-btn" onClick={leave}>
                    <DoorOpen size={17} /> Back to the garden
                  </button>
                </div>
              </>
            ) : panel === "outfit" ? (
              <div className="gh-racks">
                {Object.entries(OUTFITS).map(([name, c]) => (
                  <button key={name} aria-pressed={outfit === c} onClick={() => setOutfit(c)}>
                    <Shirt fill={c} /> {name}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <Chart stage={stage} live={false} />
                <div className="gh-row">
                  <button className="gh-btn" onClick={() => go("start")}>
                    <RotateCcw size={17} /> The gate
                  </button>
                  <button className="gh-btn" onClick={() => go("booth")}>
                    <Shirt size={17} /> Dressing room
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {failed && (
        <div className="gh-sorry" role="alert">
          <b>The paint would not dry.</b>
          <p>This world needs WebGL 2. Turn on hardware acceleration in your browser, or try again.</p>
          <button
            className="gh-btn"
            onClick={() => {
              setFailed(false)
              setPhase("loading")
              settle()
              setAttempt((n) => n + 1)
            }}
          >
            <RotateCcw size={17} /> Try again
          </button>
        </div>
      )}
    </div>
  )
}
