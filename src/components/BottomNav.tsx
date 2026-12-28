import {
  BookOpen,
  CalendarRange,
  PackageOpen,
  Radar,
  ShoppingCart,
} from 'lucide-react'
import type { ComponentType } from 'react'
import type { TabId } from '../types'

interface NavItem {
  id: TabId
  label: string
  icon: ComponentType<{ className?: string; strokeWidth?: number }>
}

const NAV_ITEMS: NavItem[] = [
  { id: 'planner', label: 'Planer', icon: CalendarRange },
  { id: 'shopping', label: 'Einkauf', icon: ShoppingCart },
  { id: 'recipes', label: 'Rezepte', icon: BookOpen },
  { id: 'radar', label: 'Radar', icon: Radar },
  { id: 'leftovers', label: 'Reste', icon: PackageOpen },
]

interface BottomNavProps {
  activeTab: TabId
  onChangeTab: (tab: TabId) => void
  badges: {
    shopping: number
    radar: number
    leftovers: number
  }
}

export function BottomNav({ activeTab, onChangeTab, badges }: BottomNavProps) {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200/90 bg-white/96 backdrop-blur-md pb-safe dark:border-stone-800 dark:bg-[#161b18]/96"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 px-1.5 pt-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id
          const badgeCount =
            item.id === 'shopping'
              ? badges.shopping
              : item.id === 'radar'
                ? badges.radar
                : item.id === 'leftovers'
                  ? badges.leftovers
                  : 0

          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              type="button"
              onClick={() => onChangeTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-all active:scale-95 ${
                isActive
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              <span
                className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-emerald-100/90 dark:bg-emerald-950/80' : ''
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.3 : 1.9} />
                {badgeCount > 0 && (
                  <span
                    className={`absolute -top-0.5 right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none tabular-nums ${
                      item.id === 'radar'
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-stone-950'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </span>
              <span className={`text-[11px] leading-tight ${isActive ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
