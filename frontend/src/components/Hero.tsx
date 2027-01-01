import { lazy } from 'react'
import { DownloadIcon } from 'lucide-react'
import { REPO, UBUNTU_URL, WINDOWS_URL } from '@/links'
import { detectSystem } from '@/system'
import { useVisit } from '@/useVisit'
import { Live3D } from './Live3D'
import { ReminderCard } from './ReminderCard'

const Companion = lazy(() => import('./Companion'))

const DOWNLOAD = {
  windows: { href: WINDOWS_URL, label: 'Download for Windows', note: '117 MB, Windows 10 or 11.', other: 'Using Ubuntu?' },
  ubuntu: { href: UBUNTU_URL, label: 'Download for Ubuntu', note: '115 MB, Ubuntu 22.04 or 24.04.', other: 'Using Windows?' },
  none: { href: '#install', label: 'Get jojo', note: 'For Windows 10 or 11 and Ubuntu.', other: 'See how to install' }
}

function Scene() {
  const visit = useVisit()

  return (
    <>
      {visit.phase === 'loading' && (
        <p className="on-the-way absolute inset-x-0 bottom-16 text-center font-semibold" role="status">
          jojo is on the way…
        </p>
      )}
      <div className="avatar-canvas pointer-events-none">
        <Companion visit={visit} />
      </div>
      {/* Beside her head: she stands left of centre to leave room for the card. */}
      <div className="absolute left-[calc(var(--avatar-x)+var(--avatar-reach))] right-0 top-[14%] max-w-[20rem] split:short:top-[4%]">
        <ReminderCard visit={visit} />
      </div>
    </>
  )
}

export function Hero() {
  const download = DOWNLOAD[detectSystem() ?? 'none']
  const still = (
    <img
      src="./poses/water.webp"
      alt="jojo, a 3D girl with orange glasses and yellow trousers, drinking from a bottle"
      className="absolute bottom-[2%] left-(--avatar-x) h-[88%] max-w-none -translate-x-1/2"
    />
  )

  return (
    <section id="top" className="backdrop overflow-clip">
      {/* The text and the whole avatar share the first screen: side by side, or stacked on upright phones and tablets. */}
      <div className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-[80rem] flex-col px-4 sm:px-8 split:grid split:grid-cols-[1.05fr_1fr]">
        <div className="pt-6 text-center sm:pt-12 split:self-center split:py-6 split:text-left split:short:py-2!">
          <h1 className="mx-auto max-w-[11em] text-balance text-[clamp(2.125rem,7.4vw,4rem)] font-extrabold leading-none tracking-[-0.035em] split:mx-0 split:max-w-[8.5em] split:short:max-w-[10em]! split:text-[clamp(1.75rem,min(5vw,11svh),5.25rem)]">
            The break reminder that walks onto your screen
          </h1>
          <p className="mx-auto mt-3 max-w-[34rem] text-balance leading-snug text-muted-foreground sm:mt-5 sm:text-lg xl:text-xl split:mx-0 split:text-pretty split:short:mt-2! split:short:text-base!">
            jojo is a 3D desktop companion for Windows and Ubuntu. She stays hidden while you work, walks in when a break
            is due, and leaves when you're done.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:mt-7 split:justify-start split:short:mt-3!">
            <a
              href={download.href}
              className="flex items-center gap-2.5 rounded-xl bg-primary px-5 py-3 text-lg font-bold text-ink transition-colors hover:bg-white sm:px-6 sm:py-3.5 split:short:py-2!"
            >
              <DownloadIcon className="size-5" aria-hidden />
              {download.label}
            </a>
            <a
              href={REPO}
              className="hidden rounded-xl border border-white/35 px-6 py-3.5 text-lg font-semibold transition-colors hover:bg-white hover:text-ink sm:block split:short:hidden!"
            >
              View source
            </a>
          </div>
          <p className="mt-2 text-sm text-muted-foreground sm:mt-3 sm:text-base split:short:mt-2! split:short:text-sm!">
            {download.note}{' '}
            <a href="#install" className="underline underline-offset-4 hover:text-white">
              {download.other}
            </a>
          </p>
        </div>

        {/* She walks in, so a picture of her already standing there would flash and vanish. */}
        <Live3D className="avatar-stage relative min-h-[17rem] flex-1 split:min-h-0" still={still} loading={null}>
          <Scene />
        </Live3D>
      </div>
    </section>
  )
}
