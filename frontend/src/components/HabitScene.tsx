import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useAnimationFrame, useMotionValue } from 'motion/react'
import { AvatarStage } from '@avatar/Stage'
import type { ActiveWalk } from '@avatar/../useAvatarEngine'
import { walkedShare } from '@shared/gait'
import type { AvatarState } from '@shared/types'
import { walkOnAndOn } from '@/walk'

const MARK_GAP = 88

/** She acts out one reminder. For the walk, the ground passes under her at the speed of her steps. */
export default function HabitScene({ state, still }: { state: AvatarState; still: ReactNode }) {
  const canvas = useRef<HTMLDivElement>(null)
  const ground = useMotionValue(0)
  const [ready, setReady] = useState(false)
  const [height, setHeight] = useState(0)
  const walking = ready && state === 'walking'
  const [walk, setWalk] = useState<ActiveWalk | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setWalk(walking && height ? { ...walkOnAndOn(height), startedAt: performance.now() } : null)
  }, [walking, height])

  // The ground and her legs follow the same clock.
  useAnimationFrame(() => {
    if (walk) ground.set((walk.distance * walkedShare(performance.now() - walk.startedAt, walk)) % MARK_GAP)
  })

  return (
    <>
      <div aria-hidden className="absolute inset-x-0 bottom-[2%] h-1.5 overflow-hidden">
        <motion.div
          style={{
            x: ground,
            backgroundImage: 'linear-gradient(90deg, #2b9a93 50%, transparent 50%)',
            backgroundSize: `${MARK_GAP}px 100%`
          }}
          className="absolute inset-y-0 -left-[88px] right-0"
        />
      </div>
      {!ready && still}
      <div ref={canvas} className="pointer-events-none absolute inset-x-0 -bottom-[3%] h-[84%] sm:h-[90%]">
        <AvatarStage
          state={state === 'walking' && !walk ? 'idle' : state}
          walk={walk}
          modelSource="bundled"
          avatarChoice="girl"
          subtleMotion={false}
          walkingDirection="left"
          onReady={() => setReady(true)}
        />
      </div>
    </>
  )
}
