import { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue } from 'motion/react'
import { AvatarStage } from '@avatar/Stage'
import type { AvatarState } from '@shared/types'
import type { Visit } from '@/useVisit'
import { RAMP_SECONDS, SCENE_METRES, WALK_METRES_PER_SECOND } from '@/walk'

/** The app's own 3D avatar, walking in from the right edge of the page. */
export default function Companion({ visit }: { visit: Visit }) {
  const { phase, habit, ready, walked } = visit
  const stage = useRef<HTMLDivElement>(null)
  const x = useMotionValue(4000)
  const [stopping, setStopping] = useState(false)

  useEffect(() => {
    if (phase !== 'entering' && phase !== 'leaving') return
    const entering = phase === 'entering'
    const box = stage.current!
    const centre = box.parentElement!.getBoundingClientRect().left + box.clientWidth / 2
    const offstage = innerWidth - centre + box.clientHeight * 0.25
    const from = entering ? Math.min(x.get(), offstage) : x.get()
    const distance = Math.abs((entering ? 0 : offstage) - from)
    const speed = (box.clientHeight / SCENE_METRES) * WALK_METRES_PER_SECOND
    const duration = distance / speed + RAMP_SECONDS / 2
    x.set(from)

    // Steady pace, slowing to a stop on arrival or picking up from a standstill on leaving.
    const slowDown = (u: number): number => {
      const left = (1 - u) * duration
      const remaining = left < RAMP_SECONDS ? (left * left) / (2 * RAMP_SECONDS) : left - RAMP_SECONDS / 2
      return 1 - (remaining * speed) / Math.max(distance, 1)
    }
    const ease = entering ? slowDown : (u: number) => 1 - slowDown(1 - u)
    const walk = animate(x, entering ? 0 : offstage, { duration, ease, onComplete: walked })
    const stop = entering ? setTimeout(() => setStopping(true), (duration - RAMP_SECONDS) * 1000) : undefined
    return () => {
      walk.stop()
      clearTimeout(stop)
      setStopping(false)
    }
  }, [phase, walked, x])

  const walking = (phase === 'entering' && !stopping) || phase === 'leaving'
  const state: AvatarState = walking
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
        walkingDirection={phase === 'leaving' ? 'right' : 'left'}
        onReady={ready}
      />
    </motion.div>
  )
}
