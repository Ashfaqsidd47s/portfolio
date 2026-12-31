import { landscape, meadow, noise } from "./landscape"
import panorama from "./range.webp"
import * as T from "three"
import { createRng } from "@/os/kernel/rng"
import { booth, bridges, floor, riverZ, roadDistance, trails, type Obstacle } from "./trails"

// Static props share a handful of draw calls, even in the denser forests.
export function scenery(scene: T.Scene) {
  const base = {
    box: new T.BoxGeometry(),
    rock: new T.IcosahedronGeometry(0.5),
    speck: new T.OctahedronGeometry(0.5),
    grass: new T.ConeGeometry(0.5, 1, 3, 1, true),
    pine: new T.ConeGeometry(0.5, 1, 7),
    pole: new T.CylinderGeometry(0.5, 0.5, 1, 6),
    patch: new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2),
  }
  type Shape = keyof typeof base
  const batches = new Map<string, { shape: Shape; instances: { matrix: T.Matrix4; color: T.Color }[] }>()
  const dummy = new T.Object3D()
  function add(
    shape: Shape,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.set(rx, ry, rz)
    dummy.updateMatrix()
    const key = ["grass", "speck", "rock", "pine", "pole"].includes(shape)
      ? shape + ":" + Math.floor(x / 22) + ":" + Math.floor(z / 22)
      : shape
    if (!batches.has(key)) batches.set(key, { shape, instances: [] })
    batches.get(key)!.instances.push({ matrix: dummy.matrix.clone(), color: new T.Color(c) })
  }
  function finish() {
    const mat = new T.MeshLambertMaterial()
    for (const { shape: key, instances } of batches.values()) {
      const mesh = new T.InstancedMesh(base[key], mat, instances.length)
      instances.forEach((p, i) => {
        mesh.setMatrixAt(i, p.matrix)
        mesh.setColorAt(i, p.color)
      })
      scene.add(mesh)
    }
  }
  return { add, finish }
}

export function buildValley(scene: T.Scene, loaded: () => void) {
  const { next, pick, int } = createRng(519)
  const { add, finish } = scenery(scene)
  const trees: Obstacle[] = []
  const timber = "#60352d"
  scene.fog = new T.FogExp2(0xc5e2ed, 0.0043)
  scene.background = new T.Color(0x99d2ee)
  const range = new T.TextureLoader().load(panorama, loaded)
  range.colorSpace = T.SRGBColorSpace
  const sky = new T.Mesh(
    new T.SphereGeometry(240, 32, 24),
    new T.ShaderMaterial({
      uniforms: { range: { value: range } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform sampler2D range; varying vec3 v;
    void main(){
      vec3 n=normalize(v);
      // Keep the peaks large in front. Fold the mirrored UVs before the
      // texture lookup so the rear meridian has continuous mip derivatives.
      float angle=atan(n.x,-n.z);
      float u=.5+angle*mix(.465,.318309886,smoothstep(1.,3.14159265,abs(angle)));
      vec2 uv=vec2(1.-abs(mod(u,2.)-1.),(n.y+.045)*2.16);
      gl_FragColor=texture2D(range,uv);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.008,.109,.439),smoothstep(.935,1.07,uv.y));
      #include <colorspace_fragment>
    }`,
    }),
  )
  scene.add(sky)
  scene.add(new T.HemisphereLight(0xfffaf6, 0xbec9e0, 1.7))
  const sun = new T.DirectionalLight(0xffefd9, 2.44)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 2, far: 72 })
  sun.shadow.normalBias = 0.024
  sun.shadow.bias = -0.00035
  scene.add(sun, sun.target)
  const clock = landscape(scene, add)
  meadow(scene, clock)
  // One continuous terrain grid, cut away for the stream.
  const ground = new T.PlaneGeometry(112, 124, 112, 124).rotateX(-Math.PI / 2)
  const pos = ground.getAttribute("position"),
    tints = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    pos.setY(i, Math.abs(z - riverZ) < 3 ? -1 : floor(x, z))
    const tint = new T.Color("#155530").lerp(
      new T.Color("#69a83b"),
      0.25 + 0.39 * noise(x * 0.41, z * 0.3) + next() * 0.21,
    )
    if (Math.abs(z - riverZ) <= 3) tint.set("#ccaa7b")
    tints.push(tint.r, tint.g, tint.b)
  }
  ground.setAttribute("color", new T.Float32BufferAttribute(tints, 3))
  ground.computeVertexNormals()
  const turf = new T.Mesh(ground, new T.MeshLambertMaterial({ vertexColors: true }))
  turf.receiveShadow = true
  scene.add(turf)
  add("box", "#26b8c1", 0, -0.18, riverZ, 138, 0.22, 6.1)
  for (const x of bridges) {
    for (let j = -8; j <= 8; j++)
      add("box", pick(["#a56339", "#bc7542", "#cc8a55"]), x, 0.16, riverZ + j * 0.39, 4, 0.21, 0.369)
    for (const side of [-1, 1]) {
      for (const j of [-3, -1, 1, 3]) add("box", timber, x + side * 1.92, 0.61, riverZ + j, 0.18, 1.2, 0.18)
      add("box", timber, x + side * 1.92, 1.05, riverZ, 0.18, 0.14, 6.5)
    }
  }
  for (let i = 0; i < 120; i++) {
    const x = int(-39, 39),
      z = riverZ + pick([-1, 1]) * (2.35 + next() * 0.75)
    if (roadDistance({ x, z }) > 2.6)
      add("rock", pick(["#909493", "#807d72"]), x, 0.15, z, 0.3 + next(), 0.35 + next() * 0.6, 0.8)
  }
  // Follow the ground with a continuous strip. A shared cross-section keeps
  // shoulders, paint and asphalt joined through the bends.
  const road = new T.BufferGeometry()
  const points: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const widths = [-2.09, -1.85, -1.68, -1.535, -1, -0.039, 0.039, 1, 1.535, 1.68, 1.85, 2.09]
  for (const line of trails) {
    const curve = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(p.x, 0, p.z)))
    const count = Math.ceil(curve.getLength() * 4)
    for (let j = 0; j <= count; j++) {
      const pt = curve.getPointAt(j / count)
      const tangent = curve.getTangentAt(j / count)
      const inStream = Math.abs(pt.z - riverZ) < 2.83
      if (j % 12 === 0 && !inStream) {
        const x = pt.x + 2.37 * tangent.z,
          z = pt.z - 2.37 * tangent.x
        add("box", "#eee6d9", x, floor(x, z) + 0.36, z, 0.098, 0.75, 0.119)
        add("box", "#d89939", x, floor(x, z) + 0.66, z, 0.102, 0.108, 0.121)
      }
      for (let k = 1; k < widths.length; k++) {
        const paint = (k === 3 || k === 9) && j % 12 < 6
        const c = new T.Color(
          paint ? "#fffdf3" : k === 6 ? "#ffab28" : k === 1 || k === 11 ? "#a59374" : "#535666",
        )
        const idx = points.length / 3
        for (const side of [widths[k - 1], widths[k]]) {
          const x = pt.x + side * tangent.z,
            z = pt.z - side * tangent.x
          // Ease the roadbed down onto the timber deck at both abutments.
          const lift = T.MathUtils.smoothstep(Math.abs(z - riverZ), 3, 4.5)
          points.push(x, floor(x, z) + 0.036 + 0.032 * lift, z)
          const light = 0.54 + noise(x * 0.87, z * 0.78) * 0.54 + noise(x * 2, z * 1.95) * 0.44
          colors.push(c.r * light, c.g * light, c.b * light)
        }
        if (j && !inStream) {
          const prev = idx - 2 * (widths.length - 1)
          faces.push(prev, prev + 1, idx, idx, prev + 1, idx + 1)
        }
      }
    }
  }
  road.setIndex(faces)
  road.setAttribute("position", new T.Float32BufferAttribute(points, 3))
  road.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
  road.computeVertexNormals()
  const asphalt = new T.Mesh(road, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  asphalt.receiveShadow = true
  scene.add(asphalt)
  // Walk up to the curtain from the south.
  const y0 = floor(booth.x, booth.z)
  function wall(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    add("box", c, booth.x + x, y0 + y, booth.z + z, w, h, d)
  }
  wall("#efdabe", 0, -0.18, 0, 4.45, 0.54, 2.4)
  wall("#fff3df", 0, 1.35, -1.1, 4.4, 2.7, 0.14)
  wall("#b85234", 0, 0.51, -0.99, 4.4, 0.84, 0.1)
  wall("#fff0d5", 0, 2.7, 0, 4.62, 0.2, 2.6)
  wall("#c85631", 0, 2.81, 0, 4.68, 0.075, 2.68)
  wall("#447782", 1.05, 1.1, -0.93, 0.88, 2.08, 0.14)
  wall("#56372f", -0.7, 1.96, -0.15, 2.22, 0.053, 0.052)
  for (const side of [-1, 1]) {
    wall("#fff6dc", 2.16 * side, 1.34, 0, 0.13, 2.68, 2.4)
    for (let i = 0; i < 5; i++)
      wall(i % 2 ? "#ffaa40" : "#ef5d29", side * (2.04 - 0.102 * i), 1.34, 1.1, 0.106, 2.54, 0.16 + (i % 2) * 0.09)
  }
  for (const [i, c] of ["#254564", "#b83524", "#428159"].entries()) {
    wall(c, -1.41 + i * 0.43, 1.5, -0.14, 0.38, 0.67, 0.14)
    wall(c, -1.41 + i * 0.43, 1.71, -0.14, 0.52, 0.18, 0.14)
    wall("#79432b", -1.41 + i * 0.43, 1.87, -0.14, 0.03, 0.18, 0.03)
  }
  wall("#cc5c37", 0, 0.11, 0.39, 2.76, 0.045, 1.21)
  for (let i = 0; i < 6; i++) wall("#ffeab1", -1.25 + i * 0.5, 0.14, 0.83, 0.24, 0.018, 0.071)
  for (const s of [-1, 1]) {
    wall("#994637", s * 2.19, 1.34, 1.2, 0.11, 2.65, 0.12)
    wall("#ffcc59", s * 1.83, 1.29, 1.25, 0.52, 0.105, 0.05)
    wall("#539a85", s * 2.23, 1.36, 0, 0.055, 2.64, 2.21)
  }
  wall("#69402b", 1.05, 1.15, -1.007, 1, 2.27, 0.18)
  wall("#d8a142", 0.728, 1.11, -0.828, 0.062, 0.06, 0.041)
  for (let i = 0; i < 23; i++) {
    const x = (i - 11) * 0.166
    const y = 2.31 + 0.079 * x * x
    wall("#6a4734", x, y, 0.93, 0.17, 0.016, 0.019)
    if (i % 3 === 1) add("rock", "#ffe19c", booth.x + x, y0 + y - 0.059, booth.z + 0.93, 0.073, 0.112, 0.073)
  }
  const label = document.createElement("canvas")
  label.width = 512
  label.height = 108
  const ctx = label.getContext("2d")!
  ctx.fillStyle = "#493531"
  ctx.fillRect(0, 0, 512, 108)
  ctx.fillStyle = "#fff2d5"
  ctx.fillRect(6, 6, 500, 96)
  ctx.fillStyle = "#493531"
  ctx.font = "bold 58px sans-serif"
  ctx.textAlign = "center"
  ctx.fillText("Dressing Room", 256, 75)
  const map = new T.CanvasTexture(label)
  map.colorSpace = T.SRGBColorSpace
  const sign = new T.Mesh(new T.PlaneGeometry(2.85, 0.6), new T.MeshBasicMaterial({ map }))
  sign.position.set(booth.x, y0 + 2.98, booth.z + 1.35)
  scene.add(sign)
  for (let i = 0; i < 590; i++) {
    const x = next() * 110 - 55,
      z = next() * 109 - 55,
      y = floor(x, z)
    if (Math.abs(z - riverZ) < 3.7 || (x > -15 && x < 14 && z > -26 && z < 43) || roadDistance({ x, z }) < 4.8)
      continue
    if (Math.abs(x) < 23 && z < 29 && z > -45 && next() < 0.76) continue
    const h = (1.4 + next() * 4.8) * (z < -22 ? 0.58 : 1)
    add("pole", timber, x, y + h * 0.14, z, h * 0.062, h * 0.48, h * 0.062)
    const colors = pick([
      ["#145757", "#257469", "#409061"],
      ["#1a4945", "#246153", "#357955"],
      ["#326253", "#4f8655", "#719f56"],
    ])
    if (i % 3 || z > 0) {
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4
        add(
          "rock",
          colors[j % 3],
          x + Math.sin(a) * h * 0.15,
          y + h * (0.54 + 0.029 * j),
          z + Math.cos(a) * h * 0.15,
          h * 0.39,
          h * 0.38,
          h * 0.4,
          0.23,
          a,
        )
      }
    } else {
      for (let j = 0; j < 33; j++) {
        const a = j * 2.4,
          t = j / 33,
          r = h * (0.18 - 0.155 * t)
        add(
          "rock",
          colors[Math.floor(t * 3)],
          x + Math.sin(a) * r * 0.83,
          y + h * (0.29 + 0.66 * t),
          z + Math.cos(a) * r * 0.83,
          r * 1.55,
          h * 0.071,
          r * 2.35,
          0.09,
          a,
          0.32,
        )
      }
    }
    if (Math.abs(x) < 24 && Math.abs(z - 6) < 33) {
      trees.push({ x, z, r: 0.78 })
    }
  }
  for (let i = 0; i < 9700; i++) {
    const x = next() * 46 - 23,
      z = next() * 62 - 25,
      y = floor(x, z)
    if (Math.abs(z - riverZ) < 3.22 || roadDistance({ x, z }) < 2.16) continue
    const h = 0.21 + next() * 0.24

    if (i % 19 === 0) {
      const color = pick(["#fff9dc", "#fffefa", "#ffe370", "#eed2fa"])
      for (let j = 0; j < 5; j++) {
        const a = j * 1.257
        add("speck", color, x + Math.cos(a) * 0.048, y + h * 0.83, z + Math.sin(a) * 0.048, 0.087, 0.062, 0.09)
      }
      add("speck", "#ffb20b", x, y + h * 0.83 + 0.017, z, 0.066, 0.067, 0.066)
    }
    if (i % 210 === 0) add("rock", "#959781", x, y, z, 0.4, 0.3, 0.55)
  }
  // Bake woodland shade into the terrain without a live shadow pass.
  const attr = ground.getAttribute("color")
  function shadow(x: number, z: number, rx: number, rz: number) {
    for (let u = Math.floor(x - rx); u <= x + rx; u++)
      for (let t = Math.floor(z - rz); t <= z + rz; t++) {
        const d = ((u - x) / rx) ** 2 + ((t - z) / rz) ** 2
        if (d > 1) continue
        const i = (t + 62) * 113 + u + 56
        const f = 1 - 0.52 * (1 - d * d)
        attr.setXYZ(i, attr.getX(i) * f, attr.getY(i) * f, attr.getZ(i) * (0.4 + 0.6 * f))
      }
  }
  for (const tree of trees) if (tree.r < 0.8) shadow(tree.x + 0.6, tree.z - 0.4, 2.3, 1.8)

  shadow(booth.x, booth.z, 4, 2.2)
  finish()
  const ripples = new T.InstancedMesh(
    new T.BoxGeometry(0.72, 0.02, 0.055),
    new T.MeshBasicMaterial({ color: "#b4f6ef" }),
    90,
  )
  for (let i = 0; i < 90; i++)
    ripples.setMatrixAt(i, new T.Matrix4().makeTranslation(int(-40, 40), -0.056, riverZ + next() * 5 - 2.5))
  scene.add(ripples)
  scene.traverse((o) => {
    if (o instanceof T.InstancedMesh && o.geometry.type === "BoxGeometry") {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return { trees, ripples, sky, range, map, sun, clock }
}
