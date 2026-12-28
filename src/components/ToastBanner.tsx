import { CheckCircle2, Info, X } from 'lucide-react'

export interface ToastMessage {
  id: number
  text: string
  tone?: 'success' | 'info' | 'warning'
}

interface ToastBannerProps {
  toast: ToastMessage | null
  onDismiss: () => void
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null

  const toneClasses =
    toast.tone === 'warning'
      ? 'bg-amber-900 text-amber-50 dark:bg-amber-800'
      : toast.tone === 'info'
        ? 'bg-stone-900 text-stone-50 dark:bg-stone-800'
        : 'bg-emerald-800 text-emerald-50 dark:bg-emerald-700'

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[68px] z-50 flex justify-center px-4"
    >
      <div
        className={`pointer-events-auto animate-slide-up flex w-full max-w-md items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ${toneClasses}`}
      >
        {toast.tone === 'info' || toast.tone === 'warning' ? (
          <Info className="h-4.5 w-4.5 shrink-0" />
        ) : (
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
        )}
        <span className="flex-1 leading-snug">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Hinweis schließen"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg opacity-80 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
