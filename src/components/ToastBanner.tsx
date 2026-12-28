import { CheckCircle2, Info, X } from 'lucide-react'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastMessage {
  id: number
  text: string
  tone?: 'success' | 'info' | 'warning'
  action?: ToastAction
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

  const actionClasses =
    toast.tone === 'warning'
      ? 'bg-amber-100 text-amber-950 hover:bg-white dark:bg-amber-950 dark:text-amber-100'
      : 'bg-white/20 text-white hover:bg-white/30'

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[68px] z-50 flex justify-center px-4"
    >
      <div
        className={`pointer-events-auto animate-slide-up flex w-full max-w-md flex-col gap-2 rounded-2xl px-4 py-3 text-sm font-medium shadow-lg ${toneClasses}`}
      >
        <div className="flex items-start gap-2.5">
          {toast.tone === 'info' || toast.tone === 'warning' ? (
            <Info className="mt-0.5 h-4.5 w-4.5 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0" />
          )}
          <span className="min-w-0 flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Hinweis schließen"
            className="-mt-1 -mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {toast.action && (
          <div className="pl-7">
            <button
              id="btn-toast-action"
              type="button"
              onClick={() => {
                const fn = toast.action?.onClick
                onDismiss()
                fn?.()
              }}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold transition-colors active:scale-[0.98] ${actionClasses}`}
            >
              {toast.action.label}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
