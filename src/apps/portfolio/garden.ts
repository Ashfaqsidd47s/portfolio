import * as T from "three"
import { createRng } from "@/os/kernel/rng"
import { scenery } from "./valley"
import { clamp } from "./trails"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"

export function garden(canvas: HTMLCanvasElement, targets: HTMLElement[]) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
  const { add, finish } = scenery(scene)
  const { next, pick } = createRng(502)
  const hemi = new T.HemisphereLight(0xfffdf7, 0xffdbb9, 1.87)
  const sun = new T.DirectionalLight(0xffefc9, 2.1)
  sun.position.set(-6, 11, 5)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 34 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.015
  sun.shadow.bias = -0.0004
  const lamp = new T.PointLight(0xffb349, 0, 9)
  lamp.position.set(2.43, 3.94, 0.07)
  scene.add(sun, hemi, lamp)
  const ink = "#252437",
    white = "#fff2cf",
    blue = "#2548a4",
    red = "#db412a",
    wood = "#865534",
    gold = "#ffb33a"
  function shape(parent: T.Object3D, geo: T.BufferGeometry, c: string, x: number, y: number, z: number) {
    const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: c }))
    m.position.set(x, y, z)
    m.receiveShadow = true
    m.castShadow = geo.type !== "PlaneGeometry"
    parent.add(m)
    return m
  }
  function soft(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.04,
    parent: T.Object3D = scene,
  ) {
    return shape(parent, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
  }
  function disk(c: string, x: number, y: number, z: number, r: number, h: number) {
    return shape(scene, new T.CylinderGeometry(r, r, h, 80), c, x, y, z)
  }
  function branch(c: string, a: number[], b: number[], r: number, end = r) {
    const p = new T.Vector3(...a),
      q = new T.Vector3(...b)
    const m = shape(scene, new T.CylinderGeometry(end, r, p.distanceTo(q), 9), c, 0, 0, 0)
    m.position.copy(p).lerp(q, 0.5)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize())
  }
  const textures: T.Texture[] = []
  function plate(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const surface = document.createElement("canvas")
    surface.width = 512
    surface.height = Math.round((512 * h) / w)
    paint(surface.getContext("2d")!)
    const map = new T.CanvasTexture(surface)
    map.colorSpace = T.SRGBColorSpace
    textures.push(map)
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true, side: T.DoubleSide }),
    )
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function sign(x: number, y: number, z: number, w: number, h: number, title: string) {
    soft(wood, x, y, z, w + 0.05, h + 0.05, 0.08)
    plate(scene, x, y, z + 0.045, w, h, (c) => {
      c.fillStyle = white
      c.fillRect(0, 0, 512, c.canvas.height)
      c.fillStyle = ink
      c.textAlign = "center"
      c.textBaseline = "middle"
      c.font = "bold 65px sans-serif"
      c.fillText(title, 256, c.canvas.height / 2, 480)
    })
  }
  // A garden island with a flagstone ring and a winding stone approach.
  // A soft contact shadow under the uneven flower bed.
  const floorShadow = new T.Mesh(
    new T.PlaneGeometry(13, 12),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v;void main(){gl_FragColor=vec4(.15,.11,.05,.38*(1.-smoothstep(.25,.49,distance(v,vec2(.5)))));}",
    }),
  )
  floorShadow.rotation.x = -Math.PI / 2
  floorShadow.position.set(0.19, -0.17, -0.25)
  scene.add(floorShadow)
  disk("#808142", 0, -0.097, 0, 4.69, 0.189)
  disk("#dfbf86", 0, -0.044, 0, 3.41, 0.11)
  disk(white, 0, 0.033, 0, 2.92, 0.065)
  disk(red, 0, 0.069, 0, 2.72, 0.015)
  disk("#fff3dc", 0, 0.081, 0, 2.68, 0.018)
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    add(
      "box",
      pick(["#e5ce96", "#dac092", "#edddaf"]),
      Math.sin(a) * 3.19,
      0.022,
      Math.cos(a) * 3.19,
      0.528,
      0.085,
      0.47,
      0,
      a,
    )
  }
  for (let i = 0; i < 5; i++)
    add(
      "box",
      i % 2 ? "#b7804d" : "#d8a066",
      -0.58 - 0.13 * i,
      0.067,
      3.39 + i * 0.35,
      1.78,
      0.17,
      0.331,
      0,
      -0.07 + next() * 0.18,
    )
  for (let i = 0; i < 5; i++)
    add("rock", "#d0b98e", -1.15 - i * 0.39, -0.067, 5.28 + i * 0.55, 0.66, 0.24, 0.48, 0, next())
  for (let i = 0; i < 5100; i++) {
    const a = next() * 6.29,
      r = 3.41 + next() * 1.34,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r
    if (z > 2.55 && x > -1.93 && x < 0.2) continue
    const h = 0.07 + next() * 0.32
    add(
      "grass",
      pick(["#759332", "#83b437", "#ced559", "#538336"]),
      x,
      h * 0.4,
      z,
      0.075,
      h,
      0.06,
      next() - 0.5,
      a,
    )
    if (i % 13 === 0) {
      const col = pick([white, "#fffefa", "#eda8aa", "#a6a5ec"])
      for (let j = 0; j < 5; j++)
        add("rock", col, x + 0.052 * Math.cos(j * 1.257), h, z + 0.052 * Math.sin(j * 1.257), 0.079, 0.063, 0.079)
      add("rock", gold, x, h + 0.02, z, 0.069, 0.068, 0.069)
    }
  }
  for (let i = 0; i < 64; i++) {
    const a = (next() - 0.5) * 4.19,
      r = 4.1 + next() * 0.48,
      x = Math.sin(a) * r,
      z = -Math.cos(a) * r,
      h = 0.23 + next() * 0.56
    for (let j = 0; j < 34; j++)
      add(
        "rock",
        pick(["#497024", "#5b912c", "#365f28", "#86ad3e"]),
        x + next() * 0.56,
        0.15 + next() * h,
        z + next() * 0.5,
        0.38,
        0.39,
        0.38,
        next(),
        a,
      )
  }
  // Branches carry clusters of sunlit leaves.
  branch("#644330", [-3.25, -0.12, -1.36], [-3.02, 2.75, -1.49], 0.47, 0.22)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      x = -3.12 + Math.sin(a) * 1.73,
      y = 4.31 + next() * 1.5,
      z = -1.25 + Math.cos(a) * 1.28
    branch(pick(["#704535", "#5c3925"]), [-3.14, 1.65 + next(), -1.43], [x, y, z], 0.179, 0.062)
    for (let j = 0; j < 490; j++) {
      const t = next() * 6.29,
        v = next() * 2 - 1,
        r = 0.26 + 0.95 * next() ** 0.34,
        u = r * Math.sqrt(1 - v * v)
      const col =
        v + next() * 0.5 > 0.56
          ? pick(["#93b33f", "#5c902a", "#b8c642", "#658631"])
          : pick(["#305821", "#28481f", "#336122", "#527d29"])
      add(
        "rock",
        col,
        x + Math.sin(t) * u,
        y + v * r,
        z + Math.cos(t) * u,
        0.106 + next() * 0.19,
        0.069 + next() * 0.13,
        0.179,
        next() * 3,
        t,
        next() * 3,
      )
    }
  }
  // Rope swing, fence and sign along the tree side.
  branch("#69412a", [-3.12, 1.85, -1.38], [-5.66, 2.38, -0.94], 0.148, 0.072)
  for (const x of [-5.32, -4.67]) branch("#7d5536", [x, 2.19, -1.026], [x, 0.419, -1.035], 0.014)
  soft("#b47948", -5, 0.414, -1.035, 0.905, 0.083, 0.35)
  soft("#815536", -4.37, 0.48, 0.93, 0.094, 1.11, 0.086)
  sign(-4.37, 1.043, 0.96, 1.028, 0.51, "Doon  ·  0 km")
  for (let i = 0; i < 4; i++) {
    const z = 0.2 + i * 0.69,
      x = -3.91 + i * 0.145
    soft(wood, x, 0.41, z, 0.118, 0.842, 0.12)
    if (i) for (const h of [0.27, 0.63]) branch(wood, [x, h, z], [x - 0.145, h, z - 0.69], 0.041)
  }
  for (let i = 0; i < 120; i++) {
    const a = next() * 6.283,
      r = 4.69 + next() * 0.35,
      x = r * Math.sin(a),
      z = r * Math.cos(a)
    if (x > -2 && x < 0.2 && z > 2) continue
    const w = next() * 0.58 + 0.14
    add("rock", pick(["#9d916f", "#79744e", "#92964c", "#6d8836"]), x, -0.03, z, w, w * 0.69, w * 0.85, next(), a)
  }
  for (let i = 0; i < 1750; i++) {
    const a = next() * 6.283,
      r = 4.25 + next() * 0.62,
      x = r * Math.sin(a),
      z = r * Math.cos(a)
    if (x > -2 && x < 0.2 && z > 2) continue
    const h = next() * 0.23 + 0.074
    add("rock", pick(["#3e6c21", "#597c32", "#6b9531", "#718738"]), x, h * 0.52, z, 0.106, h, 0.126, next(), a)
  }
  // Street light
  branch(ink, [3.28, 0, -1.38], [3.28, 4.29, -1.38], 0.093, 0.062)
  branch(ink, [3.3, 4.21, -1.38], [2.56, 4.39, -1.38], 0.039)
  branch(ink, [2.56, 4.39, -1.38], [2.56, 4.11, -1.38], 0.025)
  branch(ink, [3.28, 3.37, -1.38], [2.87, 4.26, -1.38], 0.026)
  disk(ink, 3.28, 0.28, -1.38, 0.16, 0.43)
  shape(scene, new T.CylinderGeometry(0.015, 0.234, 0.228, 6), ink, 2.56, 4.074, -1.38)
  const glass = shape(scene, new T.CylinderGeometry(0.16, 0.11, 0.386, 6), "#ffe598", 2.56, 3.774, -1.38)
  disk(ink, 2.56, 3.57, -1.38, 0.119, 0.056)
  // Work desk with CRT, speakers, keyboard and drawers.
  add("patch", "#d5bc9f", 0, 0.094, -0.29, 3.34, 1, 1.79)
  soft(blue, 0, 1.29, -0.34, 2.87, 0.127, 1.56)
  for (const z of [-0.91, 0.23])
    for (const s of [-1, 1]) add("pole", ink, -1.09 + s * 0.105, 0.69, z, 0.072, 1.23, 0.072, s * 0.18)
  soft("#4d5780", 0.914, 0.67, -0.33, 0.835, 1.18, 1.25)
  for (let i = 0; i < 3; i++) {
    soft("#d3def1", 0.914, 0.318 + i * 0.36, 0.319, 0.743, 0.324, 0.067)
    soft(red, 0.914, 0.318 + i * 0.36, 0.396, 0.095, 0.095, 0.109)
  }
  soft("#a9abcd", 0, 1.42, -0.61, 1.02, 0.135, 0.75)
  soft("#ebdec8", 0, 1.933, -0.61, 0.988, 0.905, 0.75, 0.105)
  soft(ink, 0, 1.945, -0.231, 0.829, 0.692, 0.073, 0.067)
  plate(scene, 0, 1.951, -0.19, 0.737, 0.588, (c) => {
    c.fillStyle = "#1a335e"
    c.fillRect(0, 0, 512, 460)
    c.fillStyle = "#9af8cf"
    c.font = "bold 48px monospace"
    c.fillText("> hello, world", 30, 113)
    c.fillText("  ~/ashfaq", 34, 208)
    c.fillStyle = "#ffbc54"
    c.fillText("> _", 30, 321)
  })
  for (const s of [-1, 1]) {
    soft("#172c65", 0.678 * s, 1.624, -0.61, 0.237, 0.534, 0.396)
    for (const h of [1.54, 1.734]) add("pole", ink, 0.678 * s, h, -0.399, 0.155, 0.044, 0.155, 0, 0, Math.PI / 2)
  }
  soft(white, -0.02, 1.385, 0.174, 0.938, 0.06, 0.318)
  for (let i = 0; i < 30; i++)
    add("box", "#626079", -0.42 + (i % 10) * 0.089, 1.421, 0.087 + Math.floor(i / 10) * 0.087, 0.07, 0.025, 0.064)
  soft("#ede5d2", 0.676, 1.409, 0.165, 0.161, 0.119, 0.218)
  for (let i = 0; i < 4; i++)
    add(
      "box",
      ["#dc5a2b", white, "#164e78", gold][i],
      -0.948,
      1.405 + i * 0.071,
      0.14,
      0.51,
      0.068,
      0.438,
      0,
      i * 0.14,
    )
  // Chair has its own movable transform.
  const chair = new T.Group()
  scene.add(chair)
  chair.position.set(-0.447, 0.107, 1.088)
  soft(ink, 0, 0.415, 0, 0.099, 0.782, 0.099, 0.04, chair)
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257
    soft(ink, Math.sin(a) * 0.216, 0.143, Math.cos(a) * 0.216, 0.067, 0.065, 0.477, 0.02, chair).rotation.y = a
    soft(ink, Math.sin(a) * 0.43, 0.076, Math.cos(a) * 0.43, 0.137, 0.146, 0.115, 0.049, chair)
  }
  soft(ink, 0, 0.94, 0.359, 0.104, 0.68, 0.09, 0.02, chair)
  soft(red, 0, 0.732, 0, 0.885, 0.21, 0.77, 0.1, chair)
  soft("#a92231", 0, 1.171, 0.391, 0.847, 0.476, 0.177, 0.085, chair)
  soft("#df5131", 0, 1.198, 0.432, 0.794, 0.374, 0.125, 0.061, chair)
  chair.rotation.y = -0.21
  // Radio and wooden crate.
  for (let i = 0; i < 4; i++)
    add("box", i % 2 ? wood : "#a46a39", 2.68, 0.123 + i * 0.158, 1.22, 1.39, 0.143, 0.804)
  soft("#d53922", 2.68, 1.083, 1.22, 1.338, 0.774, 0.489, 0.084)
  soft(ink, 2.68, 1.646, 1.22, 1.03, 0.076, 0.084)
  for (const s of [-1, 1]) {
    soft(ink, 2.68 + s * 0.485, 1.535, 1.22, 0.068, 0.224, 0.072)
    for (const [size, z, col] of [
      [0.484, 1.468, white],
      [0.416, 1.49, ink],
      [0.158, 1.524, red],
    ] as const)
      add("pole", col, 2.68 + s * 0.372, 1.028, z, size, 0.044, size, 0, 0, Math.PI / 2)
  }
  soft(white, 2.68, 1.091, 1.479, 0.269, 0.188, 0.048)
  for (let i = 0; i < 5; i++) add("box", white, 2.41 + i * 0.139, 1.478, 1.34, 0.104, 0.068, 0.077)
  soft(white, 2.12, 0.37, 3.36, 0.71, 0.859, 0.217, 0.105)
  soft(gold, 2.12, 0.777, 3.36, 0.73, 0.223, 0.232, 0.09)
  plate(scene, 2.12, 0.369, 3.48, 0.69, 0.55, (c) => {
    c.fillStyle = ink
    c.textAlign = "center"
    c.font = "bold 83px sans-serif"
    c.fillText("Dehradun", 256, 133, 490)
    c.font = "bold 147px sans-serif"
    c.fillText("0 km", 256, 321)
  })
  // Swifts above the lamp
  for (let i = 0; i < 4; i++) {
    const x = 0.86 + i * 0.71,
      y = 5.1 + Math.sin(i * 2) * 0.45
    for (const s of [-1, 1]) {
      branch("#694838", [x, y, -2.5], [x + s * 0.114, y + 0.093, -2.5], 0.018, 0.023)
      branch("#694838", [x + s * 0.114, y + 0.093, -2.5], [x + s * 0.255, y + 0.061, -2.5], 0.024, 0.004)
    }
  }
  // Hinged arched portal with hand-lettered panels and a brass knob.
  const door = new T.Group()
  door.position.set(-3.32, 0.048, 2.72)
  scene.add(door)
  const arch = (c: string, r: number, z: number, parent: T.Group | T.Scene, x: number) => {
    const s = new T.Shape()
    s.moveTo(-r, 0)
    s.lineTo(-r, 1.277)
    s.absarc(0, 1.277, r, Math.PI, 0, true)
    s.lineTo(r, 0)
    s.closePath()
    return shape(
      parent,
      new T.ExtrudeGeometry(s, { depth: 0.093, bevelThickness: 0.026, bevelSize: 0.023, bevelSegments: 3 }),
      c,
      x,
      0.015,
      z,
    )
  }
  arch("#c24d26", 0.85, 2.468, scene, -2.656)
  arch(gold, 0.753, 2.594, scene, -2.656)
  arch("#ffeaba", 0.684, 2.632, scene, -2.656)
  arch("#117b77", 0.661, 0, door, 0.663)
  plate(door, 0.662, 0.965, 0.136, 1.286, 1.886, (c) => {
    const h = c.canvas.height
    for (let i = 1; i < 7; i++) {
      c.fillStyle = "#12344243"
      c.fillRect(i * 73, 148, 5, h - 148)
    }
    c.textAlign = "center"
    c.font = "1000 105px sans-serif"
    c.lineWidth = 15
    c.strokeStyle = "#302443"
    for (const [i, word] of ["HELLO", "WORLD"].entries()) {
      c.strokeText(word, 256, 278 + 107 * i, 466)
      c.fillStyle = "#ffc251"
      c.fillText(word, 256, 278 + 107 * i, 466)
    }
    for (const [i, word] of ["✦", "</>", "☀", "JS", "▲"].entries()) {
      const x = 101 + (i % 3) * 143,
        y = 488 + Math.floor(i / 3) * 133
      c.fillStyle = white
      c.beginPath()
      c.arc(x, y, 60, 0, 7)
      c.fill()
      c.fillStyle = ["#da4937", "#274673", "#e1a22b", "#4c5b38", "#aa4338"][i]
      c.beginPath()
      c.arc(x, y, 52, 0, 7)
      c.fill()
      c.fillStyle = white
      c.font = "bold 46px sans-serif"
      c.fillText(word, x, y + 14)
    }
  })
  soft(gold, 1.19, 0.441, 0.211, 0.142, 0.142, 0.161, 0.07, door)
  sign(-2.646, 2.337, 2.633, 1.56, 0.38, "Enter My World")
  for (const s of [-1, 1]) add("pole", wood, -2.646 + s * 0.348, 2.122, 2.633, 0.048, 0.29, 0.048)
  finish()
  scene.traverse((m) => {
    if (m instanceof T.InstancedMesh) {
      m.receiveShadow = true
      m.castShadow = m.geometry.type === "BoxGeometry" || m.geometry.type === "CylinderGeometry"
    }
  })
  const focus = new T.Vector3(),
    anchor = new T.Vector3()
  let yaw = canvas.clientWidth > canvas.clientHeight ? -0.245 : 0,
    progress = 0,
    unit = 1
  // Keep at most one unfinished garden frame in the GPU queue. On slower
  // devices keep the latest pointer position instead of replaying a backlog.
  const gl = renderer.getContext() as WebGL2RenderingContext
  let fence: WebGLSync | null = null
  let pending = 0
  function draw() {
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    if (fence) {
      const status = gl.clientWaitSync(fence, 0, 0)
      if (status === gl.TIMEOUT_EXPIRED) {
        pending = requestAnimationFrame(draw)
        return
      }
      gl.deleteSync(fence)
      fence = null
    }
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    unit = Math.min(w / 8.03, h / 12.8)
    const turn = yaw * (1 - progress)
    camera.left = -w / (2 * unit)
    camera.right = -camera.left
    camera.top = h / (2 * unit)
    camera.bottom = -camera.top
    camera.zoom = 1 + progress ** 3 * 9
    camera.updateProjectionMatrix()
    focus.set(-2.65 * progress, 2.05 - 1.03 * progress, 2.73 * progress)
    camera.position.set(Math.sin(turn) * 17, 7.66 * (1 - progress) + 0.64, Math.cos(turn) * 17).add(focus)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    door.rotation.y = -1.81 * Math.min(1, progress * 2.7)
    const coords = [
      [-2.656, 1.14, 2.76, 1.86, 2.46],
      [chair.position.x, 0.91, chair.position.z, 1.16, 1.68],
      [2.56, 3.69, -1.38, 1.32, 1.23],
      [2.68, 1.1, 1.22, 1.52, 1.3],
    ]
    if (!progress)
      coords.forEach(([x, y, z, a, b], i) => {
        anchor.set(x, y, z).project(camera)
        const el = targets[i]
        el.style.left = (anchor.x + 1) * 50 + "%"
        el.style.top = (1 - anchor.y) * 50 + "%"
        el.style.width = a * unit + "px"
        el.style.height = b * unit + "px"
      })
    canvas.parentElement!.style.setProperty("--u", unit + "px")
    renderer.render(scene, camera)
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio, Math.sqrt(1070000 / (w * h))))
    renderer.setSize(w, h, false)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return {
    night(value: boolean) {
      hemi.intensity = value ? 0.48 : 1.87
      hemi.color.set(value ? 0x8ebbff : 0xfffdf7)
      sun.intensity = value ? 0.57 : 2.1
      sun.color.set(value ? 0x809eff : 0xffefc9)
      lamp.intensity = value ? 24 : 0
      glass.material.emissive.set(value ? 0xffc553 : 0x634001)
      draw()
    },
    turn(delta: number) {
      yaw -= (delta / unit) * 0.245
      draw()
    },
    move(dx: number, dy: number) {
      const a = dx / unit,
        b = (dy / unit) * 2.25
      chair.position.x = clamp(chair.position.x + a * Math.cos(yaw) + b * Math.sin(yaw), -3.15, 3.15)
      chair.position.z = clamp(chair.position.z - a * Math.sin(yaw) + b * Math.cos(yaw), -2.68, 3.49)
      draw()
    },
    open(t: number) {
      progress = t
      draw()
    },
    dispose() {
      cancelAnimationFrame(pending)
      if (fence) gl.deleteSync(fence)
      observer.disconnect()
      textures.forEach((m) => m.dispose())
      const freed = new Set<T.Material | T.BufferGeometry>()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          freed.add(o.geometry)
          freed.add(o.material)
          if (o instanceof T.InstancedMesh) o.dispose()
        }
      })
      freed.forEach((m) => m.dispose())
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
