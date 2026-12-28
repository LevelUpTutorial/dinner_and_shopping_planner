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

export function isFlyerActive(validUntil: string | null, todayIso: string = toIsoDate()): boolean {
  if (!validUntil) return false
  return daysBetweenIso(todayIso, validUntil) >= 0
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}
