const FESTIVALS = [
  { id: 'christmas', label: 'Christmas', alt: 'Vanguard Boy waving in a red winter cap and scarf', width: 366, height: 859 },
  { id: 'sankranti', label: 'Makar Sankranti', alt: 'Realistic Woman holding a red and yellow kite', width: 366, height: 800 },
  { id: 'independence-day', label: 'Independence Day', alt: 'Casual Boy in a saffron turban, raising the Indian flag', width: 546, height: 890 },
  { id: 'diwali', label: 'Diwali', alt: 'Remy in a red turban with a burning sparkler', width: 388, height: 798 }
]

/** Shared scale, so everyone keeps their size from the app. */
const TALLEST = 890

const THEMES = [
  { id: 'christmas', alt: 'Overview in Christmas colours, with a snowman that grows with every break' },
  { id: 'diwali', alt: 'Overview in purple with marigold garlands and diyas for Diwali' },
  { id: 'storm', alt: 'Overview turned dark during a thunderstorm, with rain falling behind the cards' }
]

export function Festivals() {
  return (
    <section id="festivals" className="overflow-clip bg-primary pt-20 text-ink lg:pt-28">
      <div className="mx-auto max-w-[76rem] px-4 sm:px-8">
        <div className="grid items-end gap-x-16 gap-y-4 lg:grid-cols-2">
          <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
            She dresses for the day
          </h2>
          <p className="max-w-[34rem] text-lg leading-snug">
            Kites on Makar Sankranti, a sparkler on Diwali, Santa's sleigh at Christmas. The app follows the seasons too,
            and with weather on, a storm outside turns its sky dark.
          </p>
        </div>
        <ul className="mt-10 grid gap-4 sm:grid-cols-3">
          {THEMES.map((theme) => (
            <li key={theme.id}>
              <img
                src={`./screens/${theme.id}.webp`}
                alt={theme.alt}
                width="1000"
                height="625"
                loading="lazy"
                className="h-auto w-full rounded-xl border border-ink/20"
              />
            </li>
          ))}
        </ul>
        <ul className="mt-14 grid grid-cols-2 items-end gap-x-4 gap-y-10 lg:grid-cols-4">
          {FESTIVALS.map((festival) => (
            <li key={festival.id} className="flex flex-col items-center text-center">
              <div className="flex h-[15rem] items-end sm:h-[22rem] lg:h-[26rem]">
                <img
                  src={`./festivals/${festival.id}.webp`}
                  alt={festival.alt}
                  width={festival.width}
                  height={festival.height}
                  loading="lazy"
                  style={{ height: `${(festival.height / TALLEST) * 100}%` }}
                  className="w-auto max-w-none"
                />
              </div>
              <p className="py-5 text-lg font-bold">{festival.label}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
