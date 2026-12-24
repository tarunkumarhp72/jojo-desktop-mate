import { useRef, useState } from 'react'
import { DownloadIcon } from 'lucide-react'
import { RELEASE, UBUNTU_FILE, UBUNTU_URL, VERSION, WINDOWS_URL } from '@/links'
import { detectSystem, type System } from '@/system'
import { ContinuousTabs } from './watermelon/continuous-tabs'
import { CopyButton } from './watermelon/copy-button'

const SYSTEMS: { id: System; label: string }[] = [
  { id: 'windows', label: 'Windows' },
  { id: 'ubuntu', label: 'Ubuntu' }
]

const COMMANDS = [`wget ${UBUNTU_URL}`, 'sudo apt update', `sudo apt install ./${UBUNTU_FILE}`]

function DownloadLink({ href, label, detail }: { href: string; label: string; detail: string }) {
  return (
    <div>
      <a
        href={href}
        className="flex items-center justify-center gap-2.5 rounded-xl bg-primary px-6 py-3.5 text-lg font-bold text-ink transition-colors hover:bg-white"
      >
        <DownloadIcon className="size-5" aria-hidden />
        {label}
      </a>
      <p className="mt-2 text-center text-sm text-muted-foreground">{detail}</p>
    </div>
  )
}

export function Install() {
  const [system, setSystem] = useState<System>(detectSystem() ?? 'windows')
  const code = useRef<HTMLElement>(null)

  const selectCommands = (): void => {
    if (code.current) getSelection()?.selectAllChildren(code.current)
  }

  return (
    <div className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <ContinuousTabs label="Operating system" tabs={SYSTEMS} active={system} onChange={setSystem} />
        <a href={RELEASE} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-white">
          {VERSION} notes
        </a>
      </div>

      <div
        id="install-panel"
        role="tabpanel"
        aria-labelledby={`tab-${system}`}
        className="mt-4 flex min-h-[15.75rem] flex-col gap-4"
      >
        {system === 'windows' ? (
          <>
            <DownloadLink href={WINDOWS_URL} label="Download for Windows" detail="121 MB, Windows 10 or 11 (x64)" />
            <ol className="list-decimal space-y-1.5 pl-5 text-[0.95rem] leading-snug marker:font-bold">
              <li>Open the installer and follow the steps.</li>
              <li>
                It isn't code-signed yet. If Windows shows “Windows protected your PC”, choose <b>More info</b>, then{' '}
                <b>Run anyway</b>.
              </li>
              <li>jojo opens in the system tray. Pick an avatar and set your reminders.</li>
            </ol>
          </>
        ) : (
          <>
            <DownloadLink href={UBUNTU_URL} label="Download .deb" detail="115 MB, Ubuntu 22.04 or 24.04 (64-bit)" />
            <div className="rounded-xl border border-line bg-black/35">
              <div className="flex items-center justify-between py-2 pl-3 pr-2">
                <p className="text-sm text-muted-foreground">Or use a terminal</p>
                <CopyButton value={COMMANDS.join('\n')} onFail={selectCommands} />
              </div>
              <pre
                tabIndex={0}
                className="overflow-x-auto px-3 pb-2.5 font-mono text-xs leading-6 [scrollbar-color:#4d7b7e_transparent] [scrollbar-width:thin]"
              >
                <code ref={code}>{COMMANDS.join('\n')}</code>
              </pre>
            </div>
            <p className="text-[0.95rem]">Then open jojo from your apps menu.</p>
          </>
        )}
      </div>
    </div>
  )
}
