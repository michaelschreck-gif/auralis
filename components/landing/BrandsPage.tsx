import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { brandsLaunched } from "@/lib/halo/brands-config"
import { alternatesFor, OG_LOCALE, toolHref as toolLink, type Locale } from "@/lib/i18n/site"
import { BrandsLanding } from "./BrandsLanding"
import { BRANDS_DICTS } from "./dict/brands"

export function brandsMetadata(locale: Locale): Metadata {
  const m = BRANDS_DICTS[locale].meta
  return {
    title: m.title,
    description: m.description,
    alternates: alternatesFor("brands", locale),
    openGraph: { title: m.title, description: m.description, locale: OG_LOCALE[locale], type: "website" },
  }
}

/**
 * Halo für Marken (M3): /marken in einer Sprache (Server). Nur sichtbar, wenn HALO_BRANDS für
 * alle Konten gilt, sonst 404. Neue Besucher landen in der Registrierung für Marken,
 * angemeldete direkt im Marken-Assistenten (/start?kind=brand).
 */
export async function BrandsPage({ locale }: { locale: Locale }) {
  if (!brandsLaunched()) notFound()
  let isLoggedIn = false
  try {
    const supabase = await createHaloServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    isLoggedIn = !!user
  } catch {
    // build time
  }
  const base = process.env.NEXT_PUBLIC_APP_URL ?? ""
  const toolHref = isLoggedIn ? `${base}/weiter` : toolLink("/login", locale, base)
  const signupHref = isLoggedIn ? `${base}/start?kind=brand` : toolLink("/registrieren", locale, "", { kind: "brand" })
  return <BrandsLanding locale={locale} toolHref={toolHref} signupHref={signupHref} isLoggedIn={isLoggedIn} />
}
