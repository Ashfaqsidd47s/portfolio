import * as T from "three"
import { gate } from "./landscape"
import { explorer } from "./explorer"
import { bicycle } from "./bicycle"
import { buildValley } from "./valley"
import { advance, booth, doorway, clamp, distance, floor, riverZ, riderState, start } from "./trails"

export type Controls = {
  pedal: number
  turn: number
  orbit: number
  pitch: number
  zoom: number
  mode: number
  color: string
  sprint: boolean
  crouch: boolean
  jump: boolean
}
export function createRide(
  canvas: HTMLCanvasElement,

  pin: SVGGElement,
  controls: Controls,
  nearby: (present: "garden" | "outfit" | null) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  })
  // A slow GPU can still be drawing the meadow when the next animation
  // frame starts. Keep processing movement but never queue stale camera views.
  const gl = renderer.getContext() as WebGL2RenderingContext
  let pending: WebGLSync | null = null
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const density = Math.min(1.4, window.devicePixelRatio)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(53, 1, 0.075, 350)
  const { trees, ripples, sky, range, map, sun, clock } = buildValley(scene, () => {
    dirty = true
  })
  const portal = gate()
  portal.position.set(doorway.x, floor(doorway.x, doorway.z), doorway.z)
  scene.add(portal)
  const bike = bicycle()
  const avatar = explorer()
  bike.group.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = true
  })
  scene.add(bike.group, avatar.root)
  let riding = false,
    altitude = 0,
    velocity = 0
  function park(x: number, z: number, yaw: number) {
    bike.group.position.set(x, floor(x, z) + 0.073, z)
    bike.group.rotation.set(0, yaw, 0.12, "YXZ")
  }
  const shade = new T.Mesh(
    new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x462342, transparent: true, opacity: 0.31 }),
  )
  shade.scale.set(0.51, 1, 1.13)
  scene.add(shade)
  let w = 0,
    h = 0,
    dirty = true
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    dirty = true
    renderer.setPixelRatio(Math.min(density, Math.sqrt(860000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = camera.aspect < 0.8 ? 53 : 48
    camera.updateProjectionMatrix()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const player = riderState()
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  let adjusting = false,
    zoom = 1,
    rise = 0,
    last = 0,
    idleFrame = 0,
    time = 0,
    frame = 0,
    near: "garden" | "outfit" | null = null,
    active = false,
    heading = 0,
    viewHeight = 0

  function render(dt: number) {
    if (!w || !h) return
    time = performance.now() * 0.001
    const { pedal, turn } = controls
    // On foot, walk toward the view selected by dragging.
    if (pedal > 0 && !dragging && !controls.mode && controls.orbit) {
      player.yaw += controls.orbit
      heading += controls.orbit
      controls.orbit = 0
    }
    const cycle = controls.mode === 1,
      skate = controls.mode === 2
    const pace = (cycle ? 8 : skate ? 5.8 : controls.crouch ? 1.35 : 3.7) * (controls.sprint ? 1.65 : 1)
    if (controls.jump && !altitude) velocity = 5.2
    controls.jump = false
    velocity -= dt * 12
    altitude = Math.max(0, altitude + dt * velocity)
    if (!altitude) velocity = 0
    advance(player, dt, pedal, turn, trees, pace)
    const { x, z, yaw, roll } = player
    sun.target.position.set(x, 0, z)
    sun.position.set(x + 19, 24, z + 9)
    if (!still) clock.value = time
    if ((pedal || turn) && !dragging) controls.orbit *= Math.exp(-dt * 3.6)
    heading += (yaw - heading) * (1 - Math.exp(-dt * 9))
    const y = floor(x, z) + (Math.abs(z - riverZ) < 3.2 ? 0.062 : 0.09)
    const tilt = Math.atan2(
      floor(x + Math.sin(yaw) * 0.57, z - Math.cos(yaw) * 0.57) -
        floor(x - Math.sin(yaw) * 0.57, z + Math.cos(yaw) * 0.57),
      1.14,
    )
    if (riding && !cycle) park(x - 1.2 * Math.cos(yaw), z - 1.2 * Math.sin(yaw), -yaw + 0.44)
    riding = cycle
    bike.rider.visible = cycle
    avatar.root.visible = !cycle
    avatar.root.position.set(x, y - 0.05 + altitude, z)
    avatar.root.rotation.y = -yaw
    avatar.pose(roll, player.speed, controls.crouch, skate, controls.color)
    shade.scale.z = cycle ? 1.12 : 0.42
    if (cycle) {
      bike.jacket.color.set(controls.color)
      bike.group.position.set(x, y + altitude, z)
      bike.group.rotation.set(tilt, -yaw, -turn * Math.min(0.23, Math.abs(player.speed) * 0.026), "YXZ")
      bike.pedal(roll)
    }
    shade.position.set(x, y + 0.032, z)
    const groundRoll = (floor(x + 0.35, z) - floor(x - 0.35, z)) / 0.7
    shade.rotation.set((floor(x, z - 0.43) - floor(x, z + 0.43)) / 0.86, 0, groundRoll, "ZXY")
    shade.rotation.y = -yaw
    ripples.position.x = Math.sin(time * 0.8) * 1.4
    const angle = heading + controls.orbit
    const portrait = camera.aspect < 0.8
    zoom = dt && !still ? T.MathUtils.damp(zoom, controls.zoom, 12, dt) : controls.zoom
    const len = (portrait ? 12.4 : cycle ? 7.25 : 5.68) * zoom
    const close = portrait ? 0 : Math.max(0, 1 - zoom)
    const dx = -Math.sin(angle),
      dz = Math.cos(angle)
    let lift = 0
    const toBooth = (booth.x - x) * dx + (booth.z - z) * dz
    if (toBooth > 0 && toBooth < len + 1 && Math.abs((booth.x - x) * dz - (booth.z - z) * dx) < 2.5)
      lift = Math.max(lift, 5)
    for (const t of trees) {
      const along = (t.x - x) * dx + (t.z - z) * dz
      if (along > 0 && along < len + 1 && Math.abs((t.x - x) * dz - (t.z - z) * dx) < 1.25)
        lift = Math.max(lift, 5)
    }
    rise = dt ? rise + (lift - rise) * (1 - Math.exp(-dt * 8)) : lift
    adjusting = Math.abs(lift - rise) > 0.01 || Math.abs(zoom - controls.zoom) > 0.001
    // Damp ground-following motion over rocks and the bridge.
    viewHeight = dt ? T.MathUtils.damp(viewHeight, y, 10, dt) : y
    adjusting ||= Math.abs(viewHeight - y) > 0.003
    const elevation = controls.pitch + rise
    const offset = (portrait ? 0.969 : 0) * Math.max(0, 1 - distance(player, start) / 8)
    const cx = x + dz * offset,
      cz = z - dx * offset
    camera.position.set(
      cx + dx * len,
      Math.max(floor(cx + dx * len, cz + dz * len) + 0.8, viewHeight + (portrait ? 2.42 : 2.15) + elevation),
      cz + dz * len,
    )
    camera.lookAt(cx - dx * 1.5, viewHeight + (portrait ? 1.71 : 1.61 - close * 0.95), cz - dz * 1.5)
    sky.position.copy(camera.position)
    camera.updateMatrixWorld()
    portal.visible = (doorway.x - x) * dx + (doorway.z - z) * dz < 1.4
    const next = distance(player, booth) < 4.85 ? "outfit" : distance(player, doorway) < 2.75 ? "garden" : null
    if (near !== next) {
      near = next
      nearby(near)
    }
    pin.ownerSVGElement?.setAttribute("viewBox", [x - 17, z - 17, 34, 34].join(" "))
    pin.setAttribute("transform", "translate(" + x + " " + z + ") rotate(" + (yaw * 180) / Math.PI + ")")
    if (pending) {
      if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) {
        dirty = true
        return
      }
      gl.deleteSync(pending)
    }
    renderer.render(scene, camera)
    pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
  }
  let dragging = false
  function tick(now: number) {
    if (
      (!still && now - idleFrame > 49) ||
      dirty ||
      controls.jump ||
      altitude ||
      dragging ||
      adjusting ||
      controls.turn ||
      controls.pedal ||
      Math.abs(heading - player.yaw) > 0.001 ||
      Math.abs(player.speed) > 0.02
    ) {
      dirty = false
      idleFrame = now
      render(last ? clamp((now - last) / 1000, 0, 0.06) : 0)
    }
    last = now
    if (active) frame = requestAnimationFrame(tick)
  }
  return {
    refresh() {
      dirty = true
    },
    drag(value: boolean) {
      dragging = value
      dirty = true
    },
    run(value: boolean) {
      if (active === value) return
      active = value
      last = 0
      dirty = true
      if (value) frame = requestAnimationFrame(tick)
      else {
        cancelAnimationFrame(frame)
        player.speed = 0
      }
    },
    go(dressingRoom = false) {
      const dest = dressingRoom ? booth : null
      Object.assign(player, riderState(), dest ? { x: dest.x, z: dest.z + 2.6, yaw: 0 } : {})
      controls.orbit = 0
      altitude = velocity = 0
      if (!dest) {
        park(camera.aspect < 0.8 ? 2.04 : 1.69, 23.96, 0.21)
        riding = false
      }

      controls.pitch = 0
      controls.zoom = 1
      heading = player.yaw
      render(0)
    },
    dispose() {
      active = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      const resources = new Set<T.BufferGeometry | T.Material>()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          resources.add(o.geometry)
          for (const m of [o.material].flat()) resources.add(m)
          if (o instanceof T.InstancedMesh) o.dispose()
        }
      })
      for (const r of resources) r.dispose()
      if (pending) gl.deleteSync(pending)
      sun.shadow.dispose()
      range.dispose()
      map.dispose()
      renderer.dispose()
    },
  }
}
