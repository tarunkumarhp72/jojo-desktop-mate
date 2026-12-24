import { PlusIcon } from 'lucide-react'

const QUESTIONS = [
  [
    'Why does Windows show a warning when I install it?',
    "The installer isn't code-signed yet, so Windows doesn't recognise the publisher. If you downloaded it from this page or from GitHub, choose More info, then Run anyway."
  ],
  [
    'Will she get in the way of my work?',
    'She stays hidden until a reminder is due. While she is on screen, clicks beside her go to the app behind. You can drag her, resize her or snap her to a corner.'
  ],
  [
    'Where is my data kept?',
    'In a local database on your PC, with no tracking. 3T attendance, weather and Google Calendar are optional and off until you turn them on. Weather looks up your location rounded to about 1 km. Once a day jojo downloads a public list of Indian holidays, and it checks GitHub for new versions.'
  ],
  [
    'Can I turn off the snow, rain and fireworks?',
    'Yes. Switch off Screen effects in Avatar settings. They appear while a reminder is up and when your shift ends, and clicks go through them to your work.'
  ],
  [
    'Does it start with my computer?',
    'You choose. Turn on launch at start in Settings and jojo opens in the system tray when you sign in. Linking a 3T account turns it on once, and you can switch it off again.'
  ]
]

export function Questions() {
  return (
    <section id="questions" className="bg-mist px-4 py-20 text-ink sm:px-8 lg:py-28">
      <div className="mx-auto grid max-w-[76rem] gap-10 lg:grid-cols-[2fr_3fr] lg:gap-20">
        <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
          Before you install
        </h2>
        <div className="border-t border-ink/15">
          {QUESTIONS.map(([question, answer], index) => (
            <details key={question} open={index === 0} className="group border-b border-ink/15">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-xl font-bold [&::-webkit-details-marker]:hidden">
                {question}
                <PlusIcon className="size-5 shrink-0 transition-transform group-open:rotate-45" aria-hidden />
              </summary>
              <p className="max-w-[40rem] pb-6 text-lg leading-snug text-ink/75">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
