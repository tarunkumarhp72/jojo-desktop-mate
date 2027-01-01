import { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue } from 'motion/react'
import { AvatarStage } from '@avatar/Stage'
import type { ActiveWalk } from '@avatar/../useAvatarEngine'
import { walkedShare } from '@shared/gait'
import type { AvatarState } from '@shared/types'
import type { Visit } from '@/useVisit'
import { walkAcross } from '@/walk'

/** The app's own 3D avatar, walking in from the right edge of the page. */
export default function Companion({ visit }: { visit: Visit }) {
  const { phase, habit, ready, walked } = visit
  const stage = useRef<HTMLDivElement>(null)
  const x = useMotionValue(4000)
  const [walk, setWalk] = useState<ActiveWalk | null>(null)

  useEffect(() => {
    if (phase !== 'entering' && phase !== 'leaving') return
    const entering = phase === 'entering'
    const box = stage.current!
    const centre = box.parentElement!.getBoundingClientRect().left + box.clientWidth / 2
    const offstage = innerWidth - centre + box.clientHeight * 0.25
    const from = entering ? Math.min(x.get(), offstage) : x.get()
    const to = entering ? 0 : offstage
    const plan = walkAcross(to - from, box.clientHeight)
    const startedAt = performance.now()
    x.set(from)
    setWalk({ ...plan, startedAt })
    // The page and her legs follow the same clock, so a foot on the floor stays where it is.
    const crossing = animate(0, 1, {
      duration: plan.durationMs / 1000,
      onUpdate: () => x.set(from + (to - from) * walkedShare(performance.now() - startedAt, plan)),
      onComplete: () => {
        x.set(to)
        walked()
      }
    })
    return () => {
      crossing.stop()
      setWalk(null)
    }
  }, [phase, walked, x])

  const state: AvatarState = walk
    ? 'walking'
    : phase === 'reminding'
      ? habit.animation
      : phase === 'cheering'
        ? 'happy'
        : 'idle'

  return (
    <motion.div ref={stage} style={{ x }} className="h-full w-full">
      <AvatarStage
        state={state}
        modelSource="bundled"
        avatarChoice="girl"
        walk={walk}
        walkingDirection={phase === 'leaving' ? 'right' : 'left'}
        onReady={ready}
      />
    </motion.div>
  )
}
