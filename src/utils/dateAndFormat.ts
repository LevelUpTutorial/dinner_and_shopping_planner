export function toIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + deltaDays)
  return toIsoDate(dt)
}

export function daysBetweenIso(fromIso: string, toIso: string = toIsoDate()): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number)
  const [y2, m2, d2] = toIso.split('-').map(Number)
  const utc1 = Date.UTC(y1, m1 - 1, d1)
  const utc2 = Date.UTC(y2, m2 - 1, d2)
  return Math.floor((utc2 - utc1) / (1000 * 60 * 60 * 24))
}

export function formatGermanDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}.${parts[1]}.${parts[0]}`
}

export function formatEuro(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`
}

export function formatAmount(amount: number, unit: string): string {
  const rounded =
    Math.abs(amount - Math.round(amount)) < 0.01
      ? Math.round(amount)
      : Math.round(amount * 10) / 10

  const formattedNum = String(rounded).replace('.', ',')
  if (unit === 'Stück' || unit === 'x') {
    return `${formattedNum}x`
  }
  if (unit === 'Bund' && Math.abs(rounded - 0.5) < 0.01) {
    return '½ Bund'
  }
  if (unit === 'Stangen' && rounded === 1) {
    return '1 Stange'
  }
  if (unit === 'Zehen' && rounded === 1) {
    return '1 Zehe'
  }
  if (unit === 'Dose' || unit === 'Packung' || unit === 'Glas' || unit === 'Becher' || unit === 'Rolle' || unit === 'Kopf' || unit === 'Stangen' || unit === 'Zehen') {
    return `${formattedNum} ${unit}`
  }
  return `${formattedNum} ${unit}`
}

export function normalizeKey(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

const GERMAN_WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

export function getGermanWeekdayShort(iso: string): string {
  if (!isValidIsoDate(iso)) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return GERMAN_WEEKDAYS_SHORT[dt.getDay()] ?? ''
}

export function formatDayMonth(iso: string | null | undefined): string {
  if (!iso || !isValidIsoDate(iso)) return '—'
  const [, m, d] = iso.split('-')
  return `${d}.${m}.`
}

/**
 * Formatiert ein ISO-Datum als "Mo 28.12." oder mit Komma als "Mo, 28.12.".
 */
export function formatWeekdayDate(
  iso: string | null | undefined,
  withComma = false,
): string {
  if (!iso || !isValidIsoDate(iso)) return '—'
  const wd = getGermanWeekdayShort(iso)
  const dm = formatDayMonth(iso)
  return withComma ? `${wd}, ${dm}` : `${wd} ${dm}`
}

/**
 * Formatiert einen Zeitraum kompakt als "04.01.–10.01.".
 */
export function formatDateRangeShort(
  fromIso: string | null | undefined,
  toIso: string | null | undefined,
): string {
  const from = formatDayMonth(fromIso)
  const to = formatDayMonth(toIso)
  if (from === '—' && to === '—') return '—'
  if (from === '—') return `bis ${to}`
  if (to === '—') return `ab ${from}`
  return `${from}–${to}`
}

export function isFlyerActive(validUntil: string | null, todayIso: string = toIsoDate()): boolean {
  if (!validUntil) return false
  return daysBetweenIso(todayIso, validUntil) >= 0
}

/**
 * Exakte Datumsbereichs-Prüfung: validFrom <= targetIso <= validTo.
 */
export function isDateWithinRange(
  targetIso: string,
  validFrom: string | null | undefined,
  validTo: string | null | undefined,
): boolean {
  if (!isValidIsoDate(targetIso) || !isValidIsoDate(validTo)) return false
  if (daysBetweenIso(targetIso, validTo) < 0) return false
  if (isValidIsoDate(validFrom) && daysBetweenIso(validFrom, targetIso) < 0) return false
  return true
}

export function sortUniqueIsoDates(dates: string[]): string[] {
  return Array.from(new Set(dates.filter((d) => isValidIsoDate(d)))).sort()
}

export function getDefaultCookingDates(
  days: number,
  startIso: string = toIsoDate(),
): string[] {
  const count = Math.min(14, Math.max(1, Math.round(days) || 4))
  return Array.from({ length: count }, (_, idx) => addDaysIso(startIso, idx))
}

/**
 * Standard-Einkaufstag: Heute, oder automatisch der Tag vor dem ersten gewählten Kochtag,
 * falls dieser in der Zukunft liegt.
 */
export function getDefaultShoppingDate(
  cookingDates: string[],
  todayIso: string = toIsoDate(),
): string {
  const sorted = sortUniqueIsoDates(cookingDates)
  if (sorted.length === 0) return todayIso
  const firstCook = sorted[0]
  if (daysBetweenIso(todayIso, firstCook) > 0) {
    return addDaysIso(firstCook, -1)
  }
  return todayIso
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}
