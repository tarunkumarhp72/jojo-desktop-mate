import { lazy, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { DEFAULT_REMINDERS } from '@shared/defaults'
import { cn } from '@/lib/utils'
import { Live3D } from './Live3D'

const HabitScene = lazy(() => import('./HabitScene'))

export function Reminders() {
  const [active, setActive] = useState(DEFAULT_REMINDERS[0])

  const still = (
    <img
      src={`./poses/${active.id}.webp`}
      alt={`jojo showing “${active.label}”`}
      className="absolute inset-x-0 bottom-[2%] mx-auto h-[69%] sm:bottom-[2.4%] sm:h-[73.8%] w-auto max-w-none"
    />
  )

  return (
    <section id="reminders" className="bg-mist px-4 py-20 text-ink sm:px-8 lg:py-28">
      <div className="mx-auto grid max-w-[76rem] gap-x-20 gap-y-8 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
        <div className="lg:pt-6">
          <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
            Six reminders, and she does each one with you
          </h2>
          <p className="mt-4 max-w-[34rem] text-lg leading-snug text-ink/75">
            Change the message, the interval or the animation, switch off what you don't need, or add your own.
          </p>
        </div>
        <div className="order-last lg:order-none">
          <ul className="border-t border-ink/15">
            {DEFAULT_REMINDERS.map((reminder) => {
              const isActive = reminder.id === active.id
              return (
                <li key={reminder.id} className="border-b border-ink/15">
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActive(reminder)}
                    className="group flex w-full items-center gap-4 py-3.5 text-left"
                  >
                    <span className="relative h-7 w-1.5">
                      {isActive && (
                        <motion.span
                          layoutId="active-reminder"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-teal"
                        />
                      )}
                    </span>
                    <span className={cn('text-xl font-bold transition-colors', !isActive && 'text-ink/65 group-hover:text-ink')}>
                      {reminder.label}
                    </span>
                    <span className="ml-auto text-ink/70">every {reminder.intervalMinutes} min</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="relative h-[28rem] overflow-hidden rounded-3xl bg-teal sm:h-[38rem] lg:h-[clamp(28rem,calc(100svh-8rem),38rem)] lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Live3D className="absolute inset-0" still={still}>
            <HabitScene state={active.animation} still={still} />
          </Live3D>
          <AnimatePresence initial={false}>
            <motion.div
              key={active.id}
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="absolute inset-x-4 top-5 mx-auto max-w-[24rem] rounded-2xl bg-white p-4"
            >
              <p className="text-lg font-bold leading-snug">{active.message}</p>
              <p className="mt-1 hidden text-ink/75 sm:block">{active.blurb}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
