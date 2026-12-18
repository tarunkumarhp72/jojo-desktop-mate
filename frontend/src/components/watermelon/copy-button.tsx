// Watermelon UI "Copy Confirm" (MIT, ui.watermelon.sh), reduced to its button.
import { useEffect, useState } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'

const LABEL = { idle: 'Copy', copied: 'Copied', failed: 'Press Ctrl+C' } as const

export function CopyButton({ value, onFail }: { value: string; onFail: () => void }) {
  const [status, setStatus] = useState<keyof typeof LABEL>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), status === 'copied' ? 1800 : 4000)
    return () => clearTimeout(timer)
  }, [status])

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      onFail()
      setStatus('failed')
    }
  }

  const Icon = status === 'copied' ? CheckIcon : CopyIcon

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      onClick={copy}
      className="flex items-center shrink-0 gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-ink"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          initial={{ opacity: 0, scale: 0.25 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.25 }}
          transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
        >
          <Icon className="size-4" />
        </motion.span>
      </AnimatePresence>
      <span aria-live="polite">{LABEL[status]}</span>
    </motion.button>
  )
}
