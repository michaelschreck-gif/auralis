import { notFound, redirect } from "next/navigation"
import { createHaloServerClient } from "@/lib/supabase/halo"
import { loadPersonContext } from "@/lib/halo/load"
import { subjectDisplayName } from "@/lib/halo/subject-names"
import { planOfAccount } from "@/lib/halo/plan-db"
import { trackingUiEnabledFor } from "@/lib/halo/tracking-load"
import PersonShell from "@/components/halo/PersonShell"
import { toolLocale } from "@/lib/i18n/tool-locale"

export const dynamic = "force-dynamic"

export default async function PersonLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect("/login")

  const ctx = await loadPersonContext(db, id, user.id)
  if (!ctx) notFound()
  const plan = await planOfAccount(db, ctx.account.id)

  return (
    <PersonShell
      personId={ctx.person.id}
      personName={subjectDisplayName(ctx.person)}
      accountName={ctx.account.name}
      teamPersons={ctx.teamPersons}
      isOwner={ctx.role === "owner"}
      simple={plan === "free"}
      tracking={ctx.person.kind === "brand" || trackingUiEnabledFor(ctx.account.id)}
      kind={ctx.person.kind}
      locale={ctx.person.kind === "brand" ? await toolLocale() : "de"}
    >
      {children}
    </PersonShell>
  )
}
