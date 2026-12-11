import { createHaloServerClient } from "@/lib/supabase/halo"
import { planOfPerson } from "@/lib/halo/plan-db"
import { planLimits } from "@/lib/halo/plans"
import { MARKET_LIST } from "@/lib/auralis/markets"
import { slugify } from "@/lib/public-profile"
import { trackingUi } from "@/lib/halo/tracking-load"
import PersonSettings from "@/components/halo/PersonSettings"
import PublicProfileSettings from "@/components/halo/PublicProfileSettings"
import { PageHeader } from "@/components/halo/ui"
import BrandSettings, { PersonBrandSelect } from "@/components/halo/BrandSettings"
import { brandsEnabledFor } from "@/lib/halo/brands-config"
import { openSuggestions } from "@/lib/halo/brand-view"
import { BRAND_TEXTS } from "@/lib/i18n/brands"
import { toolLocale } from "@/lib/i18n/tool-locale"
import { subjectDisplayName } from "@/lib/halo/subject-names"

export const dynamic = "force-dynamic"
export const metadata = { title: "Einstellungen · Halo" }

export default async function EinstellungenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = await createHaloServerClient()
  const { data: subject } = await db.from("persons").select("kind, account_id, brand_id").eq("id", id).maybeSingle()
  if (!subject) return null
  if (subject.kind === "brand") return <BrandSettingsPage brandId={id} />
  const [{ data: person }, { data: topics }, plan] = await Promise.all([
    db
      .from("persons")
      .select("id, first_name, last_name, kind, brand_name, context, company, market, website_url, public_slug, public_profile_enabled")
      .eq("id", id)
      .single(),
    db.from("topics").select("id, name, frequency, is_active, last_run_at").eq("person_id", id).order("created_at", { ascending: true }),
    planOfPerson(db, id),
  ])
  if (!person) return null
  // Eigene Quellen (Halo Tracking 2.0): Spalten gibt es erst mit der Migration, daher nur mit Flag laden.
  const ui = await trackingUi(db, id)
  const { data: sources } = ui.enabled
    ? await db.from("persons").select("linkedin_url, own_source_urls").eq("id", id).single()
    : { data: null }

  // Öffentliche Profile liegen auf der Webseite (digital-halo.de), nicht im Tool.
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? ""

  return (
    <div className="h-stage max-w-3xl space-y-6">
      <PageHeader eyebrow="Einstellungen" title="Person und Themen" text="Änderungen an Name und Region wirken ab der nächsten Messung." />
      {brandsEnabledFor(subject.account_id) && <PersonBrandSection personId={id} accountId={subject.account_id} brandId={subject.brand_id} />}
      <PersonSettings
        person={person}
        topics={topics ?? []}
        markets={MARKET_LIST.map(m => ({ id: m.id, label: m.label }))}
        maxTopics={planLimits(plan).topicsPerPerson}
        sources={sources}
      />
      <PublicProfileSettings
        personId={person.id}
        enabled={person.public_profile_enabled}
        slug={person.public_slug}
        suggestedSlug={slugify(`${person.first_name} ${person.last_name}`)}
        siteOrigin={siteOrigin}
      />
    </div>
  )
}

/** Halo für Marken: Einstellungen einer Marke in der Sprache der Marken-Oberfläche. */
async function BrandSettingsPage({ brandId }: { brandId: string }) {
  const db = await createHaloServerClient()
  const locale = await toolLocale()
  const t = BRAND_TEXTS[locale].settings
  const [{ data: brand }, { data: topics }, { data: competitors }, { data: recent }, plan] = await Promise.all([
    db
      .from("persons")
      .select("id, account_id, brand_name, aliases, industry, market, website_url, linkedin_url, own_source_urls")
      .eq("id", brandId)
      .single(),
    db.from("topics").select("id, name, is_active").eq("person_id", brandId).order("created_at", { ascending: true }),
    db.from("competitors").select("id, name").eq("person_id", brandId).order("created_at", { ascending: true }),
    db.from("tracking_measurements").select("extras").eq("person_id", brandId).order("created_at", { ascending: false }).limit(5),
    planOfPerson(db, brandId),
  ])
  if (!brand) return null
  const confirmed = competitors ?? []
  const editable = brandsEnabledFor(brand.account_id)

  return (
    <div className="h-stage max-w-3xl space-y-6">
      <PageHeader eyebrow={t.eyebrow} title={t.title} text={t.text} />
      {editable ? (
        <BrandSettings
          locale={locale}
          brand={brand}
          markets={MARKET_LIST.map(m => ({ id: m.id }))}
          topics={topics ?? []}
          maxTopics={planLimits(plan).topicsPerPerson}
          competitors={confirmed}
          suggestions={openSuggestions((recent ?? []).map(r => r.extras), confirmed.map(c => c.name))}
        />
      ) : (
        <p className="text-sm text-[var(--h-muted)]">{BRAND_TEXTS[locale].errors.not_allowed}</p>
      )}
    </div>
  )
}

/** Halo für Marken: „Gehört zu Marke“ – nur, wenn das Konto Marken hat. Personen-Seiten bleiben Deutsch. */
async function PersonBrandSection({ personId, accountId, brandId }: { personId: string; accountId: string; brandId: string | null }) {
  const db = await createHaloServerClient()
  const { data: brands } = await db
    .from("persons")
    .select("id, kind, first_name, last_name, brand_name")
    .eq("account_id", accountId)
    .eq("kind", "brand")
    .order("created_at", { ascending: true })
  if (!brands || brands.length === 0) return null
  return (
    <PersonBrandSelect
      locale="de"
      personId={personId}
      brandId={brandId}
      brands={brands.map(b => ({ id: b.id, name: subjectDisplayName(b) }))}
    />
  )
}
