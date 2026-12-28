import {
  Minus,
  PackageOpen,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { PortalModal } from '../PortalModal'
import { AISLE_CATEGORIES } from '../../constants/markets'
import type { AisleCategoryId, LeftoverItem } from '../../types'
import {
  createId,
  formatAmount,
  formatGermanDate,
  normalizeKey,
  toIsoDate,
} from '../../utils/dateAndFormat'

interface LeftoversTabProps {
  leftovers: LeftoverItem[]
  onAddLeftover: (item: LeftoverItem) => void
  onUpdateLeftover: (item: LeftoverItem) => void
  onDeleteLeftover: (id: string) => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void
}

const COMMON_UNITS = ['g', 'ml', 'Stück', 'Bund', 'Stangen', 'Packung', 'Becher']

export function LeftoversTab({
  leftovers,
  onAddLeftover,
  onUpdateLeftover,
  onDeleteLeftover,
  onToast,
}: LeftoversTabProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<LeftoverItem | null>(null)
  const [name, setName] = useState('')
  const [amountText, setAmountText] = useState('100')
  const [unit, setUnit] = useState('g')
  const [category, setCategory] = useState<AisleCategoryId>('dairy')
  const [note, setNote] = useState('')

  const openCreate = () => {
    setEditing(null)
    setName('')
    setAmountText('100')
    setUnit('g')
    setCategory('dairy')
    setNote('')
    setModalOpen(true)
  }

  const openEdit = (item: LeftoverItem) => {
    setEditing(item)
    setName(item.name)
    setAmountText(String(item.amount).replace('.', ','))
    setUnit(item.unit)
    setCategory(item.category)
    setNote(item.note ?? '')
    setModalOpen(true)
  }

  const handleSave = () => {
    const cleanName = name.trim()
    const amountNum = Number.parseFloat(amountText.replace(',', '.'))
    if (!cleanName || Number.isNaN(amountNum) || amountNum <= 0) {
      onToast('Bitte gültigen Namen und Menge angeben.', 'warning')
      return
    }

    const payload: LeftoverItem = {
      id: editing ? editing.id : createId('left'),
      name: cleanName,
      normalizedKey: normalizeKey(cleanName),
      amount: Math.round(amountNum * 100) / 100,
      unit: unit.trim() || 'g',
      category,
      note: note.trim() || undefined,
      source: editing ? editing.source : 'manual',
      createdAt: editing ? editing.createdAt : toIsoDate(),
    }

    if (editing) {
      onUpdateLeftover(payload)
      onToast(`Rest „${cleanName}“ aktualisiert.`, 'success')
    } else {
      onAddLeftover(payload)
      onToast(`Rest „${cleanName}“ gespeichert – wird bei der nächsten Planung bevorzugt!`, 'success')
    }
    setModalOpen(false)
  }

  const stepAmount = (item: LeftoverItem, direction: 1 | -1) => {
    const step = item.unit === 'g' || item.unit === 'ml' ? 50 : 0.5
    const nextAmount = Math.round((item.amount + direction * step) * 100) / 100
    if (nextAmount <= 0) {
      onDeleteLeftover(item.id)
      onToast(`„${item.name}“ als aufgebraucht entfernt.`, 'info')
      return
    }
    onUpdateLeftover({ ...item, amount: nextAmount })
  }

  return (
    <div className="animate-fade-in space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]">
        <div>
          <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
            {leftovers.length} offene {leftovers.length === 1 ? 'Zutat' : 'Zutaten'}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Geben Score-Bonus & werden automatisch abgezogen
          </p>
        </div>
        <button
          id="btn-add-leftover"
          type="button"
          onClick={openCreate}
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 active:scale-95 dark:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          <span>Rest anlegen</span>
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-2xl bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="leading-snug">
          Angebrochene Packungen aus deiner Essensplanung (z. B. halber Becher Schmand oder restlicher Lauch) landen hier automatisch und werden beim nächsten Mal zuerst eingeplant.
        </p>
      </div>

      {leftovers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-10 text-center dark:border-stone-700 dark:bg-[#1a1f1c]">
          <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400">
            <PackageOpen className="h-6 w-6" />
          </div>
          <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
            Keine offenen Reste eingetragen
          </h2>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Trage angebrochene Zutaten ein, damit der Planer sie zuerst verwertet.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {leftovers.map((item) => {
            const cat = AISLE_CATEGORIES[item.category]
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-base">{cat.emoji}</span>
                      <h3 className="text-[15px] font-bold text-stone-900 dark:text-stone-100">
                        {formatAmount(item.amount, item.unit)} {item.name}
                      </h3>
                      {item.source === 'auto_plan' && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Auto-Rest
                        </span>
                      )}
                    </div>

                    {item.note && (
                      <p className="mt-1 text-xs text-stone-600 dark:text-stone-300">{item.note}</p>
                    )}
                    <p className="mt-0.5 text-[11px] text-stone-400">
                      {cat.label} · eingetragen am {formatGermanDate(item.createdAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`${item.name} bearbeiten`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteLeftover(item.id)
                        onToast(`„${item.name}“ als aufgebraucht entfernt.`, 'info')
                      }}
                      aria-label={`${item.name} löschen`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Schnelle Mengen-Anpassung */}
                <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-2.5 dark:border-stone-800">
                  <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    Menge schnell anpassen:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepAmount(item, -1)}
                      aria-label="Menge verringern"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 active:scale-95 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-[66px] text-center text-xs font-bold text-stone-800 tabular-nums dark:text-stone-200">
                      {formatAmount(item.amount, item.unit)}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepAmount(item, 1)}
                      aria-label="Menge erhöhen"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 active:scale-95 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Modal: Rest anlegen / bearbeiten */}
      <PortalModal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="animate-slide-up flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-safe shadow-2xl sm:rounded-3xl dark:bg-[#1a1f1c]">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                {editing ? 'Rest bearbeiten' : 'Neuen Rest eintragen'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Schließen"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3.5 overflow-y-auto px-4 py-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Zutat *
                </label>
                <input
                  type="text"
                  placeholder="z. B. Schmand, Sahne, Feta, Lauch"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Menge *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountText}
                    onChange={(e) => setAmountText(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Einheit
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-2.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Kategorie
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AisleCategoryId)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-2.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                >
                  {Object.values(AISLE_CATEGORIES).map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.emoji} {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Notiz (optional)
                </label>
                <input
                  type="text"
                  placeholder="z. B. angebrochen, haltbar bis Freitag"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="border-t border-stone-200 p-4 dark:border-stone-800">
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[48px] w-full rounded-2xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800"
              >
                {editing ? 'Änderungen speichern' : 'Rest speichern'}
              </button>
            </div>
        </div>
      </PortalModal>
    </div>
  )
}
