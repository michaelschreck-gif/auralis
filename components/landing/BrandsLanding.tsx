"use client"

import Link from "next/link"
import "./landing.css"
import { Footer } from "./Closing"
import { Nav } from "./Hero"
import { SiteDictProvider } from "./i18n"
import { LanguageSuggest } from "./LanguageSwitcher"
import { Arrow, Chapter, HaloMark, Reveal, SplitHeading, onSpotMove } from "./primitives"
import { BRANDS_DICTS } from "./dict/brands"
import { siteHref, type Locale } from "@/lib/i18n/site"

/**
 * Halo für Marken (M3): Seite /marken (/en/brands, /fr/marques) im Stil der Startseite.
 * Der CTA führt neue Besucher in die Registrierung für Marken, angemeldete nach /start?kind=brand.
 */
export function BrandsLanding({
  locale,
  toolHref,
  signupHref,
  isLoggedIn,
}: {
  locale: Locale
  toolHref: string
  signupHref: string
  isLoggedIn: boolean
}) {
  const t = BRANDS_DICTS[locale]
  const home = siteHref("home", locale)
  const demo = `${siteHref("demo", locale)}?view=brand`
  const navItems = [
    { href: siteHref("demo", locale), label: t.nav.demo, highlight: true },
    { href: home, label: t.nav.people },
    { href: `${home}#preise`, label: t.nav.pricing },
  ]

  return (
    <SiteDictProvider locale={locale} brands>
      <div className="lx min-h-screen" lang={locale}>
        <div className="lx-grain" aria-hidden="true" />
        <Nav toolHref={toolHref} signupHref={signupHref} isLoggedIn={isLoggedIn} items={navItems} homeHref={home} />
        <main>
          {/* Hero */}
          <section id="top" className="relative flex min-h-[92svh] items-center overflow-hidden pb-20 pt-32">
            <div className="pointer-events-none absolute right-[-12vw] top-1/2 w-[70vw] max-w-[760px] -translate-y-1/2 opacity-60 sm:right-[-6vw] sm:w-[48vw]" aria-hidden="true">
              <HaloMark className="lx-breathe w-full" />
            </div>
            <div className="relative mx-auto w-full max-w-[1320px] px-5 sm:px-8">
              <Reveal>
                <span className="lx-eyebrow">{t.hero.eyebrow}</span>
              </Reveal>
              <SplitHeading as="h1" className="mt-7 max-w-[900px] text-[clamp(2.8rem,7.4vw,7rem)]" parts={t.hero.heading} start />
              <Reveal delay={350}>
                <p className="lx-lead mt-8 max-w-[600px]">{t.hero.lead}</p>
              </Reveal>
              <Reveal delay={500} className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href={signupHref} className="lx-btn lx-btn--primary">
                  {t.hero.cta} <Arrow />
                </Link>
                <Link href={demo} className="lx-btn lx-btn--ghost">
                  {t.hero.ctaSecondary} <Arrow />
                </Link>
              </Reveal>
              <Reveal delay={600}>
                <p className="mt-5 text-xs text-[var(--lx-dim)]">{t.hero.note}</p>
              </Reveal>
            </div>
          </section>

          {/* Verschiebung */}
          <section className="relative py-20 sm:py-28">
            <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
              <Chapter n="01" title={t.shift.chapter} />
              <SplitHeading className="mt-7 max-w-[900px] text-[clamp(2.3rem,5vw,4.6rem)]" parts={t.shift.heading} />
              <div className="mt-14 grid gap-4 md:grid-cols-3">
                {t.shift.points.map((p, i) => (
                  <Reveal key={p.t} delay={i * 90} className="h-full">
                    <div onMouseMove={onSpotMove} className="lx-glass lx-spot h-full rounded-[27px] p-7">
                      <h3 className="text-lg font-medium text-[var(--lx-text)]">{p.t}</h3>
                      <p className="mt-2 text-[14px] leading-relaxed text-[var(--lx-muted)]">{p.d}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* Messung */}
          <section className="relative py-20 sm:py-28">
            <div className="lx-aura left-[10%] top-[20%] h-[28vw] w-[40vw] bg-[#fa5935]/10" />
            <div className="relative mx-auto max-w-[1320px] px-5 sm:px-8">
              <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-end">
                <div>
                  <Chapter n="02" title={t.measure.chapter} />
                  <SplitHeading className="mt-7 text-[clamp(2.3rem,5vw,4.6rem)]" parts={t.measure.heading} />
                </div>
                <Reveal delay={150}>
                  <p className="lx-lead max-w-[520px] lg:ml-auto">{t.measure.lead}</p>
                </Reveal>
              </div>
              <div className="mt-14 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {t.measure.items.map((m, i) => (
                  <Reveal key={m.t} delay={i * 90} className="h-full">
                    <div onMouseMove={onSpotMove} className="lx-glass lx-spot h-full rounded-[27px] p-7">
                      <span className="lx-display text-[2.2rem] !leading-none text-[var(--lx-coral)]">{String(i + 1).padStart(2, "0")}</span>
                      <h3 className="mt-4 text-lg font-medium text-[var(--lx-text)]">{m.t}</h3>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--lx-muted)]">{m.d}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* Ablauf */}
          <section className="relative py-20 sm:py-28">
            <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
              <Chapter n="03" title={t.how.chapter} />
              <SplitHeading className="mt-7 max-w-[900px] text-[clamp(2.3rem,5vw,4.6rem)]" parts={t.how.heading} />
              <ol className="mt-14 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {t.how.steps.map((s, i) => (
                  <Reveal key={s.t} as="li" delay={i * 90} className="h-full list-none">
                    <div className="h-full border-t border-[var(--lx-line-strong)] pt-6">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--lx-peach)]">{String(i + 1).padStart(2, "0")}</span>
                      <h3 className="mt-3 text-lg font-medium text-[var(--lx-text)]">{s.t}</h3>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--lx-muted)]">{s.d}</p>
                    </div>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>

          {/* Ambassadors */}
          <section className="relative py-20 sm:py-28">
            <div className="lx-aura right-[8%] top-[30%] h-[28vw] w-[40vw] bg-[#8caaab]/10" />
            <div className="relative mx-auto grid max-w-[1320px] gap-10 px-5 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
              <div>
                <Chapter n="04" title={t.ambassadors.chapter} />
                <SplitHeading className="mt-7 text-[clamp(2.3rem,5vw,4.6rem)]" parts={t.ambassadors.heading} />
              </div>
              <Reveal delay={150} className="lg:ml-auto lg:max-w-[520px]">
                <p className="lx-lead">{t.ambassadors.lead}</p>
                <Link href={siteHref("demo", locale)} className="lx-btn lx-btn--ghost mt-7">
                  {t.ambassadors.cta} <Arrow />
                </Link>
              </Reveal>
            </div>
          </section>

          {/* Preise */}
          <section className="relative py-20 sm:py-28">
            <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
              <Chapter n="05" title={t.pricing.chapter} />
              <SplitHeading className="mt-7 max-w-[900px] text-[clamp(2.3rem,5vw,4.6rem)]" parts={t.pricing.heading} />
              <div className="mx-auto mt-14 grid max-w-[920px] gap-4 md:grid-cols-2">
                {[t.pricing.free, t.pricing.plus].map((p, i) => (
                  <Reveal key={p.name} delay={i * 90} className="h-full">
                    <div onMouseMove={onSpotMove} className={`lx-spot flex h-full flex-col rounded-[27px] p-7 ${i === 1 ? "bg-[#0d1615] ring-1 ring-[var(--lx-coral)]/40" : "lx-glass"}`}>
                      <h3 className="text-[15px] font-semibold text-[var(--lx-text)]">{p.name}</h3>
                      <div className="lx-display mt-3 text-[2.4rem] !leading-none text-[var(--lx-text)]">{p.price}</div>
                      <ul className="mt-6 space-y-2.5">
                        {p.feats.map(f => (
                          <li key={f} className="flex gap-2.5 text-[13.5px] leading-relaxed text-[var(--lx-muted)]">
                            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--lx-coral)]" aria-hidden="true" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Reveal>
                ))}
              </div>
              <div className="mx-auto mt-6 flex max-w-[920px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[12.5px] text-[var(--lx-dim)]">{t.pricing.note}</p>
                <Link href={`${home}#preise`} className="lx-navlink text-[14px]">{t.pricing.cta} →</Link>
              </div>
            </div>
          </section>

          {/* Abschluss */}
          <section className="relative overflow-hidden py-28 sm:py-36">
            <div className="pointer-events-none absolute left-1/2 top-1/2 w-[80vw] max-w-[560px] -translate-x-1/2 -translate-y-1/2 opacity-40" aria-hidden="true">
              <HaloMark className="lx-breathe w-full" />
            </div>
            <div className="relative mx-auto max-w-[900px] px-5 text-center">
              <SplitHeading className="text-[clamp(2.8rem,8vw,7rem)]" parts={t.finale.heading} />
              <Reveal delay={300}>
                <p className="lx-lead mx-auto mt-8 max-w-[520px]">{t.finale.lead}</p>
              </Reveal>
              <Reveal delay={450} className="mt-10 flex justify-center">
                <Link href={signupHref} className="lx-btn lx-btn--primary !px-8 !py-4 !text-[15px]">
                  {t.finale.cta} <Arrow />
                </Link>
              </Reveal>
            </div>
          </section>
        </main>
        <Footer anchorBase={home} />
        <LanguageSuggest />
      </div>
    </SiteDictProvider>
  )
}
