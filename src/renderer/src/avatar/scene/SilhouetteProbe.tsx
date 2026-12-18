import { useEffect, type RefObject } from 'react'
import { addAfterEffect, useThree } from '@react-three/fiber'

/** Reach around the cursor, in CSS pixels, so thin parts like arms are easy to grab. */
const RADIUS = 4
/** The soft floor shadow peaks near 0.3 alpha and must not count as the body. */
const SOLID_ALPHA = 128
/** The avatar moves under a resting cursor, so look again this often. */
const RECHECK_MS = 100

/**
 * Reports whether the cursor is over the drawn avatar rather than the empty
 * window around it, by reading the rendered pixels under the cursor.
 */
export function SilhouetteProbe({
  cursor,
  onChange
}: {
  /** Cursor in client coordinates, or null while it is outside the window. */
  cursor: RefObject<{ x: number; y: number } | null>
  onChange: (over: boolean) => void
}) {
  const gl = useThree((three) => three.gl)

  useEffect(() => {
    let over = false
    let last: { x: number; y: number } | null = null
    let checkedAt = 0

    const probe = (x: number, y: number): boolean => {
      const rect = gl.domElement.getBoundingClientRect()
      if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return false
      const context = gl.getContext()
      const scale = context.drawingBufferWidth / rect.width
      const size = Math.max(1, Math.round(RADIUS * 2 * scale))
      const pixels = new Uint8Array(size * size * 4)
      gl.setRenderTarget(null)
      context.readPixels(
        Math.round((x - rect.left - RADIUS) * scale),
        Math.round((rect.bottom - y - RADIUS) * scale),
        size,
        size,
        context.RGBA,
        context.UNSIGNED_BYTE,
        pixels
      )
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] >= SOLID_ALPHA) return true
      return false
    }

    // Runs in the same frame as the render, while the drawing buffer is still readable.
    return addAfterEffect((now) => {
      const point = cursor.current
      if (point === last && now - checkedAt < RECHECK_MS) return
      last = point
      checkedAt = now
      const next = point ? probe(point.x, point.y) : false
      if (next === over) return
      over = next
      onChange(next)
    })
  }, [gl, cursor, onChange])

  return null
}
