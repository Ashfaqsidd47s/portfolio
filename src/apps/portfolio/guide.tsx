import { forwardRef } from "react"
import { booth, riverZ, trails, bridges, start } from "./trails"

export const MapDrawing = forwardRef<SVGGElement>(function MapDrawing(_, ref) {
  return (
    <svg
      className="gh-chart"
      viewBox="-25 -26 50 64"
      role="img"
      aria-label="First valley map with your current position"
    >
      <rect x="-62" y="-72" width="124" height="148" fill="#97be69" />
      <path d="M-18 -24Q-26 -9 -17 9T-13 43H20Q11 19 19 9T12 -33Z" fill="#bbd87e" />
      <path d="M-20 15Q3 1 14 5T21 31Q4 28 -18 47Z" fill="#d7df85" opacity=".63" />
      <path d={`M-55 ${riverZ}h110`} stroke="#68b8d4" strokeWidth="6" />
      {trails.map((line, i) => (
        <polyline
          key={i}
          points={line.map((p) => p.x + "," + p.z).join(" ")}
          fill="none"
          stroke="#ae9874"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ))}
      {bridges.map((x) => (
        <rect key={x} x={x - 2} y={riverZ - 3.4} width="4" height="6.8" fill="#8a6944" />
      ))}
      {[-1, 1].map((side) => (
        <g key={side}>
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={`translate(${side * (17 + Math.sin(i * 2) * 2.5)} ${i * 5 - 22})`}
              fill="#67934d"
              d="M0-2.5L2 1.3H.4V2H-.4V1.3H-2Z"
            />
          ))}
        </g>
      ))}
      <circle cx={booth.x} cy={booth.z} r="1.95" fill="#ce4132" stroke="white" strokeWidth=".6" />
      <circle cx={start.x} cy={start.z} r="1.45" fill="#1475cb" stroke="white" strokeWidth=".6" />
      <g ref={ref} transform="translate(3.2 25)">
        <path d="M0-3.7L2.6 2.9L0 1.9L-2.6 2.9Z" fill="#f0573c" stroke="white" strokeWidth=".7" />
      </g>
    </svg>
  )
})
