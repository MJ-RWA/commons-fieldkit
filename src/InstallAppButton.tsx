import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isStandalone)
  const [showHelp, setShowHelp] = useState(false)

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
      setShowHelp(false)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  async function install() {
    if (!installPrompt) {
      setShowHelp((current) => !current)
      return
    }

    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setInstallPrompt(null)
  }

  if (installed) {
    return <span className="hidden items-center gap-1.5 rounded-full border border-[#dce9dc] bg-[#f1f7ef] px-3 py-2 text-[11px] font-semibold text-[#416b50] sm:inline-flex">App installed</span>
  }

  const userAgent = navigator.userAgent
  const isIOS = /iPad|iPhone|iPod/.test(userAgent)
  const isSafari = isIOS && /Safari/.test(userAgent) && !/CriOS|FxiOS|EdgiOS/.test(userAgent)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void install()}
        aria-expanded={showHelp}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-1.5 rounded-full border border-[#dce5d9] bg-white px-3 py-2 text-[11px] font-semibold text-[#315f40] transition hover:bg-[#f3f7f1]"
      >
        <Download size={14} />
        <span className="hidden sm:inline">Install app</span>
        <span className="sm:hidden">Install</span>
      </button>
      {showHelp && (
        <div role="dialog" aria-label="How to install Commons FieldKit" className="absolute right-0 top-full z-40 mt-3 w-[min(290px,calc(100vw-32px))] rounded-2xl border border-[#e1e8de] bg-white p-4 text-left shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#26372a]">Install Commons FieldKit</h3>
              <p className="mt-1 text-[11px] leading-5 text-[#718071]">Add FieldKit to your device for an app-like experience.</p>
            </div>
            <button type="button" onClick={() => setShowHelp(false)} aria-label="Close installation help" className="rounded-lg p-1 text-[#899187] hover:bg-[#f3f6f1]"><X size={15} /></button>
          </div>
          {isIOS && isSafari ? (
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-[11px] leading-5 text-[#536453]">
              <li>Tap the Share button in Safari.</li>
              <li>Choose <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> to finish.</li>
            </ol>
          ) : (
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-[11px] leading-5 text-[#536453]">
              <li>Open your browser menu (three dots or the install icon in the address bar).</li>
              <li>Choose <strong>Install app</strong> or <strong>Install Commons FieldKit</strong>.</li>
              <li>Confirm the installation.</li>
            </ol>
          )}
          <p className="mt-3 text-[10px] leading-4 text-[#899187]">If the install option is missing, make sure you're online and using an up-to-date browser.</p>
        </div>
      )}
    </div>
  )
}
