import { motion } from 'motion/react'
import { AVATAR_CATALOG } from '@shared/avatars'

/** Share of the row's height, so everyone keeps their size from the app. The robot is scaled down to fit. */
const HEIGHT: Record<string, number> = { remy: 86, girl: 89, boy: 100, 'boy-casual': 84, xbot: 85, robot: 76, woman: 88 }

export function Avatars() {
  return (
    <section id="avatars" className="overflow-clip bg-teal pt-20 text-ink lg:pt-28">
      <div className="mx-auto max-w-[76rem] px-4 sm:px-8">
        <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
          Choose who walks in
        </h2>
        <p className="mt-4 max-w-[36rem] text-lg leading-snug">
          Seven avatars come built in. You can also load your own Mixamo-compatible .glb character.
        </p>
      </div>
      <motion.ul
        initial="off"
        whileInView="on"
        viewport={{ once: true, amount: 0.3 }}
        transition={{ staggerChildren: 0.07 }}
        tabIndex={0}
        aria-label="Built-in avatars"
        className="mx-auto mt-12 flex max-w-[80rem] snap-x items-end gap-8 overflow-x-auto overflow-y-hidden px-4 [scrollbar-width:none] sm:px-8 xl:justify-between xl:gap-2"
      >
        {AVATAR_CATALOG.map((avatar) => (
          <motion.li
            key={avatar.id}
            variants={{ off: { y: 70, opacity: 0 }, on: { y: 0, opacity: 1 } }}
            transition={{ type: 'spring', duration: 0.6, bounce: 0.2 }}
            className="shrink-0 snap-center text-center"
          >
            <div className="flex h-[23rem] items-end justify-center lg:h-[26rem]">
              <img
                src={`./avatars/${avatar.id}.webp`}
                alt={avatar.description}
                style={{ height: `${HEIGHT[avatar.id] ?? 86}%` }}
                className="w-auto max-w-none"
              />
            </div>
            <p className="py-5 text-lg font-bold">{avatar.label}</p>
          </motion.li>
        ))}
      </motion.ul>
    </section>
  )
}
