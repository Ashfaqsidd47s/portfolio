import * as T from "three"
import { Kit, CLOTH, METAL, WOOD, solid } from "./kit"
import { TAU, clamp, damp, lerp, smooth } from "./math"
import { contour, paint } from "./paint"
import { BONES, type BoneName, type Sculpture } from "./sculpt"
import type { Body, Mode } from "./player"

const THIGH = 0.41,
  SHIN = 0.4,
  UPPER = 0.277,
  LOWER = 0.3
/** Two bones reaching for a place forward of and below their root. */
function reach(forward: number, down: number, a: number, b: number) {
  const d = clamp(Math.hypot(forward, down), Math.abs(a - b) + 0.02, a + b - 0.004)
  const bend = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))
  const lead = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  return { aim: Math.atan2(forward, down), lead, bend }
}

export type Riding = { mode: Mode; crouch: boolean; look: number; pedal: number }
export class Hero {
  group = new T.Group()
  bones = {} as Record<BoneName, T.Bone>
  private rest = {} as Record<BoneName, T.Vector3>
  private phase = 0
  private move = 0
  private run = 0
  private duck = 0
  private squash = 0
  private squashSpeed = 0
  private air = 0
  private bob = 0
  private bobSpeed = 0
  private lastY = 0
  private idle = 0
  private wave = 0
  private gaze = 0
  private ride = { bike: 0, skate: 0 }
  private footDown = [false, false]
  /** Called when a foot meets the ground, for dust. */
  onStep: (side: number) => void = () => {}

  constructor(s: Sculpture, outline: boolean) {
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.BufferAttribute(s.position, 3))
    g.setAttribute("normal", new T.BufferAttribute(s.normal, 3))
    g.setAttribute("aTint", new T.BufferAttribute(s.colour, 3, true))
    g.setAttribute("aStuff", new T.BufferAttribute(s.stuff, 1))
    g.setAttribute("skinIndex", new T.BufferAttribute(s.skinIndex, 4))
    g.setAttribute("skinWeight", new T.BufferAttribute(s.skinWeight, 4))
    g.setIndex(new T.BufferAttribute(s.index, 1))
    const list = BONES.map(([name, parent, at]) => {
      const bone = new T.Bone(),
        from = parent ? BONES.find((b) => b[0] === parent)![2] : [0, 0, 0]
      bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2])
      this.bones[name] = bone
      this.rest[name] = bone.position.clone()
      if (parent) this.bones[parent as BoneName].add(bone)
      return bone
    })
    const material = paint({
      head: `attribute vec3 aTint; attribute float aStuff; varying vec3 vC, vO; varying float vS;`,
      vertex: `vC = aTint; vS = aStuff; vO = position;`,
      fragHead: `varying vec3 vC, vO; varying float vS;`,
      fragment: /* glsl */ `
        vec3 pigment = vC * vC * (vC * .305 + .682) + vC * .0125;
        float kind = floor(vS + .5);
        if (kind == 2.) pigment *= uOutfit;
        vec2 q = abs(n.x) > abs(n.z) ? vO.zy : vO.xy;
        vec4 t = texture2D(tBrush, q * (kind == 4. ? vec2(1.6, .7) : vec2(1.15)));
        float b = t.r - .5, f = texture2D(tBrush, q * 2.9).g - .5;
        float cloth = kind == 0. || kind == 5. ? .1 : kind == 4. ? .5 : .24;
        pigment *= 1. + b * cloth + f * cloth * .6;
        float open = mix(.18, 1., getShadowMask());
        col = lit(pigment, n, open, b * .5 + f * .25, kind == 0. ? .22 : .06);
        vec3 v = normalize(cameraPosition - w);
        // A thin light round the edge lifts the figure off the grass.
        float rim = pow(1. - max(dot(v, n), 0.), 3.) * smoothstep(-.2, .6, dot(n, uSun) + .35);
        col += (pigment * .6 + .08) * uSunColour * rim * .7 * open;
        if (kind == 0.) col += vec3(.1, .025, .01) * smoothstep(.45, .0, abs(dot(n, uSun))) * uSunColour * .5;
        if (kind == 4. || kind == 5.) col += uSunColour * smoothstep(.8, .95, dot(n, normalize(v + uSun)) + b * .16) * (kind == 4. ? .13 : .3);`,
    })
    const skin = new T.SkinnedMesh(g, material)
    skin.add(this.bones.hips)
    const skeleton = new T.Skeleton(list)
    skin.updateMatrixWorld(true)
    skeleton.calculateInverses()
    skin.bind(skeleton, new T.Matrix4())
    skin.castShadow = skin.receiveShadow = true
    skin.frustumCulled = false
    this.group.add(skin)
    if (outline) {
      const line = new T.SkinnedMesh(g, contour(0x2a1d2c, 1.35))
      line.bind(skeleton, new T.Matrix4())
      line.frustumCulled = false
      this.group.add(line)
    }
    this.group.rotation.order = "YXZ"
  }

  land(hard: number) {
    this.squashSpeed -= hard * 2.6
  }

  pose(b: Body, r: Riding, dt: number, now: number) {
    const { bones, rest } = this
    const v = r.mode === "walk" ? b.speed : 0
    this.ride.bike = damp(this.ride.bike, r.mode === "bike" ? 1 : 0, 12, dt)
    this.ride.skate = damp(this.ride.skate, r.mode === "skate" ? 1 : 0, 10, dt)
    this.move = damp(this.move, smooth(0.08, 0.9, v), 12, dt)
    this.run = damp(this.run, smooth(2.4, 4.6, v), 7, dt)
    this.duck = damp(this.duck, r.crouch && r.mode === "walk" ? 1 : 0, 10, dt)
    this.air = damp(this.air, b.ground ? 0 : 1, b.ground ? 16 : 9, dt)
    // A soft spring in the knees after a landing.
    this.squashSpeed += (-this.squash * 190 - this.squashSpeed * 19) * dt
    this.squash = clamp(this.squash + this.squashSpeed * dt, -0.24, 0.08)
    const { move, run, duck, air } = this

    const stride = lerp(0.52 + 0.56 * v, 1 + 0.42 * v, run),
      duty = Math.min(lerp(0.62, 0.36, run), 0.82 / stride),
      travel = stride * duty
    this.phase = (this.phase + (v * dt) / stride) % 1
    const p = this.phase
    const mid = duty / 2
    const bounce = move * lerp(0.017 * Math.cos((p - mid) * 2 * TAU), -0.04 * Math.cos((p - mid) * 2 * TAU), run)
    const breath = Math.sin(now * 1.7),
      calm = (1 - move) * (1 - air)
    const swing = Math.sin((p - mid + 0.25) * TAU) * move
    const { bike, skate } = this.ride

    const hipsY = 0.95 - 0.018 * move - 0.05 * run - duck * 0.3 + bounce + this.squash - air * 0.02 + calm * breath * 0.003 - skate * 0.12
    bones.hips.position.set(calm * Math.sin(now * 0.5) * 0.012, lerp(hipsY, 1.005, bike), lerp(0, 0.235, bike))
    bones.hips.rotation.set(-0.05 * run - bike * 0.12, swing * lerp(0.1, 0.2, run) + skate * 1.15, move * 0.045 * Math.cos((p - mid) * TAU) + calm * Math.sin(now * 0.5) * 0.015)

    const lean = move * 0.045 + run * 0.13 + duck * 0.62 + bike * 0.5 + skate * 0.18 - air * 0.05 - this.squash * 1.1
    bones.spine.rotation.set(-lean * 0.55, -swing * lerp(0.1, 0.2, run), 0)
    bones.chest.rotation.set(-lean * 0.45 + calm * breath * 0.012, -swing * lerp(0.09, 0.2, run) - skate * 0.35, 0)

    // The head stays level and looks where you look.
    this.idle = move + air + bike + skate + duck > 0.06 ? 0 : this.idle + dt
    const wander = this.idle > 3 ? Math.sin(now * 0.37) * 0.35 * smooth(3, 5, this.idle) : 0
    this.gaze = damp(this.gaze, clamp(r.look, -0.85, 0.85) * (move > 0.4 ? 0.5 : 1), 5, dt)
    bones.neck.rotation.set(lean * 0.3, (this.gaze + wander) * 0.35, 0)
    bones.head.rotation.set(lean * 0.55 + calm * Math.sin(now * 0.61) * 0.03, (this.gaze + wander) * 0.6 - skate * 0.7, -this.gaze * 0.06)

    // The rucksack lags a beat behind.
    const climb = (bounce - this.lastY) / Math.max(dt, 1e-3)
    this.lastY = bounce
    this.bobSpeed += (-this.bob * 240 - this.bobSpeed * 15 - climb * 9 - this.squashSpeed * 4) * dt
    this.bob = clamp(this.bob + this.bobSpeed * dt, -0.05, 0.05)
    bones.pack.position.copy(rest.pack).y += this.bob * 0.6
    bones.pack.rotation.set(this.bob * 1.6, 0, -swing * 0.05)

    for (const [i, side] of (["L", "R"] as const).entries()) {
      const s = i ? 1 : -1,
        q = (p + i * 0.5) % 1
      let forward: number, lift: number, pitch: number
      const down = q < duty
      if (down) {
        const t = q / duty
        const heel = smooth(0.52, 1, t)
        forward = travel * (0.5 - t)
        lift = heel * lerp(0.085, 0.13, run)
        pitch = lerp(0.3, 0.12, run) * (1 - smooth(0, 0.18, t)) - heel * lerp(0.62, 0.95, run)
      } else {
        const t = (q - duty) / (1 - duty),
          e = t * t * (3 - 2 * t)
        forward = lerp(-travel / 2, travel / 2, lerp(e, t, 0.25)) + Math.sin(t * Math.PI) * 0.05 * run
        lift = lerp(lerp(0.085, 0.13, run), 0, smooth(0, 0.8, t)) + Math.sin(Math.min(1, t * 1.12) * Math.PI) ** 1.2 * lerp(0.075, 0.3, run)
        pitch = lerp(-lerp(0.62, 0.95, run), lerp(0.3, 0.12, run), smooth(0, 0.72, t))
      }
      if (down && !this.footDown[i] && move > 0.5 && b.ground) this.onStep(s)
      this.footDown[i] = down
      forward = forward * move + (1 - move) * -s * 0.025
      lift *= move
      pitch *= move
      // In the air one knee comes up and the other leg trails.
      forward = lerp(forward, i ? 0.2 : -0.16, air)
      lift = lerp(lift, (i ? 0.26 : 0.14) + clamp(-b.vy * 0.012, -0.05, 0.06), air)
      pitch = lerp(pitch, i ? -0.2 : -0.75, air)
      forward = lerp(forward, i ? 0.2 : -0.2, skate)
      let drop = bones.hips.position.y - 0.04 - 0.1 - lift
      if (bike > 0.01) {
        const a = r.pedal + i * Math.PI,
          reachZ = 0.2 - 0.02 + Math.sin(a) * 0.165
        forward = lerp(forward, reachZ, bike)
        drop = lerp(drop, 1.005 - 0.04 - (0.3 + Math.cos(a) * 0.165) - 0.1, bike)
        pitch = lerp(pitch, -0.18 + Math.sin(a) * 0.12, bike)
      }
      const leg = reach(forward, drop, THIGH, SHIN),
        thigh = leg.aim + leg.lead
      bones[`leg${side}`].rotation.set(thigh - bones.hips.rotation.x, 0, s * (0.02 + duck * 0.12 + skate * 0.1) - bones.hips.rotation.z)
      bones[`shin${side}`].rotation.x = -leg.bend
      bones[`foot${side}`].rotation.x = pitch - thigh + leg.bend

      const beat = Math.sin((p + i * 0.5 - mid + 0.75) * TAU) * move
      const armSwing = beat * lerp(0.46, 0.78, run)
      let x = armSwing + run * 0.05 + calm * breath * 0.014 + duck * 0.5 - air * 0.35,
        z = -s * (0.5 - air * 0.95 - skate * 0.95 - run * 0.03 + calm * breath * 0.008 - duck * 0.15),
        elbow = 0.17 + move * 0.16 + run * (1.12 + beat * 0.25) + duck * 0.5 + air * 0.55 + skate * 0.2,
        y = 0
      if (bike > 0.01) {
        const arm = reach(0.375, 0.335, UPPER, LOWER)
        x = lerp(x, arm.aim - arm.lead + lean + 0.17, bike)
        elbow = lerp(elbow, arm.bend, bike)
        z = lerp(z, -s * 0.46, bike)
      }
      // Now and then, a hand to the brow to look at the peaks.
      if (i) {
        const up = this.idle > 6 && this.idle % 17 < 9.5 && this.idle % 17 > 6 ? 1 : 0
        this.wave = damp(this.wave, up, up ? 5 : 7, dt)
        x = lerp(x, 0.76, this.wave)
        y = lerp(y, 0.91, this.wave)
        z = lerp(z, 0.85, this.wave)
        elbow = lerp(elbow, 1.48, this.wave)
      }
      bones[`arm${side}`].rotation.set(x, y, z)
      bones[`fore${side}`].rotation.set(elbow, i ? this.wave * 1.14 : 0, 0)
      bones[`hand${side}`].rotation.set(bike * -0.35 + 0.12, 0, 0)
    }
  }
}

export function makeBike() {
  const group = new T.Group(),
    body = new T.Group()
  group.rotation.order = "YXZ"
  const k = new Kit(6),
    frame = "#2f6f8f",
    dark = "#2c2a33"
  const bb: [number, number, number] = [0, 0.3, 0.02],
    seat: [number, number, number] = [0, 0.84, 0.21],
    head: [number, number, number] = [0, 0.86, -0.36],
    rear: [number, number, number] = [0, 0.345, 0.5],
    front: [number, number, number] = [0, 0.345, -0.56]
  k.bar(bb, seat, 0.021, frame).bar(bb, [0, 0.72, -0.4], 0.023, frame).bar([0, 0.79, 0.195], head, 0.019, frame)
  k.bar([0, 0.98, -0.32], [0, 0.66, -0.42], 0.025, frame)
  for (const s of [-1, 1]) {
    k.bar([s * 0.05, 0.345, 0.5], [s * 0.02, 0.78, 0.2], 0.012, frame).bar([s * 0.05, 0.345, 0.5], [s * 0.03, 0.3, 0.05], 0.012, frame)
    k.bar([s * 0.05, 0.345, -0.56], [s * 0.035, 0.68, -0.42], 0.015, frame)
    k.bar([0, 1.02, -0.31], [s * 0.25, 1.06, -0.24], 0.014, dark).bar([s * 0.25, 1.06, -0.24], [s * 0.34, 1.05, -0.14], 0.021, "#8a4b26", CLOTH)
    // Panniers
    k.box([0.13, 0.33, 0.36], [s * 0.15, 0.5, 0.56], "#c96f34", CLOTH, [0, 0, s * 0.05], 0.05)
    k.box([0.14, 0.1, 0.38], [s * 0.152, 0.65, 0.56], "#8a4b26", CLOTH, [0, 0, s * 0.05], 0.05)
    k.box([0.016, 0.3, 0.04], [s * 0.222, 0.52, 0.48], "#f3ead6", CLOTH)
  }
  k.bar(seat, [0, 0.95, 0.24], 0.016, "#b9b9b9")
  k.box([0.15, 0.055, 0.27], [0, 0.965, 0.235], "#4a2c1c", CLOTH, [0.04, 0, 0], 0.08)
  k.box([0.3, 0.03, 0.42], [0, 0.72, 0.56], dark, METAL)
  k.round(0.075, 0.075, 0.46, [0, 0.81, 0.56], "#e9b233", CLOTH, [0, 0, Math.PI / 2])
  k.box([0.34, 0.22, 0.24], [0, 0.93, -0.55], "#a97645", WOOD, [0, 0, 0], 0.03)
  k.box([0.36, 0.035, 0.26], [0, 1.04, -0.55], "#c08a55", WOOD)
  k.ball(0.045, [0, 0.79, -0.6], "#ffe3a1", METAL)
  k.box([0.075, 0.5, 0.012], [0, 0.72, 0.8], "#d9553a", METAL, [0.3, 0, 0])
  body.add(k.mesh(solid()))
  const wheel = (at: [number, number, number], seed: number) => {
    const w = new Kit(seed)
    w.add(new T.TorusGeometry(0.325, 0.022, 8, 30), "#26242c", CLOTH, [0, 0, 0], [0, Math.PI / 2, 0])
    w.add(new T.TorusGeometry(0.298, 0.009, 5, 30), "#d8d5cd", METAL, [0, 0, 0], [0, Math.PI / 2, 0])
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      w.bar([0, 0, 0], [0, Math.cos(a) * 0.3, Math.sin(a) * 0.3], 0.0035, "#cfccc4")
    }
    w.round(0.03, 0.03, 0.1, [0, 0, 0], "#8a8a90", METAL, [0, 0, Math.PI / 2])
    const m = w.mesh(solid())
    m.position.set(...at)
    body.add(m)
    return m
  }
  const wheels = [wheel(rear, 1), wheel(front, 2)]
  const c = new Kit(3)
  c.add(new T.TorusGeometry(0.075, 0.009, 6, 20), "#b9b9b9", METAL, [0.05, 0, 0], [0, Math.PI / 2, 0])
  for (const s of [-1, 1]) {
    c.bar([s * 0.06, 0, 0], [s * 0.075, -s * 0.165, 0], 0.011, "#b9b9b9")
    c.box([0.09, 0.02, 0.07], [s * 0.115, -s * 0.165, 0], dark, METAL)
  }
  const crank = c.mesh(solid())
  crank.position.set(...bb)
  body.add(crank)
  group.add(body)
  let roll = 0
  return {
    group,
    pedal: 0,
    drive(metres: number, pushing: boolean) {
      roll -= metres / 0.345
      if (pushing) this.pedal = (this.pedal + metres / 0.95) % TAU
      wheels.forEach((w) => (w.rotation.x = roll))
      // Left pedal, x below 0, sits at angle `pedal`: down at 0, forward at a quarter turn.
      crank.rotation.x = Math.PI + this.pedal
    },
  }
}
export function makeBoard() {
  const k = new Kit(14)
  k.box([0.24, 0.022, 0.62], [0, 0.105, 0], "#e9b233", WOOD, [0, 0, 0], 0.02)
  k.box([0.23, 0.02, 0.17], [0, 0.125, -0.37], "#e9b233", WOOD, [0.32, 0, 0], 0.02)
  k.box([0.23, 0.02, 0.17], [0, 0.125, 0.37], "#e9b233", WOOD, [-0.32, 0, 0], 0.02)
  k.box([0.225, 0.006, 0.6], [0, 0.119, 0], "#38323d", CLOTH)
  for (const z of [-0.22, 0.22]) {
    k.bar([-0.1, 0.048, z], [0.1, 0.048, z], 0.012, "#9a9aa0")
    for (const s of [-1, 1]) k.round(0.036, 0.036, 0.04, [s * 0.1, 0.042, z], "#f3ead6", CLOTH, [0, 0, Math.PI / 2], 12)
  }
  return k.mesh(solid())
}
