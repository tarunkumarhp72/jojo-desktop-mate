import { StarIcon } from 'lucide-react'
import { REPO } from '@/links'

const SECTIONS = [
  ['#reminders', 'Reminders'],
  ['#festivals', 'Festivals'],
  ['#day', 'Your day'],
  ['#avatars', 'Avatars'],
  ['#questions', 'Questions']
]

export function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink">
      <div className="mx-auto flex h-16 max-w-[80rem] items-center gap-2 px-4 sm:px-8">
        <a href="#top" className="mr-auto flex items-center gap-2.5 text-xl font-bold">
          <img src="./icon.png" alt="" width="34" height="34" />
          jojo
        </a>
        <nav aria-label="Sections" className="mr-4 hidden gap-1 md:flex">
          {SECTIONS.map(([href, label]) => (
            <a key={href} href={href} className="rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:text-white">
              {label}
            </a>
          ))}
        </nav>
        <a
          href={REPO}
          className="flex items-center gap-2 rounded-lg px-3 py-2 font-semibold transition-colors hover:bg-white/10"
        >
          <StarIcon className="size-4.5" aria-hidden />
          Star
        </a>
        <a href="#install" className="rounded-lg bg-white px-4 py-2 font-bold text-ink transition-colors hover:bg-primary">
          Download
        </a>
      </div>
    </header>
  )
}
