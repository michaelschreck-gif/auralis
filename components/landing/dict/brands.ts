import type { Locale } from "@/lib/i18n/site"
import type { Part } from "./types"

/** Halo für Marken (M3): Texte der Seite /marken (/en/brands, /fr/marques). */
export type BrandsDict = {
  meta: { title: string; description: string }
  nav: { demo: string; people: string; pricing: string }
  hero: { eyebrow: string; heading: Part[]; lead: string; cta: string; ctaSecondary: string; note: string }
  shift: { chapter: string; heading: Part[]; points: { t: string; d: string }[] }
  measure: { chapter: string; heading: Part[]; lead: string; items: { t: string; d: string }[] }
  how: { chapter: string; heading: Part[]; steps: { t: string; d: string }[] }
  ambassadors: { chapter: string; heading: Part[]; lead: string; cta: string }
  pricing: {
    chapter: string
    heading: Part[]
    free: { name: string; price: string; feats: string[] }
    plus: { name: string; price: string; feats: string[] }
    note: string
    cta: string
  }
  finale: { heading: Part[]; lead: string; cta: string }
}

const de: BrandsDict = {
  meta: {
    title: "Halo für Marken: Was sagt die KI über deine Marke? – DigitalHalo",
    description: "Kostenloser GEO-Check für Marken und Unternehmen: Wird deine Marke von ChatGPT, Gemini und Perplexity empfohlen, zitiert und wie oft im Vergleich zu deinen Wettbewerbern?",
  },
  nav: { demo: "Live-Demo", people: "Für Personen", pricing: "Preise" },
  hero: {
    eyebrow: "Halo für Marken und Unternehmen",
    heading: ["Was sagt die KI\nüber ", { em: "deine Marke?" }],
    lead: "Kundinnen und Kunden fragen ChatGPT, Gemini und Perplexity, welchen Anbieter sie wählen sollen. Halo misst, ob deine Marke dabei genannt, zitiert und empfohlen wird – und wie oft im Vergleich zu deinen Wettbewerbern.",
    cta: "Kostenlosen GEO-Check starten",
    ctaSecondary: "Beispiel ansehen",
    note: "Kostenlos · keine Kreditkarte · Daten in der EU",
  },
  shift: {
    chapter: "Die Verschiebung",
    heading: ["Die Empfehlung kommt\n", { em: "jetzt von der KI." }],
    points: [
      { t: "Fragen statt Suchen", d: "„Welcher Ökostromanbieter ist gut?“ – die Antwort ist eine kurze Liste. Wer dort fehlt, wird nicht verglichen." },
      { t: "Quellen statt Rankings", d: "KI-Assistenten stützen sich auf Websites, Vergleichsportale und Bewertungen. Welche davon über dich sprechen, entscheidet mit." },
      { t: "Ton statt Klicks", d: "Die KI fasst zusammen, was andere über dich sagen. Ob positiv oder kritisch, lesen Kunden noch vor deiner Website." },
    ],
  },
  measure: {
    chapter: "Was Halo misst",
    heading: ["Vier Zahlen für\n", { em: "deine Marke." }],
    lead: "Halo stellt die Fragen, die Kunden in deiner Kategorie stellen – meist ohne deinen Markennamen – mit Websuche, so wie echte Anfragen.",
    items: [
      { t: "Mentions", d: "Wie oft und an welcher Stelle die KI deine Marke nennt, wenn nach Anbietern gefragt wird." },
      { t: "Citations", d: "Wie oft deine Website, deine LinkedIn-Seite oder deine eigenen Quellen als Beleg zitiert werden." },
      { t: "Sentiment", d: "Wie positiv die KI über deine Marke spricht – inklusive Bewertungsportale als eigene Quellengruppe." },
      { t: "Share of Voice", d: "Dein Anteil an allen Nennungen, verglichen mit den Wettbewerbern, die du bestätigst." },
    ],
  },
  how: {
    chapter: "So funktioniert es",
    heading: ["In wenigen Minuten\n", { em: "zum ersten Score." }],
    steps: [
      { t: "Marke und Kategorie", d: "Name, Schreibweisen, Website und wofür du empfohlen werden willst." },
      { t: "Wettbewerber bestätigen", d: "Halo schlägt passende Wettbewerber vor. Du entfernst, was nicht passt, und ergänzt, was fehlt." },
      { t: "Messen", d: "ChatGPT, Gemini und Perplexity beantworten die Fragen mit Websuche. Mit Halo Plus zusätzlich Claude und Google." },
      { t: "Verbessern", d: "Halo Score, Share of Voice und konkrete nächste Schritte. Jeden Monat neu gemessen." },
    ],
  },
  ambassadors: {
    chapter: "Marke und Köpfe",
    heading: ["Eure Köpfe zahlen\n", { em: "auf die Marke ein." }],
    lead: "Personen und Marken liegen in einem Konto. Ordne Geschäftsführung und Fachleute deiner Marke zu, und Halo zeigt, wie oft die KI sie zusammen mit der Marke nennt.",
    cta: "Demo mit Ambassadors ansehen",
  },
  pricing: {
    chapter: "Preise",
    heading: ["Ein Tarif für\n", { em: "Personen und Marken." }],
    free: { name: "GEO-Check", price: "€0", feats: ["1 Marke und 1 Person", "10 Prompts je Messgegenstand", "ChatGPT, Gemini und Perplexity", "Monatliche Messung"] },
    plus: { name: "Halo Plus", price: "€12 / Monat", feats: ["100 Prompts für alle Personen und Marken des Kontos", "Zusätzlich Claude und Google", "Prompts selbst wählen und formulieren", "1 Nachmessung im Monat"] },
    note: "Alle Preise netto zzgl. MwSt.",
    cta: "Alle Preise ansehen",
  },
  finale: {
    heading: ["Werde zur ", { em: "Empfehlung." }],
    lead: "Finde heraus, ob die KI deine Marke heute empfiehlt. Kostenlos, ohne Kreditkarte.",
    cta: "Kostenlosen GEO-Check starten",
  },
}

const en: BrandsDict = {
  meta: {
    title: "Halo for brands: What does AI say about your brand? – DigitalHalo",
    description: "Free GEO check for brands and companies: is your brand recommended and cited by ChatGPT, Gemini and Perplexity – and how often compared with your competitors?",
  },
  nav: { demo: "Live demo", people: "For people", pricing: "Pricing" },
  hero: {
    eyebrow: "Halo for brands and companies",
    heading: ["What does AI say\nabout ", { em: "your brand?" }],
    lead: "Customers ask ChatGPT, Gemini and Perplexity which provider to choose. Halo measures whether your brand is named, cited and recommended – and how often compared with your competitors.",
    cta: "Start the free GEO check",
    ctaSecondary: "See an example",
    note: "Free · no credit card · data stored in the EU",
  },
  shift: {
    chapter: "The shift",
    heading: ["Recommendations now\n", { em: "come from AI." }],
    points: [
      { t: "Asking, not searching", d: "“Which green energy supplier is good?” – the answer is a short list. If you're not on it, you're not compared." },
      { t: "Sources, not rankings", d: "AI assistants rely on websites, comparison portals and reviews. Which of them talk about you matters." },
      { t: "Tone, not clicks", d: "AI sums up what others say about you. Customers read whether it's positive or critical before they see your website." },
    ],
  },
  measure: {
    chapter: "What Halo measures",
    heading: ["Four numbers for\n", { em: "your brand." }],
    lead: "Halo asks the questions customers ask in your category – mostly without your brand name – with web search, just like real queries.",
    items: [
      { t: "Mentions", d: "How often and how high up AI names your brand when people ask for providers." },
      { t: "Citations", d: "How often your website, your LinkedIn page or your own sources are cited as evidence." },
      { t: "Sentiment", d: "How positively AI talks about your brand – with review sites as a source group of their own." },
      { t: "Share of voice", d: "Your share of all mentions compared with the competitors you confirm." },
    ],
  },
  how: {
    chapter: "How it works",
    heading: ["Your first score\n", { em: "in minutes." }],
    steps: [
      { t: "Brand and category", d: "Name, spellings, website and what you want to be recommended for." },
      { t: "Confirm competitors", d: "Halo suggests matching competitors. Remove what doesn't fit and add what's missing." },
      { t: "Measure", d: "ChatGPT, Gemini and Perplexity answer the questions with web search. Halo Plus adds Claude and Google." },
      { t: "Improve", d: "Halo Score, share of voice and concrete next steps. Measured again every month." },
    ],
  },
  ambassadors: {
    chapter: "Brand and people",
    heading: ["Your people build\n", { em: "your brand." }],
    lead: "People and brands live in one account. Assign leadership and experts to your brand, and Halo shows how often AI names them together with the brand.",
    cta: "See the ambassador demo",
  },
  pricing: {
    chapter: "Pricing",
    heading: ["One plan for\n", { em: "people and brands." }],
    free: { name: "GEO check", price: "€0", feats: ["1 brand and 1 person", "10 prompts each", "ChatGPT, Gemini and Perplexity", "Monthly measurement"] },
    plus: { name: "Halo Plus", price: "€12 / month", feats: ["100 prompts for all people and brands in the account", "Plus Claude and Google", "Choose and word prompts yourself", "1 extra measurement per month"] },
    note: "All prices exclude VAT.",
    cta: "See all prices",
  },
  finale: {
    heading: ["Become the ", { em: "recommendation." }],
    lead: "Find out whether AI recommends your brand today. Free, no credit card.",
    cta: "Start the free GEO check",
  },
}

const fr: BrandsDict = {
  meta: {
    title: "Halo pour les marques : que dit l’IA de votre marque ? – DigitalHalo",
    description: "GEO-Check gratuit pour les marques et les entreprises : votre marque est-elle recommandée et citée par ChatGPT, Gemini et Perplexity – et combien de fois par rapport à vos concurrents ?",
  },
  nav: { demo: "Démo", people: "Pour les personnes", pricing: "Tarifs" },
  hero: {
    eyebrow: "Halo pour les marques et les entreprises",
    heading: ["Que dit l’IA\nde ", { em: "votre marque ?" }],
    lead: "Vos clients demandent à ChatGPT, Gemini et Perplexity quel prestataire choisir. Halo mesure si votre marque est citée, référencée et recommandée – et combien de fois par rapport à vos concurrents.",
    cta: "Lancer le GEO-Check gratuit",
    ctaSecondary: "Voir un exemple",
    note: "Gratuit · sans carte bancaire · données hébergées dans l’UE",
  },
  shift: {
    chapter: "Le basculement",
    heading: ["La recommandation vient\n", { em: "désormais de l’IA." }],
    points: [
      { t: "Demander plutôt que chercher", d: "« Quel fournisseur d’électricité verte choisir ? » – la réponse est une courte liste. Qui n’y figure pas n’est pas comparé." },
      { t: "Des sources plutôt que des classements", d: "Les assistants IA s’appuient sur des sites, des comparateurs et des avis. Ceux qui parlent de vous comptent." },
      { t: "Le ton plutôt que les clics", d: "L’IA résume ce que d’autres disent de vous. Les clients le lisent avant même de voir votre site." },
    ],
  },
  measure: {
    chapter: "Ce que Halo mesure",
    heading: ["Quatre chiffres pour\n", { em: "votre marque." }],
    lead: "Halo pose les questions que vos clients posent dans votre catégorie – le plus souvent sans le nom de votre marque – avec recherche web, comme de vraies requêtes.",
    items: [
      { t: "Mentions", d: "À quelle fréquence et à quelle place l’IA cite votre marque lorsqu’on lui demande des prestataires." },
      { t: "Citations", d: "À quelle fréquence votre site, votre page LinkedIn ou vos propres sources sont cités comme référence." },
      { t: "Sentiment", d: "À quel point l’IA parle positivement de votre marque – avec les sites d’avis comme groupe de sources à part." },
      { t: "Part de voix", d: "Votre part de toutes les mentions par rapport aux concurrents que vous confirmez." },
    ],
  },
  how: {
    chapter: "Comment ça marche",
    heading: ["Votre premier score\n", { em: "en quelques minutes." }],
    steps: [
      { t: "Marque et catégorie", d: "Nom, orthographes, site web et ce pour quoi vous voulez être recommandé." },
      { t: "Confirmer les concurrents", d: "Halo propose des concurrents pertinents. Retirez ce qui ne convient pas, ajoutez ce qui manque." },
      { t: "Mesurer", d: "ChatGPT, Gemini et Perplexity répondent aux questions avec recherche web. Halo Plus ajoute Claude et Google." },
      { t: "Progresser", d: "Halo Score, part de voix et prochaines étapes concrètes. Nouvelle mesure chaque mois." },
    ],
  },
  ambassadors: {
    chapter: "Marque et visages",
    heading: ["Vos collaborateurs\n", { em: "portent la marque." }],
    lead: "Personnes et marques sont dans un même compte. Rattachez direction et experts à votre marque, et Halo montre combien de fois l’IA les cite avec la marque.",
    cta: "Voir la démo ambassadeurs",
  },
  pricing: {
    chapter: "Tarifs",
    heading: ["Une offre pour\n", { em: "personnes et marques." }],
    free: { name: "GEO-Check", price: "0 €", feats: ["1 marque et 1 personne", "10 prompts chacune", "ChatGPT, Gemini et Perplexity", "Mesure mensuelle"] },
    plus: { name: "Halo Plus", price: "12 € / mois", feats: ["100 prompts pour toutes les personnes et marques du compte", "En plus Claude et Google", "Choisir et formuler les prompts", "1 mesure supplémentaire par mois"] },
    note: "Tous les prix s’entendent hors TVA.",
    cta: "Voir tous les tarifs",
  },
  finale: {
    heading: ["Devenez la ", { em: "recommandation." }],
    lead: "Découvrez si l’IA recommande votre marque aujourd’hui. Gratuit, sans carte bancaire.",
    cta: "Lancer le GEO-Check gratuit",
  },
}

export const BRANDS_DICTS: Record<Locale, BrandsDict> = { de, en, fr }
