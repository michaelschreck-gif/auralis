import Link from "next/link"
import { notFound } from "next/navigation"
import { requireAdminPage } from "@/lib/halo/admin"
import { loadPersonOverview } from "@/lib/halo/load"
import { deleteAccount, measurePerson } from "@/app/admin/actions"
import AdminButton from "@/components/halo/admin/AdminButton"
import RenameAccountForm from "@/components/halo/admin/RenameAccountForm"
import PlanSelect from "@/components/halo/admin/PlanSelect"
import { card, formatDate } from "@/components/halo/ui"
import { subjectDisplayName } from "@/lib/halo/subject-names"
import { brandMeasured } from "@/lib/halo/brand-db"

export const dynamic = "force-dynamic"
// „Messen“ startet Jobs per after() – bis zu 300 s.
export const maxDuration = 300

const COST_DAYS = 30
const usd = (n: number) => `${n.toFixed(2).replace(".", ",")} $`
const costSince = () => new Date(Date.now() - COST_DAYS * 86_400_000).toISOString()

export default async function AdminKonto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { service: db } = await requireAdminPage()

  const { data: account } = await db.from("accounts").select("id, name, type, plan, owner_user_id, created_at, stripe_customer_id, stripe_subscription_id, subscription_status, billing_interval, seats, current_period_end, cancel_at_period_end").eq("id", id).maybeSingle()
  if (!account) notFound()

  const [{ data: persons }, { data: members }, { data: jobs }] = await Promise.all([
    db.from("persons").select("id, first_name, last_name, kind, brand_name, context, industry, market").eq("account_id", id).order("created_at", { ascending: true }),
    db.from("account_members").select("user_id, role, person_id").eq("account_id", id),
    db.from("jobs").select("id, person_id, status, error, created_at").order("created_at", { ascending: false }).limit(200),
  ])
  const userIds = (members ?? []).map(m => m.user_id)
  const { data: users } = userIds.length
    ? await db.from("app_users").select("id, email").in("id", userIds)
    : { data: [] as { id: string; email: string | null }[] }
  const emailOf = new Map((users ?? []).map(u => [u.id, u.email ?? "–"]))
  const overviews = await Promise.all((persons ?? []).map(p => loadPersonOverview(db, p.id)))
  // Halo für Marken: Marken messen nur nach neuer Methode, ihr Score steht in tracking_measurements.
  const brandScores = new Map(
    await Promise.all((persons ?? []).filter(p => p.kind === "brand").map(async p => [p.id, await brandMeasured(db, p.id)] as const)),
  )
  const personIds = new Set((persons ?? []).map(p => p.id))
  const recentJobs = (jobs ?? []).filter(j => personIds.has(j.person_id)).slice(0, 10)
  // Halo Tracking 2.0: Modellkosten der letzten 30 Tage (model_calls; ohne Tabelle leer).
  const { data: calls } = personIds.size
    ? await db
        .from("model_calls")
        .select("purpose, cost_usd, ok")
        .in("person_id", [...personIds])
        .gte("created_at", costSince())
    : { data: null }
  const costs = (calls ?? []).reduce(
    (acc, c) => {
      acc.total += Number(c.cost_usd ?? 0)
      acc[c.purpose] = (acc[c.purpose] ?? 0) + Number(c.cost_usd ?? 0)
      if (!c.ok) acc.failed++
      return acc
    },
    { total: 0, failed: 0 } as Record<string, number>,
  )

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/konten" className="text-xs text-[#6B625A] hover:text-[#0E1916]">← Konten</Link>
        <h1 className="font-[family-name:var(--font-display)] text-3xl text-[#0E1916] mt-2">{account.name}</h1>
        <p className="text-sm text-[#6B625A] mt-1">
          {account.type === "team" ? "Team" : "Einzelperson"} · Owner {emailOf.get(account.owner_user_id) ?? "–"} · angelegt {formatDate(account.created_at)}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <RenameAccountForm key={account.name} accountId={account.id} name={account.name} />
          <PlanSelect key={account.plan} accountId={account.id} plan={account.plan} />
        </div>
        {account.stripe_subscription_id && (
          <p className="text-xs text-[#6B625A] mt-2">
            Stripe-Abo: {account.subscription_status ?? "–"}
            {account.billing_interval && ` · ${account.billing_interval === "year" ? "jährlich" : "monatlich"}`}
            {account.seats && ` · ${account.seats} Plätze`}
            {account.current_period_end && ` · ${account.cancel_at_period_end ? "endet" : "verlängert"} ${formatDate(account.current_period_end)}`}
            {" · "}
            <a
              href={`https://dashboard.stripe.com/customers/${account.stripe_customer_id}`}
              target="_blank"
              rel="noreferrer"
              className="text-[#C8431F] hover:underline"
            >
              in Stripe öffnen
            </a>
            {" "}(Tarif ändert der Webhook; eine Änderung hier wird beim nächsten Abo-Ereignis überschrieben)
          </p>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#0E1916]">Personen und Marken</h2>
        {(persons ?? []).map((p, i) => {
          const o = overviews[i]
          const access = (members ?? []).filter(m => m.person_id === p.id).map(m => emailOf.get(m.user_id))
          return (
            <div key={p.id} className={`${card} p-5`}>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div>
                  <span className="font-medium text-[#0E1916]">{subjectDisplayName(p)}</span>
                  <span className={`ml-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider align-middle ${p.kind === "brand" ? "bg-[#FA5935]/10 text-[#C8431F]" : "bg-[#0E1916]/[0.06] text-[#6B625A]"}`}>
                    {p.kind === "brand" ? "Marke" : "Person"}
                  </span>
                  <span className="block text-xs text-[#6B625A]">{[p.kind === "brand" ? p.industry : p.context, p.market.toUpperCase()].filter(Boolean).join(" · ")}</span>
                  <span className="block text-xs text-[#9A9089] mt-1">
                    {p.kind === "brand"
                      ? `Halo Score (neue Methode) ${brandScores.get(p.id)?.score ?? "–"} · ${brandScores.get(p.id)?.done ? "gemessen" : "noch keine Messung"}`
                      : <>Halo Score {o.halo.score ?? "–"}{o.halo.band ? ` (${o.halo.band.label})` : ""} · {o.halo.modelsOk}/{o.halo.modelsTotal} Modelle · Stand {formatDate(o.halo.measuredAt)}</>}
                  </span>
                  {access.length > 0 && <span className="block text-xs text-[#9A9089]">Eigener Zugang: {access.join(", ")}</span>}
                </div>
                {p.kind !== "brand" && <AdminButton action={measurePerson.bind(null, p.id)} label="Jetzt messen" />}
              </div>
              <ul className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                {o.topics.map(t => (
                  <li key={t.id} className="flex justify-between">
                    <span className="text-[#6B625A] truncate">{t.name}</span>
                    <span className="tabular-nums text-[#0E1916]">{t.change?.current ?? "–"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
        {(persons ?? []).length === 0 && <p className="text-sm text-[#6B625A]">Noch keine Person angelegt.</p>}
      </section>

      {calls && calls.length > 0 && (
        <section className={`${card} p-5`}>
          <h2 className="text-sm font-semibold text-[#0E1916]">Modellkosten (Tracking 2.0, letzte {COST_DAYS} Tage)</h2>
          <p className="mt-2 text-sm text-[#0E1916] tabular-nums">
            {usd(costs.total)} gesamt · Messung {usd(costs.measure ?? 0)} · Ton {usd(costs.sentiment ?? 0)} · Prompt-Vorschläge {usd(costs.prompt_suggest ?? 0)}
          </p>
          <p className="text-xs text-[#9A9089] mt-1">{calls.length} Aufrufe{costs.failed ? `, davon ${costs.failed} fehlgeschlagen` : ""}</p>
        </section>
      )}

      <section className={`${card} p-5`}>
        <h2 className="text-sm font-semibold text-[#0E1916]">Letzte Messungen</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {recentJobs.map(j => (
            <li key={j.id} className="flex justify-between gap-3">
              <span className={j.status === "failed" ? "text-[#C8431F]" : "text-[#6B625A]"}>
                {j.status}{j.error ? ` – ${j.error.slice(0, 120)}` : ""}
              </span>
              <span className="text-xs text-[#9A9089] shrink-0">{new Date(j.created_at).toLocaleString("de-DE")}</span>
            </li>
          ))}
          {recentJobs.length === 0 && <li className="text-[#6B625A]">Keine.</li>}
        </ul>
      </section>

      <section className={`${card} p-5 border-[#F2C6B8]`}>
        <h2 className="text-sm font-semibold text-[#C8431F]">Gefahrenzone</h2>
        <p className="text-xs text-[#6B625A] mt-1">Löscht das Konto mit allen Personen, Messungen und Zugängen. Die Logins bleiben bestehen.</p>
        <div className="mt-3">
          <AdminButton
            action={deleteAccount.bind(null, account.id)}
            label="Konto löschen"
            danger
            confirm={`Konto „${account.name}“ mit allen Daten unwiderruflich löschen?`}
          />
        </div>
      </section>
    </div>
  )
}
