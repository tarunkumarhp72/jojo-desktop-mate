/** Decorations for the dashboard from 15 to 30 December. */

const BULBS = [
  { x: 14, y: 9.5, color: '#e5383b' },
  { x: 47, y: 15.5, color: '#f2b632' },
  { x: 80, y: 17.5, color: '#2f9e5f' },
  { x: 113, y: 15.5, color: '#3f8fe0' },
  { x: 146, y: 9.5, color: '#f2b632' }
]
const SWAG = 160

function Bulbs({ id, only }: { id: string; only?: number }) {
  return (
    <svg className={`absolute inset-0 h-full w-full ${only === undefined ? '' : `pm-twinkle pm-twinkle-${only}`}`}>
      <defs>
        <pattern id={id} width={SWAG} height="34" patternUnits="userSpaceOnUse">
          {only === undefined && <path d="M0 0Q80 22 160 0" stroke="#1d4a35" strokeWidth="1.8" fill="none" />}
          {BULBS.filter((_, i) => only === undefined || i % 2 === only).map(({ x, y, color }) =>
            only === undefined ? (
              <g key={x}>
                <rect x={x - 1.8} y={y - 3} width="3.6" height="4.2" rx="1" fill="#1d4a35" />
                <path d={`M${x} ${y + 11}c-5-2.4-4.6-9.8 0-10.4 4.6.6 5 8 0 10.4Z`} fill={color} />
              </g>
            ) : (
              <g key={x}>
                <circle cx={x} cy={y + 6} r="9" fill={color} opacity="0.28" />
                <ellipse cx={x - 0.6} cy={y + 5} rx="1.7" ry="2.8" fill="#ffffff" opacity="0.85" />
              </g>
            )
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

/** A string of lights along the top; the two halves glow in turn. */
export function LightString() {
  return (
    <div className="pointer-events-none relative z-10 h-0" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-[34px]">
        <Bulbs id="pm-bulbs" />
        <Bulbs id="pm-bulbs-a" only={0} />
        <Bulbs id="pm-bulbs-b" only={1} />
      </div>
    </div>
  )
}

export function SantaHat({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 28" className={className} aria-hidden="true">
      <path d="M6 21C8 9 17 2 25 4c6 1.5 9 6 9.5 11-3-3-5.5-3.5-7.5-2.5 1 3 1.5 5.5 1.5 8.5Z" fill="#c1121f" />
      <path d="M22 5c4 1 6 4 5 7.5 1 3 1.5 5.5 1.5 8.5H23c1-6 .5-11-1-16Z" fill="#8f0d18" opacity="0.55" />
      <rect x="3" y="19" width="28" height="7" rx="3.5" fill="#ffffff" />
      <circle cx="34.5" cy="16.5" r="3.8" fill="#ffffff" />
    </svg>
  )
}

const TREE_LIGHTS: [number, number, string, number][] = [
  [84, 46, '#f2b632', 0], [98, 53, '#e5383b', 1], [74, 72, '#5cb8ff', 1], [91, 78, '#f2b632', 0], [108, 74, '#e5383b', 0],
  [64, 101, '#e5383b', 0], [82, 108, '#5cb8ff', 1], [101, 108, '#f2b632', 0], [118, 100, '#5cb8ff', 1]
]

/** The decorated tree at the foot of the sidebar. */
export function ChristmasTree() {
  return (
    <svg viewBox="0 0 180 150" className="pm-christmas-tree mx-auto w-full max-w-[190px]" aria-hidden="true">
      <defs>
        <linearGradient id="pm-pine" x1="0" x2="1">
          <stop offset="0" stopColor="#3f9a68" />
          <stop offset="0.55" stopColor="#23744a" />
          <stop offset="1" stopColor="#155034" />
        </linearGradient>
      </defs>
      <ellipse cx="90" cy="141" rx="84" ry="9" fill="#e9f3f7" />
      <rect x="84" y="118" width="13" height="20" rx="2" fill="#6b4630" />
      <path d="M90 76 130 118q-10 6-19 2-9 7-20 2-10 5-20-2-10 4-21-2Z" fill="url(#pm-pine)" />
      <path d="M90 50 121 88q-8 5-15 1-8 6-16 1-8 5-15-1-8 4-16-1Z" fill="url(#pm-pine)" />
      <path d="M90 25 112 58q-6 4-11 1-6 5-11 1-6 4-11-1-6 3-11-1Z" fill="url(#pm-pine)" />
      <g fill="#ffffff" opacity="0.92">
        <path d="M90 25 99 39q-4 3-8 0-5 4-10 0Z" />
        <path d="M68 58q6 4 11 1l-6-8Z M121 88q-8 5-15 1l5-12Z M50 118q11 6 21 2l-9-14Z M130 118q-10 6-19 2l7-14Z" opacity="0.85" />
      </g>
      <g fill="none" stroke="#f0cd73" strokeWidth="1.6" strokeLinecap="round">
        <path d="M75 49q17 11 32 2M65 81q27 15 50-1M56 111q36 17 68-1" />
      </g>
      {TREE_LIGHTS.map(([x, y, color, turn]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="3.6" fill={color} />
          <circle cx={x - 1} cy={y - 1.2} r="1" fill="#ffffff" opacity="0.8" />
          <circle cx={x} cy={y} r="7" fill={color} opacity="0.3" className={`pm-twinkle pm-twinkle-${turn}`} />
        </g>
      ))}
      <path d="m90 11 3.5 7.6 8.3 1-6.2 5.6 1.7 8.2L90 29.3l-7.3 4.1 1.7-8.2-6.2-5.6 8.3-1Z" fill="#f7cb52" />
      <g>
        <rect x="29" y="120" width="25" height="20" rx="2" fill="#c1121f" />
        <path d="M39 120h5v20h-5Z" fill="#f7cb52" />
        <path d="M41.5 120q-9-1-8-6 6-1 8 6 2-7 8-6 1 5-8 6Z" fill="#f7cb52" />
        <rect x="124" y="114" width="28" height="26" rx="2" fill="#2f6fb5" />
        <path d="M135 114h6v26h-6Z" fill="#ffffff" />
        <path d="M138 114q-10-1-9-7 7-1 9 7 2-8 9-7 1 6-9 7Z" fill="#ffffff" />
        <rect x="107" y="126" width="17" height="14" rx="2" fill="#f0e2c2" />
        <path d="M113.5 126h4v14h-4Z" fill="#c1121f" />
      </g>
      <path d="M6 142q30-7 62-3t60-1 46 3q-20 9-84 9t-84-8Z" fill="#ffffff" />
    </svg>
  )
}

export function Pine({ x, y, size, lights }: { x: number; y: number; size: number; lights?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <rect x="-3" y="-8" width="6" height="10" fill="#3b2a22" />
      {[[-8, 26], [-26, 21], [-42, 15]].map(([base, half]) => (
        <g key={base}>
          <path d={`M0 ${base - 28} ${half} ${base}q-${half} 7-${half * 2} 0Z`} fill="#1c5a41" />
          <path d={`M0 ${base - 28} ${half * 0.55} ${base - 12}q-${half * 0.5} 6-${half * 1.1} 0Z`} fill="#e8f1fa" />
        </g>
      ))}
      {lights &&
        [[-12, -10, '#ffd166'], [6, -8, '#ff6b5e'], [14, -12, '#7cc8ff'], [-7, -28, '#ff6b5e'], [8, -29, '#ffd166'], [0, -45, '#7cc8ff']].map(
          ([lx, ly, color], i) => (
            <circle key={i} cx={lx} cy={ly} r="2.2" fill={String(color)} className={`pm-twinkle pm-twinkle-${i % 2}`} />
          )
        )}
    </g>
  )
}

/** A village at night, behind the snowman. */
export function ChristmasVillage() {
  return (
    <svg viewBox="0 0 440 132" className="absolute bottom-0 right-[150px] hidden h-[132px] w-[440px] md:block sm:right-[180px]" aria-hidden="true">
      <circle cx="60" cy="28" r="13" fill="#fdf3d0" />
      <circle cx="60" cy="28" r="24" fill="#fdf3d0" opacity="0.12" />
      {[[20, 20], [110, 14], [150, 38], [205, 12], [262, 30], [330, 16], [384, 34], [420, 12]].map(([x, y], i) => (
        <circle key={x} cx={x} cy={y} r="1.3" fill="#ffffff" className={`pm-twinkle pm-twinkle-${i % 2}`} />
      ))}
      <Pine x={120} y={112} size={1.05} />
      <Pine x={158} y={118} size={1.35} lights />
      <Pine x={356} y={112} size={1.2} />
      <Pine x={396} y={118} size={0.95} lights />
      <g>
        <path d="M196 74h78v44h-78Z" fill="#7a4a30" />
        <path d="M196 84h78M196 94h78M196 104h78" stroke="#643a24" strokeWidth="1.5" />
        <path d="M252 40h12v24h-12Z" fill="#5d3a29" />
        <path d="M250 37h16v5h-16Z" fill="#ffffff" />
        <path d="m186 78 49-36 49 36q-6 5-12 1-8 5-15 0-8 5-15 0-9 5-16 0-8 4-15 0-6 4-13 0Z" fill="#f4f9ff" />
        <path d="M206 88h16v15h-16ZM248 88h16v15h-16Z" fill="#ffd77a" />
        <path d="M214 88v15M206 95.5h16M256 88v15M248 95.5h16" stroke="#7a4a30" strokeWidth="1.5" />
        <path d="M228 90q7-6 14 0v28h-14Z" fill="#a3161f" />
        <circle cx="235" cy="98" r="4.2" fill="none" stroke="#2f9e5f" strokeWidth="2.2" />
      </g>
      <g className="pm-smoke" fill="#dfe9f5" opacity="0.35">
        <circle cx="258" cy="30" r="4" />
        <circle cx="263" cy="21" r="5.5" />
        <circle cx="271" cy="10" r="7" />
      </g>
    </svg>
  )
}

/** "2 days to Christmas", or the greeting of the day. */
export function holidayGreeting(now = new Date()): string {
  const day = now.getDate()
  if (day === 25) return 'Merry Christmas!'
  if (day > 25) return 'Happy holidays!'
  if (day === 24) return 'Christmas is tomorrow'
  return `${25 - day} days to Christmas`
}

/** Two depths of snow, each a tall tile that slides down by its own height. */
function Snowfall() {
  return (
    <>
      <span className="pm-fall pm-fall-far" />
      <span className="pm-fall pm-fall-near" />
    </>
  )
}

function Reindeer({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0c6-4 16-4 22-1l6-9 3-1 6 3-1 3-5 1-4 9-2 6 5 8-2 1-6-8-3-2-10 1-4 7-6 4-1-2 5-4 2-8-5-1 1-4Z" />
      <path d="M30-10c-3-5-2-9 1-13M29-16l-4-4M34-10c0-5 3-8 7-9M36-15l1-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  )
}

/** Santa crossing the sky, as a silhouette. */
export function Sleigh({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 250 70" className={className} fill="currentColor">
      <path d="M6 30c2 10 6 16 16 17h38c8 0 13-5 14-14l5-1-1-3-8 1c-2 6-5 9-10 9H33c-7 0-9-5-10-12Z" />
      <path d="M12 55h60c6 0 9-3 9-8M26 47v8M58 47v8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M24 38c-6-10-3-21 6-23 7-1 12 5 11 13l-2 10Z" />
      <path d="M42 39c-2-10 0-17 6-19 6 0 9 5 9 10l8 2v3l-10-1-2 5Z" />
      <circle cx="50" cy="15" r="5.5" />
      <path d="M44 13c1-6 6-8 10-5l1 6Z" />
      <circle cx="43" cy="9" r="2" />
      <path d="M65 32Q100 38 128 30M65 33Q140 44 198 24" fill="none" stroke="currentColor" strokeWidth="1" />
      <Reindeer x={112} y={30} />
      <Reindeer x={184} y={24} />
    </svg>
  )
}

/** Behind the cards: snowy hills, falling snow and, now and then, the sleigh. */
export function ChristmasBackdrop() {
  return (
    <div className="pm-backdrop" aria-hidden="true">
      <Sleigh className="pm-sleigh" />
      <svg viewBox="0 0 1400 300" preserveAspectRatio="xMidYMax slice" className="pm-backdrop-land">
        <path d="M0 150Q170 70 360 130T720 110T1080 125T1400 90V300H0Z" className="pm-hill-far" />
        <g className="pm-pines-far">
          {[60, 118, 300, 352, 640, 700, 1000, 1052, 1290, 1345].map((x, i) => (
            <path key={x} transform={`translate(${x} ${[128, 118, 122, 134, 116, 118, 124, 128, 108, 104][i]}) scale(${0.8 + (i % 3) * 0.2})`} d="M0-62 13-38H7L20-14H-20L-7-38H-13Z" />
          ))}
        </g>
        <path d="M0 215Q210 140 450 195T900 180T1400 200V300H0Z" className="pm-hill-mid" />
        <g className="pm-pines-near">
          {[24, 96, 214, 505, 580, 846, 930, 1150, 1236, 1372].map((x, i) => (
            <path key={x} transform={`translate(${x} ${[216, 200, 184, 206, 210, 186, 186, 198, 202, 204][i]}) scale(${1.1 + (i % 3) * 0.35})`} d="M0-62 13-38H7L20-14H3V0H-3V-14H-20L-7-38H-13Z" />
          ))}
        </g>
        <path d="M0 262Q260 205 560 246T1080 236T1400 250V300H0Z" className="pm-hill-near" />
      </svg>
      <Snowfall />
    </div>
  )
}

/** Snow falling down the sidebar, behind the menu. */
export function SidebarSnow() {
  return (
    <div className="pm-sidebar-snow" aria-hidden="true">
      <Snowfall />
    </div>
  )
}

/** The top of the welcome dialog: the buddy in its cap, out in the snow. */
export function DialogScene({ face }: { face: string }) {
  return (
    <div className="pm-dialog-scene" aria-hidden="true">
      <span className="absolute inset-0 overflow-hidden rounded-t-[inherit]">
        <svg viewBox="0 0 440 104" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
          <path d="M0 84Q110 50 230 74T440 62V104H0Z" fill="#7fa3cd" />
          <Pine x={262} y={86} size={0.9} />
          <Pine x={312} y={92} size={1.15} lights />
          <Pine x={372} y={86} size={0.95} />
          <Pine x={412} y={94} size={1.2} lights />
          <path d="M0 98Q120 76 260 92T440 88V104H0Z" fill="#eef5fc" />
        </svg>
        <Snowfall />
      </span>
      <LightString />
      <span className="pm-dialog-face">
        <img src={face} alt="" draggable={false} />
      </span>
    </div>
  )
}
