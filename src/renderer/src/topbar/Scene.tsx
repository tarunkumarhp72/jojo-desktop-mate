import type { ReactNode } from 'react'
import type { BarLook } from '../lib/look'
import { FlyPast, type FlightPlan } from '../settings/FlyPast'
import { Lightning } from '../settings/Lightning'
import { Picture } from '../settings/Seasons'
import { Pine, Sleigh } from '../settings/Christmas'
import { BalloonArt, Bonfire, Burst, Kite, Tricolour } from '../settings/Festival'

/** x, size and delay of each flake; spread so that no two fall together. */
const FLAKES = [[14, 1.6, 0], [32, 2.4, 2.1], [51, 1.5, 3.4], [68, 2, 0.9], [86, 1.5, 2.7], [103, 2.4, 1.5], [121, 1.7, 3.9], [138, 2.1, 0.4], [152, 1.5, 3]]

function Snow() {
  return (
    <g className="tb-snow">
      {FLAKES.map(([x, r, delay]) => (
        <circle key={x} cx={x} cy="-5" r={r} style={{ animationDelay: `${-delay}s` }} />
      ))}
    </g>
  )
}

function Balloon({ x, size, color, delay }: { x: number; size: number; color: string; delay: number }) {
  return (
    <g className="tb-rise" style={{ animationDelay: `${-delay}s` }}>
      <g transform={`translate(${x} 0) scale(${size})`}>
        <BalloonArt color={color} />
      </g>
    </g>
  )
}

const SCENES: Record<BarLook, ReactNode> = {
  winter: (
    <>
      <Pine x={112} y={122} size={0.72} />
      <Pine x={142} y={124} size={0.95} />
      <Snow />
    </>
  ),
  spring: <Picture look="spring" />,
  summer: <Picture look="summer" />,
  monsoon: <Picture look="monsoon" />,
  autumn: <Picture look="autumn" />,
  diwali: <Picture look="diwali" />,
  holi: <Picture look="holi" />,
  christmas: (
    <>
      <Pine x={96} y={122} size={0.62} />
      <Pine x={134} y={124} size={0.98} lights />
      <path d="M40 120q50-13 120-6v6Z" fill="#ffffff" opacity="0.9" />
      <Snow />
    </>
  ),
  'new-year': (
    <>
      <Balloon x={56} size={0.95} color="#ef5d84" delay={0} />
      <Balloon x={136} size={1.1} color="#5468e0" delay={2.4} />
      <Balloon x={96} size={0.85} color="#e9b32c" delay={4.6} />
      <Burst x={116} y={34} size={0.8} color="#e9a91c" turn={0} />
      <Burst x={76} y={56} size={0.55} color="#e0497a" turn={1} />
      <Burst x={142} y={76} size={0.5} color="#3f8fe0" turn={1} />
    </>
  ),
  lohri: (
    <>
      <Bonfire x={118} y={112} size={0.95} />
      <g className="tb-sparks" fill="#f58a1f">
        {[[100, 0], [110, 1.3], [118, 0.6], [127, 1.9], [136, 1]].map(([x, delay]) => (
          <circle key={x} cx={x} cy="66" r="1.7" style={{ animationDelay: `${-delay}s` }} />
        ))}
      </g>
    </>
  ),
  sankranti: (
    <>
      <g className="tb-sway">
        <path d="M112 44Q100 88 62 122" stroke="currentColor" strokeOpacity="0.35" fill="none" />
        <Kite x={112} y={42} size={1.15} tilt={-12} colors={['#e5383b', '#ffd166']} />
      </g>
      <g className="tb-sway tb-sway-late">
        <path d="M142 82Q136 104 108 122" stroke="currentColor" strokeOpacity="0.35" fill="none" />
        <Kite x={142} y={80} size={0.8} tilt={12} colors={['#2a9d5c', '#ffe08a']} />
      </g>
    </>
  ),
  'republic-day': (
    <>
      <g className="tb-flag">
        <Tricolour x={104} y={46} size={0.62} pole={130} />
      </g>
    </>
  ),
  'independence-day': (
    <>
      <Balloon x={62} size={0.9} color="#ff9933" delay={0} />
      <Balloon x={84} size={0.75} color="#ffffff" delay={3.4} />
      <Balloon x={146} size={0.8} color="#138808" delay={1.7} />
      <g className="tb-flag">
        <Tricolour x={100} y={34} size={0.68} pole={140} />
      </g>
    </>
  )
}

const PASSING: FlightPlan = { from: [-0.1, 0.62], to: [1.25, 0.02], scale: 0.56, speed: 52, hang: 3.6, pause: 2.2 }

/** A small moving picture at the right end of the bar, behind the text. */
export function BarScene({ look, storm }: { look: BarLook; storm: boolean }) {
  return (
    <div aria-hidden className="tb-scene">
      {(look === 'republic-day' || look === 'independence-day') && <FlyPast plan={PASSING} className="absolute inset-0 h-full w-full" />}
      <svg viewBox="0 0 160 120" className="absolute inset-0 h-full w-full">
        {SCENES[look]}
      </svg>
      {storm && look === 'monsoon' && <Lightning className="absolute inset-0 h-full w-full" between={[0.5, 0.9]} thick={0.7} first={0.9} />}
      {look === 'christmas' && <Sleigh className="tb-sleigh" />}
    </div>
  )
}
