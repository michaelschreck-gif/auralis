/**
 * Halo für Marken, Etappe M2: Oberfläche für Marken per Umgebungsvariable.
 *   HALO_BRANDS=1                  an
 *   HALO_BRANDS_ACCOUNTS=id1,id2   nur diese Konten (leer = alle)
 * Aus: kein Personen-/Marken-Schritt im Assistenten, keine „+ Marke“-Knöpfe, keine
 * Marken-Einstellungen. Vorhandene Marken bleiben sichtbar und werden weiter gemessen.
 *
 * Reine Funktionen ohne Laufzeit-Importe (Tests laufen ohne Bundler).
 */

export type BrandsConfig = { enabled: boolean; accountIds: string[] | null }

export function brandsConfig(env: Record<string, string | undefined>): BrandsConfig {
  const ids = (env.HALO_BRANDS_ACCOUNTS ?? "").split(",").map(s => s.trim()).filter(Boolean)
  return { enabled: env.HALO_BRANDS === "1", accountIds: ids.length ? ids : null }
}

/**
 * Darf das Konto Marken anlegen und bearbeiten? `accountId` null = noch kein Konto
 * (neuer Nutzer im Assistenten): nur, wenn der Schalter für alle Konten gilt.
 */
export function brandsAllowAccount(config: BrandsConfig, accountId: string | null): boolean {
  if (!config.enabled) return false
  if (config.accountIds === null) return true
  return accountId !== null && config.accountIds.includes(accountId)
}

/** Kurzform für Server-Code: liest process.env. */
export function brandsEnabledFor(accountId: string | null): boolean {
  return brandsAllowAccount(brandsConfig(process.env), accountId)
}
