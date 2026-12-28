import {
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Lock,
  Pencil,
  Plus,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { PortalModal } from '../PortalModal'
import { AISLE_CATEGORIES, ALL_RECIPE_TAGS } from '../../constants/markets'
import { getRotationStatus } from '../../services/scoring'
import type {
  AisleCategoryId,
  RatingValue,
  Recipe,
  RecipeIngredient,
  RecipeKind,
} from '../../types'
import { createId, formatAmount, formatGermanDate, normalizeKey } from '../../utils/dateAndFormat'

interface RecipesTabProps {
  recipes: Recipe[]
  onAddRecipe: (recipe: Recipe) => void
  onUpdateRecipe: (recipe: Recipe) => void
  onDeleteRecipe: (recipeId: string) => void
  onRateRecipe: (recipeId: string, rating: RatingValue) => void
  onPromoteToStaple: (recipeId: string) => void
  onMarkCookedToday: (recipeId: string) => void
  onToast: (text: string, tone?: 'success' | 'info' | 'warning') => void
}

const FILTER_CHIPS = [
  'Alle',
  'Stammgerichte',
  'Entdeckungen',
  'Vegetarisch',
  '20 Min',
  'One-Pot',
  'Ofen',
  'Günstig',
] as const

interface EditableIngredientRow {
  name: string
  amount: string
  unit: string
  category: AisleCategoryId
  standardPackageSize: string
  regularPackagePrice: string
  trackLeftover: boolean
  isAnchor: boolean
}

function emptyIngredientRow(): EditableIngredientRow {
  return {
    name: '',
    amount: '200',
    unit: 'g',
    category: 'produce',
    standardPackageSize: '200',
    regularPackagePrice: '1.49',
    trackLeftover: false,
    isAnchor: true,
  }
}

export function RecipesTab({
  recipes,
  onAddRecipe,
  onUpdateRecipe,
  onDeleteRecipe,
  onRateRecipe,
  onPromoteToStaple,
  onMarkCookedToday,
  onToast,
}: RecipesTabProps) {
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<string>('Alle')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Modal State für CRUD
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null)
  const [formName, setFormName] = useState('')
  const [formDesc, setFormDesc] = useState('')
  const [formKind, setFormKind] = useState<RecipeKind>('staple')
  const [formVegetarian, setFormVegetarian] = useState(true)
  const [formPrepTime, setFormPrepTime] = useState('25')
  const [formServings, setFormServings] = useState('3')
  const [formTags, setFormTags] = useState<string[]>(['Vegetarisch'])
  const [formIngredients, setFormIngredients] = useState<EditableIngredientRow[]>([
    emptyIngredientRow(),
  ])

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return recipes.filter((r) => {
      if (activeFilter === 'Stammgerichte' && r.kind !== 'staple') return false
      if (activeFilter === 'Entdeckungen' && r.kind === 'staple') return false
      if (activeFilter === 'Vegetarisch' && !r.isVegetarian) return false
      if (
        activeFilter !== 'Alle' &&
        activeFilter !== 'Stammgerichte' &&
        activeFilter !== 'Entdeckungen' &&
        activeFilter !== 'Vegetarisch'
      ) {
        if (activeFilter === '20 Min') {
          if (r.prepTimeMin > 20 && !r.tags.includes('20 Min')) return false
        } else if (!r.tags.includes(activeFilter)) {
          return false
        }
      }

      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      )
    })
  }, [recipes, search, activeFilter])

  const openCreateModal = () => {
    setEditingRecipe(null)
    setFormName('')
    setFormDesc('')
    setFormKind('staple')
    setFormVegetarian(true)
    setFormPrepTime('25')
    setFormServings('3')
    setFormTags(['Vegetarisch'])
    setFormIngredients([emptyIngredientRow()])
    setModalOpen(true)
  }

  const openEditModal = (recipe: Recipe) => {
    setEditingRecipe(recipe)
    setFormName(recipe.name)
    setFormDesc(recipe.description)
    setFormKind(recipe.kind)
    setFormVegetarian(recipe.isVegetarian)
    setFormPrepTime(String(recipe.prepTimeMin))
    setFormServings(String(recipe.baseServings))
    setFormTags(recipe.tags)
    setFormIngredients(
      recipe.ingredients.map((i) => ({
        name: i.name,
        amount: String(i.amount),
        unit: i.unit,
        category: i.category,
        standardPackageSize: String(i.standardPackageSize),
        regularPackagePrice: String(i.regularPackagePrice),
        trackLeftover: Boolean(i.trackLeftover),
        isAnchor: Boolean(i.isAnchor || recipe.anchorIngredients.includes(i.normalizedKey)),
      })),
    )
    setModalOpen(true)
  }

  const toggleFormTag = (tag: string) => {
    setFormTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    )
  }

  const handleSaveRecipe = () => {
    const cleanName = formName.trim()
    if (!cleanName) {
      onToast('Bitte einen Gerichtnamen eingeben.', 'warning')
      return
    }

    const parsedIngredients: RecipeIngredient[] = formIngredients
      .filter((row) => row.name.trim().length > 0)
      .map((row) => {
        const amount = Math.max(0.25, Number.parseFloat(row.amount.replace(',', '.')) || 1)
        const pkgSize = Math.max(
          0.25,
          Number.parseFloat(row.standardPackageSize.replace(',', '.')) || amount,
        )
        const price = Math.max(
          0.2,
          Number.parseFloat(row.regularPackagePrice.replace(',', '.')) || 1.49,
        )
        const key = normalizeKey(row.name)
        return {
          name: row.name.trim(),
          normalizedKey: key,
          amount,
          unit: row.unit.trim() || 'g',
          category: row.category,
          standardPackageSize: pkgSize,
          standardPackageUnit: row.unit.trim() || 'g',
          regularPackagePrice: Math.round(price * 100) / 100,
          trackLeftover: row.trackLeftover,
          isAnchor: row.isAnchor,
        }
      })

    if (parsedIngredients.length === 0) {
      onToast('Bitte mindestens eine Zutat hinzufügen.', 'warning')
      return
    }

    const tags = Array.from(
      new Set([
        ...formTags.filter((t) => t !== 'Vegetarisch' && t !== 'Mit Fleisch'),
        formVegetarian ? 'Vegetarisch' : 'Mit Fleisch',
      ]),
    )
    const anchors = parsedIngredients
      .filter((i) => i.isAnchor)
      .map((i) => i.normalizedKey)

    const recipePayload: Recipe = {
      id: editingRecipe ? editingRecipe.id : createId('rec'),
      name: cleanName,
      description: formDesc.trim() || 'Eigenes Familiengericht.',
      kind: formKind,
      variantOfId: editingRecipe?.variantOfId,
      variantNote: editingRecipe?.variantNote,
      isVegetarian: formVegetarian,
      prepTimeMin: Math.max(5, Number.parseInt(formPrepTime, 10) || 25),
      baseServings: Math.max(1, Number.parseFloat(formServings.replace(',', '.')) || 3),
      tags,
      anchorIngredients: anchors.length > 0 ? anchors : [parsedIngredients[0].normalizedKey],
      ingredients: parsedIngredients,
      lastCookedDate: editingRecipe?.lastCookedDate ?? null,
      rating: editingRecipe?.rating ?? null,
    }

    if (editingRecipe) {
      onUpdateRecipe(recipePayload)
      onToast(`„${cleanName}“ aktualisiert.`, 'success')
    } else {
      onAddRecipe(recipePayload)
      onToast(`„${cleanName}“ gespeichert.`, 'success')
    }
    setModalOpen(false)
  }

  return (
    <div className="animate-fade-in space-y-3.5">
      {/* Suche & Neu-Button */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            id="input-search-recipes"
            type="search"
            placeholder="Gericht, Zutat oder Tag suchen..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[46px] w-full rounded-2xl border border-stone-200/90 bg-white pr-3 pl-10 text-sm text-stone-900 shadow-2xs placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none dark:border-stone-800 dark:bg-[#1a1f1c] dark:text-stone-100"
          />
        </div>
        <button
          id="btn-add-recipe"
          type="button"
          onClick={openCreateModal}
          className="flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl bg-emerald-700 px-3.5 text-sm font-bold text-white shadow-xs transition-all hover:bg-emerald-800 active:scale-95 dark:bg-emerald-600"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>Neu</span>
        </button>
      </div>

      {/* Filter-Chips */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {FILTER_CHIPS.map((chip) => {
          const active = activeFilter === chip
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setActiveFilter(chip)}
              className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-all active:scale-95 ${
                active
                  ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-600'
                  : 'border-stone-200 bg-white text-stone-600 dark:border-stone-800 dark:bg-[#1a1f1c] dark:text-stone-300'
              }`}
            >
              {chip}
            </button>
          )
        })}
      </div>

      <p className="px-0.5 text-xs font-medium text-stone-500 dark:text-stone-400">
        {filteredRecipes.length} {filteredRecipes.length === 1 ? 'Rezept' : 'Rezepte'} angezeigt
      </p>

      {/* Rezept-Liste */}
      <div className="space-y-2.5">
        {filteredRecipes.map((recipe) => {
          const rotation = getRotationStatus(recipe.lastCookedDate)
          const isExpanded = expandedId === recipe.id

          return (
            <article
              key={recipe.id}
              className="rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#1a1f1c]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rotation.status === 'locked' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                        <Lock className="h-3 w-3" />
                        {rotation.label}
                      </span>
                    )}
                    {rotation.status === 'penalty' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-950/80 dark:text-amber-300">
                        <Flame className="h-3 w-3" />
                        {rotation.label}
                      </span>
                    )}
                    {rotation.status === 'ready' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Bereit
                      </span>
                    )}

                    {recipe.kind === 'variation' && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                        Variante
                      </span>
                    )}
                    {recipe.kind === 'discovery' && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Entdeckung
                      </span>
                    )}
                  </div>

                  <h3 className="mt-1.5 text-[15px] font-bold leading-snug text-stone-900 dark:text-stone-100">
                    {recipe.name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {recipe.prepTimeMin} Min
                    </span>
                    <span>· {recipe.baseServings} Pers.</span>
                    {recipe.lastCookedDate && (
                      <span>· Zuletzt {formatGermanDate(recipe.lastCookedDate)}</span>
                    )}
                  </p>
                </div>

                {/* Daumen-Bewertung */}
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onRateRecipe(recipe.id, 'up')}
                    aria-label="Daumen hoch"
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                      recipe.rating === 'up'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-stone-200 text-stone-400 hover:text-emerald-700 dark:border-stone-700'
                    }`}
                  >
                    <ThumbsUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRateRecipe(recipe.id, 'down')}
                    aria-label="Daumen runter"
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                      recipe.rating === 'down'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-stone-200 text-stone-400 hover:text-rose-600 dark:border-stone-700'
                    }`}
                  >
                    <ThumbsDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {recipe.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {/* Details ausklappen */}
              <div className="mt-2.5 flex items-center justify-between border-t border-stone-100 pt-2 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : recipe.id)}
                  className="inline-flex min-h-[38px] items-center gap-1 text-xs font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-300"
                >
                  <span>Zutaten ({recipe.ingredients.length})</span>
                  {isExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                <div className="flex items-center gap-1">
                  {recipe.kind !== 'staple' && (
                    <button
                      type="button"
                      onClick={() => onPromoteToStaple(recipe.id)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Stammgericht
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(recipe)}
                    aria-label={`${recipe.name} bearbeiten`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteRecipe(recipe.id)
                      onToast(`„${recipe.name}“ gelöscht.`, 'info')
                    }}
                    aria-label={`${recipe.name} löschen`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="mt-2 space-y-2 rounded-xl bg-stone-50/90 p-3 text-xs dark:bg-stone-900/60">
                  <p className="text-stone-600 dark:text-stone-300">{recipe.description}</p>
                  <ul className="space-y-1">
                    {recipe.ingredients.map((ing, idx) => (
                      <li
                        key={`${ing.normalizedKey}-${idx}`}
                        className="flex items-center justify-between gap-2 text-stone-700 dark:text-stone-200"
                      >
                        <span>
                          <strong>{formatAmount(ing.amount, ing.unit)}</strong> {ing.name}
                          {ing.isAnchor && (
                            <span className="ml-1.5 rounded bg-emerald-100 px-1 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              Anker
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-stone-400">
                          Packung: {formatAmount(ing.standardPackageSize, ing.standardPackageUnit)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      onMarkCookedToday(recipe.id)
                      onToast(`„${recipe.name}“ als heute gekocht markiert (7-Tage-Sperre aktiv).`, 'info')
                    }}
                    className="min-h-[38px] w-full rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-[#1a1f1c] dark:text-stone-200"
                  >
                    Als heute gekocht markieren (7-Tage-Sperre testen)
                  </button>
                </div>
              )}
            </article>
          )
        })}
      </div>

      {/* CRUD Modal */}
      <PortalModal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="animate-slide-up flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl bg-white pb-safe shadow-2xl sm:rounded-3xl dark:bg-[#1a1f1c]">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                {editingRecipe ? 'Rezept bearbeiten' : 'Neues Rezept anlegen'}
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

            <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Gerichtname *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="z. B. Cremige Lauch-Gnocchi"
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                  Kurzbeschreibung
                </label>
                <input
                  type="text"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Schnelle Familienpfanne mit frischem Gemüse"
                  className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Typ
                  </label>
                  <select
                    value={formKind}
                    onChange={(e) => setFormKind(e.target.value as RecipeKind)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  >
                    <option value="staple">Stammgericht</option>
                    <option value="variation">Variante</option>
                    <option value="discovery">Entdeckung</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Zeit (Min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={formPrepTime}
                    onChange={(e) => setFormPrepTime(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300">
                    Portionen
                  </label>
                  <input
                    type="text"
                    value={formServings}
                    onChange={(e) => setFormServings(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-800 dark:border-stone-700 dark:text-stone-200">
                <span>Vegetarisches Gericht</span>
                <input
                  type="checkbox"
                  checked={formVegetarian}
                  onChange={(e) => setFormVegetarian(e.target.checked)}
                  className="h-5 w-5 accent-emerald-700"
                />
              </label>

              <div>
                <p className="mb-1.5 text-xs font-bold text-stone-700 dark:text-stone-300">Tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_RECIPE_TAGS.filter((t) => t !== 'Vegetarisch' && t !== 'Mit Fleisch').map(
                    (tag) => {
                      const active = formTags.includes(tag)
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleFormTag(tag)}
                          className={`min-h-[34px] rounded-full border px-2.5 text-xs font-semibold ${
                            active
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-stone-200 bg-stone-50 text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                          }`}
                        >
                          {tag}
                        </button>
                      )
                    },
                  )}
                </div>
              </div>

              {/* Zutatenliste */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    Zutaten & Packungsgrößen
                  </p>
                  <button
                    type="button"
                    onClick={() => setFormIngredients((prev) => [...prev, emptyIngredientRow()])}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Zutat
                  </button>
                </div>

                {formIngredients.map((row, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 dark:border-stone-800 dark:bg-stone-900/50"
                  >
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Zutat (z. B. Schmand)"
                        value={row.name}
                        onChange={(e) =>
                          setFormIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-[40px] flex-1 rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                      />
                      {formIngredients.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormIngredients((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Zutat entfernen"
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        placeholder="Menge"
                        value={row.amount}
                        onChange={(e) =>
                          setFormIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, amount: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                      />
                      <input
                        type="text"
                        placeholder="Einheit (g/Stück)"
                        value={row.unit}
                        onChange={(e) =>
                          setFormIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, unit: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                      />
                      <input
                        type="text"
                        placeholder="Packung"
                        value={row.standardPackageSize}
                        onChange={(e) =>
                          setFormIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, standardPackageSize: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={row.category}
                        onChange={(e) =>
                          setFormIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, category: e.target.value as AisleCategoryId }
                                : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                      >
                        {Object.values(AISLE_CATEGORIES).map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.emoji} {cat.shortLabel}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        placeholder="Normalpreis €"
                        value={row.regularPackagePrice}
                        onChange={(e) =>
                          setFormIngredients((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, regularPackagePrice: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-stone-300 bg-white px-2 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                      />
                    </div>

                    <div className="flex items-center gap-4 text-[11px] text-stone-600 dark:text-stone-300">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={row.isAnchor}
                          onChange={(e) =>
                            setFormIngredients((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, isAnchor: e.target.checked } : item,
                              ),
                            )
                          }
                          className="accent-emerald-700"
                        />
                        Anker-Zutat
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={row.trackLeftover}
                          onChange={(e) =>
                            setFormIngredients((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, trackLeftover: e.target.checked } : item,
                              ),
                            )
                          }
                          className="accent-emerald-700"
                        />
                        Packungsrest verfolgen
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-stone-200 p-4 dark:border-stone-800">
              <button
                type="button"
                onClick={handleSaveRecipe}
                className="min-h-[48px] w-full rounded-2xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800 active:scale-[0.99]"
              >
                {editingRecipe ? 'Änderungen speichern' : 'Rezept speichern'}
              </button>
            </div>
        </div>
      </PortalModal>
    </div>
  )
}
