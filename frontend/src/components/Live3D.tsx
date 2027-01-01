import { Component, Suspense, useRef, type ReactNode } from 'react'
import { useInView, useReducedMotion } from 'motion/react'

const WEBGL = Boolean(document.createElement('canvas').getContext('webgl2'))

/** Keeps the page working if the 3D scene fails. */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

interface Live3DProps {
  className: string
  /** Shown instead of the scene without WebGL or with reduced motion. */
  still: ReactNode
  /** Shown while the scene loads; the still unless told otherwise. */
  loading?: ReactNode
  children: ReactNode
}

/** Mounts a 3D scene only near the viewport, so it stops rendering once the visitor scrolls on. */
export function Live3D({ className, still, loading = still, children }: Live3DProps) {
  const box = useRef<HTMLDivElement>(null)
  const near = useInView(box, { margin: '200px 0px' })
  const live = !useReducedMotion() && WEBGL

  return (
    <div ref={box} className={className}>
      {!live ? still : near && <SceneBoundary fallback={still}><Suspense fallback={loading}>{children}</Suspense></SceneBoundary>}
    </div>
  )
}
