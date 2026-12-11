import { createHaloServerClient } from "@/lib/supabase/halo"
import { loadHaloScore } from "@/lib/halo/load"
import ActionList from "@/components/halo/ActionList"
import Link from "next/link"
import { EmptyState, PageHeader, card } from "@/components/halo/ui"
import { loadBrandOverview } from "@/lib/halo/brand-db"
import { trackingUi } from "@/lib/halo/tracking-load"
import { BRAND_TEXTS } from "@/lib/i18n/brands"
import { toolLocale } from "@/lib/i18n/tool-locale"

export const dynamic = "force-dynamic"
export const metadata = { title: "Nächste Schritte · Halo" }
// Das Erzeugen ruft Claude auf.
export const maxDuration = 60

export default async function MassnahmenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await createHaloServerClient()
  const { data: subject } = await db.from("persons").select("kind").eq("id", id).maybeSingle()
  if (subject?.kind === "brand") return <BrandSteps brandId={id} />
  const [{ data: actions }, halo] = await Promise.all([
    db
      .from("actions")
      .select("id, title, detail, category, impact, status, score_before, score_after, done_at")
      .eq("person_id", id)
      .in("status", ["open", "done"])
      .order("created_at", { ascending: false }),
    loadHaloScore(db, id),
  ])

  return (
    <div className="h-stage max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Nächste Schritte"
        title="Was du als Nächstes tun kannst"
        text="Konkrete Schritte, abgeleitet aus deiner schwächsten aktuellen Messung. Hake ab, was erledigt ist – so siehst du, wie sich der Score seitdem entwickelt."
      />
      <ActionList personId={id} actions={actions ?? []} currentScore={halo.score} canGenerate={halo.score !== null} />
      <Link href={`/p/${id}/leistungen`} className={`${card} group flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <span>
          <span className="block text-sm font-medium text-[var(--h-text)]">Keine Zeit, das selbst umzusetzen?</span>
          <span className="block text-xs text-[var(--h-muted)] mt-0.5">entrenous, unsere Partneragentur, übernimmt die Schritte für dich – einzeln oder als Paket.</span>
        </span>
        <span className="shrink-0 text-sm font-medium text-[var(--h-link)] transition-transform duration-500 group-hover:translate-x-1">entrenous setzt es um →</span>
      </Link>
    </div>
  )
}

/**
 * Halo für Marken: nächste Schritte aus den Kennzahlen der jüngsten Messung nach neuer Methode
 * (lib/halo/brand-view.ts → brandNextSteps), in der Sprache der Marken-Oberfläche.
 */
async function BrandSteps({ brandId }: { brandId: string }) {
  const db = await createHaloServerClient()
  const locale = await toolLocale()
  const t = BRAND_TEXTS[locale]
  const ui = await trackingUi(db, brandId)
  const steps = ui.enabled ? (await loadBrandOverview(db, brandId, ui.plan)).steps : []
  return (
    <div className="h-stage max-w-4xl space-y-6">
      <PageHeader eyebrow={t.shell.steps} title={t.score.steps.title} />
      {steps.length === 0 ? (
        <EmptyState title={t.score.emptyTitle} text={t.score.emptyText} />
      ) : (
        <ol className="space-y-3">
          {steps.map((key, i) => (
            <li key={key} className={`${card} p-5 flex items-start gap-4`}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--h-bad-bg)] text-sm font-semibold text-[#F7B49B]" aria-hidden>{i + 1}</span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-[var(--h-text)]">{t.score.steps.items[key].title}</p>
                <p className="mt-1 text-sm text-[var(--h-muted)] leading-relaxed">{t.score.steps.items[key].text}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <Link href={`/p/${brandId}/leistungen`} className={`${card} group flex items-center justify-between gap-4 p-5`}>
        <span className="text-sm font-medium text-[var(--h-text)]">{t.shell.partner}</span>
        <span className="shrink-0 text-sm font-medium text-[var(--h-link)] transition-transform duration-500 group-hover:translate-x-1">→</span>
      </Link>
    </div>
  )
}
