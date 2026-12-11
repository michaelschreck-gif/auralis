import { redirect } from "next/navigation"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { planOfAccount } from "@/lib/halo/plan-db"
import { canAddSubject, planLimits } from "@/lib/halo/plans"
import { TOPIC_SUGGESTIONS } from "@/lib/halo/onboarding"
import { ownedAccount, subjectCounts } from "@/lib/halo/brand-db"
import { brandsEnabledFor } from "@/lib/halo/brands-config"
import { toolLocale } from "@/lib/i18n/tool-locale"
import { MARKET_LIST } from "@/lib/auralis/markets"
import StartWizard, { WizardShell } from "@/components/halo/StartWizard"
import BrandWizard from "@/components/halo/BrandWizard"

export const metadata = { title: "Hinzufügen · Halo" }
export const dynamic = "force-dynamic"
// Die Server-Action startet die ersten Messungen per after() – bis zu 300 s.
export const maxDuration = 300

/**
 * Weitere Person im Team – oder, mit HALO_BRANDS, eine Marke (?kind=brand) bzw. die
 * Person zu einer Marke im Einzelkonto. Die Tarifgrenze je Art prüft auch die Server-Action.
 */
export default async function NeuePersonPage({ searchParams }: { searchParams: Promise<{ kind?: string | string[] }> }) {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect("/login")
  const account = await ownedAccount(db, user.id)
  if (!account) redirect("/weiter")
  const plan = await planOfAccount(db, account.id)
  const limits = planLimits(plan)
  const brands = brandsEnabledFor(account.id)
  const counts = await subjectCounts(db, account.id)
  const markets = MARKET_LIST.map(m => ({ id: m.id, label: m.label, flag: m.flag, language: m.language }))
  const { kind } = await searchParams

  if (kind === "brand") {
    if (!brands || !canAddSubject(plan, "brand", counts.brand, account.type)) redirect("/personen")
    return (
      <WizardShell>
        <BrandWizard locale={await toolLocale()} mode="addBrand" markets={markets} maxTopics={limits.topicsPerPerson} />
      </WizardShell>
    )
  }

  const personAllowed = account.type === "team"
    ? limits.teamAllowed
    : brands && canAddSubject(plan, "person", counts.person, account.type)
  if (!personAllowed) redirect("/personen")

  return (
    <StartWizard
      mode="addPerson"
      markets={markets}
      suggestions={TOPIC_SUGGESTIONS}
      maxTopics={limits.topicsPerPerson}
    />
  )
}
