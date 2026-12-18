import { useEffect, useRef, useState } from 'react'
import { StarIcon } from 'lucide-react'
import { motion, useInView, useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'
import { REPO } from '@/links'

const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2 + 0.2
  const reach = i % 2 ? 1 : 0.72
  return { x: Math.cos(angle) * 190 * reach, y: Math.sin(angle) * 120 * reach, size: i % 3 ? 16 : 24 }
})

type Step = 'waiting' | 'pointing' | 'pressing' | 'starred'

/** A cursor comes in and stars the repository, and she cheers. Hovering the button plays the burst again. */
export function StarUs() {
  const button = useRef<HTMLDivElement>(null)
  const inView = useInView(button, { amount: 1, margin: '0px 0px -15% 0px' })
  const still = useReducedMotion()
  const [step, setStep] = useState<Step>('waiting')
  const [burst, setBurst] = useState(0)
  const starred = still || step === 'starred'

  useEffect(() => {
    if (!inView || still) return
    const timers = [
      setTimeout(() => setStep('pointing'), 300),
      setTimeout(() => setStep('pressing'), 1350),
      setTimeout(() => {
        setStep('starred')
        setBurst((count) => count + 1)
      }, 1500)
    ]
    return () => {
      timers.forEach(clearTimeout)
      setStep('waiting')
    }
  }, [inView, still])

  return (
    <section className="backdrop-low overflow-clip px-4 pt-20 sm:px-8 lg:pt-24">
      <div className="mx-auto grid max-w-[76rem] items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div className="text-center lg:pb-24 lg:text-left">
          <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
            Make her day with a star
          </h2>
          <p className="mx-auto mt-4 max-w-[32rem] text-lg leading-snug text-muted-foreground lg:mx-0">
            jojo is a small project. A star on GitHub helps other people who sit all day find it.
          </p>

          <div ref={button} className="relative mt-10 inline-block">
            <motion.a
              href={REPO}
              animate={{ scale: step === 'pressing' ? 0.94 : 1 }}
              transition={{ duration: 0.12 }}
              onHoverStart={() => starred && !still && setBurst((count) => count + 1)}
              className="relative z-10 flex items-center gap-3 rounded-2xl bg-white px-8 py-5 text-2xl font-bold text-ink"
            >
              <motion.span
                key={burst}
                initial={burst ? { scale: 0.4, rotate: -72 } : false}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', duration: 0.6, bounce: 0.5 }}
              >
                <StarIcon
                  className={cn('size-8', starred ? 'fill-[#f2b705] stroke-[#f2b705]' : 'fill-transparent')}
                  aria-hidden
                />
              </motion.span>
              Star on GitHub
            </motion.a>

            {burst > 0 && (
              <div key={burst} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
                {SPARKS.map((spark, i) => (
                  <motion.span
                    key={i}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 0.3, rotate: 0 }}
                    animate={{ x: spark.x, y: spark.y, opacity: [1, 1, 0], scale: 1, rotate: 140 }}
                    transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1], opacity: { duration: 0.95, times: [0, 0.6, 1] } }}
                    className="absolute"
                  >
                    <StarIcon style={{ width: spark.size, height: spark.size }} className="fill-primary stroke-primary" />
                  </motion.span>
                ))}
              </div>
            )}

            {!still && (
              <motion.svg
                aria-hidden
                viewBox="0 0 24 24"
                className="pointer-events-none absolute bottom-0 right-6 z-20 size-10"
                initial={false}
                animate={
                  step === 'waiting'
                    ? { x: 180, y: 130, opacity: 0, scale: 1 }
                    : step === 'starred'
                      ? { x: 70, y: 70, opacity: 0, scale: 1 }
                      : { x: 0, y: 12, opacity: 1, scale: step === 'pressing' ? 0.85 : 1 }
                }
                transition={
                  step === 'starred'
                    ? { duration: 0.5, delay: 0.7, ease: 'easeIn' }
                    : { duration: step === 'pointing' ? 0.9 : 0.12, ease: [0.22, 1, 0.36, 1] }
                }
              >
                <path d="M5 2.5v17l4.4-4.1 2.9 6.4 3-1.3-2.9-6.3h6.1z" fill="#fff" stroke="#07292d" strokeWidth="1.4" />
              </motion.svg>
            )}
          </div>
        </div>

        <div className="relative mx-auto h-[26rem] w-full max-w-[24rem] lg:h-[clamp(20rem,72svh,36rem)]">
          <img
            src="./poses/idle.webp"
            alt=""
            className={cn('absolute inset-x-0 bottom-0 mx-auto h-full w-auto max-w-none', starred && 'invisible')}
          />
          <motion.img
            src="./poses/happy.webp"
            alt="jojo cheering with both arms up"
            animate={starred && !still ? { y: [0, -34, 0, -16, 0] } : { y: 0 }}
            transition={{ duration: 0.9, times: [0, 0.28, 0.56, 0.78, 1], ease: 'easeInOut' }}
            className={cn('absolute inset-x-0 bottom-0 mx-auto h-full w-auto max-w-none', !starred && 'invisible')}
          />
        </div>
      </div>
    </section>
  )
}
