import * as T from "three"
import { rng } from "./math"
import { CLOTH, DISPLAY, GLOW, Kit, METAL, ROCK, TEXT, WOOD, drawing, printed } from "./kit"

/**
 * The same arched door stands in the garden and in the valley. Front is +z:
 * you walk in towards -z and come out in the other place.
 */
export const DOOR = { w: 1.62, h: 2.86, thick: 0.1 }
const R = DOOR.w / 2,
  SPRING = DOOR.h - R

function arch(half: number, spring: number) {
  const s = new T.Shape()
  s.moveTo(-half, 0)
  s.lineTo(half, 0)
  s.lineTo(half, spring)
  s.absarc(0, spring, half, 0, Math.PI, false)
  s.lineTo(-half, 0)
  return s
}
export const doorway = () => new T.ShapeGeometry(arch(R + 0.02, SPRING), 24)

const STONES = ["#d9553a", "#e9b233", "#2f8f8a", "#f0e2c4", "#3f5fb0", "#e58a4f"]

function paintFront() {
  const w = 640,
    h = Math.round((w * DOOR.h) / DOOR.w)
  return drawing(w, h, (c) => {
    const next = rng(3)
    for (let i = 0; i < 6; i++) {
      c.fillStyle = ["#2f8f8a", "#38999a", "#298480"][i % 3]
      c.fillRect((i * w) / 6, 0, w / 6 + 1, h)
      for (let k = 0; k < 34; k++) {
        c.fillStyle = `rgba(${next() < 0.5 ? "255,250,230" : "10,40,50"},${0.03 + next() * 0.06})`
        c.fillRect((i * w) / 6 + next() * 96, next() * h, 2 + next() * 6, 50 + next() * 260)
      }
      c.fillStyle = "rgba(8,34,40,.55)"
      c.fillRect((i * w) / 6 - 2, 0, 4, h)
    }
    c.textAlign = "center"
    c.textBaseline = "middle"
    c.lineJoin = c.lineCap = "round"
    // Lettering, sprayed and still running a little.
    c.save()
    c.translate(w / 2, h * 0.37)
    c.rotate(-0.12)
    c.font = `118px ${DISPLAY}`
    for (const [y, word] of [
      [0, "HELLO"],
      [110, "WORLD"],
    ] as const) {
      c.lineWidth = 28
      c.strokeStyle = "#1f2f6b"
      c.strokeText(word, 0, y, 540)
      const g = c.createLinearGradient(0, y - 60, 0, y + 50)
      g.addColorStop(0, "#ffd56b")
      g.addColorStop(1, "#f0603c")
      c.fillStyle = g
      c.fillText(word, 0, y, 540)
      c.lineWidth = 3
      c.strokeStyle = "#fff6e0"
      c.strokeText(word, -3, y - 4, 540)
    }
    c.restore()
    c.fillStyle = "#1f2f6b"
    for (const [x, y, l] of [
      [120, 0.475, 84],
      [226, 0.48, 52],
      [404, 0.455, 100],
      [526, 0.445, 58],
    ]) {
      c.fillRect(x, y * h, 7, l)
      c.beginPath()
      c.arc(x + 3.5, y * h + l, 6, 0, 7)
      c.fill()
    }
    const sticker = (x: number, y: number, turn: number, shape: () => void, fill: string, inside: () => void) => {
      c.save()
      c.translate(x, y * h)
      c.rotate(turn)
      c.beginPath()
      shape()
      c.shadowColor = "rgba(8,26,34,.5)"
      c.shadowBlur = 6
      c.shadowOffsetY = 4
      c.lineWidth = 14
      c.strokeStyle = "#fdf6e6"
      c.stroke()
      c.shadowColor = "transparent"
      c.fillStyle = fill
      c.fill()
      inside()
      c.restore()
    }
    const disc = (r: number) => () => c.arc(0, 0, r, 0, 7),
      card = (a: number, b: number, r: number) => () => c.roundRect(-a / 2, -b / 2, a, b, r)
    const say = (t: string, font: string, fill: string, y = 0) => {
      c.font = font
      c.fillStyle = fill
      c.fillText(t, 0, y)
    }
    sticker(w / 2, 0.165, 0, disc(60), "#f2c95c", () => {
      c.strokeStyle = c.fillStyle = "#4a3527"
      c.lineWidth = 7
      c.beginPath()
      c.arc(-19, -13, 7, 0, 7)
      c.fill()
      c.beginPath()
      c.arc(19, -13, 7, 0, 7)
      c.fill()
      c.beginPath()
      c.arc(0, 3, 30, 0.4, Math.PI - 0.4)
      c.stroke()
    })
    sticker(150, 0.61, -0.12, disc(74), "#1f3b63", () => {
      c.save()
      c.clip()
      c.fillStyle = "#7fc0dc"
      c.fillRect(-80, -80, 160, 100)
      c.fillStyle = "#ffd56b"
      c.beginPath()
      c.arc(30, -32, 15, 0, 7)
      c.fill()
      c.fillStyle = "#3c5a86"
      c.beginPath()
      c.moveTo(-80, 34)
      c.lineTo(-18, -46)
      c.lineTo(16, -2)
      c.lineTo(34, -22)
      c.lineTo(80, 34)
      c.fill()
      c.fillStyle = "#fff"
      c.beginPath()
      c.moveTo(-18, -46)
      c.lineTo(-36, -22)
      c.lineTo(-22, -28)
      c.lineTo(-10, -17)
      c.lineTo(-2, -26)
      c.fill()
      c.fillStyle = "#4f8a45"
      c.fillRect(-80, 20, 160, 60)
      c.restore()
      say("GARHWAL", `23px ${DISPLAY}`, "#fff6e0", 44)
    })
    // React
    sticker(484, 0.6, 0.14, card(140, 140, 30), "#1f2430", () => {
      c.strokeStyle = "#61dafb"
      c.fillStyle = "#61dafb"
      c.lineWidth = 6
      for (const a of [0, 1, 2]) {
        c.beginPath()
        c.ellipse(0, 0, 54, 21, (a * Math.PI) / 3, 0, 7)
        c.stroke()
      }
      c.beginPath()
      c.arc(0, 0, 9, 0, 7)
      c.fill()
    })
    sticker(316, 0.64, 0.05, card(132, 72, 12), "#3f5fb0", () => say("</>", `700 46px ${TEXT}`, "#fff6e0", 2))
    sticker(130, 0.76, 0.1, card(168, 74, 36), "#f0603c", () => say("npm run dev", `700 26px ${TEXT}`, "#fff6e0", 1))
    sticker(326, 0.76, -0.06, card(98, 98, 12), "#3178c6", () => say("TS", `700 54px ${TEXT}`, "#fff", 12))
    sticker(512, 0.765, -0.14, card(150, 92, 8), "#2b7f58", () => {
      say("git push", `24px ${DISPLAY}`, "#fff6e0", -14)
      say("then go outside", `600 18px ${TEXT}`, "#ffd56b", 18)
    })
    sticker(196, 0.89, 0.03, card(214, 122, 16), "#e9b233", () => {
      c.strokeStyle = "#1f2f6b"
      c.lineWidth = 7
      c.beginPath()
      c.arc(-54, 20, 29, 0, 7)
      c.moveTo(83, 20)
      c.arc(54, 20, 29, 0, 7)
      c.moveTo(-54, 20)
      c.lineTo(-18, -24)
      c.lineTo(36, -24)
      c.lineTo(0, 20)
      c.lineTo(-54, 20)
      c.moveTo(-26, -38)
      c.lineTo(0, 20)
      c.moveTo(-40, -40)
      c.lineTo(-12, -40)
      c.moveTo(54, 20)
      c.lineTo(31, -42)
      c.lineTo(50, -47)
      c.stroke()
    })
    c.save()
    c.translate(470, 0.895 * h)
    c.rotate(0.2)
    c.globalAlpha = 0.85
    c.strokeStyle = "#ffe1c4"
    for (const [r, l] of [
      [64, 6],
      [53, 2.5],
    ]) {
      c.lineWidth = l
      c.beginPath()
      c.arc(0, 0, r, 0, 7)
      c.stroke()
    }
    say("DEHRADUN", `17px ${DISPLAY}`, "#ffe1c4", -8)
    say("0 km", `700 24px ${TEXT}`, "#ffe1c4", 20)
    c.restore()
  })
}
function paintBack() {
  const w = 512,
    h = Math.round((w * DOOR.h) / DOOR.w)
  return drawing(w, h, (c) => {
    const next = rng(8)
    for (let i = 0; i < 6; i++) {
      c.fillStyle = ["#3c5f8a", "#436892", "#38597f"][i % 3]
      c.fillRect((i * w) / 6, 0, w / 6 + 1, h)
      for (let k = 0; k < 30; k++) {
        c.fillStyle = `rgba(${next() < 0.5 ? "255,250,230" : "10,40,50"},${0.03 + next() * 0.06})`
        c.fillRect((i * w) / 6 + next() * 80, next() * h, 2 + next() * 5, 40 + next() * 210)
      }
      c.fillStyle = "rgba(8,20,40,.55)"
      c.fillRect((i * w) / 6 - 2, 0, 4, h)
    }
    c.textAlign = "center"
    c.fillStyle = "rgba(250,244,226,.92)"
    c.font = `58px ${DISPLAY}`
    c.fillText("BACK TO", w / 2, h * 0.42, 420)
    c.fillText("THE GARDEN", w / 2, h * 0.5, 420)
  })
}

export type Door = ReturnType<typeof makeDoor>
export function makeDoor(name: string, front = true) {
  const group = new T.Group()
  const k = new Kit(12)
  k.box([2.9, 0.26, 1.15], [0, -0.1, 0.12], "#b9a993", ROCK)
  k.box([2.05, 0.12, 0.6], [0, 0.07, 0.42], "#cdbfa9", ROCK, [0, 0.02, 0])
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const y = SPRING / 4
      k.box(
        [0.31 + k.next() * 0.05, y - 0.028, 0.44 + k.next() * 0.08],
        [s * (R + 0.17), y * (i + 0.5) + 0.06, 0],
        STONES[(i * 2 + (s > 0 ? 1 : 0)) % 6],
        ROCK,
        [0, 0, (k.next() - 0.5) * 0.04],
        0.03,
      )
    }
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI
    k.box(
      [0.32 + k.next() * 0.05, ((R + 0.18) * Math.PI) / 9 - 0.025, 0.45 + k.next() * 0.09],
      [Math.cos(a) * (R + 0.17), SPRING + 0.06 + Math.sin(a) * (R + 0.17), 0],
      STONES[(i * 5 + 2) % 6],
      ROCK,
      [0, 0, a + (k.next() - 0.5) * 0.05],
      0.03,
    )
  }
  // A string of bulbs, sagging from peg to peg.
  const wire: [number, number, number][] = []
  for (let i = 0; i <= 28; i++) {
    const a = -0.25 + (i / 28) * (Math.PI + 0.5)
    wire.push([
      Math.cos(a) * (R + 0.4),
      SPRING + 0.06 + Math.sin(a) * (R + 0.4) - Math.abs(Math.sin((i / 28) * Math.PI * 8)) * 0.05,
      0.27,
    ])
  }
  k.tube(wire, 0.011, 0.011, "#4a3f38", METAL, 60, 5)
  for (let i = 0; i <= 8; i++) {
    const [x, y, z] = wire[Math.round(((i + 0.5) / 9) * 28)]
    k.round(0.016, 0.02, 0.05, [x, y - 0.02, z], "#4a3f38", METAL)
    k.ball(0.042, [x, y - 0.075, z], "#ffe3a1", GLOW, [1, 1.2, 1])
  }
  // Luggage for the trip: a snowboard, a case, and two walking poles.
  if (front) {
    k.add(
      new T.SphereGeometry(1, 20, 14),
      (p) => (Math.abs(p.x) < 0.16 ? "#d9553a" : p.y > 0.42 && p.y < 0.55 ? "#2f8f8a" : "#f3e7cd"),
      CLOTH,
      [R + 0.62, 1.32, 0.3],
      [-0.12, -0.12, -0.06],
      [0.2, 1.3, 0.035],
    )
    k.box([0.62, 0.72, 0.28], [-R - 0.7, 0.33, 0.34], "#e9a92c", CLOTH, [-0.1, 0.25, 0.03])
    k.box([0.64, 0.05, 0.3], [-R - 0.7, 0.5, 0.34], "#8a5a22", CLOTH, [-0.1, 0.25, 0.03])
    k.box([0.64, 0.05, 0.3], [-R - 0.7, 0.16, 0.34], "#8a5a22", CLOTH, [-0.1, 0.25, 0.03])
    k.round(0.1, 0.1, 0.54, [-R - 0.72, 0.77, 0.27], "#c9473a", CLOTH, [0, 0.25, Math.PI / 2])
    for (const x of [-0.34, -0.46]) k.bar([-R + x, 0.02, 0.52], [-R + x - 0.05, 1.75, 0.25], 0.019, "#7a5a40", WOOD)
  }
  // The board over the arch hangs from two iron rods.
  k.box([2.22, 0.52, 0.07], [0, DOOR.h + 0.68, 0.06], "#7b573c", WOOD)
  for (const s of [-0.75, 0.75]) k.bar([s, DOOR.h + 0.2, 0.05], [s, DOOR.h + 0.46, 0.05], 0.02, "#4a3f38")
  const frame = k.mesh()
  group.add(frame)

  const board = drawing(768, 160, (c) => {
    c.fillStyle = "#f3ead6"
    c.fillRect(0, 0, 768, 160)
    const next = rng(4)
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(110,70,40,${0.03 + next() * 0.05})`
      c.fillRect(0, next() * 160, 768, 1 + next() * 2)
    }
    c.textAlign = "center"
    c.textBaseline = "middle"
    c.font = `72px ${DISPLAY}`
    c.fillStyle = "#d9553a"
    c.fillText(name, 389, 88, 700)
    c.fillStyle = "#1f2f6b"
    c.fillText(name, 383, 82, 700)
  })
  for (const s of [1, -1]) {
    const sign = new T.Mesh(new T.PlaneGeometry(2.1, 0.42), printed(board))
    sign.position.set(0, DOOR.h + 0.68, 0.06 + s * 0.045)
    sign.rotation.y = s > 0 ? 0 : Math.PI
    sign.receiveShadow = true
    group.add(sign)
  }

  // The leaf turns about its left edge.
  const leaf = new T.Group()
  leaf.position.set(-R, 0.13, 0.05)
  const slabKit = new Kit(4)
  slabKit.add(
    new T.ExtrudeGeometry(arch(R - 0.015, SPRING - 0.13), { depth: DOOR.thick, bevelEnabled: false, curveSegments: 20 }),
    "#256f6c",
    WOOD,
    [R, 0, -DOOR.thick / 2],
  )
  for (const y of [0.42, 2.02]) slabKit.box([0.62, 0.09, 0.03], [0.32, y, DOOR.thick / 2 + 0.012], "#4c3f36", METAL)
  slabKit.ball(0.052, [DOOR.w - 0.17, 1.25, DOOR.thick / 2 + 0.07], "#dcb24c", METAL)
  slabKit.ball(0.052, [DOOR.w - 0.17, 1.25, -DOOR.thick / 2 - 0.07], "#dcb24c", METAL)
  slabKit.round(0.08, 0.08, 0.03, [DOOR.w - 0.17, 1.25, DOOR.thick / 2 + 0.01], "#a9803a", METAL, [Math.PI / 2, 0, 0])
  leaf.add(slabKit.mesh())
  for (const s of [1, -1]) {
    const g = new T.ShapeGeometry(arch(R - 0.015, SPRING - 0.13), 20),
      { position, uv } = g.attributes
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, (position.getX(i) / DOOR.w) + 0.5, position.getY(i) / (DOOR.h - 0.13))
    if (s < 0) g.rotateY(Math.PI)
    g.translate(R, 0, s * (DOOR.thick / 2 + 0.004))
    const face = new T.Mesh(g, printed(s > 0 ? paintFront() : paintBack()))
    face.receiveShadow = true
    leaf.add(face)
  }
  group.add(leaf)
  return {
    group,
    leaf,
    open(k: number) {
      leaf.rotation.y = -k * 1.95
    },
  }
}
