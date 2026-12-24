import type { FestivalTheme, SeasonName, Weather } from '@shared/types'
import { newYear } from '@shared/season'
import { FlyPast, type FlightPlan } from './FlyPast'
import { Lightning } from './Lightning'
import { Butterfly, Kandil, Picture, SeasonLand, SeasonSky, Sun, skyFor, type PictureLook } from './Seasons'
import { Card } from './ui'

/** What the dashboard is decorated for: a festival (Christmas has its own file), or the season. */
export type DashboardLook = Exclude<FestivalTheme, 'christmas'> | SeasonName

const PICTURED: ReadonlySet<DashboardLook> = new Set(['winter', 'spring', 'summer', 'monsoon', 'autumn', 'diwali', 'holi'])
const isPictured = (look: DashboardLook): look is PictureLook => PICTURED.has(look)
const SEASONS: ReadonlySet<DashboardLook> = new Set(['winter', 'spring', 'summer', 'monsoon', 'autumn'])
const isSeason = (look: DashboardLook): look is SeasonName => SEASONS.has(look)

const BUNTING: Partial<Record<DashboardLook, string[]>> = {
  'new-year': ['#f5c84b', '#5468e0', '#ef5d84', '#37b0c9'],
  lohri: ['#f2a126', '#e2541f', '#f7c544', '#b3261e'],
  sankranti: ['#e5383b', '#ffd166', '#1f7fd1', '#2a9d5c'],
  'republic-day': ['#ff9933', '#ffffff', '#138808'],
  holi: ['#ec3f8c', '#f6c312', '#2a9df0', '#36b45c', '#8e44c9'],
  'independence-day': ['#ff9933', '#ffffff', '#138808'],
  diwali: ['#f2a126', '#e2541f', '#f7c544', '#b3261e']
}

/** Paper flags on a string along the top of the page; marigolds for Lohri and Diwali; nothing for a season. */
export function Bunting({ festival }: { festival: DashboardLook }) {
  const colors = BUNTING[festival]
  if (!colors) return null
  const swag = colors.length * 40
  const sag = (x: number): number => 14 * Math.sin((x / swag) * Math.PI)
  return (
    <div className="pointer-events-none relative z-10 h-0" aria-hidden="true">
      <svg className="absolute inset-x-0 top-0 h-[36px] w-full">
        <defs>
          <pattern id="pm-bunting" width={swag} height="36" patternUnits="userSpaceOnUse">
            <path d={`M0 0Q${swag / 2} 28 ${swag} 0`} stroke="#6b6257" strokeWidth="1.4" fill="none" />
            {colors.map((color, i) => {
              const x = 20 + i * 40
              if (festival === 'lohri' || festival === 'diwali') {
                return (
                  <g key={x}>
                    {[-13, 0, 13].map((dx) => (
                      <g key={dx} fill={color}>
                        <circle cx={x + dx} cy={sag(x + dx) + 4} r="6.2" stroke="#a8480f" strokeOpacity="0.35" strokeWidth="0.8" />
                        <circle cx={x + dx} cy={sag(x + dx) + 4} r="2.4" fill="#8f3a08" opacity="0.35" />
                      </g>
                    ))}
                  </g>
                )
              }
              return (
                <path
                  key={x}
                  d={`M${x - 13} ${sag(x - 13)}L${x + 13} ${sag(x + 13)}L${x} ${sag(x) + 19}Z`}
                  fill={color}
                  stroke="#1c2433"
                  strokeOpacity="0.18"
                  strokeWidth="0.8"
                />
              )
            })}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#pm-bunting)" />
      </svg>
    </div>
  )
}

export function Burst({ x, y, size, color, turn }: { x: number; y: number; size: number; color: string; turn: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} className={`pm-burst pm-twinkle-${turn}`} stroke={color} strokeLinecap="round">
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2
        const [c, s] = [Math.cos(a), Math.sin(a)]
        return (
          <g key={i}>
            <path d={`M${c * 7} ${s * 7}L${c * 19} ${s * 19}`} strokeWidth="1.8" />
            <circle cx={c * 24} cy={s * 24} r="1.5" fill={color} stroke="none" />
          </g>
        )
      })}
    </g>
  )
}

export function Kite({ x, y, size, tilt, colors }: { x: number; y: number; size: number; tilt: number; colors: [string, string] }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size})`}>
      <path d="M0-20 18 0 0 20-18 0Z" fill={colors[0]} />
      <path d="M0-20 18 0H0ZM0 20-18 0H0Z" fill={colors[1]} />
      <path d="M0-20V20M-18 0Q0-15 18 0" stroke="#5b3c1c" strokeOpacity="0.65" strokeWidth="1" fill="none" />
      <path d="M0 19l5 9h-10Z" fill={colors[0]} />
    </g>
  )
}

export function Bonfire({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse cx="0" cy="2" rx="44" ry="7" fill="#000000" opacity="0.28" />
      <radialGradient id="pm-glow">
        <stop offset="0" stopColor="#ffa53a" stopOpacity="0.42" />
        <stop offset="1" stopColor="#ffa53a" stopOpacity="0" />
      </radialGradient>
      <circle cx="0" cy="-28" r="66" fill="url(#pm-glow)" />
      <g className="pm-flame">
        <path d="M-25-4C-31-26-15-33-17-54-5-47-4-39-3-33 1-45-3-60 5-72 7-55 19-47 17-32 21-36 23-41 22-46 32-31 31-15 24-4Z" fill="#e2541f" />
        <path d="M-17-4C-21-19-10-25-10-38-3-32-3-25-1-22 2-33 1-41 6-50 7-38 14-31 12-20 16-23 17-27 17-30 23-19 21-10 17-4Z" fill="#f99b1c" />
        <path d="M-9-4C-12-13-5-17-4-26 1-20 2-16 2-14 5-19 5-23 7-27 12-18 13-11 9-4Z" fill="#ffe08a" />
      </g>
      <g strokeLinecap="round" strokeWidth="8">
        <path d="M-32 0 24-9" stroke="#7a4522" />
        <path d="M32 0-24-9" stroke="#5f3418" />
        <path d="M-22 3H22" stroke="#8a5229" />
      </g>
      <g fill="#ffb84d">
        <circle cx="-22" cy="-62" r="1.8" className="pm-twinkle pm-twinkle-0" />
        <circle cx="22" cy="-70" r="1.6" className="pm-twinkle pm-twinkle-1" />
        <circle cx="-8" cy="-80" r="1.4" className="pm-twinkle pm-twinkle-1" />
        <circle cx="32" cy="-55" r="1.5" className="pm-twinkle pm-twinkle-0" />
      </g>
    </g>
  )
}

/** The flag, 3 by 2, with the 24 spokes of the chakra. */
export function Tricolour({ x, y, size, pole = 104 }: { x: number; y: number; size: number; pole?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <rect x="-3" y="-4" width="3" height={pole} rx="1.5" fill="#b9874b" />
      <circle cx="-1.5" cy="-6" r="3" fill="#e8bd55" />
      <rect width="78" height="17.4" fill="#ff9933" />
      <rect y="17.3" width="78" height="17.4" fill="#ffffff" />
      <rect y="34.6" width="78" height="17.4" fill="#138808" />
      <g transform="translate(39 26)" stroke="#000080" fill="none">
        <circle r="7.4" strokeWidth="1" />
        <circle r="1.2" fill="#000080" stroke="none" />
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d="M0 0V-7.2" strokeWidth="0.45" transform={`rotate(${i * 15})`} />
        ))}
      </g>
    </g>
  )
}

/** The picture at the foot of the sidebar. */
export function FestivalEmblem({ festival }: { festival: DashboardLook }) {
  const flag = festival === 'republic-day' || festival === 'independence-day'
  return (
    <svg viewBox={flag ? '0 0 180 226' : isPictured(festival) ? '0 0 160 132' : '0 0 180 150'} className="pm-sidebar-art mx-auto w-full max-w-[190px]" aria-hidden="true">
      {isPictured(festival) && <Picture look={festival} />}
      {festival === 'new-year' && (
        <>
          <Burst x={58} y={50} size={1.35} color="#f5c84b" turn={0} />
          <Burst x={128} y={38} size={1.05} color="#ff7f9f" turn={1} />
          <Burst x={112} y={92} size={0.8} color="#7fd4ff" turn={0} />
          <text x="90" y="140" textAnchor="middle" fill="#f5c84b" fontSize="26" fontWeight="700" letterSpacing="2">
            {newYear()}
          </text>
        </>
      )}
      {festival === 'lohri' && <Bonfire x={90} y={136} size={1.45} />}
      {festival === 'sankranti' && (
        <>
          <path d="M58 58Q70 110 40 150M124 40Q120 100 150 150M92 104Q96 130 88 150" stroke="#ffffff" strokeOpacity="0.4" fill="none" />
          <Kite x={58} y={56} size={1.5} tilt={-14} colors={['#e5383b', '#ffd166']} />
          <Kite x={124} y={38} size={1.15} tilt={12} colors={['#f29f05', '#ffffff']} />
          <Kite x={92} y={104} size={0.85} tilt={6} colors={['#2a9d5c', '#ffe08a']} />
        </>
      )}
      {flag && (
        <>
          <ellipse cx="62" cy="218" rx="36" ry="5" fill="#000000" opacity="0.25" />
          <Tricolour x={62} y={16} size={1.24} pole={165} />
        </>
      )}
    </svg>
  )
}

/** A balloon hanging round the origin, with its string. */
export function BalloonArt({ color }: { color: string }) {
  return (
    <>
      <path d="M0 13q4 8 0 16t0 14" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.9" />
      <path d="M0 12.5C-7 8-10 3-10-3a10 10 0 0 1 20 0c0 6-3 11-10 15.5l2.2 2.5h-4.4Z" fill={color} />
      <ellipse cx="-3.6" cy="-6" rx="2" ry="3.2" fill="#ffffff" opacity="0.55" transform="rotate(24 -3.6 -6)" />
    </>
  )
}

/** India Gate. */
function IndiaGate() {
  return (
    <g fill="#e6c79a">
      <path d="M232 132V66h100v66h-26v-34a24 24 0 0 0-48 0v34Z" />
      <path d="M226 60h112v7H226ZM236 52h92v8h-92ZM250 45h64v7h-64Z" fill="#d4b080" />
      <path d="M239 74h12v10h-12ZM313 74h12v10h-12Z" fill="#c29c69" />
    </g>
  )
}

/** Three bands across the sky, like the fly-past. */
function Ribbon() {
  return (
    <>
      <path d="M120 22Q250-14 440 14v10Q250-4 120 32Z" fill="#ff9933" />
      <path d="M120 32Q250-4 440 24v10Q250 6 120 42Z" fill="#ffffff" />
      <path d="M120 42Q250 6 440 34v10Q250 16 120 52Z" fill="#138808" />
    </>
  )
}

/** The Lahori Gate of the Red Fort, with the flag on top. */
function RedFort({ flag = true }: { flag?: boolean }) {
  return (
    <g>
      {flag && <Tricolour x={290} y={6} size={0.62} />}
      <g fill="#a8452f">
        <path d="M196 88h188v44H196Z" />
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={`M${197 + i * 11.8} 88v-4a4 4 0 0 1 8 0v4Z`} />
        ))}
      </g>
      <g fill="#bd5238">
        <path d="M250 60h80v72h-80Z" />
        <path d="M236 54h20v78h-20ZM324 54h20v78h-20Z" />
        <path d="M194 74h16v58h-16ZM370 74h16v58h-16Z" />
      </g>
      <path d="M233 52h26v4h-26ZM321 52h26v4h-26ZM192 72h20v3h-20ZM368 72h20v3h-20ZM250 58h80v3h-80Z" fill="#8f3524" />
      <g fill="#f3e6d2">
        <path d="M238 51a8 9 0 0 1 16 0ZM326 51a8 9 0 0 1 16 0ZM196 71a6 7 0 0 1 12 0ZM372 71a6 7 0 0 1 12 0Z" />
        {[264, 274, 284, 294, 304, 314].map((x) => (
          <path key={x} d={`M${x - 4} 57a4 5 0 0 1 8 0Z`} />
        ))}
      </g>
      <path d="M272 132v-32a18 18 0 0 1 36 0v32Z" fill="#8f3524" />
      <path d="M278 132v-29a12 12 0 0 1 24 0v29Z" fill="#4a1a12" />
    </g>
  )
}

function Scene({ festival, className }: { festival: DashboardLook; className: string }) {
  return (
    <svg
      viewBox="0 0 440 132"
      preserveAspectRatio="xMaxYMax meet"
      className={`absolute bottom-0 right-0 ${className}`}
      aria-hidden="true"
    >
      {isPictured(festival) && (
        <g transform="translate(262 2)">
          <Picture look={festival} />
        </g>
      )}
      {festival === 'new-year' && (
        <>
          <Burst x={120} y={48} size={1.2} color="#ff7f9f" turn={1} />
          <Burst x={210} y={36} size={1} color="#7fd4ff" turn={0} />
          <Burst x={310} y={54} size={1.6} color="#f5c84b" turn={0} />
          <Burst x={402} y={34} size={1} color="#8ee6a8" turn={1} />
          <path
            d="M60 132V104h22v-14h18v20h16V84h12v-8h8v8h12v30h18V96h26v16h14V78h20v34h16V92h24v18h18V86h10V74h6v12h10v28h20V98h24v12h18V90h24v42Z"
            fill="#0a1030"
          />
          <g fill="#f5c84b" opacity="0.8">
            {[90, 122, 134, 176, 190, 228, 240, 262, 300, 318, 356, 392, 408].map((x, i) => (
              <rect key={x} x={x} y={108 + (i % 3) * 6} width="3" height="4" />
            ))}
          </g>
        </>
      )}
      {festival === 'lohri' && (
        <>
          {[[70, 22], [130, 40], [190, 16], [240, 34], [395, 20], [420, 48]].map(([x, y], i) => (
            <circle key={x} cx={x} cy={y} r="1.3" fill="#ffe9c4" className={`pm-twinkle pm-twinkle-${i % 2}`} />
          ))}
          <path d="M0 132q60-26 130-18t150-4 160 8v14Z" fill="#2a0f0b" />
          <Bonfire x={312} y={120} size={1.2} />
          {/* A plate of rewri, peanuts and popcorn. */}
          <g transform="translate(196 116)">
            <ellipse rx="34" ry="7" fill="#c98a3a" />
            <ellipse cy="-2" rx="29" ry="5" fill="#8f5a20" />
            {[[-18, -5, '#f3ddb0'], [-9, -8, '#e9c98b'], [1, -6, '#f8ecd0'], [11, -8, '#d99f57'], [19, -5, '#f3ddb0'], [-4, -12, '#f8ecd0'], [6, -12, '#e9c98b']].map(
              ([x, y, color]) => (
                <circle key={`${x}`} cx={x} cy={y} r="5" fill={String(color)} />
              )
            )}
          </g>
        </>
      )}
      {festival === 'sankranti' && (
        <>
          <Sun x={366} y={38} size={1.15} />
          <g fill="#ffffff" opacity="0.75">
            <path d="M96 38q4-12 16-9 8-9 18 0 12-2 13 9Z" />
            <path d="M250 96q4-10 14-8 7-8 16 0 11-1 11 8Z" />
          </g>
          <path d="M170 54Q176 100 130 132M252 38Q262 96 230 132M322 78Q330 112 306 132M414 92Q412 116 424 132" stroke="#ffffff" strokeOpacity="0.55" fill="none" />
          <Kite x={170} y={52} size={1.3} tilt={-12} colors={['#e5383b', '#ffd166']} />
          <Kite x={252} y={38} size={1} tilt={10} colors={['#7b2cbf', '#ffb84d']} />
          <Kite x={322} y={78} size={1.15} tilt={-8} colors={['#f07f13', '#ffffff']} />
          <Kite x={414} y={92} size={0.85} tilt={14} colors={['#2a9d5c', '#ffe08a']} />
        </>
      )}
      {festival === 'republic-day' && (
        <>
          <Ribbon />
          <IndiaGate />
          <path d="M150 132q130-12 290-2v2Z" fill="#2c7a45" />
          <Tricolour x={366} y={36} size={0.94} />
        </>
      )}
      {festival === 'independence-day' && (
        <>
          <RedFort />
          <path d="M100 132q150-9 340-2v2Z" fill="#2c7a45" />
          <Kite x={172} y={76} size={0.7} tilt={-12} colors={['#ff9933', '#ffffff']} />
          <Kite x={418} y={78} size={0.6} tilt={12} colors={['#138808', '#ffffff']} />
        </>
      )}
    </svg>
  )
}

const WORDS: Record<DashboardLook, { title: string; line: string }> = {
  winter: { title: 'Winter days', line: 'Something warm to drink, then a short walk.' },
  spring: { title: 'Spring is here', line: 'The mustard is in bloom. Step outside for a minute.' },
  summer: { title: 'Summer days', line: 'It is hot out there. Keep your water bottle full.' },
  monsoon: { title: 'Monsoon season', line: 'Watch the rain for a minute and rest your eyes.' },
  autumn: { title: 'Autumn skies', line: 'Clear air and golden light. A good day for a short walk.' },
  'new-year': { title: `Happy New Year ${newYear()}`, line: 'A break every hour is a resolution you can keep.' },
  lohri: { title: 'Happy Lohri', line: 'Warm hands, good company, and a little rewri between breaks.' },
  sankranti: { title: 'Happy Makar Sankranti', line: 'Look up from the screen today. The sky is full of kites.' },
  'republic-day': { title: 'Happy Republic Day', line: 'Stand up straight, stretch, and enjoy the parade.' },
  holi: { title: 'Happy Holi', line: 'Go and play with colours. Drink plenty of water.' },
  'independence-day': { title: 'Happy Independence Day', line: 'Stand tall today, and give yourself the freedom of a break.' },
  diwali: { title: 'Happy Diwali', line: 'Light a diya, share some sweets, and rest your eyes.' }
}

/** Takes the snowman's place outside winter. `title` names the day of a longer festival. */
export function FestivalCard({
  look,
  title,
  breaks,
  weather
}: {
  look: DashboardLook
  title?: string
  breaks: number
  weather: Weather | null
}) {
  const words = WORDS[look]
  const raining = weather?.kind === 'rain' || weather?.kind === 'storm'
  // The words about rain only while it rains, and the walk only while it does not.
  const line = isSeason(look) && weather && raining
    ? WORDS.monsoon.line
    : isSeason(look) && weather && !weather.day
      ? 'A quiet night outside. Look at something far away for a while.'
    : look === 'monsoon' && weather
      ? 'A break in the rain. A good moment for a short walk.'
      : words.line
  return (
    <Card className="relative mt-4 h-[132px] overflow-hidden">
      <div className="pm-festival-scene absolute inset-0" aria-hidden="true">
        <Scene festival={look} className="hidden h-[132px] w-[440px] md:block" />
        {isSeason(look) && weather?.kind === 'storm' && (
          <Lightning className="absolute inset-0 h-full w-full" between={[0.55, 0.97]} thick={0.8} first={2.6} />
        )}
      </div>
      <div className="relative flex h-full max-w-[420px] flex-col justify-center px-5">
        <h2 className="text-[20px] font-semibold leading-tight text-white">{title ?? words.title}</h2>
        <p className="mt-1.5 text-[length:var(--fs-hint)] leading-snug text-white/85">{line}</p>
        <p className="mt-2.5 text-[length:var(--fs-hint)] font-semibold text-[color:var(--pm-festival-ink)]">
          {breaks === 0 ? 'No breaks yet today' : `${breaks} ${breaks === 1 ? 'break' : 'breaks'} done today`}
        </p>
      </div>
    </Card>
  )
}

/** Confetti, sparks or petals in two depths. */
function Drift() {
  return (
    <>
      <span className="pm-fall pm-fall-far" />
      <span className="pm-fall pm-fall-near" />
    </>
  )
}

/** left (%), width, colour, seconds to the top and a head start. */
type Rising = [number, number, string, number, number]

function Balloons({ list }: { list: Rising[] }) {
  return (
    <>
      {list.map(([left, width, color, seconds, delay]) => (
        <svg
          key={left}
          viewBox="-12 -15 24 60"
          className="pm-rising"
          style={{ left: `${left}%`, width, animationDuration: `${seconds}s`, animationDelay: `${-delay}s` }}
        >
          <BalloonArt color={color} />
        </svg>
      ))}
    </>
  )
}

/** left (%), top (%), width, two colours. */
type Flying = [number, number, number, string, string]

function Kites({ list }: { list: Flying[] }) {
  return (
    <>
      {list.map(([left, top, width, one, two], i) => (
        <svg
          key={left}
          viewBox="-60 -30 90 190"
          className="pm-swaying"
          style={{ left: `${left}%`, top: `${top}%`, width, animationDuration: `${4 + (i % 3)}s`, animationDelay: `${-i}s` }}
        >
          <path d="M0 0Q-6 80-56 158" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1" fill="none" />
          <Kite x={0} y={0} size={1.3} tilt={i % 2 ? 12 : -12} colors={[one, two]} />
        </svg>
      ))}
    </>
  )
}

const SKYLINE =
  'M60 132V104h22v-14h18v20h16V84h12v-8h8v8h12v30h18V96h26v16h14V78h20v34h16V92h24v18h18V86h10V74h6v12h10v28h20V98h24v12h18V90h24v42Z'
const ROOFS =
  'M0 360V232h90v-14h26v14h60v-30h110v-16h30v16h44v42h84v-24h120v-12h22v12h70v36h96v-52h128v-14h28v14h40v40h92v-22h116v-14h24v14h62v34h88v-40h70v128Z'

function Clouds() {
  return (
    <>
      {[[8, 9, 190, 90], [46, 4, 240, 120], [74, 26, 170, 105]].map(([left, top, width, seconds], i) => (
        <svg
          key={left}
          viewBox="0 0 120 46"
          className="pm-cloud"
          style={{ left: `${left}%`, top: `${top}%`, width, animationDuration: `${seconds}s`, animationDelay: `${-i * 9}s` }}
        >
          <path d="M14 44a13 13 0 0 1 2-25 20 20 0 0 1 37-8 17 17 0 0 1 30 6 14 14 0 0 1 22 27Z" fill="currentColor" />
        </svg>
      ))}
    </>
  )
}

/** Up from behind the cards on the left and out over the right, clear of the page's title. */
const OVERHEAD: FlightPlan = { from: [-0.06, 0.74], to: [1.12, -0.12], scale: 1.35, speed: 165, hang: 7.5, pause: 7 }

/** Behind the cards: each festival's own sky and ground. */
export function FestivalBackdrop({ festival, weather }: { festival: DashboardLook; weather: Weather | null }) {
  const sky = isSeason(festival) ? skyFor(festival, weather) : null
  const wet = sky?.kind === 'rain' || sky?.kind === 'storm'
  return (
    <div className={`pm-backdrop ${sky && !sky.day ? 'pm-night' : ''} ${wet ? 'pm-wet' : ''} ${sky?.kind === 'storm' ? 'pm-stormy' : ''}`} aria-hidden="true">
      {sky && <SeasonSky sky={sky} />}
      {festival === 'sankranti' && <Clouds />}
      <svg viewBox="0 0 1400 300" preserveAspectRatio="xMidYMax slice" className="pm-backdrop-land">
        {isPictured(festival) && <SeasonLand look={festival} night={sky !== null && !sky.day} />}
        {festival === 'new-year' && (
          <>
            {[[-90, 1.7], [480, 1.9], [1000, 1.6]].map(([x, size]) => (
              <path key={x} d={SKYLINE} transform={`translate(${x} 300) scale(${size}) translate(0 -132)`} className="pm-land-far" />
            ))}
            {[[-200, 1.2], [230, 1.3], [660, 1.15], [1010, 1.3]].map(([x, size]) => (
              <path key={x} d={SKYLINE} transform={`translate(${x} 300) scale(${size}) translate(0 -132)`} className="pm-land-near" />
            ))}
          </>
        )}
        {festival === 'lohri' && (
          <>
            <path d="M0 170Q230 90 520 150T1040 130T1400 160V300H0Z" className="pm-land-far" />
            <path d="M0 232Q300 176 640 222T1400 214V300H0Z" className="pm-land-near" />
            <g className="pm-land-art">
              <Bonfire x={1120} y={262} size={2.2} />
              <Bonfire x={250} y={250} size={1.3} />
            </g>
            {/* Ripe wheat. */}
            <g className="pm-wheat">
              {Array.from({ length: 47 }, (_, i) => {
                const [x, y] = [14 + i * 30 + ((i * 7) % 11), 306]
                const height = 62 + ((i * 13) % 26)
                return (
                  <g key={i} transform={`translate(${x} ${y}) rotate(${((i * 5) % 9) - 4})`}>
                    <path d={`M0 0V${-height}`} strokeWidth="2" />
                    {[0, 7, 14, 21].map((d) => (
                      <path key={d} d={`M0 ${d - height}l-5-8M0 ${d - height}l5-8`} strokeWidth="3.4" />
                    ))}
                  </g>
                )
              })}
            </g>
          </>
        )}
        {festival === 'sankranti' && (
          <>
            <path d={ROOFS} transform="translate(-60 -34)" className="pm-land-far" />
            <path d={ROOFS} transform="matrix(-1 0 0 1 1400 22)" className="pm-land-near" />
          </>
        )}
        {(festival === 'republic-day' || festival === 'independence-day') && (
          <>
            <path d="M0 210Q350 160 700 196T1400 186V300H0Z" className="pm-land-far" />
            <g className="pm-land-art">
              {festival === 'republic-day' ? (
                <g transform="translate(430 268) scale(1.75) translate(0 -132)">
                  <IndiaGate />
                </g>
              ) : (
                <g transform="translate(330 270) scale(1.75) translate(0 -132)">
                  <RedFort flag={false} />
                </g>
              )}
            </g>
            <path d="M0 262Q380 236 720 258T1400 250V300H0Z" className="pm-land-near" />
          </>
        )}
      </svg>
      {festival === 'new-year' && (
        <>
          <Balloons
            list={[
              [2, 30, '#ef5d84', 26, 4],
              [20, 24, '#f0b429', 31, 17],
              [41, 28, '#5468e0', 28, 9],
              [58, 22, '#37b0c9', 34, 26],
              [76, 30, '#f0b429', 29, 20],
              [94, 32, '#ef5d84', 25, 13]
            ]}
          />
          <svg viewBox="0 0 400 120" className="pm-sky-art">
            <Burst x={150} y={50} size={1.3} color="#e9a91c" turn={0} />
            <Burst x={262} y={36} size={0.9} color="#e0497a" turn={1} />
            <Burst x={352} y={62} size={1.1} color="#5468e0" turn={0} />
          </svg>
        </>
      )}
      {festival === 'sankranti' && (
        <Kites
          list={[
            [1, 40, 74, '#e5383b', '#ffd166'],
            [32, 58, 62, '#7b2cbf', '#ffb84d'],
            [60, 2, 78, '#2a9d5c', '#ffe08a'],
            [78, 6, 62, '#e5383b', '#ffffff'],
            [94, 44, 72, '#f07f13', '#ffe08a']
          ]}
        />
      )}
      {(festival === 'republic-day' || festival === 'independence-day') && <FlyPast plan={OVERHEAD} className="pm-flypast" />}
      {festival === 'independence-day' && (
        <>
          <Balloons
            list={[
              [2, 28, '#ff9933', 27, 5],
              [24, 24, '#ffffff', 31, 18],
              [44, 26, '#138808', 29, 10],
              [66, 24, '#ff9933', 33, 25],
              [82, 28, '#ffffff', 28, 15],
              [95, 30, '#138808', 26, 21]
            ]}
          />
          <Kites list={[[62, 2, 66, '#ff9933', '#ffffff'], [80, 5, 56, '#138808', '#ffffff']]} />
        </>
      )}
      {festival === 'diwali' && (
        <>
          <svg viewBox="0 0 1400 130" preserveAspectRatio="xMidYMin meet" className="pm-lanterns">
            {[[70, '#d6336c'], [640, '#f08c1a'], [860, '#8e44c9'], [1080, '#d6336c'], [1330, '#f08c1a']].map(([x, color]) => (
              <Kandil key={x} x={Number(x)} y={62} size={1.3} color={String(color)} />
            ))}
          </svg>
          <svg viewBox="0 0 400 120" className="pm-sky-art">
            <Burst x={200} y={52} size={1.1} color="#e9a91c" turn={0} />
            <Burst x={330} y={44} size={1.2} color="#e0497a" turn={1} />
          </svg>
        </>
      )}
      {festival === 'spring' && !wet && sky?.day && (
        <svg viewBox="0 0 400 200" className="pm-butterflies">
          <Butterfly x={60} y={120} size={1} color="#ef6aa0" />
          <Butterfly x={250} y={50} size={0.8} color="#f29b38" />
          <Butterfly x={350} y={110} size={0.9} color="#7d8ff0" />
        </svg>
      )}
      {drifts(festival, sky) && <Drift />}
    </div>
  )
}

/** Petals, leaves, flakes or powder in the air. Rain and the kites' sky need nothing more. */
function drifts(look: DashboardLook, sky: Pick<Weather, 'kind' | 'day'> | null): boolean {
  if (sky?.kind === 'rain' || sky?.kind === 'storm') return false
  if (sky?.kind === 'snow') return true
  return look !== 'sankranti' && look !== 'summer' && look !== 'monsoon'
}

/** The same festival, quietly, behind the menu. */
export function SidebarDrift({ festival, weather }: { festival: DashboardLook; weather: Weather | null }) {
  const wet = isSeason(festival) && ['rain', 'storm'].includes(skyFor(festival, weather).kind)
  return (
    <div className="pm-sidebar-snow" aria-hidden="true">
      {wet ? (
        <>
          <span className="pm-rain pm-rain-far" />
          {weather?.kind === 'storm' && <Lightning className="absolute inset-0 h-full w-full" between={[0.2, 0.8]} thick={0.7} first={4} />}
        </>
      ) : festival === 'sankranti' || festival === 'summer' || festival === 'monsoon' ? (
        <Clouds />
      ) : (
        <Drift />
      )}
    </div>
  )
}

/** The top of the welcome dialog, with the buddy dressed for the day. */
export function FestivalDialogScene({ festival, face }: { festival: DashboardLook; face: string }) {
  // Nothing hangs in front of the flag.
  const flag = festival === 'republic-day' || festival === 'independence-day'
  return (
    <div className="pm-dialog-scene" aria-hidden="true">
      <span className="absolute inset-0 overflow-hidden rounded-t-[inherit]">
        <Scene festival={festival} className="h-full w-full" />
        {drifts(festival, null) && <Drift />}
      </span>
      {!flag && <Bunting festival={festival} />}
      <span className="pm-dialog-face">
        <img src={face} alt="" draggable={false} />
      </span>
    </div>
  )
}
