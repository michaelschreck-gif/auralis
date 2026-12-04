/**
 * Halo Tracking 2.0: wann gemessen wird (Schattenbetrieb und „Nächste Messung am …“).
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Schattenbetrieb per Umgebungsvariable:
 *   HALO_TRACKING_V2_SHADOW=1                    an
 *   HALO_TRACKING_V2_SHADOW_ACCOUNTS=id1,id2     nur diese Konten (leer = alle)
 *   HALO_TRACKING_V2_SHADOW_MAX_PER_DAY=20       höchstens so viele Themen je Cron-Lauf
 */
export type ShadowConfig = { enabled: boolean; accountIds: string[] | null; maxPerDay: number }

export function shadowConfig(env: Record<string, string | undefined>): ShadowConfig {
  const ids = (env.HALO_TRACKING_V2_SHADOW_ACCOUNTS ?? "").split(",").map(s => s.trim()).filter(Boolean)
  const max = Number.parseInt(env.HALO_TRACKING_V2_SHADOW_MAX_PER_DAY ?? "", 10)
  return {
    enabled: env.HALO_TRACKING_V2_SHADOW === "1",
    accountIds: ids.length ? ids : null,
    maxPerDay: Number.isFinite(max) && max > 0 ? max : 20,
  }
}

export function shadowAllowsAccount(config: ShadowConfig, accountId: string): boolean {
  return config.enabled && (config.accountIds === null || config.accountIds.includes(accountId))
}

/** Nächste reguläre Messung: `intervalDays` nach der letzten, sofort wenn es noch keine gibt. */
export function nextRegularAt(lastRegularAt: string | null, intervalDays: number): Date | null {
  if (!lastRegularAt) return null
  return new Date(Date.parse(lastRegularAt) + intervalDays * DAY_MS)
}

export function isRegularDue(lastRegularAt: string | null, intervalDays: number, now = new Date()): boolean {
  const next = nextRegularAt(lastRegularAt, intervalDays)
  return next === null || next <= now
}

/** Halo Plus: eine manuelle Nachmessung je Kalendermonat (Europe/Berlin). */
export function manualAvailable(perMonth: number, manualThisMonth: number): boolean {
  return perMonth > 0 && manualThisMonth < perMonth
}

/** Monatsanfang in Europe/Berlin als ISO-Zeitpunkt, zum Zählen der Nachmessungen im Monat. */
export function berlinMonthStart(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).formatToParts(now)
  const y = parts.find(p => p.type === "year")!.value
  const m = parts.find(p => p.type === "month")!.value
  // Mitternacht Berlin: UTC-Versatz des Monatsersten bestimmen (Sommer-/Winterzeit).
  const guess = new Date(`${y}-${m}-01T00:00:00Z`)
  const offsetH = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hour: "numeric", hourCycle: "h23" }).format(guess))
  return new Date(guess.getTime() - offsetH * 60 * 60 * 1000).toISOString()
}
