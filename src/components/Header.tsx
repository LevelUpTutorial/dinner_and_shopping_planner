import { Moon, Settings, Sun, Utensils } from 'lucide-react'
import type { TabId, ThemeMode } from '../types'

const TAB_TITLES: Record<TabId, { title: string; subtitle: string }> = {
  planner: { title: 'Essensplaner', subtitle: 'Flexibel planen & Angebote nutzen' },
  shopping: { title: 'Einkaufsliste', subtitle: 'Sortiert nach Markt & Laufweg' },
  recipes: { title: 'Rezepte', subtitle: 'Stammgerichte, Rotation & Bewertung' },
  radar: { title: 'Schnäppchen-Radar', subtitle: 'Angebots-Abgleich für Vorräte' },
  leftovers: { title: 'Offene Reste', subtitle: 'Packungen restlos verwerten' },
}

interface HeaderProps {
  activeTab: TabId
  theme: ThemeMode
  isDarkResolved: boolean
  onToggleTheme: () => void
  onOpenSettings: () => void
}

export function Header({
  activeTab,
  isDarkResolved,
  onToggleTheme,
  onOpenSettings,
}: HeaderProps) {
  const info = TAB_TITLES[activeTab]

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#f6f5f0]/92 backdrop-blur-md dark:border-stone-800/80 dark:bg-[#101311]/92">
      <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs dark:bg-emerald-600">
            <Utensils className="h-4.5 w-4.5" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[17px] font-bold tracking-tight text-stone-900 dark:text-stone-100">
              {info.title}
            </h1>
            <p className="truncate text-[11px] font-medium text-stone-500 dark:text-stone-400">
              {info.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            id="btn-toggle-theme"
            type="button"
            onClick={onToggleTheme}
            aria-label={isDarkResolved ? 'Hellen Modus aktivieren' : 'Dunklen Modus aktivieren'}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-stone-200/70 active:scale-95 dark:text-stone-300 dark:hover:bg-stone-800"
          >
            {isDarkResolved ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button
            id="btn-open-settings"
            type="button"
            onClick={onOpenSettings}
            aria-label="Einstellungen öffnen"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-stone-200/70 active:scale-95 dark:text-stone-300 dark:hover:bg-stone-800"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  )
}
