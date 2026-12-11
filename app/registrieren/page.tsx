import RegisterForm from "@/components/halo/RegisterForm"
import { isLocale } from "@/lib/i18n/site"
import { brandsLaunched } from "@/lib/halo/brands-config"

export const metadata = { title: "Registrieren · Halo" }
export const dynamic = "force-dynamic"

/**
 * Selbst-Registrierung für den kostenlosen Check (neue Konten im Tarif „free“).
 * Offen, solange nicht SIGNUP_OPEN=false gesetzt ist (Notbremse, z. B. bei Missbrauch).
 */
function signupOpen(): boolean {
  return process.env.SIGNUP_OPEN !== "false"
}

export default async function RegistrierenPage({ searchParams }: { searchParams: Promise<{ lang?: string | string[]; kind?: string | string[] }> }) {
  const { lang, kind } = await searchParams
  const locale = typeof lang === "string" && isLocale(lang) ? lang : "de"
  // Halo für Marken (/marken): Marken-Pfad nur, wenn HALO_BRANDS für alle Konten gilt.
  const brand = kind === "brand" && brandsLaunched()
  return <RegisterForm open={signupOpen()} locale={locale} kind={brand ? "brand" : "person"} />
}
