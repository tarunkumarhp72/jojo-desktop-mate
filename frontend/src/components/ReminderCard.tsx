import { AnimatePresence, motion } from 'motion/react'
import type { Visit } from '@/useVisit'

/** The reminder card she brings along. */
export function ReminderCard({ visit }: { visit: Visit }) {
  const { phase, habit } = visit

  return (
    <AnimatePresence mode="wait">
      {phase === 'reminding' && (
        <motion.div
          key={habit.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="relative rounded-2xl bg-white p-3 text-left xl:p-4 text-ink"
        >
          <span className="absolute -left-1.5 top-8 size-4 rotate-45 bg-white" />
          <p className="text-sm text-ink/70">
            <b className="font-bold text-ink">jojo</b>, every {habit.intervalMinutes} min
          </p>
          <p className="mt-1 font-bold leading-snug xl:text-lg">{habit.message}</p>
          <div className="mt-2 flex flex-wrap gap-1 xl:mt-3">
            <button
              type="button"
              onClick={visit.done}
              className="rounded-lg bg-ink px-3 py-2 text-sm font-semibold xl:px-4 xl:text-base text-white transition-colors hover:bg-[#11464c]"
            >
              Done!
            </button>
            <button
              type="button"
              onClick={visit.later}
              className="rounded-lg px-2 py-2 text-sm text-ink/75 transition-colors hover:bg-ink/8 hover:text-ink xl:px-3 xl:text-base"
            >
              Remind me later
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
