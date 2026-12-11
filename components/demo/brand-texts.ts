import type { Locale } from "@/lib/i18n/site"

/**
 * Halo für Marken (M3): Marken-Ansicht der Demo für die fiktive Lumara Energie GmbH.
 * Alle Wettbewerber sind erfunden, alle Zahlen dienen der Veranschaulichung.
 */

export const BRAND_DEMO = {
  topic: { de: "Ökostrom für Haushalte", en: "Green electricity for households", fr: "Électricité verte pour les particuliers" },
  score: 41,
  pillars: { mentions: 36, citations: 28, sentiment: 72 },
  /** Nennungen auf Prompts ohne Markennamen (Share of Voice). */
  sov: [
    { name: "Lumara Energie", mentions: 14, own: true },
    { name: "Ventara Strom", mentions: 24 },
    { name: "Solvia Energie", mentions: 19 },
    { name: "Grünquell Werke", mentions: 13 },
    { name: "Arvena Power", mentions: 8 },
  ],
  sources: [
    { domain: "lumara-energie.de", kind: "own", answers: 9 },
    { domain: "vergleichsportal.example", kind: "review", answers: 17 },
    { domain: "bewertungen.example", kind: "review", answers: 11 },
    { domain: "energie-magazin.example", kind: "media", answers: 8 },
  ],
} as const

export type BrandDemoTexts = {
  tabPeople: string
  tabBrand: string
  title: string
  lead: string
  category: string
  pillars: { mentions: string; citations: string; sentiment: string }
  sovTitle: string
  sovHint: string
  mentions: (n: number) => string
  sourcesTitle: string
  sourceKinds: { own: string; review: string; media: string }
  answers: (n: number) => string
  ambassadorsTitle: string
  ambassadorsHint: string
  stepsTitle: string
  steps: { t: string; d: string }[]
  ctaTitle: string
  ctaText: string
  ctaCheck: string
}

export const BRAND_DEMO_TEXTS: Record<Locale, BrandDemoTexts> = {
  de: {
    tabPeople: "Ambassadors",
    tabBrand: "Marke",
    title: "Lumara Energie als Marke",
    lead: "Wird Lumara Energie empfohlen, wenn Kundinnen und Kunden die KI nach Ökostrom fragen – und wie oft im Vergleich zu den Wettbewerbern?",
    category: "Kategorie",
    pillars: { mentions: "Mentions", citations: "Citations", sentiment: "Sentiment" },
    sovTitle: "Share of Voice",
    sovHint: "Anteil an allen Nennungen auf Fragen ohne Markennamen. Zählt nicht zum Halo Score.",
    mentions: n => `${n} Nennungen`,
    sourcesTitle: "Worauf sich die KI stützt",
    sourceKinds: { own: "Eigene Website", review: "Bewertungsportal", media: "Medien" },
    answers: n => `in ${n} Antworten`,
    ambassadorsTitle: "Ambassadors",
    ambassadorsHint: "Wie oft die KI die Person zusammen mit Lumara Energie nennt",
    stepsTitle: "Nächste Schritte",
    steps: [
      { t: "In Vergleichen auftauchen", d: "Ventara Strom wird in Vergleichsartikeln fast doppelt so oft genannt. Einträge in Vergleichsportalen und Fachmedien schließen die Lücke." },
      { t: "Website zitierfähig machen", d: "Tarife, Herkunft des Stroms und FAQ als klare Antworten – damit die KI lumara-energie.de als Quelle nutzt." },
      { t: "Bewertungen pflegen", d: "Bewertungsportale sind die häufigste Quelle. Aktuelle Bewertungen stärken Nennungen und Ton." },
    ],
    ctaTitle: "So sieht es mit deiner Marke aus.",
    ctaText: "Der GEO-Check für Marken ist kostenlos: Markenname, Kategorie, Wettbewerber – nach wenigen Minuten siehst du Score und Share of Voice.",
    ctaCheck: "Kostenlosen GEO-Check starten",
  },
  en: {
    tabPeople: "Ambassadors",
    tabBrand: "Brand",
    title: "Lumara Energie as a brand",
    lead: "Is Lumara Energie recommended when customers ask AI about green electricity – and how often compared with its competitors?",
    category: "Category",
    pillars: { mentions: "Mentions", citations: "Citations", sentiment: "Sentiment" },
    sovTitle: "Share of voice",
    sovHint: "Share of all mentions on questions without the brand name. Not part of the Halo Score.",
    mentions: n => `${n} mentions`,
    sourcesTitle: "What AI relies on",
    sourceKinds: { own: "Own website", review: "Review site", media: "Media" },
    answers: n => `in ${n} answers`,
    ambassadorsTitle: "Ambassadors",
    ambassadorsHint: "How often AI names the person together with Lumara Energie",
    stepsTitle: "Next steps",
    steps: [
      { t: "Appear in comparisons", d: "Ventara Strom is named almost twice as often in comparison articles. Listings on comparison portals and in trade media close the gap." },
      { t: "Make the website citable", d: "Tariffs, where the power comes from and FAQs as clear answers – so AI uses lumara-energie.de as a source." },
      { t: "Look after reviews", d: "Review sites are the most frequent source. Recent reviews strengthen mentions and tone." },
    ],
    ctaTitle: "See how your brand is doing.",
    ctaText: "The GEO check for brands is free: brand name, category, competitors – after a few minutes you see your score and share of voice.",
    ctaCheck: "Start the free GEO check",
  },
  fr: {
    tabPeople: "Ambassadeurs",
    tabBrand: "Marque",
    title: "Lumara Energie en tant que marque",
    lead: "Lumara Energie est-elle recommandée lorsque les clients interrogent l’IA sur l’électricité verte – et combien de fois par rapport à ses concurrents ?",
    category: "Catégorie",
    pillars: { mentions: "Mentions", citations: "Citations", sentiment: "Sentiment" },
    sovTitle: "Part de voix",
    sovHint: "Part de toutes les mentions sur des questions sans le nom de la marque. Ne compte pas dans le Halo Score.",
    mentions: n => `${n} mentions`,
    sourcesTitle: "Sur quoi l’IA s’appuie",
    sourceKinds: { own: "Site propre", review: "Site d’avis", media: "Médias" },
    answers: n => `dans ${n} réponses`,
    ambassadorsTitle: "Ambassadeurs",
    ambassadorsHint: "Combien de fois l’IA cite la personne avec Lumara Energie",
    stepsTitle: "Prochaines étapes",
    steps: [
      { t: "Apparaître dans les comparatifs", d: "Ventara Strom est cité presque deux fois plus souvent dans les comparatifs. Des fiches sur les comparateurs et dans la presse spécialisée comblent l’écart." },
      { t: "Rendre le site citable", d: "Tarifs, origine de l’électricité et FAQ en réponses claires – pour que l’IA utilise lumara-energie.de comme source." },
      { t: "Soigner les avis", d: "Les sites d’avis sont la source la plus fréquente. Des avis récents renforcent mentions et ton." },
    ],
    ctaTitle: "Voyez où en est votre marque.",
    ctaText: "Le GEO-Check pour les marques est gratuit : nom, catégorie, concurrents – en quelques minutes, vous voyez votre score et votre part de voix.",
    ctaCheck: "Lancer le GEO-Check gratuit",
  },
}
