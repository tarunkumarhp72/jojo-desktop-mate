import { Card } from './ui'
import { ChristmasVillage, holidayGreeting } from './Christmas'

/** What each completed break adds, in order. */
const PARTS = ['a big snowball', 'a second snowball', 'the head', 'coal eyes and a smile', 'a carrot nose', 'two stick arms', 'a muffler', 'a top hat']

const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  // Spread evenly without looking like a grid.
  left: (i * 38.2) % 100,
  size: 3 + ((i * 7) % 4),
  seconds: 7 + ((i * 5) % 7),
  delay: -((i * 3.7) % 14)
}))

function Snowman({ stage }: { stage: number }) {
  const part = (at: number): { className: string } | null => (stage >= at ? { className: 'pm-snowman-part' } : null)
  const [base, middle, head, face, nose, arms, muffler, hat] = PARTS.map((_, i) => part(i + 1))
  return (
    <svg viewBox="0 0 150 140" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="pm-snowball" cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.62" stopColor="#eef4fb" />
          <stop offset="1" stopColor="#bcd0e6" />
        </radialGradient>
      </defs>
      <ellipse cx="75" cy="131" rx="44" ry="6" fill="#8fabc9" opacity="0.45" />
      {arms && (
        <g {...arms} stroke="#6b4630" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M56 70 34 56M42 61l-3-9M39 59l-9 1" />
          <path d="M94 70l22-15M108 60l2-10M111 58l10 2" />
        </g>
      )}
      {base && <circle {...base} cx="75" cy="104" r="29" fill="url(#pm-snowball)" />}
      {middle && <circle {...middle} cx="75" cy="70" r="21" fill="url(#pm-snowball)" />}
      {head && <circle {...head} cx="75" cy="43" r="15.5" fill="url(#pm-snowball)" />}
      {face && (
        <g {...face} fill="#2b2f36">
          <circle cx="69" cy="39" r="2" />
          <circle cx="81" cy="39" r="2" />
          <path d="M68 48.5q7 5.5 14 0" stroke="#2b2f36" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <circle cx="75" cy="68" r="2" />
          <circle cx="75" cy="77" r="2" />
        </g>
      )}
      {nose && <path {...nose} d="M74 41.5 92 45l-18 2.5q-2.5-3 0-6Z" fill="#ec7f2d" />}
      {muffler && (
        <g {...muffler}>
          <path d="M83 55l8 22-8 3-7-23Z" fill="#a01922" />
          <path d="M60 52q15 8 30 0l2 6q-17 9-34 0Z" fill="#c4202b" />
        </g>
      )}
      {hat && (
        <g {...hat}>
          <path d="M64 10h22l-1.5 20h-19Z" fill="#2b2f36" />
          <path d="M65 24h20l-.6 5.5H65.6Z" fill="#c4202b" />
          <rect x="57" y="28.5" width="36" height="4" rx="2" fill="#2b2f36" />
        </g>
      )}
    </svg>
  )
}

/** A snowman that gets one part for every break completed today. */
export function SnowmanCard({ breaks, festive }: { breaks: number; festive: boolean }) {
  const stage = Math.min(breaks, PARTS.length)
  const finished = stage === PARTS.length
  return (
    <Card className="relative mt-4 h-[132px] overflow-hidden">
      <div className="pm-snow-scene absolute inset-0" aria-hidden="true">
        <svg viewBox="0 0 1000 132" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <path className="pm-snow-hill-far" d="M0 96Q180 50 380 88T740 76t260 14v42H0Z" />
          <path className="pm-snow-hill-near" d="M0 116q240-30 500-8t500-12v36H0Z" />
        </svg>
        {festive && <ChristmasVillage />}
        {FLAKES.map((flake, i) => (
          <span
            key={i}
            className="pm-snow-flake"
            style={{
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              animationDuration: `${flake.seconds}s`,
              animationDelay: `${flake.delay}s`
            }}
          />
        ))}
      </div>
      <div className="relative flex h-full items-center justify-between gap-4 pl-5 pr-3 sm:pr-10">
        <div className="min-w-0">
          {festive && (
            <p className="mb-1 text-[length:var(--fs-hint)] font-semibold text-[#f7cb52]">{holidayGreeting()}</p>
          )}
          <h2 className="pm-snow-ink text-[length:var(--fs-lead)] font-semibold">
            {finished ? 'Your snowman is finished' : "Today's snowman"}
          </h2>
          <p className="pm-snow-ink mt-1 text-[length:var(--fs-hint)] opacity-80">
            {finished
              ? `${breaks} breaks today. Come back tomorrow to build a new one.`
              : `Your next break adds ${PARTS[stage]}.`}
          </p>
          <div
            className="mt-3 flex gap-1"
            role="img"
            aria-label={`${stage} of ${PARTS.length} parts built`}
          >
            {PARTS.map((name, i) => (
              <span key={name} className={`h-1.5 w-4 rounded-full ${i < stage ? 'pm-snow-done' : 'pm-snow-todo'}`} />
            ))}
          </div>
        </div>
        <div className="h-[126px] w-[135px] shrink-0 self-end">
          <Snowman stage={stage} />
        </div>
      </div>
    </Card>
  )
}
