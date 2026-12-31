import * as T from "three"
import { createRng } from "@/os/kernel/rng"
import { booth, floor, riverZ, roadDistance, start, distance, clamp } from "./trails"
import type { scenery } from "./valley"

type Scatter = ReturnType<typeof scenery>["add"]
const hash = (i: number, j: number) => {
  const f = Math.sin(i * 143.85 + j * 397.1) * 45614.875
  return f - Math.floor(f)
}
const mix = (a: number, b: number, x: number) => a + (b - a) * x
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j
  return mix(
    mix(hash(i, j), hash(i + 1, j), u * u * (3 - 2 * u)),
    mix(hash(i, j + 1), hash(i + 1, j + 1), u * u * (3 - 2 * u)),
    v * v * (3 - 2 * v),
  )
}
// The high, forested rim sits behind a second, steeper layer of exposed stone.
export function landscape(scene: T.Scene, add: Scatter) {
  const { next, pick } = createRng(764)
  function ridge(x: number, z: number) {
    const r = Math.hypot(x, z - 6)
    return (
      -3.3 +
      Math.max(0, r - 32) *
        (0.265 + 0.048 * Math.sin(x * 0.039 + z * 0.016) + 0.088 * noise(x * 0.062, z * 0.072)) +
      1.7 * noise(x * 0.23, z * 0.26) +
      0.5 * noise(x * 0.69, z * 0.58)
    )
  }
  const hill = new T.PlaneGeometry(250, 250, 176, 176).rotateX(-Math.PI / 2)
  const hillPos = hill.attributes.position,
    colors = []
  for (let i = 0; i < hillPos.count; i++) {
    const x = hillPos.getX(i),
      z = hillPos.getZ(i)
    const y = ridge(x, z)
    hillPos.setY(i, y)
    const color = new T.Color("#285732").lerp(
      new T.Color("#87b942"),
      0.52 * noise(x * 0.065, z * 0.071) + 0.3 * noise(x * 0.25, z * 0.24) + 0.14 * next(),
    )
    colors.push(color.r, color.g, color.b)
  }
  hill.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
  hill.computeVertexNormals()
  scene.add(new T.Mesh(hill, new T.MeshLambertMaterial({ vertexColors: true })))
  // Distant tree silhouettes with a light-facing and shaded side.
  const canopy = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.5),
    new T.MeshLambertMaterial({ flatShading: true }),
    6400,
  )
  const dummy = new T.Object3D()
  for (let i = 0; i < canopy.count; i++) {
    const a = next() * 6.284,
      r = 45 + next() * 77,
      x = Math.sin(a) * r,
      z = 6 - Math.cos(a) * r
    const h = 0.32 + next() * 1.63
    dummy.position.set(x, ridge(x, z) + h * 0.21, z)
    dummy.scale.set(h * 0.65, h, h * 0.67)
    dummy.rotation.set(0.06, a, 0.08)
    dummy.updateMatrix()
    canopy.setMatrixAt(i, dummy.matrix)
    canopy.setColorAt(i, new T.Color(pick(["#35743a", "#225641", "#285d38", "#345927", "#528339"])))
  }
  scene.add(canopy)
  const rock = new T.PlaneGeometry(1, 1, 199, 48),
    pos = rock.attributes.position,
    tones = []
  const fallX = -12
  function lip(x: number) {
    return (
      11 +
      Math.max(0, -x - 18) * 0.42 +
      2.9 * Math.sin(x * 0.104) +
      2.7 * noise(x * 0.25, 11) +
      0.94 * noise(x * 1.1, 7)
    )
  }
  function faceZ(x: number, t: number) {
    const fissure = Math.min(1, Math.abs(x - fallX) * 0.39)
    const bands =
      noise(x * 0.17 + t * 2, t * 3) * 5 + noise(x * 0.47 - t * 5, t * 11) * 1.7 + noise(x * 1.32, t * 24) * 0.65
    return -52 + 8 * t + Math.sin(x * 0.18) * 3 + (bands + 3) * fissure + Math.max(0, -x - 44) * 0.64
  }
  for (let j = 0; j <= 48; j++)
    for (let i = 0; i < 200; i++) {
      const t = j / 48,
        x = -84 + i * 0.76 + (next() - 0.5) * 0.29,
        y = lip(x) * (1 - t) - 2 * t + next() * 0.41,
        z = faceZ(x, t)
      pos.setXYZ(j * 200 + i, x, y, z)
      const stone =
        noise(0.3 * x + 0.35 * y, y * 0.59) * 0.45 + 0.3 * noise(x * 0.85 - y * 0.87, y * 0.73) + 0.19 * next()
      const tint = new T.Color("#373848").lerp(new T.Color("#c0ada1"), stone)
      if ((t < 0.036 || t > 0.77 || Math.abs(t - 0.39) < 0.041) && noise(x * 0.33, t * 5) > 0.34)
        tint.set(pick(["#71a33a", "#749647", "#91ad4f"]))
      tones.push(tint.r, tint.g, tint.b)
    }
  rock.setAttribute("color", new T.Float32BufferAttribute(tones, 3))
  rock.computeVertexNormals()
  scene.add(
    new T.Mesh(rock, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true })),
  )
  // Water follows the recessed channel rather than a camera-facing card.
  const water = new T.PlaneGeometry(1, 1, 12, 36)
  const wp = water.attributes.position
  for (let j = 0; j <= 36; j++)
    for (let i = 0; i <= 12; i++) {
      const t = j / 36,
        x = fallX + (i / 12 - 0.5) * (1.6 + 0.24 * Math.sin(8 * t) + t * 0.4)
      wp.setXYZ(j * 13 + i, x, lip(fallX) * (1 - t) + 0.27, faceZ(fallX, t) + 2.2 + 1.35 * t + 0.14 * next())
    }
  const clock = { value: 0 }
  const spray = new T.ShaderMaterial({
    uniforms: { clock },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader:
      "varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 uv0;uniform float clock;
   void main(){
    float ripple=sin(uv0.x*82.+sin(uv0.y*19.+4.*clock))*sin(uv0.y*46.+clock*13.);
    float w=1.-smoothstep(.29,.49,abs(uv0.x-.5)+.04*ripple);
    gl_FragColor=vec4(mix(vec3(.18,.48,.66),vec3(.86,.97,1.),.53+.36*ripple),w);
    #include <colorspace_fragment>
   }`,
  })
  scene.add(new T.Mesh(water, spray))
  for (let i = 0; i < 65; i++) {
    const x = fallX + (next() - 0.5) * 7
    add(
      "rock",
      pick(["#817e77", "#71706c", "#525751"]),
      x,
      0.52,
      -39 + next() * 4,
      1.4 + next(),
      1 + next() * 2,
      2.1,
      next(),
      next(),
    )
  }
  return clock
}

// Group blades into small cullable tiles. Only the tips bend in the wind.
export function meadow(scene: T.Scene, clock: { value: number }) {
  const { next } = createRng(91)
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n normal *= faceDirection;",
    )
    shader.vertexShader =
      "uniform float windTime; attribute float bend;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
  #include <begin_vertex>
  transformed.x += bend*(.036*sin(1.9*windTime+.98*position.x+.43*position.z)+.021*sin(3.9*windTime+position.z));
  `,
      )
  }
  const low = new T.Color("#175829"),
    high = new T.Color("#89bf39")
  for (let i = -3; i < 3; i++)
    for (let j = -3; j < 5; j++) {
      const positions: number[] = [],
        colors: number[] = [],
        bend: number[] = [],
        normals: number[] = []
      const count = Math.abs(i) < 2 && j >= 0 ? 1500 : 535
      for (let k = 0; k < count; k++) {
        const x = (i + next()) * 8,
          z = (j + next()) * 8
        if (
          Math.abs(z - riverZ) < 3.15 ||
          roadDistance({ x, z }) < 1.95 + next() * 0.13 ||
          (Math.abs(x - booth.x) < 2.34 && Math.abs(z - booth.z) < 1.38)
        )
          continue
        const meadowNoise = noise(x * 0.48, z * 0.48)
        const worn =
          clamp((distance({ x, z }, start) - 0.23) / 1.45, 0.11, 1) * (0.46 + 0.54 * noise(x * 0.93, z * 0.91))
        const height = (0.13 + next() * 0.245 + 0.18 * meadowNoise) * worn
        const hue = 0.19 + next() * 0.22 + 0.28 * meadowNoise + 0.2 * noise(x * 0.15, z * 0.15)
        const tint = low.clone().lerp(high, hue)
        const bottom = floor(x, z) - 0.029
        for (let b = 0; b < 4; b++) {
          const a = next() * Math.PI * 2,
            dx = Math.sin(a),
            dz = Math.cos(a),
            lean = height * (next() * 0.88 + 0.08)
          const u = x + dx * next() * 0.125,
            v = z + dz * next() * 0.125,
            w = 0.009 + next() * 0.021
          positions.push(
            u - dz * w,
            bottom,
            v + dx * w,
            u + dz * w,
            bottom,
            v - dx * w,
            u + dx * lean + 0.045,
            bottom + height * (0.67 + 0.55 * next()),
            v + dz * lean,
          )
          for (let l = 0; l < 3; l++) {
            const f = l === 2 ? 1.24 : 0.51
            colors.push(tint.r * f, tint.g * f, tint.b * f)
            normals.push(dx * 0.25, 1, dz * 0.25)
            bend.push(l === 2 ? height * 2.5 : 0)
          }
        }
      }
      const patch = new T.BufferGeometry()
      patch.setAttribute("position", new T.Float32BufferAttribute(positions, 3))
      patch.setAttribute("normal", new T.Float32BufferAttribute(normals, 3))
      patch.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
      patch.setAttribute("bend", new T.Float32BufferAttribute(bend, 1))
      const grass = new T.Mesh(patch, mat)
      grass.receiveShadow = true
      scene.add(grass)
    }
}

// Looking back along the road reveals the other side of the garden entrance.
export function gate() {
  const portal = new T.Group()
  const doorway = new T.Shape()
  doorway.moveTo(-0.88, 0)
  doorway.lineTo(-0.88, 1.47)
  doorway.absarc(0, 1.47, 0.88, Math.PI, 0, true)
  doorway.lineTo(0.88, 0)
  const light = new T.Mesh(
    new T.ShapeGeometry(doorway),
    new T.MeshBasicMaterial({ color: "#fff6d4", side: T.DoubleSide }),
  )
  portal.add(light)
  const palette = ["#b94329", "#266969", "#ce8037", "#394661", "#de552a", "#efad3b"]
  const brick = new T.BoxGeometry(0.36, 0.33, 0.31),
    bulb = new T.SphereGeometry(0.039, 8, 6)
  const trim = new T.InstancedMesh(brick, new T.MeshLambertMaterial(), 19)
  const lights = new T.InstancedMesh(bulb, new T.MeshBasicMaterial({ color: "#fffaca" }), 19)
  const dummy = new T.Object3D()
  for (let i = 0; i < 19; i++) {
    const angle = (clamp(i - 4, 0, 10) * Math.PI) / 10
    const x = -0.988 * Math.cos(angle),
      y = 1.45 + 0.988 * Math.sin(angle) + Math.min(0, i - 4, 14 - i) * 0.33
    dummy.position.set(x, y, 0)
    dummy.rotation.z = -angle
    dummy.updateMatrix()
    trim.setMatrixAt(i, dummy.matrix)
    trim.setColorAt(i, new T.Color(palette[i % palette.length]))
    dummy.position.z = -0.17
    dummy.updateMatrix()
    lights.setMatrixAt(i, dummy.matrix)
  }
  portal.add(trim, lights)
  return portal
}
