import type { Metadata } from "next"
import { DemoPage } from "@/components/demo/DemoPage"
import { DEMO_TEXTS } from "@/components/demo/texts"
import { alternatesFor } from "@/lib/i18n/site"
import { brandsLaunched } from "@/lib/halo/brands-config"

const t = DEMO_TEXTS.de

export const metadata: Metadata = { title: t.metaTitle, description: t.metaDescription, alternates: alternatesFor("demo", "de") }

/** Halo für Marken: Marken-Ansicht nur mit HALO_BRANDS für alle Konten; /marken verlinkt mit ?view=brand. */
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const { view } = await searchParams
  return <DemoPage locale="de" brands={brandsLaunched()} initialView={view === "brand" ? "brand" : "people"} />
}
