import type { ReactNode } from 'react'
import { Lightning } from './Lightning'
import type { SeasonName, Weather } from '@shared/types'

/** Pictures for the seasons, Diwali and Holi, shared by the sidebar, the cards, the bar and the background. */

export type PictureLook = SeasonName | 'diwali' | 'holi'

/** A sun one can almost not look at: a white-hot middle in its own glare, with light streaming out. */
export function Sun({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <defs>
        <radialGradient id="pm-sun-glare">
          <stop offset="0" stopColor="#fff6cf" stopOpacity="0.95" />
          <stop offset="0.22" stopColor="#ffdf7e" stopOpacity="0.7" />
          <stop offset="0.5" stopColor="#ffbe3f" stopOpacity="0.26" />
          <stop offset="1" stopColor="#ff9f1c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pm-sun-disc" cx="0.46" cy="0.44">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#fff8d6" />
          <stop offset="0.8" stopColor="#ffe072" />
          <stop offset="1" stopColor="#ffc23a" />
        </radialGradient>
        <radialGradient id="pm-sun-beam" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="46">
          <stop offset="0.25" stopColor="#ffe9a6" stopOpacity="0.75" />
          <stop offset="0.6" stopColor="#ffcf5e" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffb52e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="pm-by-night">
        <Moon size={0.62} />
      </g>
      <g className="pm-by-day">
      <circle r="44" fill="url(#pm-sun-glare)" className="pm-sun-breath" />
      {/* Beams of uneven length and width, in two layers that turn against each other. */}
      {[0, 1].map((layer) => (
        <g key={layer} className={`pm-sun-turn ${layer ? 'pm-sun-back' : ''}`} fill="url(#pm-sun-beam)">
          <circle r="46" fill="none" />
          {Array.from({ length: 9 }, (_, i) => {
            const reach = 30 + ((i * 7 + layer * 5) % 5) * 4
            const wide = 1.6 + ((i * 3 + layer) % 4) * 0.9
            return <path key={i} d={`M${-wide}-11L0-${reach} ${wide}-11Z`} transform={`rotate(${i * 40 + layer * 20 + ((i * 11) % 9)})`} />
          })}
        </g>
      ))}
      <circle r="13.5" fill="url(#pm-sun-disc)" />
      </g>
    </g>
  )
}

/** A full moon with its seas, in a halo. Drawn round the origin. */
export function Moon({ size }: { size: number }) {
  return (
    <g transform={`scale(${size})`}>
      <defs>
        <radialGradient id="pm-moon-glow">
          <stop offset="0.2" stopColor="#dfe8ff" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#9db4ee" stopOpacity="0.2" />
          <stop offset="1" stopColor="#7f9ae6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pm-moon-disc" cx="0.4" cy="0.36" r="0.72">
          <stop offset="0" stopColor="#fffdf2" />
          <stop offset="0.62" stopColor="#ece9da" />
          <stop offset="1" stopColor="#b9bccb" />
        </radialGradient>
      </defs>
      <circle r="66" fill="url(#pm-moon-glow)" className="pm-sun-breath" />
      <circle r="21" fill="url(#pm-moon-disc)" />
      <g fill="#a9abb8" opacity="0.42">
        <path d="M-11-9q5-5 11-2 3 4-2 7-7 3-10 0-2-3 1-5ZM3 1q7-3 10 2 1 6-5 7-7 0-8-4 0-4 3-5Z" />
        <ellipse cx="-8" cy="7" rx="4.6" ry="3.4" />
        <circle cx="9" cy="-10" r="2.6" />
        <circle cx="-1" cy="14" r="2.2" />
        <circle cx="-15" cy="0" r="1.8" />
      </g>
    </g>
  )
}

/** x, y, size and which of three rhythms it twinkles in. */
const STARS = [[1279, 134, 1.3, 1], [1339, 275, 0.7, 1], [514, 336, 0.7, 0], [235, 194, 1, 0], [783, 282, 0.7, 2], [514, 10, 1.3, 0], [839, 147, 0.8, 1], [330, 394, 1.7, 0], [288, 320, 1.1, 1], [263, 71, 0.7, 0], [432, 400, 0.8, 0], [344, 152, 0.9, 0], [1108, 452, 1.3, 2], [423, 97, 1.3, 0], [788, 156, 0.7, 1], [853, 88, 0.8, 1], [137, 173, 0.9, 2], [1204, 5, 1.1, 2], [696, 37, 0.9, 1], [630, 250, 1.3, 1], [382, 250, 1, 2], [364, 33, 0.9, 0], [736, 436, 1, 0], [1128, 407, 1, 1], [774, 300, 1.7, 0], [931, 27, 1.3, 0], [1281, 104, 0.7, 0], [950, 180, 1.1, 1], [1078, 132, 1.7, 1], [225, 305, 1.3, 1], [609, 22, 1, 0], [430, 178, 1.1, 2], [746, 79, 0.9, 1], [1120, 51, 0.9, 2], [652, 160, 0.8, 0], [1287, 80, 1.3, 2], [637, 251, 0.8, 2], [103, 45, 1.1, 2], [835, 20, 0.8, 2], [1220, 180, 1.7, 1], [937, 337, 1, 0], [118, 330, 0.7, 1], [688, 433, 0.8, 0], [1159, 71, 1.3, 1], [222, 90, 1, 1], [309, 34, 1.7, 1], [607, 76, 1, 2], [350, 271, 1, 1], [654, 249, 0.9, 1], [966, 210, 0.8, 0], [776, 424, 1.1, 0], [1288, 259, 1.7, 1], [372, 49, 1, 1], [1059, 404, 1.1, 2], [743, 36, 1.7, 1], [1207, 343, 0.7, 1], [748, 290, 1.3, 2], [579, 431, 1, 1], [605, 178, 1.3, 0], [1193, 440, 0.7, 1], [1124, 400, 0.9, 1], [1379, 144, 1, 1], [1028, 335, 1.3, 1], [716, 144, 1.3, 1], [840, 183, 1.7, 0], [925, 190, 0.9, 2], [294, 275, 0.8, 0], [745, 441, 1, 1], [165, 372, 1.3, 2], [857, 91, 1.1, 2], [1061, 344, 1, 1], [1281, 287, 1.7, 2], [558, 372, 0.7, 0], [331, 304, 1, 2], [1335, 96, 0.8, 2], [373, 327, 1.3, 0], [969, 119, 0.8, 0], [277, 60, 0.9, 0], [992, 103, 1.1, 0], [854, 242, 0.9, 1], [1360, 317, 0.7, 2], [422, 125, 1.3, 1], [5, 183, 1, 1], [843, 447, 0.7, 2], [1124, 195, 0.7, 2], [1260, 158, 0.7, 1], [1120, 266, 0.9, 2], [604, 184, 1.7, 0], [862, 213, 1.7, 2], [1319, 279, 0.9, 1], [295, 84, 1.1, 1], [1158, 248, 0.8, 0], [1250, 50, 0.9, 2], [5, 199, 0.7, 1], [1162, 318, 1.1, 0], [670, 326, 1.1, 1], [883, 225, 0.8, 1], [600, 249, 1.3, 1], [790, 441, 0.8, 2], [1220, 137, 1.3, 1], [1020, 132, 1, 0], [657, 161, 1, 1], [297, 248, 0.7, 0], [1355, 322, 1, 0], [604, 24, 1.7, 0], [807, 10, 1, 2], [1151, 144, 0.8, 1], [79, 129, 1, 1], [320, 373, 0.9, 1], [1012, 315, 1, 2], [1324, 446, 1.1, 2], [246, 12, 1.7, 0], [619, 148, 1.1, 2], [692, 318, 0.9, 2], [1089, 17, 1, 1], [743, 353, 1.3, 2], [275, 22, 0.7, 1], [1137, 237, 1.3, 0], [1121, 101, 0.7, 1], [879, 308, 1.1, 2]] as [number, number, number, number][]

/** A clear night: stars, the moon and now and then a falling star. */
function NightSky({ clear }: { clear: boolean }) {
  return (
    <>
      <svg viewBox="0 0 1400 480" preserveAspectRatio="xMidYMin slice" className="pm-stars">
        {STARS.slice(0, clear ? STARS.length : 34).map(([x, y, size, turn], i) => (
          <circle key={i} cx={x} cy={y} r={size} className={i % 3 === 0 ? `pm-star pm-star-${turn}` : undefined} />
        ))}
        {clear && <path d="M0 0-70 26" className="pm-falling-star" />}
      </svg>
      <svg viewBox="-66 -66 132 132" className="pm-sky-light pm-sky-moon">
        <Moon size={1} />
      </svg>
    </>
  )
}

/** x along the ground, its height there, width and storeys. */
const HOUSES: [number, number, number, number][] = [
  [40, 262, 34, 1], [92, 256, 26, 2], [210, 244, 38, 1], [262, 238, 24, 3], [470, 226, 36, 1], [520, 224, 26, 2], [640, 228, 40, 1],
  [812, 236, 26, 3], [858, 238, 36, 1], [960, 240, 28, 2], [1100, 236, 40, 1], [1156, 232, 26, 3], [1290, 224, 36, 1], [1340, 222, 28, 2]
]
const LAMPS = [160, 390, 580, 740, 1030, 1220]

/** People at home: lit windows on the hills, and street lamps along the road. */
function NightLights() {
  return (
    <g>
      <defs>
        <radialGradient id="pm-lamp">
          <stop offset="0" stopColor="#ffe3a0" stopOpacity="0.85" />
          <stop offset="0.35" stopColor="#ffc861" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffb63d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pm-lamp-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffdf95" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffdf95" stopOpacity="0" />
        </linearGradient>
      </defs>
      {HOUSES.map(([x, y, width, floors], i) => {
        const tall = 16 + floors * 13
        const windows = width > 32 ? 3 : 2
        return (
          <g key={x} transform={`translate(${x} ${y + 10})`}>
            <rect y={-tall} width={width} height={tall + 8} fill="#0b1024" />
            <path d={floors === 1 ? `M-5 ${-tall}L${width / 2} ${-tall - 15} ${width + 5} ${-tall}Z` : `M-2 ${-tall}h${width + 4}v-3h${-width - 4}Z`} fill="#070b1a" />
            {Array.from({ length: windows * floors }, (_, n) => {
              const dark = (n * 5 + i * 3) % 7 === 0
              return (
                <g key={n} transform={`translate(${(width / windows) * ((n % windows) + 0.5)} ${-tall + 12 + Math.floor(n / windows) * 13})`}>
                  {!dark && <circle r="11" fill="url(#pm-lamp)" opacity="0.55" />}
                  <rect x="-3" y="-4" width="6" height="8" rx="0.6" fill={dark ? '#1c2443' : (n + i) % 4 === 0 ? '#ffe9b8' : '#ffc95c'} className={(n + i) % 5 === 1 ? 'pm-window-flicker' : undefined} />
                </g>
              )
            })}
          </g>
        )
      })}
      {LAMPS.map((x) => (
        <g key={x} transform={`translate(${x} 270)`}>
          <path d="M-22 6 9-44H13L42 6Z" fill="url(#pm-lamp-beam)" />
          <ellipse cx="10" cy="7" rx="32" ry="5" fill="#ffd98a" opacity="0.2" />
          <path d="M0 8V-46Q0-51 5-51H10" fill="none" stroke="#2a3256" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="11" cy="-48" r="20" fill="url(#pm-lamp)" />
          <circle cx="11" cy="-48" r="3.2" fill="#fff3cf" />
        </g>
      ))}
    </g>
  )
}

export function Cloud({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M-34 16a13 13 0 0 1 2-25 20 20 0 0 1 37-8 17 17 0 0 1 30 6A14 14 0 0 1 36 16Z"
      fill={color}
    />
  )
}

const DROPS = [-26, -14, -2, 10, 22, 32]
function Drops({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={color} strokeWidth="2" strokeLinecap="round">
      {DROPS.map((dx, i) => (
        <path key={dx} d={`M${dx} 0l-3 8`} className="pm-drop" style={{ animationDelay: `${-((i * 5) % 7) / 7}s` }} />
      ))}
    </g>
  )
}

function Umbrella({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0-34V22q0 9 8 9t8-8" stroke="#5a4636" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M-42 0A42 40 0 0 1 42 0q-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0Z" fill="#e5484d" />
      <path d="M-14 0Q-13-28 0-40 13-28 14 0 7-7 0 0-7-7-14 0Z" fill="#f7a13b" />
      <circle cy="-41" r="2.5" fill="#5a4636" />
    </g>
  )
}

function Mustard({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0 0Q2-22 0-46M0-16Q-9-20-13-30M0-22Q9-26 12-37" stroke="#4d8f3c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M0-8q-12-2-14-12 12 0 14 12ZM0-12q12-1 15-11-12-1-15 11Z" fill="#5da548" />
      {[[0, -48], [-5, -44], [5, -44], [-14, -32], [-10, -35], [12, -39], [16, -36], [0, -40]].map(([cx, cy]) => (
        <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="4" fill="#f8cf2e" stroke="#e0ab12" strokeWidth="0.7" />
      ))}
    </g>
  )
}

export function Butterfly({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <g className="pm-flutter">
        <path d="M0 0C-4-13-18-15-17-5-16 2-7 3 0 1ZM0 1C-8 2-14 7-10 12-6 15-1 9 0 3Z" fill={color} />
        <path d="M0 0C4-13 18-15 17-5 16 2 7 3 0 1ZM0 1C8 2 14 7 10 12 6 15 1 9 0 3Z" fill={color} />
      </g>
      <path d="M0-5V9M0-5l-4-6M0-5l4-6" stroke="#3a2c28" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </g>
  )
}

function Tree({ x, y, size, leaves }: { x: number; y: number; size: number; leaves: [string, string] }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-7 0Q-3-6-3-26L-17-44-13-47-2-36-1-58H3L4-34 14-46 18-43 5-24Q5-6 9 0Z" fill="#7a5134" />
      <path d="M-34-52a15 15 0 0 1 5-25 19 19 0 0 1 28-18 19 19 0 0 1 29 17 15 15 0 0 1 6 26 15 15 0 0 1-22 7 18 18 0 0 1-24 1 15 15 0 0 1-22-8Z" fill={leaves[0]} />
      <path d="M-28-60a10 10 0 0 1 6-15 14 14 0 0 1 20-13 13 13 0 0 1 14 5q-10-1-13 7-9-2-12 7-9 0-15 9Z" fill={leaves[1]} />
    </g>
  )
}

/** x, width, height, wall colour; windows fill in by themselves. */
type Block = [number, number, number, string]

/** Flat-roofed houses and flats, some with a water tank on top. */
function Blocks({ list }: { list: Block[] }) {
  return (
    <>
      {list.map(([x, width, height, color], i) => {
        const columns = Math.floor((width - 4) / 7)
        const rows = Math.floor((height - 5) / 10)
        const gap = (width - columns * 3.6) / (columns + 1)
        return (
          <g key={x} transform={`translate(${x} ${-height})`}>
            {i % 2 === 0 && <path d={`M${width * 0.25} 0v-3h1v3m5 0v-3h1v3M${width * 0.25 - 1}-9h9v6h-9Z`} fill="#4d5a63" stroke="#4d5a63" strokeWidth="0.6" />}
            <rect width={width} height={height} fill={color} className="pm-wall" />
            <rect x="-1" width={width + 2} height="2.4" fill="#000000" opacity="0.16" />
            {Array.from({ length: columns * rows }, (_, n) => (
              <rect
                key={n}
                x={gap + (n % columns) * (3.6 + gap)}
                y={6 + Math.floor(n / columns) * 10}
                width="3.6"
                height="5"
                rx="0.5"
                className={(n * 3 + i) % 4 === 0 ? undefined : 'pm-window'}
                fill={(n * 7 + i * 3) % 5 === 0 ? '#ffe7a3' : '#6d3f2a'}
                opacity={(n * 7 + i * 3) % 5 === 0 ? 1 : 0.5}
              />
            ))}
          </g>
        )
      })}
    </>
  )
}

/** A hot day over a North Indian city, with the hills behind it. */
function SummerCity() {
  return (
    <>
      <Sun x={118} y={34} size={0.98} />
      <path d="M0 92 22 70 38 84 60 58 82 82 100 68 122 88 142 72 160 86V130H0Z" fill="#c98a58" opacity="0.75" />
      <path d="M60 58l-10 12 6-1 4 4 5-5 6 2ZM22 70l-7 7 5 0 3 2 5-4Z" fill="#fff1dc" opacity="0.9" />
      <g transform="translate(0 122)">
        <Blocks
          list={[
            [4, 19, 40, '#d98d5b'], [25, 15, 26, '#e8b27c'], [42, 20, 56, '#c97a4c'], [64, 16, 34, '#e3a672'],
            [82, 21, 46, '#d98d5b'], [105, 16, 28, '#e8b27c'], [123, 18, 38, '#dc9763'], [142, 15, 24, '#e3a672']
          ]}
        />
      </g>
      <path d="M0 122q80-5 160 0v8H0Z" fill="#8f9a4b" />
      {[[42, 122, 7], [124, 122, 6.4], [50, 123, 4.6], [116, 123, 4.4]].map(([x, y, r]) => (
        <path key={x} d={`M${x - r} ${y}a${r} ${r * 1.1} 0 0 1 ${r * 2} 0Z`} fill="#6f8f42" />
      ))}
      <path d="M58 36q3-3 5 0 2-3 5 0M74 26q2.4-2.4 4 0 1.6-2.4 4 0" stroke="#6b3a1e" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    </>
  )
}

function Leaf({ x, y, size, turn, color }: { x: number; y: number; size: number; turn: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
      <path d="M0-11Q9-3 0 11-9-3 0-11Z" fill={color} />
      <path d="M0-9V14" stroke="#7a4a20" strokeWidth="1" />
    </g>
  )
}

function SnowyPine({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M0-72 15-46H9L23-22H-23L-9-46H-15Z" fill="#2c6b63" />
      <path d="M0-72 9-56q-9 6-18 0ZM-9-46 0-52 9-46 15-36q-15 7-30 0Z" fill="#eef6ff" />
      <path d="M-3-22h6V0h-6Z" fill="#5d4433" />
    </g>
  )
}

/** A clay lamp with a living flame. */
export function Diya({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <circle cy="-24" r="22" fill="#ffc04a" opacity="0.28" />
      <g className="pm-flame">
        <path d="M0-42Q10-28 5-20 0-15-5-20-10-28 0-42Z" fill="#ff9d1f" />
        <path d="M0-34Q5-26 2.5-21 0-18-2.5-21-5-26 0-34Z" fill="#ffe58a" />
      </g>
      <path d="M-26-14Q0-5 26-14 23 6 0 7-23 6-26-14Z" fill="#c2572b" />
      <path d="M-26-14Q0-22 26-14 0-5-26-14Z" fill="#8f3a18" />
      <path d="M-18-3Q0 3 18-3" stroke="#f7c948" strokeWidth="2.2" fill="none" strokeDasharray="0.1 5" strokeLinecap="round" />
    </g>
  )
}

/** A paper lantern (kandil) on its string. */
export function Kandil({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <g className="pm-hang">
        <path d="M0-40V-20" stroke="#8a6a3a" strokeWidth="1.2" />
        <circle r="24" fill="#ffd36b" opacity="0.25" />
        <path d="M0-20 15-7V8L0 19-15 8V-7Z" fill={color} />
        <path d="M0-20 6-7V8L0 19-6 8V-7Z" fill="#ffd36b" />
        <path d="M-15-7H15M-15 8H15" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1" />
        <path d="M-9 13l-2 15M-3 17l-1 16M3 17l1 16M9 13l2 15" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </g>
  )
}

function Rangoli({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size} ${size * 0.36})`}>
      {[[34, '#e0497a'], [27, '#f7b32b'], [20, '#2aa198']].map(([r, color]) => (
        <g key={r} fill={String(color)}>
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse key={i} cy={-Number(r)} rx="6" ry="9" transform={`rotate(${i * 30})`} />
          ))}
        </g>
      ))}
      <circle r="13" fill="#ffffff" />
      <circle r="8" fill="#e2541f" />
    </g>
  )
}

/** A burst of coloured powder. */
export function Gulal({ x, y, size, color, delay = 0 }: { x: number; y: number; size: number; color: string; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <radialGradient id={`pm-gulal-${color.slice(1)}`}>
        <stop offset="0" stopColor={color} />
        <stop offset="0.55" stopColor={color} stopOpacity="0.85" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </radialGradient>
      <g className="pm-puff" fill={color} style={{ animationDelay: `${-delay}s` }}>
        {[[0, 0, 20, 0.55], [-17, 6, 13, 0.45], [16, -7, 14, 0.45], [5, 16, 12, 0.4], [-8, -16, 11, 0.4]].map(([cx, cy, r, o]) => (
          <circle key={cx} cx={cx} cy={cy} r={r * 1.6} opacity={Math.min(1, 0.5 + o)} fill={`url(#pm-gulal-${color.slice(1)})`} />
        ))}
        {[[-31, -6], [-24, 21], [29, 13], [33, -13], [10, -30], [-20, -27]].map(([cx, cy]) => (
          <circle key={cx} cx={cx} cy={cy} r="2.4" />
        ))}
      </g>
    </g>
  )
}

function Plate({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-16 0Q-9-15 0-17 9-15 16 0Z" fill={color} />
      <ellipse rx="21" ry="5" fill="#d9a441" />
      <ellipse cy="-1.5" rx="17" ry="3.2" fill={color} />
    </g>
  )
}

/** Drawn in a box of 160 by 130 with the ground at 124. */
const PICTURES: Record<PictureLook, ReactNode> = {
  winter: (
    <>
      <path d="M0 124q40-16 82-9t78-3v18H0Z" fill="#f2f8ff" />
      {[[44, 118, 0.9], [112, 120, 1.2]].map(([x, y, size]) => (
        <SnowyPine key={x} x={x} y={y} size={size} />
      ))}
    </>
  ),
  spring: (
    <>
      <path d="M0 126q80-12 160 0v4H0Z" fill="#7cb860" />
      {[[22, 0.85], [44, 1.1], [68, 0.9], [92, 1.2], [116, 0.95], [140, 1.05]].map(([x, size]) => (
        <Mustard key={x} x={x} y={127} size={size} />
      ))}
      <Butterfly x={54} y={42} size={0.95} color="#ef6aa0" />
      <Butterfly x={118} y={30} size={0.75} color="#f29b38" />
    </>
  ),
  summer: (
    <SummerCity />
  ),
  monsoon: (
    <>
      <Cloud x={52} y={26} size={0.95} color="#90a6b8" />
      <Cloud x={112} y={34} size={1.05} color="#a9bccb" />
      <Drops x={52} y={48} color="#5fa8e0" />
      <Drops x={112} y={58} color="#5fa8e0" />
      <path d="M0 126q80-9 160 0v4H0Z" fill="#4f9a6c" />
      <ellipse cx="116" cy="124" rx="26" ry="3" fill="#8cc3e6" />
      <Umbrella x={66} y={94} size={0.82} />
    </>
  ),
  autumn: (
    <>
      <path d="M0 125q80-9 160 0v5H0Z" fill="#cf9a50" />
      <Tree x={92} y={125} size={1.08} leaves={['#dd7a2a', '#f0ab3c']} />
      <Leaf x={36} y={62} size={0.9} turn={38} color="#e2852e" />
      <Leaf x={52} y={96} size={0.8} turn={-50} color="#efb23d" />
      <Leaf x={24} y={112} size={0.85} turn={80} color="#cc5a28" />
      <Leaf x={140} y={106} size={0.75} turn={-24} color="#e2852e" />
    </>
  ),
  diwali: (
    <>
      <Kandil x={42} y={40} size={0.9} color="#d6336c" />
      <Kandil x={122} y={32} size={0.75} color="#f08c1a" />
      <Rangoli x={80} y={116} size={1.25} />
      <Diya x={80} y={112} size={1} />
      <Diya x={28} y={120} size={0.62} />
      <Diya x={134} y={120} size={0.62} />
    </>
  ),
  holi: (
    <>
      <Gulal x={48} y={46} size={1.05} color="#ec3f8c" />
      <Gulal x={108} y={34} size={0.95} color="#2a9df0" delay={1.3} />
      <Gulal x={82} y={74} size={0.9} color="#f6c312" delay={2.4} />
      <Gulal x={134} y={74} size={0.7} color="#36b45c" delay={0.7} />
      <Plate x={36} y={120} color="#ec3f8c" />
      <Plate x={80} y={122} color="#f6c312" />
      <Plate x={124} y={120} color="#36b45c" />
    </>
  )
}

export function Picture({ look }: { look: PictureLook }) {
  return PICTURES[look]
}

/** The real sky over a season's landscape; without the weather, what the season usually brings. */
export function skyFor(season: SeasonName, weather: Weather | null): Pick<Weather, 'kind' | 'day'> {
  if (weather) return weather
  return { kind: season === 'monsoon' ? 'rain' : season === 'winter' ? 'fog' : 'clear', day: true }
}

/** Hills and plants along the bottom of the window. */
export function SeasonLand({ look, night = false }: { look: PictureLook; night?: boolean }) {
  const plants: ReactNode = {
    winter: [[60, 262, 1.5], [150, 250, 1.1], [700, 238, 1.2], [1090, 236, 1.3], [1190, 246, 1.8], [1330, 250, 1.4]].map(([x, y, size]) => (
      <SnowyPine key={x} x={x} y={y} size={size} />
    )),
    spring: Array.from({ length: 34 }, (_, i) => <Mustard key={i} x={18 + i * 42} y={304} size={1.3 + ((i * 7) % 5) * 0.12} />),
    summer: (
      <>
        <g transform="translate(0 268) scale(2.1)">
          <Blocks
            list={[
              [6, 22, 44, '#d98d5b'], [32, 16, 30, '#e8b27c'], [52, 24, 52, '#cf8152'], [82, 18, 34, '#e3a672'], [150, 20, 40, '#dc9763'],
              [176, 16, 28, '#e8b27c'], [196, 26, 56, '#cf8152'], [228, 18, 38, '#d98d5b'], [252, 22, 30, '#e3a672'],
              [280, 24, 50, '#cf8152'], [310, 18, 34, '#e8b27c'], [334, 26, 60, '#d98d5b'], [366, 20, 38, '#dc9763'], [400, 22, 46, '#cf8152'],
              [428, 16, 32, '#e8b27c'], [450, 26, 54, '#d98d5b'], [482, 18, 36, '#e3a672'], [506, 22, 48, '#cf8152'], [534, 20, 34, '#dc9763'],
              [560, 26, 52, '#d98d5b'], [592, 18, 30, '#e8b27c'], [616, 24, 44, '#cf8152']
            ]}
          />
        </g>
      </>
    ),
    monsoon: (
      <>
        <Tree x={130} y={262} size={1.8} leaves={['#2f8559', '#4aa673']} />
        <Tree x={1230} y={256} size={2.1} leaves={['#2f8559', '#4aa673']} />
        <Umbrella x={980} y={236} size={1.3} />
      </>
    ),
    autumn: (
      <>
        <Tree x={150} y={262} size={2} leaves={['#dd7a2a', '#f0ab3c']} />
        <Tree x={1060} y={250} size={1.5} leaves={['#cc5a28', '#e2852e']} />
        <Tree x={1250} y={260} size={2.2} leaves={['#e2952e', '#f4c04c']} />
      </>
    ),
    diwali: Array.from({ length: 15 }, (_, i) => <Diya key={i} x={50 + i * 94} y={284 + (i % 2) * 8} size={1.05} />),
    holi: (
      <>
        {[[120, 200, 2.4, '#ec3f8c', 0], [420, 238, 1.9, '#2a9df0', 1], [760, 220, 2.2, '#f6c312', 2], [1010, 232, 2, '#36b45c', 3], [1270, 196, 2.5, '#8e44c9', 1.5]].map(
          ([x, y, size, color, delay]) => (
            <Gulal key={x} x={Number(x)} y={Number(y)} size={Number(size)} color={String(color)} delay={Number(delay)} />
          )
        )}
      </>
    )
  }[look]
  return (
    <>
      {look === 'summer' ? (
        // The first hills of the Himalaya.
        <path d="M0 210 110 120 190 176 330 78 450 170 560 112 690 186 830 92 960 168 1080 104 1200 178 1310 116 1400 170V300H0Z" className="pm-land-far" />
      ) : (
        <path d="M0 176Q220 96 500 154T1020 134T1400 164V300H0Z" className="pm-land-far" />
      )}
      {look !== 'summer' && <path d="M0 238Q320 180 680 226T1400 216V300H0Z" className="pm-land-near" />}
      <g className="pm-land-art">{plants}</g>
      {night && look !== 'summer' && <NightLights />}
      {look === 'summer' && <path d="M0 266Q320 254 680 266T1400 262V300H0Z" className="pm-land-near" />}
    </>
  )
}

/** Sun, moon, clouds, rain, fog or lightning in the background. */
export function SeasonSky({ sky }: { sky: Pick<Weather, 'kind' | 'day'> }) {
  const { kind, day } = sky
  const wet = kind === 'rain' || kind === 'storm'
  return (
    <>
      {(kind === 'clear' || kind === 'cloudy') &&
        (day ? (
          <svg viewBox="-46 -46 92 92" className="pm-sky-light">
            <Sun x={0} y={0} size={1} />
          </svg>
        ) : (
          <NightSky clear={kind === 'clear'} />
        ))}
      {(kind === 'cloudy' || wet) &&
        [[46, 7, 200, 80], [62, 3, 170, 95], [82, 6, 230, 85]].map(([left, top, width, seconds], i) => (
          <svg
            key={left}
            viewBox="-50 -32 104 52"
            className={`pm-cloud ${wet ? 'pm-cloud-wet' : ''}`}
            style={{ left: `${left}%`, top: `${top}%`, width, animationDuration: `${seconds}s`, animationDelay: `${-i * 9}s` }}
          >
            <Cloud x={0} y={0} size={1} color="currentColor" />
          </svg>
        ))}
      {wet && (
        <>
          <span className="pm-rain pm-rain-far" />
          <span className="pm-rain pm-rain-near" />
        </>
      )}
      {kind === 'storm' && <Lightning className="absolute inset-0 h-full w-full" between={[0.5, 0.97]} />}
      {kind === 'fog' && (
        <>
          <span className="pm-fog" style={{ top: '18%' }} />
          <span className="pm-fog pm-fog-late" style={{ top: '52%' }} />
        </>
      )}
    </>
  )
}
