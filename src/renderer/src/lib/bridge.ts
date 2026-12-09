import type { PixelmateApi } from '@shared/types'
import { createDemoBridge } from './demo-bridge'

const desktop = typeof window !== 'undefined' ? window.pixelmate : undefined

/** True inside Electron. False when the renderer is opened in a plain browser. */
export const isDesktop = Boolean(desktop)

/**
 * The preload bridge, or a browser-only stand-in so the UI can be developed and
 * previewed with `npm run preview:web`.
 */
export const bridge: PixelmateApi = desktop ?? createDemoBridge()
