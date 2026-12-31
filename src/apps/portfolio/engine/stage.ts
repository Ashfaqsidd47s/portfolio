import * as T from "three"
import "@fontsource/bowlby-one/latin-400.css"
import "@fontsource-variable/familjen-grotesk/index.css"
import { leafSheet } from "./foliage"
import { LAMP, makeGarden, type Garden, type Pick } from "./garden"
import { Hero, makeBike, makeBoard } from "./hero"
import { DISPLAY, TEXT, resetKit } from "./kit"
import { BOOTH, GATE, GRID, MASK, SIZE, START } from "./land"
import type { Made } from "./maker.worker"
import { clamp, damp, lerp, smooth, turnTo } from "./math"
import { U, pixels, setLook, type Hour } from "./paint"
import { Terrain, newBody, step, type Mode } from "./player"
import { Post } from "./post"
import { Governor, pickQuality } from "./quality"
import { buildValley, type Valley } from "./valley"

export type Phase = "loading" | "garden" | "waiting" | "travelling" | "valley"
export type Near = "outfit" | "garden" | null
export type Place = "start" | "booth"
export type StageOptions = {
  canvas: HTMLCanvasElement
  /** Covers the picture for the few moments that must not be seen. */
  veil: HTMLElement
  onPhase(phase: Phase): void
  onNear(near: Near): void
  onHover(pick: Pick): void
  onFail(error: unknown): void
}
const FOV = { garden: 26, door: 50, valley: 54 }
/** Metres a second at the moment the camera crosses the threshold. */
const CROSSING = 4.6,
  GARDEN_TIME = 3.1,
  VALLEY_TIME = 2.7
const facing = (yaw: number) => new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw))

function hermite(out: T.Vector3, a: T.Vector3, va: T.Vector3, b: T.Vector3, vb: T.Vector3, t: number) {
  const t2 = t * t,
    t3 = t2 * t
  return out
    .set(0, 0, 0)
    .addScaledVector(a, 2 * t3 - 3 * t2 + 1)
    .addScaledVector(va, t3 - 2 * t2 + t)
    .addScaledVector(b, 3 * t2 - 2 * t3)
    .addScaledVector(vb, t3 - t2)
}
function make<K extends keyof Made>(want: K, fine: boolean) {
  const worker = new Worker(new URL("./maker.worker.ts", import.meta.url), { type: "module" })
  const done = new Promise<Made[K]>((resolve, reject) => {
    worker.onmessage = (e) => {
      resolve(e.data.data)
      worker.terminate()
    }
    worker.onerror = (e) => reject(new Error(e.message || "The painter could not start"))
    worker.postMessage({ want, fine })
  })
  done.catch(() => worker.terminate())
  return { done, stop: () => worker.terminate() }
}

/** Runs the whole thing: one canvas, two worlds and the door between them. */
export function createStage({ canvas, veil, onPhase, onNear, onHover, onFail }: StageOptions) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: "high-performance" })
  const q = pickQuality(renderer)
  renderer.shadowMap.enabled = q.shadow > 0
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const post = new Post(q),
    through = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: q.samples })
  const governor = new Governor(() => fit())

  const lens = new T.PerspectiveCamera(FOV.garden, 1, 0.1, 220),
    beyond = new T.PerspectiveCamera(FOV.garden, 1, 0.1, 3200)
  beyond.matrixAutoUpdate = false
  const view = { value: null as T.Texture | null }
  let garden: Garden | null = null,
    valley: Valley | null = null,
    land: Made["land"] | null = null,
    terrain: Terrain | null = null,
    hero: Hero | null = null,
    bike: ReturnType<typeof makeBike> | null = null,
    board: T.Mesh | null = null

  let phase: Phase = "loading",
    dead = false,
    running = false,
    ready = false,
    frame = 0,
    count = 0,
    last = 0,
    clock = 0,
    width = 1,
    height = 1
  /** 0 the garden, 1 the threshold, 2 the valley. */
  let trip = 0,
    heading = 0,
    near: Near = null
  const say = (p: Phase) => {
    if (p !== phase) onPhase((phase = p))
  }

  // Light. Each world remembers its own, and changes are eased.
  const hour = { from: "day" as Hour, to: "day" as Hour, k: 1 }
  const indoors = (h: Hour): Hour => (h === "night" ? "studioNight" : "studio")
  function dress(where: "garden" | "valley") {
    const k = smooth(0, 1, hour.k)
    if (where === "garden") {
      setLook(indoors(hour.from), indoors(hour.to), k)
      U.uLamp.value.set(...LAMP, U.uNight.value * 2.4)
      U.uWind.value = 0.7
    } else {
      setLook(hour.from, hour.to, k)
      U.uLamp.value.set(BOOTH.x, (land?.lines.pads[0].y ?? 0) + 2.5, BOOTH.z + 0.6, U.uEvening.value * (0.5 + U.uNight.value * 0.6))
      U.uWind.value = 1
    }
  }

  // The walker and whoever is filming.
  const body = newBody(START.x, START.z, START.yaw)
  const input = { x: 0, z: 0, run: false, crouch: false, jump: false }
  let mode: Mode = "walk",
    rolled = 0
  const shot = { yaw: START.yaw, pitch: 0.075, far: 4, zoom: 1, held: 0, fov: FOV.valley, focus: new T.Vector3() }
  const eye = new T.Vector3(),
    aim = new T.Vector3(),
    look = new T.Vector3(0, 0, -1)
  function place(where: Place) {
    if (!terrain) return
    const at = where === "start" ? START : { x: BOOTH.x + Math.sin(BOOTH.turn) * 4.6, z: BOOTH.z + Math.cos(BOOTH.turn) * 4.6, yaw: -BOOTH.turn }
    Object.assign(body, newBody(at.x, at.z, at.yaw))
    body.y = terrain.floor(at.x, at.z)
    Object.assign(shot, { yaw: at.yaw, pitch: 0.075, zoom: 1, held: 0, fov: FOV.valley })
    shot.focus.set(body.x, body.y + 1.56, body.z)
  }
  function filming(dt: number) {
    const speed = body.speed / 11,
      riding = mode !== "walk"
    shot.held = Math.max(0, shot.held - dt)
    // Drift round behind the hiker, unless someone is looking about.
    const off = turnTo(shot.yaw, body.yaw)
    if (!shot.held && body.speed > 0.6 && Math.abs(off) < 2.5) shot.yaw += off * (1 - Math.exp(-dt * (riding ? 2.4 : 1.1) * Math.min(1, body.speed / 3)))
    if (!shot.held && body.speed > 1) shot.pitch = damp(shot.pitch, 0.075, 0.7, dt)
    const inside = Math.hypot(body.x - BOOTH.x, body.z - BOOTH.z) < 2.6
    shot.far = damp(shot.far, (inside ? 2.7 : riding ? 4.9 + speed : 3.9 + speed * 0.7) * shot.zoom, 4, dt)
    shot.focus.x = damp(shot.focus.x, body.x, 16, dt)
    shot.focus.z = damp(shot.focus.z, body.z, 16, dt)
    shot.focus.y = damp(shot.focus.y, body.y + (input.crouch && !riding ? 1.15 : 1.56), body.ground ? 10 : 6, dt)
    shot.fov = damp(shot.fov, FOV.valley + clamp((body.speed - 3) / 8) * 10, 3, dt)
  }
  function framed(outEye: T.Vector3, outAim: T.Vector3) {
    const c = Math.cos(shot.pitch)
    outAim.copy(shot.focus)
    outEye.set(outAim.x - Math.sin(shot.yaw) * c * shot.far, outAim.y + Math.sin(shot.pitch) * shot.far + 0.12, outAim.z + Math.cos(shot.yaw) * c * shot.far)
    if (terrain) outEye.y = Math.max(outEye.y, terrain.floor(outEye.x, outEye.z) + 0.4)
  }

  // The two doorways are the same place. This carries one onto the other.
  const carry = new T.Matrix4(),
    inGarden = new T.Matrix4(),
    inValley = new T.Matrix4()
  const home = { eye: new T.Vector3(), aim: new T.Vector3(0.35, 1.4, 0) }
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
  function homeShot() {
    const aspect = width / height
    // Fit the island's width on a tall screen, its height on a wide one.
    const far = Math.max(28, 35 / aspect)
    home.eye.set(0.1, 0.318, 0.948).normalize().multiplyScalar(far).add(home.aim)
  }
  const cross = new T.Vector3(0, 1.68, 0.3),
    past = new T.Vector3(0, 1.6, -7),
    ahead = new T.Vector3(0, 0, -1),
    a = new T.Vector3(),
    b = new T.Vector3(),
    va = new T.Vector3(),
    vb = new T.Vector3(),
    zero = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  /** Camera on its way to the door, in the garden. s from 0 to 1. */
  function approach(s: number) {
    a.copy(cross).applyMatrix4(inGarden)
    va.copy(ahead).transformDirection(inGarden).multiplyScalar(CROSSING * GARDEN_TIME)
    hermite(eye, home.eye, zero, a, va, s)
    const k = 1 - smooth(0, 0.5, s)
    eye.x += pointer.sx * 0.9 * k
    eye.y -= pointer.sy * 0.45 * k
    b.copy(past).applyMatrix4(inGarden)
    aim.lerpVectors(home.aim, b, smooth(0, 0.72, s))
    lens.fov = lerp(FOV.garden, FOV.door, smooth(0.1, 1, s))
  }
  /** And from the threshold to the hiker's shoulder. s from 0 to 1. */
  function arrive(s: number) {
    framed(b, vb)
    const toEye = b.clone(),
      toAim = vb.clone()
    a.copy(cross).applyMatrix4(inValley)
    va.copy(ahead).transformDirection(inValley).multiplyScalar(CROSSING * VALLEY_TIME)
    hermite(eye, a, va, toEye, zero, s)
    b.copy(past).applyMatrix4(inValley)
    aim.lerpVectors(b, toAim, smooth(0, 1, s))
    lens.fov = lerp(FOV.door, shot.fov, smooth(0, 1, s))
  }
  function aimLens(far: number, close: number) {
    lens.position.copy(eye)
    lens.up.copy(up)
    lens.lookAt(aim)
    lens.near = close
    lens.far = far
    lens.updateProjectionMatrix()
    lens.updateMatrixWorld()
  }

  const clip = new T.Plane(),
    edge = new T.Vector4(),
    corner = new T.Vector4()
  /** Paint what lies beyond the door, seen from where the garden camera really is. */
  function peer() {
    if (!valley || !garden) return
    beyond.matrixWorld.multiplyMatrices(carry, lens.matrixWorld)
    beyond.matrixWorldInverse.copy(beyond.matrixWorld).invert()
    beyond.projectionMatrix.copy(lens.projectionMatrix)
    const p = beyond.projectionMatrix.elements
    // Stretch the depth range far enough for mountains first.
    p[10] = -(3200 + 0.1) / (3200 - 0.1)
    p[14] = (-2 * 3200 * 0.1) / (3200 - 0.1)
    // Then tilt the near plane onto the doorway, so nothing in front of it shows.
    clip.normal.copy(ahead).transformDirection(inValley)
    a.set(0, 0, -0.36).applyMatrix4(inValley)
    clip.setFromNormalAndCoplanarPoint(clip.normal, a).applyMatrix4(beyond.matrixWorldInverse)
    if (clip.constant < -0.05) {
      edge.set(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant)
      const w = new T.Vector4((Math.sign(edge.x) + p[8]) / p[0], (Math.sign(edge.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
      edge.multiplyScalar(2 / edge.dot(w))
      p[2] = edge.x
      p[6] = edge.y
      p[10] = edge.z + 1
      p[14] = edge.w
    }
    beyond.projectionMatrixInverse.copy(beyond.projectionMatrix).invert()
    // Only the part of the picture the doorway covers is worth painting.
    let [x0, y0, x1, y1] = [1, 1, -1, -1]
    for (const [x, y] of [
      [-0.9, -0.05],
      [0.9, -0.05],
      [-0.9, 2.95],
      [0.9, 2.95],
    ]) {
      corner.set(x, y, -0.1, 1).applyMatrix4(inGarden).applyMatrix4(lens.matrixWorldInverse).applyMatrix4(lens.projectionMatrix)
      const s = corner.w > 0.05 ? 1 / corner.w : 99
      x0 = Math.min(x0, corner.x * s)
      x1 = Math.max(x1, corner.x * s)
      y0 = Math.min(y0, corner.y * s)
      y1 = Math.max(y1, corner.y * s)
    }
    const { width: w, height: h } = through,
      px = (n: number, size: number) => Math.round((clamp(n, -1, 1) * 0.5 + 0.5) * size)
    const [l, r, d, u] = [px(x0, w), px(x1, w), px(y0, h), px(y1, h)]
    if (r <= l || u <= d) return
    through.scissorTest = true
    through.scissor.set(l, d, r - l, u - d)
    dress("valley")
    a.copy(cross).applyMatrix4(inValley)
    valley.update(a, shot.focus, ahead)
    renderer.shadowMap.needsUpdate = q.shadow > 0
    renderer.setRenderTarget(through)
    renderer.render(valley.scene, beyond)
  }

  function fit() {
    const w = Math.max(2, Math.round(canvas.width * governor.scale)),
      h = Math.max(2, Math.round(canvas.height * governor.scale))
    post.size(w, h)
    through.setSize(w, h)
    garden?.size(w, h)
    valley?.grass.thin(governor.blades)
  }

  function animate(dt: number) {
    if (!hero || !valley || !terrain || !bike || !board) return
    const free = phase === "valley"
    const forward = facing(shot.yaw)
    const wish = {
      x: free ? forward.x * input.z - forward.z * input.x : 0,
      z: free ? forward.z * input.z + forward.x * input.x : 0,
      run: input.run,
      crouch: input.crouch,
      jump: free && input.jump,
    }
    input.jump = false
    const landed = step(body, wish, mode, dt, terrain)
    if (landed) {
      hero.land(landed)
      if (landed > 0.35) for (let i = 0; i < 6; i++) valley.life.puff(body.x + Math.cos(i) * 0.15, body.y + 0.06, body.z + Math.sin(i) * 0.15, Math.cos(i) * 0.9, 0.5, Math.sin(i) * 0.9)
    }
    const pushing = Math.hypot(wish.x, wish.z) > 0.05
    rolled += body.speed * dt
    if (mode === "bike") bike.drive(body.speed * dt, pushing)
    const wander = turnTo(body.yaw, shot.yaw)
    hero.pose(body, { mode, crouch: input.crouch, look: free ? -wander : 0, pedal: bike.pedal }, dt, clock)
    const f = facing(body.yaw)
    // Wheels follow the slope, and riders lean into a bend.
    let tilt = 0
    if (mode !== "walk" && body.ground) tilt = Math.atan2(terrain.floor(body.x + f.x * 0.55, body.z + f.z * 0.55) - terrain.floor(body.x - f.x * 0.55, body.z - f.z * 0.55), 1.1)
    const bend = clamp(-body.turning * body.speed * (mode === "walk" ? 0.02 : 0.034), -0.32, 0.32)
    const at = hero.group
    at.rotation.set(damp(at.rotation.x, tilt, 9, dt), -body.yaw, damp(at.rotation.z, bend, 7, dt))
    at.position.set(body.x, body.y, body.z)
    for (const [o, on] of [
      [bike.group, mode === "bike"],
      [board, mode === "skate"],
    ] as const) {
      o.visible = on
      if (!on) continue
      o.position.copy(at.position)
      o.rotation.copy(at.rotation)
    }
    if (mode === "skate") at.translateY(0.118)
    if (mode !== "walk" && body.speed > 5 && body.ground && rolled > 0.5) {
      rolled = 0
      valley.life.puff(body.x - f.x * 0.5, body.y + 0.05, body.z - f.z * 0.5, -f.x * 0.5, 0.35, -f.z * 0.5, 0.6)
    }
    U.uHero.value.set(body.x, body.y, body.z)
    filming(dt)
    const [dx, dz] = [body.x - BOOTH.x, body.z - BOOTH.z]
    const now: Near = !free ? null : dx * dx + dz * dz < 25 ? "outfit" : Math.hypot(body.x - GATE.x, body.z - GATE.z) < 3 ? "garden" : null
    if (now !== near) onNear((near = now))
  }

  function draw(dt: number, present = true) {
    if (!garden) return
    count++
    if (hour.k < 1) hour.k = Math.min(1, hour.k + dt / 0.9)
    pointer.sx = damp(pointer.sx, pointer.x, 3, dt)
    pointer.sy = damp(pointer.sy, pointer.y, 3, dt)
    U.uTime.value = clock
    if (heading) {
      trip += (heading * dt) / (trip < 1 || (trip === 1 && heading < 0) ? GARDEN_TIME : VALLEY_TIME)
      if (heading > 0 && trip >= 2) {
        trip = 2
        heading = 0
        say("valley")
        governor.settle()
      } else if (heading < 0 && trip <= 0) {
        trip = 0
        heading = 0
        say("garden")
        governor.settle()
      }
    }
    if (trip > 0 || ready) animate(dt)
    const target = post.target
    post.paper.value = 1 - smooth(0.6, 1.1, trip)
    post.rush.value = reduced.matches ? 0 : Math.max(smooth(0.72, 1, trip) * smooth(1.4, 1.02, trip) * 0.3, trip >= 2 ? clamp((body.speed - 6) / 6) * 0.3 : 0)
    if (trip < 1) {
      approach(trip)
      aimLens(220, trip > 0.6 ? 0.06 : 1)
      const open = smooth(0.2, 0.68, trip)
      garden.door.open(open)
      garden.hole.visible = open > 0
      garden.hole.material.uniforms.uOpen.value = ready ? 1 : 0
      if (ready && open > 0) peer()
      dress("garden")
      const busy = garden.update(dt, clock, trip, trip > 0)
      // Slow shadows look the same at half the rate.
      renderer.shadowMap.needsUpdate = q.shadow > 0 && (busy || trip > 0 || count % 2 === 0)
      renderer.setRenderTarget(target)
      renderer.render(garden.scene, lens)
    } else if (valley) {
      if (trip < 2) arrive(trip - 1)
      else {
        framed(eye, aim)
        lens.fov = shot.fov
      }
      aimLens(3200, trip < 2 ? 0.06 : 0.14)
      dress("valley")
      lens.getWorldDirection(look)
      valley.update(eye, hero!.group.position, look)
      renderer.shadowMap.needsUpdate = q.shadow > 0 && (q.name === "high" || trip < 2 || count % 2 === 0)
      renderer.setRenderTarget(target)
      renderer.render(valley.scene, lens)
    }
    if (present) post.draw(renderer)
  }
  function tick(now: number) {
    if (!running) return
    frame = requestAnimationFrame(tick)
    const dt = Math.min((now - last) / 1000, 0.05)
    if (phase !== "travelling" && phase !== "loading") governor.frame((now - last) / 1000)
    last = now
    clock += dt
    try {
      draw(dt)
    } catch (error) {
      fail(error)
    }
  }
  function fail(error: unknown) {
    if (dead) return
    running = false
    cancelAnimationFrame(frame)
    onFail(error)
  }
  const breath = () => new Promise((r) => setTimeout(r, 0))
  /** Between frames, so that the garden never stutters while the valley is painted. */
  const beat = () => new Promise<void>((r) => (running ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 16)))
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

  const jobs = [make("brush", true), make("land", q.fine), make("hero", q.fine)] as const
  async function load() {
    const fonts = Promise.all([document.fonts.load(`40px ${DISPLAY}`), document.fonts.load(`600 40px ${TEXT}`)]).catch(() => null)
    const [{ brush, cloud }] = await Promise.all([jobs[0].done, Promise.race([fonts, pause(2500)])])
    if (dead) return
    U.tBrush.value = pixels(brush, Math.sqrt(brush.length / 4), { repeat: true, mips: true })
    U.tCloud.value = pixels(cloud, Math.sqrt(cloud.length / 4), { mips: true })
    U.tLeaf.value = leafSheet()
    await breath()
    if (dead) return
    garden = makeGarden(q, view)
    view.value = through.texture
    inGarden.compose(garden.door.group.position, garden.door.group.quaternion, new T.Vector3(1, 1, 1))
    fit()
    dress("garden")
    renderer.setRenderTarget(post.target)
    await renderer.compileAsync(garden.scene, lens)
    if (dead) return
    say("garden")
    governor.settle(4)
    if (!running) draw(0.016)
    const born = performance.now()
    const [made, figure] = await Promise.all([jobs[1].done, jobs[2].done])
    // Let the garden finish arriving before asking anything more of the machine.
    while (!dead && phase === "garden" && performance.now() - born < 2700) await pause(120)
    if (dead) return
    land = made
    U.tHeight.value = pixels(made.heights, GRID)
    U.tOne.value = pixels(made.one, MASK)
    U.tTwo.value = pixels(made.two, MASK)
    const building = buildValley(made, renderer, q)
    for (;;) {
      const s = building.next()
      if (s.done) {
        valley = s.value
        break
      }
      await beat()
      if (dead) return
    }
    terrain = new Terrain(made.heights, made.lines, valley.solids)
    inValley.makeRotationY(GATE.turn).setPosition(GATE.x, valley.gateY, GATE.z)
    carry.copy(inGarden).invert().premultiply(inValley)
    hero = new Hero(figure, q.outline)
    bike = makeBike()
    board = makeBoard()
    const { life } = valley
    hero.onStep = (side) => {
      const i = (Math.floor(((body.z + SIZE / 2) / SIZE) * MASK) * MASK + Math.floor(((body.x + SIZE / 2) / SIZE) * MASK)) * 4,
        dusty = made.two[i + 1] / 255
      if (dusty < 0.25 && body.speed < 4) return
      const f = facing(body.yaw)
      for (let n = 0; n < (dusty > 0.25 ? 2 : 1); n++) life.puff(body.x - f.z * side * 0.1, body.y + 0.04, body.z + f.x * side * 0.1, -f.x * 0.45 + (n - 0.5) * 0.4, 0.32, -f.z * 0.45, 0.55)
    }
    valley.scene.add(hero.group, bike.group, board)
    place("start")
    animate(0.016)
    await beat()
    if (dead) return
    renderer.setRenderTarget(post.target)
    await renderer.compileAsync(valley.scene, lens)
    if (dead) return
    // One small rehearsal puts every texture and mesh on the graphics card.
    const small = new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType })
    const culled: T.Object3D[] = []
    valley.scene.traverse((o) => {
      if (o.frustumCulled) {
        o.frustumCulled = false
        culled.push(o)
      }
    })
    bike.group.visible = board.visible = true
    dress("valley")
    beyond.matrixWorld.copy(inValley)
    beyond.matrixWorldInverse.copy(inValley).invert()
    valley.update(shot.focus, shot.focus, ahead)
    renderer.shadowMap.needsUpdate = q.shadow > 0
    renderer.setRenderTarget(small)
    renderer.render(valley.scene, beyond)
    renderer.setRenderTarget(null)
    small.dispose()
    culled.forEach((o) => (o.frustumCulled = true))
    bike.group.visible = board.visible = false
    ready = true
    governor.settle(3)
    fit()
    // Then walk through the door once unseen, so the first real time is as smooth as the second.
    for (const moment of [0.5, 0.9, 1.05]) {
      await beat()
      if (dead) return
      trip = moment
      draw(0, false)
      trip = 0
    }
    if ((phase as Phase) === "waiting") depart()
  }
  load().catch(fail)

  const lost = (e: Event) => {
    e.preventDefault()
    fail(new Error("The graphics context was lost"))
  }
  canvas.addEventListener("webglcontextlost", lost)

  async function hide(during: () => void) {
    veil.style.opacity = "1"
    await pause(280)
    if (dead) return
    during()
    if (!running) draw(0.016)
    veil.style.opacity = "0"
  }
  function depart() {
    say("travelling")
    onHover(null)
    place("start")
    if (reduced.matches)
      void hide(() => {
        trip = 2
        say("valley")
      })
    else heading = 1
  }
  const near2 = new T.Vector2()
  const spot = (x: number, y: number) => near2.set((x / width) * 2 - 1, 1 - (y / height) * 2)

  return {
    quality: q.name,
    /** Which way to go, as seen by the camera. x to the right, z ahead. */
    steer(x: number, z: number) {
      input.x = x
      input.z = z
    },
    hold(what: "run" | "crouch", on: boolean) {
      input[what] = on
    },
    jump: () => (input.jump = true),
    ready: () => ready,
    /** The painted map, once there is one. */
    chart: (): Uint8ClampedArray<ArrayBuffer> | null => land?.chart ?? null,
    where: () => ({ x: body.x, z: body.z, yaw: body.yaw, view: shot.yaw }),
    run(on: boolean) {
      if (on === running || dead) return
      running = on
      cancelAnimationFrame(frame)
      if (!on) return
      last = performance.now()
      governor.settle(1)
      frame = requestAnimationFrame(tick)
    },
    resize(w: number, h: number) {
      if (!w || !h) return
      width = w
      height = h
      const dpr = Math.min(devicePixelRatio || 1, q.dpr)
      renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false)
      lens.aspect = beyond.aspect = w / h
      homeShot()
      fit()
      if (!running && garden && !dead) draw(0)
    },
    enter() {
      if (phase !== "garden") return
      if (ready) depart()
      else say("waiting")
    },
    leave() {
      if (phase !== "valley") return
      say("travelling")
      if (near) onNear((near = null))
      const back = () => {
        mode = "walk"
        input.crouch = false
        place("start")
      }
      if (reduced.matches)
        void hide(() => {
          back()
          trip = 0
          say("garden")
        })
      else if (Math.hypot(body.x - GATE.x, body.z - GATE.z) < 14 && body.z < GATE.z) heading = -1
      else
        void hide(() => {
          back()
          heading = -1
        })
    },
    go(where: Place) {
      if (phase === "valley")
        void hide(() => {
          mode = "walk"
          place(where)
        })
    },
    setHour(to: Hour) {
      hour.from = hour.k < 0.5 ? hour.from : hour.to
      hour.to = to
      hour.k = 0
      if (!running) {
        hour.k = 1
        draw(0)
      }
    },
    setOutfit(colour: string) {
      const c = new T.Color(colour)
      U.uOutfit.value.set(c.r, c.g, c.b)
      if (!running && trip > 0) draw(0)
    },
    setMode(next: Mode) {
      if (next === mode) return
      mode = next
      if (valley) for (let i = 0; i < 5; i++) valley.life.puff(body.x + Math.cos(i * 1.3) * 0.3, body.y + 0.1, body.z + Math.sin(i * 1.3) * 0.3, Math.cos(i * 1.3) * 0.7, 0.6, Math.sin(i * 1.3) * 0.7)
    },
    /** Look about, in pixels dragged. */
    orbit(dx: number, dy: number) {
      shot.yaw += dx * 0.0062
      shot.pitch = clamp(shot.pitch + dy * 0.0045, -0.32, 1.1)
      shot.held = 1.6
    },
    zoom(by: number) {
      shot.zoom = clamp(shot.zoom * Math.exp(by), 0.55, 1.9)
    },
    garden: {
      hover(x: number, y: number) {
        spot(x, y)
        pointer.x = near2.x
        pointer.y = near2.y
        const p = garden && phase === "garden" ? garden.pick(near2, lens) : null
        onHover(p)
        return p
      },
      pick: (x: number, y: number) => (garden && phase === "garden" ? garden.pick(spot(x, y), lens) : null),
      turn: (dx: number) => garden?.turn((dx / Math.min(width, height)) * 2.6),
      toggleTurn: () => garden?.toggleTurn(),
      laugh: () => garden?.laugh(),
      drag: (x: number, y: number) => garden?.drag(spot(x, y), lens),
      drop: () => garden?.drop(),
    },
    /** For screenshots and measuring while developing: jump to any moment of the trip. */
    peek(at: number) {
      trip = at
      heading = 0
      draw(0.016)
      return { ready, calls: renderer.info.render.calls, scale: governor.scale }
    },
    dispose() {
      dead = true
      running = false
      cancelAnimationFrame(frame)
      canvas.removeEventListener("webglcontextlost", lost)
      jobs.forEach((j) => j.stop())
      garden?.dispose()
      valley?.dispose()
      resetKit()
      for (const t of [U.tBrush, U.tLeaf, U.tCloud, U.tHeight, U.tOne, U.tTwo]) {
        t.value?.dispose()
        t.value = null
      }
      post.dispose()
      through.dispose()
      renderer.dispose()
    },
  }
}
export type Stage = ReturnType<typeof createStage>
