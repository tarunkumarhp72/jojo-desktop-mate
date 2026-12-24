import { RELEASE, REPO, UBUNTU_URL, VERSION, WINDOWS_URL } from '@/links'

const COLUMNS = [
  {
    title: 'Download',
    links: [
      [WINDOWS_URL, 'Windows installer'],
      [UBUNTU_URL, 'Ubuntu .deb'],
      [RELEASE, `${VERSION} release notes`]
    ]
  },
  {
    title: 'On this page',
    links: [
      ['#reminders', 'Reminders'],
      ['#festivals', 'Festivals'],
      ['#day', 'Your day'],
      ['#avatars', 'Avatars'],
      ['#questions', 'Questions']
    ]
  },
  {
    title: 'Project',
    links: [
      [REPO, 'Source on GitHub'],
      [`${REPO}/issues`, 'Report a problem'],
      [`${REPO}/tree/linux`, 'Linux branch']
    ]
  }
]

export function Footer() {
  return (
    <footer className="bg-ink px-4 py-14 sm:px-8">
      <div className="mx-auto grid max-w-[76rem] gap-10 lg:grid-cols-[2fr_3fr] lg:gap-20">
        <div>
          <a href="#top" className="flex items-center gap-3 text-2xl font-bold">
            <img src="./icon.png" alt="" width="44" height="44" />
            jojo
          </a>
          <p className="mt-4 max-w-[26rem] leading-snug text-muted-foreground">
            The default intervals are general desk-work suggestions, not medical advice.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="font-bold">{column.title}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map(([href, label]) => (
                  <li key={href}>
                    <a href={href} className="text-muted-foreground underline-offset-4 hover:text-white hover:underline">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </footer>
  )
}
