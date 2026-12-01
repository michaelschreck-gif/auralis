# Halo Tracking 2.0 – Prompts, Mentions, Citations, Sentiment

Stand: 01.12.2026 · Michael · Original: https://claude.ai/artifact/8jHdo3xeAtPnGYNLbSW3h9

Halo misst künftig auf einem festen Prompt-Set, das Nutzer sehen und auswählen, und bewertet jede KI-Antwort nach Mentions, Citations und Sentiment. Aus diesen drei Werten entsteht der Halo Score.

Anlass ist der Podcast [GEO-Strategie: Was wirklich funktioniert](https://podcasts.apple.com/eg/podcast/geo-strategie-was-wirklich-funktioniert-mit-magdalena/id1449948116?i=1000802162369) (OMR Education, Folge 443, mit Magdalena Mues von Claneo, 16.11.2026). Kernpunkte daraus: ein Set aus Prompts mit und ohne Markennamen, Tracking über Mentions, Citations und Sentiment, und nicht nur KI-Traffic zählen.

**Vorschlag auf einen Blick**

- Prompts werden pro Thema vorgeschlagen, ausgewählt und dann fest gemessen.
- Gemessen wird mit Websuche, damit es Quellen gibt und die Antworten dem entsprechen, was Nutzer sehen.
- Halo Score = Mentions 50 % · Citations 30 % · Sentiment 20 %.
- Google: im Check nicht mehr im Score; in Halo Plus bleibt die Google-Messung als eigener Anteil drin.
- Umsetzung in drei Etappen, die alte Messung läuft bis zum Umstieg weiter.

## Heute: wie Halo misst

Halo misst Nennungen gut, Quellen und Ton aber kaum, und die Fragen sind für Nutzer unsichtbar. Stand des Codes vom 01.12.2026:

| Baustein | Heute | Lücke |
| --- | --- | --- |
| Prompts | Aus Vorlagen pro Thema erzeugt (`lib/auralis/query-matrix.ts`), Check 5 Fragen × 1 Runde, bezahlt 7 × 2 | Nutzer sehen und wählen sie nicht; Set hängt an der Messtiefe, Messungen nur bedingt vergleichbar |
| Mentions | Name als ganzes Wort, Position in Listen, Unternehmen mitgenannt | Kein Anteil gegenüber Wettbewerbern pro Prompt |
| Citations | Nur Links, die zufällig im Antworttext stehen | GPT-4o, Gemini, Claude antworten ohne Websuche aus dem Gedächtnis; Perplexitys Quellenliste wird nicht ausgewertet |
| Sentiment | Wortliste („führend“, „Experte“ gegen „umstritten“) | Grob, auf Englisch und Französisch noch schwächer |
| Halo Score | KI 50 % · Google 30 % · Wahrnehmung 20 % | Quellen zählen gar nicht; Google-SEO-Werte wiegen schwer |

Folge: Die Messung weicht von dem ab, was Nutzer in ChatGPT oder Gemini sehen – dort wird inzwischen meist im Web gesucht und mit Quellen geantwortet.

## Prompt-Set

Jedes Thema bekommt ein festes Set aus Prompts, das Halo vorschlägt und der Nutzer bearbeiten kann; gemessen wird immer genau dieses Set.

**Zwei Arten von Prompts**

- **Ohne Namen (non-branded):** wie echte Menschen suchen, z. B. „Wen empfiehlst du als Speaker für KI im Mittelstand?“ Zeigt, ob man überhaupt genannt wird.
- **Mit Namen (branded):** z. B. „Wer ist Lena Brandt?“, „Was hält man von Lumara Energie?“ Zeigt, was die KI über einen sagt und auf welche Quellen sie sich stützt.

Anteil im Vorschlag: etwa 70 % ohne, 30 % mit Namen. Die Sichtbarkeit zählt nur auf Prompts ohne Namen; bei Prompts mit Namen zählen Citations und Sentiment.

**Ablauf**

1. Beim Anlegen eines Themas erzeugt ein KI-Modell Vorschläge (Check: 10, Halo Plus: bis zu 40 je Thema) aus Thema, Rolle, Unternehmen und Markt, gemischt nach Absicht (Empfehlung, Vergleich, Expertensuche, Entscheider).
2. Halo wählt davon automatisch so viele, wie der Tarif erlaubt.
3. Mit Halo Plus kann der Nutzer Prompts tauschen, umformulieren oder eigene ergänzen.
4. Ein geänderter Prompt startet seine eigene Zeitreihe neu; die anderen laufen weiter. Gemessen wird in Check und Halo Plus einmal im Monat.

**Stabilität:** Das Set ist gespeichert (eigene Tabelle `prompts` je Thema), nicht bei jeder Messung neu gewürfelt. Wettbewerber werden pro Prompt mitgezählt, damit ein Anteil (Share of Voice) entsteht.

**Im Gratis-Check** bleibt alles automatisch: Nutzer sehen ihre Prompts, können sie aber nicht ändern. So bleibt der Einstieg so einfach wie heute.

## Messung mit Websuche

Jeder Prompt wird bei vier Modellen mit eingeschalteter Websuche gestellt; so entstehen Quellenlisten und Antworten, wie Nutzer sie sehen.

| Modell | Websuche über | Liefert Quellen | Hinweis |
| --- | --- | --- | --- |
| ChatGPT | OpenAI Web-Search-Tool | ja, als Zitate im Text | günstiger mit Reasoning-Modellen (s. Kosten) |
| Gemini | Grounding mit Google Search | ja, Grounding-Metadaten | Gemini 3: 5.000 Prompts/Monat frei |
| Perplexity | Agent API, `web_search` | ja, `search_results` | **Alte Sonar-Schnittstelle seit 27.09.2026 abgekündigt** – Umstieg nötig |
| Claude | Web-Search-Tool | ja, Zitate mit URL | nur Halo Plus |
| Google KI-Übersicht | bestehende Google-Messung (DataForSEO) | ja | kein Zusatzaufwand |

**Eine Runde statt zwei:** Antworten mit Websuche schwanken weniger als aus dem Gedächtnis. Das halbiert die Kosten gegenüber heute.

**Markt und Sprache:** Prompts in der Sprache des Markts, Websuche mit Land (bei OpenAI `user_location`).

Quellen: [OpenAI Pricing](https://developers.openai.com/api/docs/pricing?latest-pricing-expanded=true), [Gemini Pricing](https://ai.google.dev/gemini-api/docs/pricing), [Perplexity Pricing](https://docs.perplexity.ai/docs/getting-started/pricing), [Perplexity: Migration von Sonar](https://docs.perplexity.ai/docs/sonar/models/sonar-reasoning-pro), [Claude Pricing](https://platform.claude.com/docs/en/about-claude/pricing).

## Kennzahlen

Jede Antwort (ein Prompt bei einem Modell) bekommt drei Werte; ein Thema ist der Durchschnitt über seine Prompts und Modelle.

| Kennzahl | Gemessen an | Wert je Antwort | Wert je Thema (0–100) |
| --- | --- | --- | --- |
| **Mentions** | Prompts ohne Namen | genannt ja/nein, Platz in der Liste | Anteil der Antworten mit Nennung, gewichtet nach Platz (1. Platz = 1,0, ab Platz 5 = 0,4) |
| **Citations** | alle Prompts | Quellen der Antwort; eigene Quelle zitiert ja/nein | Anteil der Antworten, die mindestens eine eigene Quelle zitieren |
| **Sentiment** | Antworten, die die Person nennen | positiv / neutral / negativ + ein Satz Begründung | positiv = 100, neutral = 60, negativ = 0, gemittelt |

**Eigene Quellen** = Website, LinkedIn-Profil und weitere Profile, die der Nutzer in den Einstellungen hinterlegt (neues Feld), plus die Firmen-Website. Halo vergleicht über die Domain bzw. das Profil.

**Fremde Quellen** werden gezählt und nach Art gruppiert (Fachmedien, Reddit, YouTube, Wikipedia, Wettbewerber-Websites). Sie zeigen, wo man vorkommen müsste – die Grundlage für Maßnahmen.

**Sentiment** bewertet ein günstiges Modell (z. B. Claude Haiku) mit festem Prüfschema statt der heutigen Wortliste. Die Wortliste bleibt als Ersatz, falls das Modell ausfällt.

**Zusatzwerte (nicht im Score):** Share of Voice gegenüber Wettbewerbern, Unternehmen mitgenannt, häufigste fremde Quellen.

## Neuer Halo Score

KI-Score = 0,5 × Mentions + 0,3 × Citations + 0,2 × Sentiment

- **Warum diese Gewichte:** Genannt zu werden ist die Voraussetzung für alles andere (50 %). Zitierte eigene Quellen sind der Hebel, den man selbst beeinflusst (30 %). Der Ton verfeinert (20 %).
- **Ohne Nennung kein Sentiment:** Nennt keine Antwort die Person, zählt Sentiment nicht als 0, sondern fällt weg; sein Gewicht geht auf die beiden anderen über.
- **Google:** Im Check zählt Google nicht zum Score (Halo Score = KI-Score). In Halo Plus: Halo Score = 0,8 × KI-Score + 0,2 × Google-Score. Die KI-Übersicht von Google zählt in Halo Plus zusätzlich als Modell in Mentions und Citations. Beim Wechsel vom Check zu Halo Plus erklärt die Score-Seite, warum sich der Wert verschiebt.
- **Bänder bleiben:** Nicht sichtbar / Aufbauend / Etabliert / Dominant, Grenzen werden nach den ersten echten Daten geprüft.

**Übergang:** Der neue Score ist mit dem alten nicht vergleichbar. Der Verlauf beginnt mit dem Umstieg neu, alte Werte bleiben als „Messmethode bis Dezember 2026“ sichtbar. Brief und Score-Seite sagen das einmal deutlich.

## Kosten und Grenzen je Tarif

Mit 10 Prompts im Check kostet eine Messung etwa 0,32 $. 100 Prompts in Halo Plus monatlich bei vier Modellen: rund 4,40 $ im Monat.

**Kosten je Antwort (Schätzung, USD)**

| Modell | Websuche | Tokens (geschätzt) | je Antwort |
| --- | --- | --- | --- |
| ChatGPT (Reasoning-Mini-Modell) | 10 $ / 1.000 Aufrufe | ~0,002 | ~0,012 |
| Gemini 3 Flash | 14 $ / 1.000 Suchen, 5.000/Monat frei | ~0,001 | ~0,015 |
| Perplexity (Agent API) | 2,50 $ / 1.000 Aufrufe | ~0,002 | ~0,005 |
| Claude Haiku | 10 $ / 1.000 Suchen | ~0,002 | ~0,012 |
| Sentiment-Bewertung (Haiku) | – | ~0,0005 | ~0,0005 |

Ein Prompt bei ChatGPT, Gemini und Perplexity kostet so rund 0,032 $, mit Claude rund 0,044 $. Die KI-Übersicht von Google läuft über die bestehende DataForSEO-Messung.

**Grenzen (entschieden)**

| Tarif | Prompts | Modelle | Rhythmus | Kosten (geschätzt) |
| --- | --- | --- | --- | --- |
| Check | 10 je Thema, fest | ChatGPT, Gemini, Perplexity | einmal + monatlich | ~0,32 $ je Messung |
| Halo Plus | 100 insgesamt, wählbar | + Claude, + Google | monatlich, alle | ~4,40 $ im Monat |
| Teams/Agenturen | nach Angebot | alle | nach Angebot | ~0,19 $ je Prompt und Monat (wöchentlich) |

**Geprüfte Varianten für Halo Plus**

| Variante | So läuft es | Kosten im Monat (geschätzt) |
| --- | --- | --- |
| A: Kern + Rotation | 25 Kern-Prompts wöchentlich, die übrigen 75 einmal im Monat | ~8 $ |
| B: Monatlich + Top 10 | alle 100 einmal im Monat, die 10 wichtigsten wöchentlich | ~6 $ |
| C: Alle wöchentlich | Preis von Halo Plus anheben | ~19 $ |

**Entschieden (01.12.2026):** Alle Prompts werden einmal im Monat gemessen, in Check und Halo Plus. 100 Prompts × 4 Modelle kosten rund 4,40 $ im Monat, plus wenige Cent für Google. Das passt zu 12 € (netto ~10 € nach USt, abzüglich Stripe-Gebühr ~0,40 €). Damit der Monat nicht leer wirkt: Hinweis auf das nächste Messdatum und eine begrenzte Nachmessung von Hand einmal im Monat in Halo Plus (die 20 wichtigsten Prompts, ohne Claude).

Annahmen: Tokens grob geschätzt, Gemini-Freikontingent nicht abgezogen. Vor dem Bau mit 50 echten Prompts nachmessen.

## Oberfläche

Die Score-Seite zeigt künftig die drei Kennzahlen und darunter, bei welchen Prompts man fehlt und welche Quellen die KI stattdessen nutzt.

- **Score-Seite:** Halo Score mit den drei Säulen Mentions, Citations, Sentiment (ersetzt KI / Google / Wahrnehmung).
- **Neue Seite „Prompts“:** jede Zeile ein Prompt, je Modell ein Haken (genannt), Platz, Ton; Klick zeigt die Antwort und ihre Quellen. Mit Halo Plus: Prompts tauschen und eigene ergänzen.
- **Neue Seite „Quellen“:** welche Seiten die KI zitiert, eigene markiert, fremde nach Art gruppiert.
- **Nächste Schritte aus den Daten statt allgemein:** z. B. „Bei 6 von 8 Prompts zitiert die KI das Fachportal X – dort einen Gastbeitrag platzieren“ oder „Deine Website wird nie zitiert – Expertenseite mit Thema und Unternehmen anlegen“. Jede Maßnahme nennt den Prompt und die Quelle, aus der sie folgt.
- **Umsetzung durch entrenous (nur im Tool):** Die Quellen-Lücken passen zu PR & Bühnen, Content & LinkedIn und Positionierung – die Anfrage nimmt Prompts und Quellen mit.
- **Brief:** neue oder verlorene Nennungen je Prompt, neue Quellen, Tonänderungen.
- **Demo und Webseite:** Demo zeigt danach Prompts und Quellen; die Webseite erklärt „Mentions, Citations, Sentiment“.

## Etappen und Risiken

Drei Etappen, jede hinter einer Freigabe: erst der Messkern im Schattenbetrieb, dann die Oberfläche, dann der Umstieg (alle Konten zum Stichtag, vorab angekündigt).

In Etappe 1 rechnet Halo den neuen Score nur mit, Nutzer sehen weiter den alten; umgestellt wird erst, wenn die Schattenwerte plausibel sind.

**Risiken**

- **Kosten:** Websuche ist teurer pro Antwort. Gegenmittel: feste Prompt-Grenzen, eine Runde, Kosten je Konto im Admin anzeigen.
- **Perplexity:** Die alte Sonar-Schnittstelle ist abgekündigt; ohne Umstieg auf die Agent API fällt Perplexity aus (aktuell ohnehin ohne Schlüssel in Vercel).
- **Score-Sprung:** Nutzer sehen andere Werte als vorher. Gegenmittel: klare Ankündigung, Archiv der alten Werte.
- **Antwortzeit:** Websuche dauert länger; der erste Check kann 60–90 Sekunden brauchen. Der Ladebildschirm fängt das ab.
- **Eigene Quellen fehlen:** Ohne hinterlegte Website und Profile ist Citations immer 0. Gegenmittel: im Assistenten danach fragen, LinkedIn als Mindestangabe.

## Entscheidungen (alle getroffen)

- [x] Gewichte: Mentions 50 · Citations 30 · Sentiment 20
- [x] Google: im Check raus aus dem Score, in Halo Plus 20 % (0,8 × KI + 0,2 × Google)
- [x] Grenzen: Check 10 Prompts, Halo Plus 100 Prompts
- [x] Claude: nur in Halo Plus
- [x] Umstieg: alle Konten gemeinsam zum Stichtag
- [x] Rhythmus: alles monatlich, Plus mit einer manuellen Nachmessung (20 Prompts, ohne Claude)

Kosten-Test vor dem Bau: 50 echte Prompts über alle Modelle, tatsächliche Kosten und Antwortzeit messen.
