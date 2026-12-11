"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HaloDark } from "./ui"
import { HaloMark } from "./motion"
import { BRAND_TEXTS } from "@/lib/i18n/brands"
import type { Locale } from "@/lib/i18n/site"
import type { SubjectKind } from "@/lib/supabase/halo.types"

type NavItem = { href: string; label: string; icon: React.ReactNode }

const icon = (d: string) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

const ICON_SCORE = icon("M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5")
const ICON_STEPS = icon("M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9")
const ICON_PROMPTS = icon("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5")
const ICON_SOURCES = icon("M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7")
const ICON_PARTNER = icon("M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z")

/**
 * Navigation einer Person. `simple` (kostenloser Check): nur Ergebnis, nächste Schritte und
 * Umsetzung durch entrenous. Bezahlte Tarife sehen zusätzlich die Detailbereiche.
 * `tracking` (Halo Tracking 2.0, HALO_TRACKING_V2): zusätzlich Prompts und Quellen.
 */
function navFor(base: string, simple: boolean, tracking: boolean): NavItem[] {
  const v2: NavItem[] = tracking
    ? [
        { href: `${base}/prompts`, label: "Prompts", icon: ICON_PROMPTS },
        { href: `${base}/quellen`, label: "Quellen", icon: ICON_SOURCES },
      ]
    : []
  if (simple) {
    return [
      { href: base, label: "Halo Score", icon: ICON_SCORE },
      ...v2,
      { href: `${base}/massnahmen`, label: "Nächste Schritte", icon: ICON_STEPS },
      { href: `${base}/leistungen`, label: "Umsetzung durch entrenous", icon: ICON_PARTNER },
    ]
  }
  return [
    { href: base, label: "Halo Score", icon: ICON_SCORE },
    ...v2,
    { href: `${base}/massnahmen`, label: "Nächste Schritte", icon: ICON_STEPS },
    { href: `${base}/ki`, label: "KI-Sichtbarkeit", icon: icon("M4 6h16M4 12h10M4 18h7M18 15l3 3-3 3") },
    { href: `${base}/google`, label: "Google-Sichtbarkeit", icon: icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3") },
    { href: `${base}/impulse`, label: "Impulse", icon: icon("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z") },
    { href: `${base}/persona`, label: "Wie die KI dich sieht", icon: icon("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0") },
    { href: `${base}/leistungen`, label: "Umsetzung durch entrenous", icon: ICON_PARTNER },
  ]
}

/**
 * Navigation einer Marke (Halo für Marken): nur Tracking 2.0 – Score, Prompts, Quellen,
 * nächste Schritte, in bezahlten Tarifen Google, dazu die Umsetzung durch entrenous.
 */
function brandNav(base: string, simple: boolean, locale: Locale): NavItem[] {
  const t = BRAND_TEXTS[locale].shell
  return [
    { href: base, label: t.score, icon: ICON_SCORE },
    { href: `${base}/prompts`, label: t.prompts, icon: ICON_PROMPTS },
    { href: `${base}/quellen`, label: t.sources, icon: ICON_SOURCES },
    { href: `${base}/massnahmen`, label: t.steps, icon: ICON_STEPS },
    ...(simple ? [] : [{ href: `${base}/google`, label: t.google, icon: icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3") }]),
    { href: `${base}/leistungen`, label: t.partner, icon: ICON_PARTNER },
  ]
}

export default function PersonShell({
  personId,
  personName,
  accountName,
  teamPersons,
  isOwner,
  simple = false,
  tracking = false,
  kind = "person",
  locale = "de",
  children,
}: {
  personId: string
  personName: string
  accountName: string
  /** Nur bei Team-Ownern gefüllt. */
  teamPersons: { id: string; name: string; kind?: SubjectKind }[]
  /** Owner sehen den Link zum Konto (Name, API-Schlüssel). */
  isOwner: boolean
  /** Kostenloser Check: reduzierte Navigation. */
  simple?: boolean
  /** Halo Tracking 2.0: Seiten Prompts und Quellen. */
  tracking?: boolean
  /** Halo für Marken: Marken haben eigene Navigation und Texte in der Sprache `locale`. */
  kind?: SubjectKind
  locale?: Locale
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const base = `/p/${personId}`
  const isBrand = kind === "brand"
  const items = isBrand ? brandNav(base, simple, locale) : navFor(base, simple, tracking)
  // Texte der Rahmenleiste: Deutsch wie bisher, Marken in ihrer Sprache.
  const s = isBrand ? BRAND_TEXTS[locale].shell : BRAND_TEXTS.de.shell
  const eyebrow = isBrand ? s.eyebrow : "Person"
  const switchAria = teamPersons.some(p => p.kind === "brand") ? s.switchAria : "Person wechseln"
  const settingsHref = `${base}/einstellungen`

  const isActive = (href: string) => (href === base ? pathname === base : pathname === href || pathname.startsWith(href + "/"))

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-7 pb-6">
        <Link href="/weiter" aria-label="DigitalHalo – Start">
          <img src="/brand/combinationmark-white.svg" alt="DigitalHalo" className="h-[20px] w-auto" />
        </Link>
      </div>

      <div className="px-3">
        {teamPersons.length > 0 ? (
          <div className="rounded-2xl bg-white/[0.035] border border-white/[0.08] p-3">
            <Link href="/personen" className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F7B49B] hover:text-white transition-colors">
              ← {accountName}
            </Link>
            <select
              aria-label={switchAria}
              value={personId}
              onChange={e => (window.location.href = `/p/${e.target.value}`)}
              className="mt-2 w-full rounded-lg bg-white/[0.04] border border-white/[0.12] text-sm text-white px-2 py-1.5 focus:outline-none focus:border-[#F7B49B]/60"
            >
              {teamPersons.map(p => (
                <option key={p.id} value={p.id}>{p.kind === "brand" ? `◆ ${p.name}` : p.name}</option>
              ))}
            </select>
          </div>
        ) : (
          <div className="flex items-center gap-3 px-2">
            <HaloMark className="h-breathe w-7 shrink-0" />
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F7B49B]">{eyebrow}</span>
              <span className="block text-sm font-medium text-white mt-0.5 truncate">{personName}</span>
            </div>
          </div>
        )}
      </div>

      <nav className="mt-6 flex-1 px-3 space-y-0.5" aria-label="Hauptnavigation">
        {items.map(item => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-300 ${
              isActive(item.href)
                ? "bg-gradient-to-r from-[#FA5935]/[0.18] to-transparent text-white shadow-[inset_0_0_0_1px_rgba(247,180,155,0.18)]"
                : "text-[var(--h-side-text)] hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            {isActive(item.href) && <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-[#FA5935] shadow-[0_0_12px_#FA5935]" aria-hidden />}
            <span className={isActive(item.href) ? "text-[#F7B49B]" : "opacity-70 group-hover:opacity-100 transition-opacity"}>{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="mx-3 mb-5 pt-3 border-t border-white/[0.08] space-y-0.5">
        <Link
          href={settingsHref}
          onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
            isActive(settingsHref) ? "bg-white/[0.06] text-white" : "text-[var(--h-side-text)] hover:text-white"
          }`}
        >
          {icon("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z")}
          {s.settings}
        </Link>
        {isOwner && (
          <Link
            href="/konto"
            onClick={() => setOpen(false)}
            aria-current={pathname === "/konto" ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
              pathname === "/konto" ? "bg-white/[0.06] text-white" : "text-[var(--h-side-text)] hover:text-white"
            }`}
          >
            {icon("M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2")}
            {s.account}
          </Link>
        )}
        <form action="/auth/signout" method="post">
          <button type="submit" className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-[var(--h-side-text)] hover:text-white transition-colors">
            {icon("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9")}
            {s.logout}
          </button>
        </form>
      </div>
    </div>
  )

  return (
    <HaloDark className="md:flex">
      {/* Mobil: Kopfzeile mit Menü */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.08] bg-[#060b0a]/70 px-4 py-3 backdrop-blur-xl">
        <img src="/brand/combinationmark-white.svg" alt="Halo" className="h-[18px] w-auto" />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-white p-1.5 -mr-1.5"
          aria-label={s.menuOpen}
          aria-expanded={open}
        >
          {icon("M3 6h18M3 12h18M3 18h18")}
        </button>
      </header>

      {open && (
        <div className="md:hidden fixed inset-0 z-40">
          <button type="button" className="absolute inset-0 bg-black/60 backdrop-blur-sm" aria-label={s.menuClose} onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-[#081110] border-r border-white/[0.08] overflow-y-auto">{sidebar}</aside>
        </div>
      )}

      <aside className="hidden md:block w-64 shrink-0 sticky top-0 h-screen overflow-y-auto border-r border-white/[0.07] bg-white/[0.015] backdrop-blur-xl">{sidebar}</aside>

      <main key={pathname} className="h-stage flex-1 min-w-0 px-4 py-7 md:px-12 md:py-12">{children}</main>
    </HaloDark>
  )
}
