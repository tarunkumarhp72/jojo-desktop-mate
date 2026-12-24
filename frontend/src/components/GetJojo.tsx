import { Install } from './Install'

export function GetJojo() {
  return (
    <section id="install" className="bg-background px-4 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto grid max-w-[76rem] items-center gap-10 lg:grid-cols-[2fr_3fr] lg:gap-20">
        <div>
          <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">Get jojo</h2>
          <p className="mt-4 text-lg leading-snug text-muted-foreground">
            Install it, pick an avatar, and go back to work. She'll turn up when it's time for a break.
          </p>
          <p className="mt-4 text-lg leading-snug text-muted-foreground">
            No account needed and no tracking. Your reminders and history stay on your PC.
          </p>
        </div>
        <Install />
      </div>
    </section>
  )
}
