import Link from "next/link"
import { redirect } from "next/navigation"
import { createHaloServerClient, createHaloServiceClient } from "@/lib/supabase/halo"
import { loadPersonOverview } from "@/lib/halo/load"
import { ownedAccount } from "@/lib/halo/brand-db"
import { brandsEnabledFor } from "@/lib/halo/brands-config"
import { planOfAccount } from "@/lib/halo/plan-db"
import { canAddSubject, planLimits } from "@/lib/halo/plans"
import { bandFor } from "@/lib/halo/score"
import { trackingPlanFor } from "@/lib/halo/tracking-config"
import { loadTrackingOverview } from "@/lib/halo/tracking-load"
import { BRAND_TEXTS, bandLabel, formatToolDate } from "@/lib/i18n/brands"
import { toolLocale } from "@/lib/i18n/tool-locale"
import ScoreRing from "@/components/halo/ScoreRing"
import SubjectIcon from "@/components/halo/SubjectIcon"
import { AccessPanel, DeletePersonButton } from "@/components/halo/TeamControls"
import { HaloDark, card, formatDate, primaryBtn, secondaryBtn } from "@/components/halo/ui"
import { subjectDisplayName } from "@/lib/halo/subject-names"

export const dynamic = "force-dynamic"
export const metadata = { title: "Messungen · Halo" }

type Row = { score: number | null; band: string | null; trend: number | null; topics: number; measuredAt: string | null }

/**
 * Liste der Messgegenstände eines Kontos. Team-Konten: Personen mit Zugängen.
 * Halo für Marken (HALO_BRANDS): „Messungen“ mit Personen und Marken gemischt, auch im
 * Einzelkonto, mit „+ Person“ und „+ Marke“ nach Tarifgrenze. Marken zeigen den Score nach
 * neuer Methode (Tracking 2.0), Personen wie bisher.
 */
export default async function PersonenPage() {
  const db = await createHaloServerClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect("/login")
  const account = await ownedAccount(db, user.id)
  if (!account) redirect("/weiter")
  const isTeam = account.type === "team"
  const brands = brandsEnabledFor(account.id)

  const { data: persons } = await db
    .from("persons")
    .select("id, first_name, last_name, kind, brand_name, context, industry")
    .eq("account_id", account.id)
    .order("created_at", { ascending: true })
  if (!persons || persons.length === 0) redirect(isTeam ? "/personen/neu" : "/start")
  // Einzelkonto mit nur einem Messgegenstand und ohne Marken-Schalter: direkt dorthin.
  if (!isTeam && !brands && persons.length === 1) redirect(`/p/${persons[0].id}`)

  const locale = await toolLocale()
  const l = BRAND_TEXTS[locale].list
  const plan = await planOfAccount(db, account.id)
  const limits = planLimits(plan)

  // E-Mails der Mitglieder: app_users ist nur für den Nutzer selbst lesbar,
  // daher Service-Client – erst nachdem feststeht, dass er Owner dieses Kontos ist.
  const { data: members } = isTeam
    ? await db.from("account_members").select("user_id, person_id").eq("account_id", account.id).eq("role", "member")
    : { data: [] as { user_id: string; person_id: string | null }[] }
  const memberIds = (members ?? []).map(m => m.user_id)
  const { data: users } = memberIds.length
    ? await createHaloServiceClient().from("app_users").select("id, email").in("id", memberIds)
    : { data: [] as { id: string; email: string | null }[] }
  const emailOf = new Map((users ?? []).map(u => [u.id, u.email ?? "–"]))

  const trackingPlan = trackingPlanFor(plan)
  // Band in der Sprache der Liste („Aufbauend“, „Emerging“ …).
  const band = (label: string) => {
    const s = bandLabel(label, locale)
    return s.charAt(0).toUpperCase() + s.slice(1)
  }
  const rows: Row[] = await Promise.all(
    persons.map(async p => {
      if (p.kind === "brand") {
        const t = await loadTrackingOverview(db, p.id, trackingPlan)
        return { score: t.scores.halo, band: t.scores.halo === null ? null : band(bandFor(t.scores.halo).label), trend: null, topics: t.topics.length, measuredAt: t.scores.measuredAt }
      }
      const o = await loadPersonOverview(db, p.id)
      return { score: o.halo.score, band: o.halo.band ? band(o.halo.band.label) : null, trend: o.trend, topics: o.topics.length, measuredAt: o.halo.measuredAt }
    }),
  )

  const counts = { person: persons.filter(p => p.kind !== "brand").length, brand: persons.filter(p => p.kind === "brand").length }
  const canPerson = (isTeam ? limits.teamAllowed : true) && canAddSubject(plan, "person", counts.person, account.type)
  const canBrand = canAddSubject(plan, "brand", counts.brand, account.type)
  const date = (iso: string | null) => (brands ? formatToolDate(iso, locale) : formatDate(iso))

  return (
    <HaloDark>
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#060b0a]/70 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between">
          <img src="/brand/combinationmark-white.svg" alt="DigitalHalo" className="h-[20px] w-auto" />
          <div className="flex items-center gap-5">
            <Link href="/konto" className="text-sm text-[var(--h-side-text)] hover:text-white transition-colors">{brands ? l.account : "Konto"}</Link>
            <form action="/auth/signout" method="post">
              <button type="submit" className="text-sm text-[var(--h-side-text)] hover:text-white transition-colors">{brands ? l.logout : "Abmelden"}</button>
            </form>
          </div>
        </div>
      </header>

      <main className="h-stage max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-14">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <span className="h-eyebrow text-xs font-semibold uppercase tracking-wider text-[#FA5935]">{brands ? l.eyebrow : "Team"}</span>
            <h1 className="font-[family-name:var(--font-display)] text-3xl md:text-[2.6rem] text-[var(--h-text)] mt-2">{account.name}</h1>
            <p className="text-sm text-[var(--h-muted)] mt-1">
              {brands ? l.count(counts.person, counts.brand) : `${persons.length} ${persons.length === 1 ? "Person" : "Personen"}`}
              {isTeam && (
                <>
                  {" "}·{" "}
                  <Link href="/konto" className="text-[var(--h-link)] hover:underline">{brands ? l.renameTeam : "Teamname ändern"}</Link>
                </>
              )}
            </p>
          </div>
          {brands ? (
            <div className="flex flex-col items-start sm:items-end gap-2">
              <div className="flex flex-wrap gap-2">
                {canPerson && <Link href="/personen/neu" className={secondaryBtn}>{l.addPerson}</Link>}
                {canBrand && <Link href="/personen/neu?kind=brand" className={primaryBtn}>{l.addBrand}</Link>}
              </div>
              {(!canPerson || !canBrand) && plan === "free" && <p className="text-xs text-[var(--h-dim)]">{l.limitHint}</p>}
            </div>
          ) : (
            isTeam && <Link href="/personen/neu" className={primaryBtn}>+ Person hinzufügen</Link>
          )}
        </div>

        <ul className="h-stage mt-10 grid md:grid-cols-2 gap-4">
          {persons.map((p, i) => {
            const o = rows[i]
            const name = subjectDisplayName(p)
            const isBrand = p.kind === "brand"
            const access = (members ?? [])
              .filter(m => m.person_id === p.id)
              .map(m => ({ userId: m.user_id, email: emailOf.get(m.user_id) ?? "–" }))
            const subtitle = isBrand ? p.industry : p.context
            return (
              <li key={p.id} className={`${card} p-5`}>
                <div className="flex items-start gap-4">
                  <div className="shrink-0">
                    {o.score === null ? (
                      <div className="w-[72px] h-[72px] rounded-full border-[6px] border-[var(--h-fill)] flex items-center justify-center text-xs text-[var(--h-dim)]">
                        –
                      </div>
                    ) : (
                      <ScoreRing score={o.score} size={72} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {brands && (
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F7B49B]">
                        <SubjectIcon kind={isBrand ? "brand" : "person"} size={13} />
                        {isBrand ? l.brand : l.person}
                      </span>
                    )}
                    <Link href={`/p/${p.id}`} className="block font-[family-name:var(--font-display)] text-xl text-[var(--h-text)] hover:text-[var(--h-link)] transition-colors">{name}</Link>
                    {subtitle && <p className="text-xs text-[var(--h-muted)] truncate">{subtitle}</p>}
                    <p className="text-xs text-[var(--h-dim)] mt-1">
                      {o.band ?? (brands ? l.noMeasurement : "Noch keine Messung")}
                      {o.trend !== null && o.trend !== 0 && (
                        <span className={o.trend > 0 ? "text-[var(--h-good)]" : "text-[var(--h-link)]"}>
                          {" "}· {o.trend > 0 ? "▲ +" : "▼ "}{o.trend}
                        </span>
                      )}
                      {" "}· {brands ? l.topics(o.topics) : `${o.topics} ${o.topics === 1 ? "Thema" : "Themen"}`}
                      {o.measuredAt && ` · ${date(o.measuredAt)}`}
                    </p>
                    <div className="mt-2 flex items-center gap-4">
                      <Link href={`/p/${p.id}`} className="text-xs font-medium text-[var(--h-link)] hover:underline">{brands ? l.open : "Öffnen →"}</Link>
                      {(isTeam || persons.length > 1) && (
                        brands ? (
                          <DeletePersonButton
                            personId={p.id}
                            name={name}
                            label={isBrand ? l.deleteBrand : l.deletePerson}
                            confirmText={l.deleteConfirm(name)}
                            pendingText={l.deleting}
                          />
                        ) : (
                          <DeletePersonButton personId={p.id} name={name} />
                        )
                      )}
                    </div>
                  </div>
                </div>
                {isTeam && <AccessPanel personId={p.id} members={access} />}
              </li>
            )
          })}
        </ul>
      </main>
    </HaloDark>
  )
}
