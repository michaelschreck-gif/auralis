/**
 * Halo für Marken (Etappe M2): Texte der Marken-Oberfläche im Tool je Sprache.
 * Sprache: ?lang=en|fr bzw. Cookie halo_lang (proxy.ts, lib/i18n/tool-locale.ts).
 * Der Rest des Tools bleibt vorerst Deutsch.
 */
import type { BrandErrorCode } from "../halo/brand-start"
import type { BrandStepKey } from "../halo/brand-view"
import type { Locale } from "./site"

export type BrandFlowError = BrandErrorCode | "auth" | "account_ready" | "limit" | "not_allowed" | "create_failed" | "not_found" | "topic_limit" | "topic_exists" | "save_failed"

export type BrandTexts = {
  dateLocale: string
  kind: {
    title: string
    sub: string
    person: { title: string; text: string }
    brand: { title: string; text: string }
  }
  wizard: {
    steps: [string, string, string, string]
    brandTitle: string
    brandSub: string
    brandName: string
    brandNamePlaceholder: string
    aliases: string
    aliasesHelp: string
    website: string
    linkedin: string
    industry: string
    industryPlaceholder: string
    marketTitle: string
    marketSub: string
    languages: { de: string; en: string }
    markets: Record<string, string>
    topicTitle: string
    topicSub: (max: number) => string
    topicPlaceholder: string
    topicSuggestions: string[]
    removeAria: (name: string) => string
    competitorsTitle: string
    competitorsSub: string
    competitorsLoading: string
    competitorsNone: string
    competitorPlaceholder: string
    competitorAdd: string
    back: string
    next: string
    submit: string
    submitting: string
  }
  errors: Record<BrandFlowError, string>
  progress: {
    title: (brand: string) => string
    sub: string
    hints: string[]
    elapsed: (s: number) => string
    phases: { prompts: string; answers: string; score: string }
    doneTitle: string
    failedTitle: string
    failedText: string
    toScore: string
    slow: string
  }
  list: {
    eyebrow: string
    count: (persons: number, brands: number) => string
    addPerson: string
    addBrand: string
    limitHint: string
    person: string
    brand: string
    open: string
    noMeasurement: string
    topics: (n: number) => string
    account: string
    logout: string
    renameTeam: string
    deletePerson: string
    deleteBrand: string
    deleteConfirm: (name: string) => string
    deleting: string
  }
  shell: {
    eyebrow: string
    score: string
    prompts: string
    sources: string
    steps: string
    google: string
    partner: string
    settings: string
    account: string
    logout: string
    menuOpen: string
    menuClose: string
    switchAria: string
    measurements: string
  }
  score: {
    eyebrow: string
    bandTitle: (band: string) => string
    measuredAt: (date: string) => string
    nextAt: (date: string) => string
    nextSoon: string
    googleShare: (pct: number) => string
    manualDone: string
    manual: { button: string; pending: string; started: string }
    notMeasured: string
    pillars: {
      mentions: { text: string; missing: string }
      citations: { text: string; missing: string }
      sentiment: { text: string; missing: string }
      google: { text: string; missing: string }
    }
    runningTitle: string
    runningText: string
    emptyTitle: string
    emptyText: string
    sov: {
      eyebrow: string
      title: string
      text: string
      you: string
      empty: string
      noCompetitors: string
      suggested: string
      edit: string
      mentions: (n: number) => string
    }
    ambassadors: {
      eyebrow: string
      title: string
      text: string
      empty: string
      assign: string
      together: string
      notMentioned: string
      noData: string
      ofAnswers: (together: number, mentioned: number) => string
    }
    steps: {
      title: string
      items: Record<BrandStepKey, { title: string; text: string }>
      settings: string
    }
    pdf: string
  }
  settings: {
    eyebrow: string
    title: string
    text: string
    brandName: string
    aliases: string
    aliasesHelp: string
    website: string
    linkedin: string
    ownSources: string
    ownSourcesHelp: string
    industry: string
    market: string
    save: string
    saving: string
    saved: string
    competitorsTitle: string
    competitorsText: string
    competitorPlaceholder: string
    add: string
    remove: (name: string) => string
    empty: string
    suggestionsTitle: string
    accept: string
    acceptAll: string
    topicsTitle: string
    topicsText: string
    topicPlaceholder: string
    deleteTopic: string
    deleteTopicConfirm: (name: string) => string
    activeOf: (n: number, max: number) => string
  }
  personBrand: {
    title: string
    text: string
    none: string
    save: string
    saved: string
  }
}

const de: BrandTexts = {
  dateLocale: "de-DE",
  kind: {
    title: "Wen willst du messen?",
    sub: "Später kannst du weitere Personen oder Marken hinzufügen.",
    person: { title: "Eine Person", text: "Wird die Person als Expertin oder Experte genannt, wenn Menschen KI-Systeme fragen?" },
    brand: { title: "Eine Marke", text: "Wird deine Marke oder dein Unternehmen empfohlen, wenn Kundinnen und Kunden KI-Systeme fragen?" },
  },
  wizard: {
    steps: ["Marke", "Region", "Kategorie", "Wettbewerber"],
    brandTitle: "Welche Marke soll gemessen werden?",
    brandSub: "Halo prüft, ob ChatGPT, Gemini und Perplexity deine Marke nennen und deine Seiten als Quelle zitieren.",
    brandName: "Markenname",
    brandNamePlaceholder: "z. B. Lumara Energie",
    aliases: "Andere Schreibweisen (optional)",
    aliasesHelp: "Mit Komma getrennt, z. B. „Lumara, Lumara Energie GmbH“. Höchstens fünf.",
    website: "Website (empfohlen)",
    linkedin: "LinkedIn-Unternehmensseite (optional)",
    industry: "Branche (empfohlen)",
    industryPlaceholder: "z. B. Energieversorger",
    marketTitle: "Wo soll gemessen werden?",
    marketSub: "Die KI wird so gefragt, wie Kundinnen und Kunden in dieser Region fragen.",
    languages: { de: "Deutsch", en: "Englisch" },
    markets: { dach: "DACH", us: "USA", uk: "Großbritannien", eu: "Europa (englisch)", ca: "Kanada", au: "Australien", global: "Weltweit" },
    topicTitle: "In welcher Kategorie?",
    topicSub: max =>
      `Wofür soll deine Marke empfohlen werden? Zum Beispiel ein Produkt, eine Leistung oder eine Branche. ${max === 1 ? "Im kostenlosen GEO-Check misst Halo eine Kategorie." : `Bis zu ${max} Kategorien.`}`,
    topicPlaceholder: "Kategorie eingeben und Enter drücken",
    topicSuggestions: ["Ökostrom", "Steuerberatung", "CRM-Software", "Personalberatung", "Onlineshop für Möbel"],
    removeAria: name => `${name} entfernen`,
    competitorsTitle: "Gegen wen trittst du an?",
    competitorsSub: "Halo zeigt deinen Share of Voice: wie oft die KI dich nennt, verglichen mit diesen Wettbewerbern. Entferne, was nicht passt, und ergänze, was fehlt.",
    competitorsLoading: "Halo sucht passende Wettbewerber …",
    competitorsNone: "Gerade konnten keine Vorschläge geladen werden. Trag deine wichtigsten Wettbewerber selbst ein oder überspringe den Schritt.",
    competitorPlaceholder: "Wettbewerber eingeben und Enter drücken",
    competitorAdd: "Hinzufügen",
    back: "← Zurück",
    next: "Weiter →",
    submit: "Jetzt messen →",
    submitting: "Wird angelegt …",
  },
  errors: {
    brand_name: "Bitte gib den Namen der Marke an.",
    brand_name_long: "Der Markenname ist zu lang.",
    aliases_many: "Höchstens fünf andere Schreibweisen.",
    website: "Bitte prüfe die Adresse der Website.",
    linkedin: "Bitte gib die Adresse der LinkedIn-Unternehmensseite an (linkedin.com/company/…).",
    market: "Bitte wähle eine Region.",
    topic: "Bitte gib mindestens eine Kategorie an.",
    competitors_many: "Höchstens acht Wettbewerber.",
    auth: "Bitte melde dich erneut an.",
    account_ready: "Dein Konto ist bereits eingerichtet.",
    limit: "In deinem Tarif ist keine weitere Marke möglich. Mehr Marken gibt es mit Halo Plus – buchbar unter Konto.",
    not_allowed: "Marken sind für dein Konto noch nicht freigeschaltet.",
    create_failed: "Die Marke konnte nicht angelegt werden. Bitte versuche es erneut.",
    not_found: "Marke nicht gefunden.",
    topic_limit: "In deinem Tarif sind keine weiteren Kategorien möglich. Mehr gibt es mit Halo Plus.",
    topic_exists: "Diese Kategorie gibt es schon.",
    save_failed: "Konnte nicht gespeichert werden.",
  },
  progress: {
    title: brand => `Halo misst ${brand}`,
    sub: "Das dauert meist zwei bis vier Minuten. Du kannst die Seite offen lassen.",
    hints: [
      "Halo stellt ChatGPT, Gemini und Perplexity die Fragen, die Kundinnen und Kunden in deiner Kategorie stellen – meist ohne deinen Markennamen.",
      "Die KI sucht dabei im Web, so wie bei echten Anfragen. Halo zählt, ob und an welcher Stelle deine Marke genannt wird.",
      "Zitiert die KI deine Website, deine LinkedIn-Seite oder Bewertungsportale? Das fließt als Citations in den Score ein.",
      "Der Share of Voice zeigt, wie oft du genannt wirst, verglichen mit deinen Wettbewerbern.",
      "Ein niedriger erster Wert ist normal: Viele Marken tauchen in KI-Antworten noch kaum auf.",
    ],
    elapsed: s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`,
    phases: { prompts: "Fragen zusammenstellen", answers: "KI-Antworten einholen", score: "Score berechnen" },
    doneTitle: "Die erste Messung ist fertig.",
    failedTitle: "Die Messung hat nicht geklappt",
    failedText: "Gerade konnte kein KI-Modell antworten. Deine Angaben sind gespeichert, Halo misst automatisch erneut.",
    toScore: "Zum Halo Score →",
    slow: "Das dauert länger als üblich. Du kannst schon zur Marke wechseln, das Ergebnis erscheint dort, sobald es fertig ist.",
  },
  list: {
    eyebrow: "Messungen",
    count: (p, b) => [p ? `${p} ${p === 1 ? "Person" : "Personen"}` : null, b ? `${b} ${b === 1 ? "Marke" : "Marken"}` : null].filter(Boolean).join(" · "),
    addPerson: "+ Person",
    addBrand: "+ Marke",
    limitHint: "Weitere Marken oder Personen gibt es mit Halo Plus.",
    person: "Person",
    brand: "Marke",
    open: "Öffnen →",
    noMeasurement: "Noch keine Messung",
    topics: n => `${n} ${n === 1 ? "Thema" : "Themen"}`,
    account: "Konto",
    logout: "Abmelden",
    renameTeam: "Namen ändern",
    deletePerson: "Person löschen",
    deleteBrand: "Marke löschen",
    deleteConfirm: name => `${name} mit allen Messungen löschen? Das lässt sich nicht rückgängig machen.`,
    deleting: "Wird gelöscht …",
  },
  shell: {
    eyebrow: "Marke",
    score: "Halo Score",
    prompts: "Prompts",
    sources: "Quellen",
    steps: "Nächste Schritte",
    google: "Google-Sichtbarkeit",
    partner: "Umsetzung durch entrenous",
    settings: "Einstellungen",
    account: "Konto",
    logout: "Abmelden",
    menuOpen: "Menü öffnen",
    menuClose: "Menü schließen",
    switchAria: "Messung wechseln",
    measurements: "Alle Messungen",
  },
  score: {
    eyebrow: "Halo Score · Marke",
    bandTitle: band => `Die KI-Sichtbarkeit deiner Marke ist ${band}.`,
    measuredAt: date => `Gemessen am ${date} mit Websuche, so wie Kundinnen und Kunden fragen.`,
    nextAt: date => `Nächste Messung am ${date}.`,
    nextSoon: "Die nächste Messung folgt in Kürze.",
    googleShare: pct => `Google zählt mit ${pct} %.`,
    manualDone: "Die Nachmessung für diesen Monat ist schon gelaufen.",
    manual: { button: "Jetzt nachmessen", pending: "Startet …", started: "Nachmessung läuft. Die Ergebnisse erscheinen in einigen Minuten." },
    notMeasured: "nicht gemessen",
    pillars: {
      mentions: { text: "Wie oft und wie weit oben die KI deine Marke nennt, wenn nach Anbietern gefragt wird.", missing: "Noch nicht gemessen." },
      citations: { text: "Wie oft die KI deine Website, deine LinkedIn-Seite oder deine eigenen Quellen zitiert.", missing: "Noch nicht gemessen." },
      sentiment: { text: "Wie positiv die KI über deine Marke spricht.", missing: "Erst messbar, wenn die KI deine Marke nennt." },
      google: { text: "Was man findet, wenn man nach deiner Marke googelt.", missing: "Noch keine Google-Messung." },
    },
    runningTitle: "Die erste Messung läuft",
    runningText: "Halo fragt gerade die KI-Systeme. Lade die Seite in ein paar Minuten neu.",
    emptyTitle: "Noch keine Messung",
    emptyText: "Halo misst deine Marke automatisch. Das Ergebnis erscheint hier, sobald die erste Messung fertig ist.",
    sov: {
      eyebrow: "Share of Voice",
      title: "Wie oft die KI dich nennt – und wie oft deine Wettbewerber",
      text: "Anteil deiner Nennungen an allen Nennungen auf Fragen ohne deinen Markennamen. Zählt nicht zum Halo Score.",
      you: "Deine Marke",
      empty: "Noch keine Nennungen – weder von dir noch von deinen Wettbewerbern.",
      noCompetitors: "Noch keine Wettbewerber hinterlegt. Bestätige Vorschläge oder trag eigene ein.",
      suggested: "Gerechnet gegen Vorschläge von Halo. Bestätige deine Wettbewerber, damit der Vergleich passt.",
      edit: "Wettbewerber bearbeiten →",
      mentions: n => `${n} ${n === 1 ? "Nennung" : "Nennungen"}`,
    },
    ambassadors: {
      eyebrow: "Ambassadors",
      title: "Nennt die KI deine Leute zusammen mit der Marke?",
      text: "Personen, die zu dieser Marke gehören. Gezählt wird, wie oft die KI sie nennt und dabei auch die Marke erwähnt.",
      empty: "Noch keine Person zugeordnet. In den Einstellungen einer Person kannst du sie dieser Marke zuordnen.",
      assign: "Person zuordnen →",
      together: "zusammen mit der Marke",
      notMentioned: "Die KI nennt die Person noch nicht.",
      noData: "Noch keine Messung nach neuer Methode.",
      ofAnswers: (t, m) => `${t} von ${m} Nennungen`,
    },
    steps: {
      title: "Deine nächsten Schritte",
      items: {
        competitors: { title: "Wettbewerber bestätigen", text: "Erst mit deinen echten Wettbewerbern zeigt der Share of Voice, wo du stehst." },
        own_sources: { title: "Eigene Quellen hinterlegen", text: "Website, LinkedIn-Seite und weitere eigene Seiten eintragen, damit Halo Zitate erkennt." },
        mentions: { title: "In Vergleichen und Listen auftauchen", text: "KI nennt Marken, die in Vergleichsartikeln, Rankings und Branchenverzeichnissen vorkommen. Sorge für Einträge und Erwähnungen dort." },
        citations: { title: "Zitierfähige Inhalte auf der eigenen Website", text: "Klare Antworten auf typische Kundenfragen, Preise, Fakten und FAQ machen deine Seiten zur Quelle, die KI zitiert." },
        reviews: { title: "Bewertungsportale pflegen", text: "KI greift oft auf Trustpilot, Google-Bewertungen oder Fachportale zurück. Aktuelle, gute Bewertungen stärken Nennungen und Ton." },
        share: { title: "Abstand zu den Wettbewerbern verkleinern", text: "Schau in den Prompts nach, wo Wettbewerber genannt werden und du nicht. Dort fehlen Inhalte oder Erwähnungen." },
        sentiment: { title: "Ton der Antworten verbessern", text: "Lies in den Prompts nach, was die KI kritisch sieht, und beantworte diese Punkte auf deiner Website und in Bewertungen." },
      },
      settings: "Zu den Einstellungen →",
    },
    pdf: "PDF-Report",
  },
  settings: {
    eyebrow: "Einstellungen",
    title: "Marke und Kategorien",
    text: "Änderungen wirken ab der nächsten Messung.",
    brandName: "Markenname",
    aliases: "Andere Schreibweisen",
    aliasesHelp: "Mit Komma getrennt, höchstens fünf. Halo erkennt auch die Domain deiner Website.",
    website: "Website",
    linkedin: "LinkedIn-Unternehmensseite",
    ownSources: "Weitere eigene Quellen",
    ownSourcesHelp: "Eine Adresse je Zeile, z. B. Blog, Presseseite oder Profil in einem Branchenportal. Zitiert die KI diese Seiten, zählt das als Citation.",
    industry: "Branche",
    market: "Region",
    save: "Speichern",
    saving: "Speichert …",
    saved: "Gespeichert.",
    competitorsTitle: "Wettbewerber",
    competitorsText: "Gegen diese Marken rechnet Halo deinen Share of Voice. Höchstens acht.",
    competitorPlaceholder: "Wettbewerber hinzufügen",
    add: "Hinzufügen",
    remove: name => `${name} entfernen`,
    empty: "Noch keine Wettbewerber bestätigt.",
    suggestionsTitle: "Vorschläge aus der letzten Messung",
    accept: "Übernehmen",
    acceptAll: "Alle übernehmen",
    topicsTitle: "Kategorien",
    topicsText: "Wofür deine Marke empfohlen werden soll.",
    topicPlaceholder: "Neue Kategorie",
    deleteTopic: "Löschen",
    deleteTopicConfirm: name => `Kategorie „${name}“ löschen? Bisherige Messungen bleiben erhalten.`,
    activeOf: (n, max) => `${n} von ${max}`,
  },
  personBrand: {
    title: "Gehört zu Marke",
    text: "Ordne die Person einer Marke in deinem Konto zu. Die Marke zeigt dann, wie oft die KI beide zusammen nennt.",
    none: "Keine Marke",
    save: "Speichern",
    saved: "Gespeichert.",
  },
}

const en: BrandTexts = {
  dateLocale: "en-GB",
  kind: {
    title: "What do you want to measure?",
    sub: "You can add more people or brands later.",
    person: { title: "A person", text: "Is this person named as an expert when people ask AI systems?" },
    brand: { title: "A brand", text: "Is your brand or company recommended when customers ask AI systems?" },
  },
  wizard: {
    steps: ["Brand", "Region", "Category", "Competitors"],
    brandTitle: "Which brand should Halo measure?",
    brandSub: "Halo checks whether ChatGPT, Gemini and Perplexity name your brand and cite your pages as a source.",
    brandName: "Brand name",
    brandNamePlaceholder: "e.g. Lumara Energy",
    aliases: "Other spellings (optional)",
    aliasesHelp: "Separated by commas, e.g. “Lumara, Lumara Energy Ltd”. Up to five.",
    website: "Website (recommended)",
    linkedin: "LinkedIn company page (optional)",
    industry: "Industry (recommended)",
    industryPlaceholder: "e.g. energy supplier",
    marketTitle: "Where should Halo measure?",
    marketSub: "The AI is asked the way customers in this region ask.",
    languages: { de: "German", en: "English" },
    markets: { dach: "DACH", us: "USA", uk: "United Kingdom", eu: "Europe (English)", ca: "Canada", au: "Australia", global: "Worldwide" },
    topicTitle: "In which category?",
    topicSub: max =>
      `What should your brand be recommended for? For example a product, a service or an industry. ${max === 1 ? "The free GEO check measures one category." : `Up to ${max} categories.`}`,
    topicPlaceholder: "Type a category and press Enter",
    topicSuggestions: ["Green electricity", "Tax advice", "CRM software", "Recruitment", "Online furniture store"],
    removeAria: name => `Remove ${name}`,
    competitorsTitle: "Who are you up against?",
    competitorsSub: "Halo shows your share of voice: how often the AI names you compared with these competitors. Remove what doesn't fit and add what's missing.",
    competitorsLoading: "Halo is looking for matching competitors …",
    competitorsNone: "No suggestions could be loaded right now. Add your main competitors yourself or skip this step.",
    competitorPlaceholder: "Type a competitor and press Enter",
    competitorAdd: "Add",
    back: "← Back",
    next: "Next →",
    submit: "Measure now →",
    submitting: "Setting up …",
  },
  errors: {
    brand_name: "Please enter the brand name.",
    brand_name_long: "The brand name is too long.",
    aliases_many: "Up to five other spellings.",
    website: "Please check the website address.",
    linkedin: "Please enter the address of the LinkedIn company page (linkedin.com/company/…).",
    market: "Please choose a region.",
    topic: "Please enter at least one category.",
    competitors_many: "Up to eight competitors.",
    auth: "Please sign in again.",
    account_ready: "Your account is already set up.",
    limit: "Your plan doesn't include another brand. Halo Plus covers more brands – available under Account.",
    not_allowed: "Brands aren't enabled for your account yet.",
    create_failed: "The brand couldn't be created. Please try again.",
    not_found: "Brand not found.",
    topic_limit: "Your plan doesn't include more categories. Halo Plus covers more.",
    topic_exists: "This category already exists.",
    save_failed: "Couldn't be saved.",
  },
  progress: {
    title: brand => `Halo is measuring ${brand}`,
    sub: "This usually takes two to four minutes. You can keep this page open.",
    hints: [
      "Halo asks ChatGPT, Gemini and Perplexity the questions customers ask in your category – mostly without your brand name.",
      "The AI searches the web, just like with real queries. Halo counts whether and where your brand is named.",
      "Does the AI cite your website, your LinkedIn page or review sites? That counts as citations in the score.",
      "Share of voice shows how often you're named compared with your competitors.",
      "A low first score is normal: many brands barely appear in AI answers yet.",
    ],
    elapsed: s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`,
    phases: { prompts: "Preparing questions", answers: "Collecting AI answers", score: "Calculating the score" },
    doneTitle: "The first measurement is ready.",
    failedTitle: "The measurement didn't work",
    failedText: "No AI model could answer right now. Your details are saved and Halo will measure again automatically.",
    toScore: "Go to Halo Score →",
    slow: "This is taking longer than usual. You can already go to the brand; the result will appear there once it's ready.",
  },
  list: {
    eyebrow: "Measurements",
    count: (p, b) => [p ? `${p} ${p === 1 ? "person" : "people"}` : null, b ? `${b} ${b === 1 ? "brand" : "brands"}` : null].filter(Boolean).join(" · "),
    addPerson: "+ Person",
    addBrand: "+ Brand",
    limitHint: "More brands or people are available with Halo Plus.",
    person: "Person",
    brand: "Brand",
    open: "Open →",
    noMeasurement: "No measurement yet",
    topics: n => `${n} ${n === 1 ? "topic" : "topics"}`,
    account: "Account",
    logout: "Sign out",
    renameTeam: "Rename",
    deletePerson: "Delete person",
    deleteBrand: "Delete brand",
    deleteConfirm: name => `Delete ${name} with all measurements? This can't be undone.`,
    deleting: "Deleting …",
  },
  shell: {
    eyebrow: "Brand",
    score: "Halo Score",
    prompts: "Prompts",
    sources: "Sources",
    steps: "Next steps",
    google: "Google visibility",
    partner: "Implementation by entrenous",
    settings: "Settings",
    account: "Account",
    logout: "Sign out",
    menuOpen: "Open menu",
    menuClose: "Close menu",
    switchAria: "Switch measurement",
    measurements: "All measurements",
  },
  score: {
    eyebrow: "Halo Score · Brand",
    bandTitle: band => `Your brand's AI visibility is ${band}.`,
    measuredAt: date => `Measured on ${date} with web search, the way customers ask.`,
    nextAt: date => `Next measurement on ${date}.`,
    nextSoon: "The next measurement will follow shortly.",
    googleShare: pct => `Google counts for ${pct} %.`,
    manualDone: "This month's extra measurement has already run.",
    manual: { button: "Measure again now", pending: "Starting …", started: "Extra measurement running. The results will appear in a few minutes." },
    notMeasured: "not measured",
    pillars: {
      mentions: { text: "How often and how high up the AI names your brand when people ask for providers.", missing: "Not measured yet." },
      citations: { text: "How often the AI cites your website, your LinkedIn page or your own sources.", missing: "Not measured yet." },
      sentiment: { text: "How positively the AI talks about your brand.", missing: "Measurable once the AI names your brand." },
      google: { text: "What people find when they google your brand.", missing: "No Google measurement yet." },
    },
    runningTitle: "The first measurement is running",
    runningText: "Halo is asking the AI systems right now. Reload the page in a few minutes.",
    emptyTitle: "No measurement yet",
    emptyText: "Halo measures your brand automatically. The result appears here once the first measurement is done.",
    sov: {
      eyebrow: "Share of voice",
      title: "How often the AI names you – and how often your competitors",
      text: "Your share of all mentions on questions without your brand name. Not part of the Halo Score.",
      you: "Your brand",
      empty: "No mentions yet – neither of you nor of your competitors.",
      noCompetitors: "No competitors yet. Confirm suggestions or add your own.",
      suggested: "Calculated against Halo's suggestions. Confirm your competitors so the comparison fits.",
      edit: "Edit competitors →",
      mentions: n => `${n} ${n === 1 ? "mention" : "mentions"}`,
    },
    ambassadors: {
      eyebrow: "Ambassadors",
      title: "Does the AI name your people together with the brand?",
      text: "People who belong to this brand. Halo counts how often the AI names them and mentions the brand as well.",
      empty: "No person assigned yet. You can assign a person to this brand in the person's settings.",
      assign: "Assign a person →",
      together: "together with the brand",
      notMentioned: "The AI doesn't name this person yet.",
      noData: "No measurement with the new method yet.",
      ofAnswers: (t, m) => `${t} of ${m} mentions`,
    },
    steps: {
      title: "Your next steps",
      items: {
        competitors: { title: "Confirm your competitors", text: "Only with your real competitors does share of voice show where you stand." },
        own_sources: { title: "Add your own sources", text: "Enter your website, LinkedIn page and other own pages so Halo can recognise citations." },
        mentions: { title: "Appear in comparisons and lists", text: "AI names brands that appear in comparison articles, rankings and industry directories. Get listed and mentioned there." },
        citations: { title: "Citable content on your own website", text: "Clear answers to typical customer questions, prices, facts and FAQs make your pages a source the AI cites." },
        reviews: { title: "Look after review sites", text: "AI often draws on Trustpilot, Google reviews or industry portals. Recent, good reviews strengthen mentions and tone." },
        share: { title: "Close the gap to your competitors", text: "Check the prompts where competitors are named and you aren't. That's where content or mentions are missing." },
        sentiment: { title: "Improve the tone of the answers", text: "Read in the prompts what the AI sees critically and address those points on your website and in reviews." },
      },
      settings: "Go to settings →",
    },
    pdf: "PDF report",
  },
  settings: {
    eyebrow: "Settings",
    title: "Brand and categories",
    text: "Changes apply from the next measurement.",
    brandName: "Brand name",
    aliases: "Other spellings",
    aliasesHelp: "Separated by commas, up to five. Halo also recognises your website's domain.",
    website: "Website",
    linkedin: "LinkedIn company page",
    ownSources: "Other own sources",
    ownSourcesHelp: "One address per line, e.g. blog, press page or a profile on an industry portal. If the AI cites these pages, it counts as a citation.",
    industry: "Industry",
    market: "Region",
    save: "Save",
    saving: "Saving …",
    saved: "Saved.",
    competitorsTitle: "Competitors",
    competitorsText: "Halo calculates your share of voice against these brands. Up to eight.",
    competitorPlaceholder: "Add a competitor",
    add: "Add",
    remove: name => `Remove ${name}`,
    empty: "No competitors confirmed yet.",
    suggestionsTitle: "Suggestions from the last measurement",
    accept: "Add",
    acceptAll: "Add all",
    topicsTitle: "Categories",
    topicsText: "What your brand should be recommended for.",
    topicPlaceholder: "New category",
    deleteTopic: "Delete",
    deleteTopicConfirm: name => `Delete the category “${name}”? Previous measurements are kept.`,
    activeOf: (n, max) => `${n} of ${max}`,
  },
  personBrand: {
    title: "Belongs to brand",
    text: "Assign the person to a brand in your account. The brand then shows how often the AI names both together.",
    none: "No brand",
    save: "Save",
    saved: "Saved.",
  },
}

const fr: BrandTexts = {
  dateLocale: "fr-FR",
  kind: {
    title: "Que voulez-vous mesurer ?",
    sub: "Vous pourrez ajouter d'autres personnes ou marques plus tard.",
    person: { title: "Une personne", text: "Cette personne est-elle citée comme experte lorsque l'on interroge les systèmes d'IA ?" },
    brand: { title: "Une marque", text: "Votre marque ou votre entreprise est-elle recommandée lorsque les clients interrogent les systèmes d'IA ?" },
  },
  wizard: {
    steps: ["Marque", "Région", "Catégorie", "Concurrents"],
    brandTitle: "Quelle marque Halo doit-il mesurer ?",
    brandSub: "Halo vérifie si ChatGPT, Gemini et Perplexity citent votre marque et reprennent vos pages comme source.",
    brandName: "Nom de la marque",
    brandNamePlaceholder: "p. ex. Lumara Énergie",
    aliases: "Autres orthographes (facultatif)",
    aliasesHelp: "Séparées par des virgules, p. ex. « Lumara, Lumara Énergie SAS ». Cinq au maximum.",
    website: "Site web (recommandé)",
    linkedin: "Page entreprise LinkedIn (facultatif)",
    industry: "Secteur (recommandé)",
    industryPlaceholder: "p. ex. fournisseur d'énergie",
    marketTitle: "Où Halo doit-il mesurer ?",
    marketSub: "L'IA est interrogée comme le font les clients de cette région.",
    languages: { de: "allemand", en: "anglais" },
    markets: { dach: "DACH", us: "États-Unis", uk: "Royaume-Uni", eu: "Europe (anglais)", ca: "Canada", au: "Australie", global: "Monde entier" },
    topicTitle: "Dans quelle catégorie ?",
    topicSub: max =>
      `Pour quoi votre marque doit-elle être recommandée ? Par exemple un produit, un service ou un secteur. ${max === 1 ? "Le GEO-Check gratuit mesure une catégorie." : `Jusqu'à ${max} catégories.`}`,
    topicPlaceholder: "Saisissez une catégorie et appuyez sur Entrée",
    topicSuggestions: ["Électricité verte", "Expertise comptable", "Logiciel CRM", "Recrutement", "Boutique de meubles en ligne"],
    removeAria: name => `Retirer ${name}`,
    competitorsTitle: "Face à qui êtes-vous ?",
    competitorsSub: "Halo affiche votre part de voix : combien de fois l'IA vous cite par rapport à ces concurrents. Retirez ce qui ne convient pas et ajoutez ce qui manque.",
    competitorsLoading: "Halo cherche des concurrents pertinents …",
    competitorsNone: "Aucune suggestion n'a pu être chargée pour le moment. Ajoutez vous-même vos principaux concurrents ou passez cette étape.",
    competitorPlaceholder: "Saisissez un concurrent et appuyez sur Entrée",
    competitorAdd: "Ajouter",
    back: "← Retour",
    next: "Suivant →",
    submit: "Mesurer maintenant →",
    submitting: "Création en cours …",
  },
  errors: {
    brand_name: "Indiquez le nom de la marque.",
    brand_name_long: "Le nom de la marque est trop long.",
    aliases_many: "Cinq autres orthographes au maximum.",
    website: "Vérifiez l'adresse du site web.",
    linkedin: "Indiquez l'adresse de la page entreprise LinkedIn (linkedin.com/company/…).",
    market: "Choisissez une région.",
    topic: "Indiquez au moins une catégorie.",
    competitors_many: "Huit concurrents au maximum.",
    auth: "Merci de vous reconnecter.",
    account_ready: "Votre compte est déjà configuré.",
    limit: "Votre offre ne permet pas d'ajouter une autre marque. Halo Plus couvre davantage de marques – disponible dans Compte.",
    not_allowed: "Les marques ne sont pas encore activées pour votre compte.",
    create_failed: "La marque n'a pas pu être créée. Veuillez réessayer.",
    not_found: "Marque introuvable.",
    topic_limit: "Votre offre ne permet pas d'autres catégories. Halo Plus en couvre davantage.",
    topic_exists: "Cette catégorie existe déjà.",
    save_failed: "Impossible d'enregistrer.",
  },
  progress: {
    title: brand => `Halo mesure ${brand}`,
    sub: "Cela prend généralement deux à quatre minutes. Vous pouvez laisser la page ouverte.",
    hints: [
      "Halo pose à ChatGPT, Gemini et Perplexity les questions que vos clients posent dans votre catégorie – le plus souvent sans le nom de votre marque.",
      "L'IA cherche sur le web, comme pour de vraies requêtes. Halo compte si votre marque est citée et à quelle place.",
      "L'IA cite-t-elle votre site, votre page LinkedIn ou des sites d'avis ? Cela compte comme citations dans le score.",
      "La part de voix montre combien de fois vous êtes cité par rapport à vos concurrents.",
      "Un premier score faible est normal : beaucoup de marques apparaissent encore peu dans les réponses de l'IA.",
    ],
    elapsed: s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min`,
    phases: { prompts: "Préparer les questions", answers: "Recueillir les réponses de l'IA", score: "Calculer le score" },
    doneTitle: "La première mesure est prête.",
    failedTitle: "La mesure n'a pas fonctionné",
    failedText: "Aucun modèle d'IA n'a pu répondre pour le moment. Vos informations sont enregistrées et Halo mesurera à nouveau automatiquement.",
    toScore: "Voir le Halo Score →",
    slow: "Cela prend plus de temps que d'habitude. Vous pouvez déjà aller sur la marque ; le résultat y apparaîtra dès qu'il sera prêt.",
  },
  list: {
    eyebrow: "Mesures",
    count: (p, b) => [p ? `${p} ${p === 1 ? "personne" : "personnes"}` : null, b ? `${b} ${b === 1 ? "marque" : "marques"}` : null].filter(Boolean).join(" · "),
    addPerson: "+ Personne",
    addBrand: "+ Marque",
    limitHint: "Davantage de marques ou de personnes avec Halo Plus.",
    person: "Personne",
    brand: "Marque",
    open: "Ouvrir →",
    noMeasurement: "Pas encore de mesure",
    topics: n => `${n} ${n === 1 ? "thème" : "thèmes"}`,
    account: "Compte",
    logout: "Se déconnecter",
    renameTeam: "Renommer",
    deletePerson: "Supprimer la personne",
    deleteBrand: "Supprimer la marque",
    deleteConfirm: name => `Supprimer ${name} avec toutes ses mesures ? Cette action est irréversible.`,
    deleting: "Suppression …",
  },
  shell: {
    eyebrow: "Marque",
    score: "Halo Score",
    prompts: "Prompts",
    sources: "Sources",
    steps: "Prochaines étapes",
    google: "Visibilité Google",
    partner: "Mise en œuvre par entrenous",
    settings: "Paramètres",
    account: "Compte",
    logout: "Se déconnecter",
    menuOpen: "Ouvrir le menu",
    menuClose: "Fermer le menu",
    switchAria: "Changer de mesure",
    measurements: "Toutes les mesures",
  },
  score: {
    eyebrow: "Halo Score · Marque",
    bandTitle: band => `La visibilité de votre marque dans l'IA est ${band}.`,
    measuredAt: date => `Mesuré le ${date} avec recherche web, comme le font les clients.`,
    nextAt: date => `Prochaine mesure le ${date}.`,
    nextSoon: "La prochaine mesure suivra sous peu.",
    googleShare: pct => `Google compte pour ${pct} %.`,
    manualDone: "La mesure supplémentaire de ce mois a déjà eu lieu.",
    manual: { button: "Mesurer à nouveau", pending: "Démarrage …", started: "Mesure supplémentaire en cours. Les résultats apparaîtront dans quelques minutes." },
    notMeasured: "non mesuré",
    pillars: {
      mentions: { text: "À quelle fréquence et à quelle place l'IA cite votre marque lorsqu'on lui demande des prestataires.", missing: "Pas encore mesuré." },
      citations: { text: "À quelle fréquence l'IA cite votre site, votre page LinkedIn ou vos propres sources.", missing: "Pas encore mesuré." },
      sentiment: { text: "À quel point l'IA parle positivement de votre marque.", missing: "Mesurable dès que l'IA cite votre marque." },
      google: { text: "Ce que l'on trouve en cherchant votre marque sur Google.", missing: "Pas encore de mesure Google." },
    },
    runningTitle: "La première mesure est en cours",
    runningText: "Halo interroge en ce moment les systèmes d'IA. Rechargez la page dans quelques minutes.",
    emptyTitle: "Pas encore de mesure",
    emptyText: "Halo mesure votre marque automatiquement. Le résultat apparaîtra ici dès que la première mesure sera terminée.",
    sov: {
      eyebrow: "Part de voix",
      title: "Combien de fois l'IA vous cite – et combien de fois vos concurrents",
      text: "Votre part de toutes les mentions sur des questions sans le nom de votre marque. Ne compte pas dans le Halo Score.",
      you: "Votre marque",
      empty: "Pas encore de mentions – ni de vous ni de vos concurrents.",
      noCompetitors: "Pas encore de concurrents. Confirmez des suggestions ou ajoutez les vôtres.",
      suggested: "Calculé par rapport aux suggestions de Halo. Confirmez vos concurrents pour une comparaison juste.",
      edit: "Modifier les concurrents →",
      mentions: n => `${n} ${n === 1 ? "mention" : "mentions"}`,
    },
    ambassadors: {
      eyebrow: "Ambassadeurs",
      title: "L'IA cite-t-elle vos collaborateurs avec la marque ?",
      text: "Personnes rattachées à cette marque. Halo compte combien de fois l'IA les cite en mentionnant aussi la marque.",
      empty: "Aucune personne rattachée pour l'instant. Vous pouvez rattacher une personne à cette marque dans ses paramètres.",
      assign: "Rattacher une personne →",
      together: "avec la marque",
      notMentioned: "L'IA ne cite pas encore cette personne.",
      noData: "Pas encore de mesure avec la nouvelle méthode.",
      ofAnswers: (t, m) => `${t} sur ${m} mentions`,
    },
    steps: {
      title: "Vos prochaines étapes",
      items: {
        competitors: { title: "Confirmer vos concurrents", text: "Seuls vos vrais concurrents permettent à la part de voix de montrer où vous en êtes." },
        own_sources: { title: "Indiquer vos propres sources", text: "Ajoutez votre site, votre page LinkedIn et d'autres pages à vous pour que Halo reconnaisse les citations." },
        mentions: { title: "Apparaître dans les comparatifs et les listes", text: "L'IA cite les marques présentes dans les comparatifs, classements et annuaires du secteur. Faites-vous référencer et mentionner." },
        citations: { title: "Des contenus citables sur votre site", text: "Des réponses claires aux questions des clients, des prix, des faits et une FAQ font de vos pages une source que l'IA cite." },
        reviews: { title: "Soigner les sites d'avis", text: "L'IA s'appuie souvent sur Trustpilot, les avis Google ou des portails spécialisés. Des avis récents et positifs renforcent mentions et ton." },
        share: { title: "Réduire l'écart avec vos concurrents", text: "Regardez dans les prompts où vos concurrents sont cités et pas vous. C'est là que manquent contenus ou mentions." },
        sentiment: { title: "Améliorer le ton des réponses", text: "Lisez dans les prompts ce que l'IA voit d'un œil critique et répondez-y sur votre site et dans les avis." },
      },
      settings: "Vers les paramètres →",
    },
    pdf: "Rapport PDF",
  },
  settings: {
    eyebrow: "Paramètres",
    title: "Marque et catégories",
    text: "Les modifications s'appliquent dès la prochaine mesure.",
    brandName: "Nom de la marque",
    aliases: "Autres orthographes",
    aliasesHelp: "Séparées par des virgules, cinq au maximum. Halo reconnaît aussi le domaine de votre site.",
    website: "Site web",
    linkedin: "Page entreprise LinkedIn",
    ownSources: "Autres sources propres",
    ownSourcesHelp: "Une adresse par ligne, p. ex. blog, espace presse ou profil sur un portail du secteur. Si l'IA cite ces pages, cela compte comme citation.",
    industry: "Secteur",
    market: "Région",
    save: "Enregistrer",
    saving: "Enregistrement …",
    saved: "Enregistré.",
    competitorsTitle: "Concurrents",
    competitorsText: "Halo calcule votre part de voix par rapport à ces marques. Huit au maximum.",
    competitorPlaceholder: "Ajouter un concurrent",
    add: "Ajouter",
    remove: name => `Retirer ${name}`,
    empty: "Aucun concurrent confirmé pour l'instant.",
    suggestionsTitle: "Suggestions de la dernière mesure",
    accept: "Ajouter",
    acceptAll: "Tout ajouter",
    topicsTitle: "Catégories",
    topicsText: "Ce pour quoi votre marque doit être recommandée.",
    topicPlaceholder: "Nouvelle catégorie",
    deleteTopic: "Supprimer",
    deleteTopicConfirm: name => `Supprimer la catégorie « ${name} » ? Les mesures précédentes sont conservées.`,
    activeOf: (n, max) => `${n} sur ${max}`,
  },
  personBrand: {
    title: "Rattachée à la marque",
    text: "Rattachez la personne à une marque de votre compte. La marque montre alors combien de fois l'IA cite les deux ensemble.",
    none: "Aucune marque",
    save: "Enregistrer",
    saved: "Enregistré.",
  },
}

export const BRAND_TEXTS: Record<Locale, BrandTexts> = { de, en, fr }

/** Score-Band (lib/halo/score.ts → BANDS, deutsch) in der Sprache der Oberfläche, klein geschrieben. */
const BAND_LABELS: Record<Locale, Record<string, string>> = {
  de: {},
  en: { "nicht sichtbar": "not visible", aufbauend: "emerging", etabliert: "established", dominant: "dominant" },
  fr: { "nicht sichtbar": "invisible", aufbauend: "en progression", etabliert: "établie", dominant: "dominante" },
}

export function bandLabel(label: string, locale: Locale): string {
  const key = label.toLowerCase()
  return BAND_LABELS[locale][key] ?? key
}

export function formatToolDate(iso: string | null, locale: Locale): string {
  if (!iso) return "–"
  return new Date(iso).toLocaleDateString(BRAND_TEXTS[locale].dateLocale, { day: "2-digit", month: "2-digit", year: "numeric" })
}
