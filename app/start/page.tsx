import { redirect } from "next/navigation"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { homePath } from "@/lib/halo/home"
import { planOfOwner } from "@/lib/halo/plan-db"
import { planLimits } from "@/lib/halo/plans"
import { TOPIC_SUGGESTIONS, pendingCheckOf } from "@/lib/halo/onboarding"
import { MARKET_LIST } from "@/lib/auralis/markets"
import StartWizard from "@/components/halo/StartWizard"
import StartChooser from "@/components/halo/StartChooser"
import { brandsEnabledFor } from "@/lib/halo/brands-config"
import { toolLocale } from "@/lib/i18n/tool-locale"


export const metadata = { title: "Loslegen · Halo" }
export const dynamic = "force-dynamic"
// Die Server-Action startet die ersten Messungen per after() – bis zu 300 s.
export const maxDuration = 300

export default async function StartPage({ searchParams }: { searchParams: Promise<{ kind?: string | string[] }> }) {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect("/login")

  // Bereits eingerichtet (Konto mit Person oder Mitglied) → dorthin.
  const home = await homePath(db, user.id)
  if (home !== "/start") redirect(home)

  // Neue Konten starten im kostenlosen Check (plan free).
  const limits = planLimits(await planOfOwner(db, user.id))

  // Schneller Check: Angaben aus dem Registrierungsformular → sofort messen.
  const pending = pendingCheckOf(user.user_metadata)
  const markets = MARKET_LIST.map(m => ({ id: m.id, label: m.label, flag: m.flag, language: m.language }))

  // Halo für Marken (HALO_BRANDS): erst „Wen willst du messen?“, ?kind=brand springt direkt zur Marke.
  const { data: owned } = await db.from("account_members").select("account_id").eq("user_id", user.id).eq("role", "owner").limit(1)
  if (!pending && brandsEnabledFor(owned?.[0]?.account_id ?? null)) {
    const { kind } = await searchParams
    return (
      <StartChooser
        locale={await toolLocale()}
        initialKind={kind === "brand" ? "brand" : kind === "person" ? "person" : null}
        markets={markets}
        suggestions={TOPIC_SUGGESTIONS}
        maxTopics={limits.topicsPerPerson}
        teamAllowed={limits.teamAllowed}
      />
    )
  }

  return (
    <StartWizard
      quick={pending ? { topic: pending.topic, market: pending.market } : null}
      markets={markets}
      suggestions={TOPIC_SUGGESTIONS}
      maxTopics={limits.topicsPerPerson}
      teamAllowed={limits.teamAllowed}
    />
  )
}
