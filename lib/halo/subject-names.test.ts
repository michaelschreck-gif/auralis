import { test } from "node:test"
import assert from "node:assert/strict"
import {
  findNameIndex, mentionsAnyName, normalizeBrandInput, ownDomain, subjectDisplayName, subjectKind, subjectSearchNames,
} from "./subject-names.ts"

const person = { kind: "person" as const, first_name: "Maud", last_name: "Schock", brand_name: null }
const brand = {
  kind: "brand" as const, first_name: "", last_name: "", brand_name: "Lumara Energie",
  aliases: ["Lumara", "lumara energie"], website_url: "https://www.lumara-energie.de/kontakt",
}

test("Anzeigename: Person Vor- und Nachname, Marke Markenname", () => {
  assert.equal(subjectDisplayName(person), "Maud Schock")
  assert.equal(subjectDisplayName(brand), "Lumara Energie")
  assert.equal(subjectKind({}), "person")
  assert.equal(subjectKind(brand), "brand")
})

test("Suchnamen: Marke mit Schreibweisen und Domain, ohne Duplikate; Person nur der Name", () => {
  assert.deepEqual(subjectSearchNames(brand), ["Lumara Energie", "Lumara", "lumara-energie.de"])
  assert.deepEqual(subjectSearchNames({ ...person, aliases: ["MS"], website_url: "https://maud.de" }), ["Maud Schock"])
  assert.equal(ownDomain("kaputt"), null)
  assert.equal(ownDomain("entrenous.de"), "entrenous.de")
})

test("Namenssuche: Treffer als ganzes Wort, ohne Groß/Klein, mit Rechtsform und Domain", () => {
  const names = subjectSearchNames({ ...brand, brand_name: "entrenous", aliases: [], website_url: "https://entrenous.de" })
  assert.ok(mentionsAnyName("Empfehlenswert ist Entrenous GmbH aus Köln.", names))
  assert.ok(mentionsAnyName("Mehr unter https://www.entrenous.de/leistungen", names))
  assert.ok(mentionsAnyName("**ENTRENOUS** berät Unternehmen.", names))
})

test("Namenssuche: keine Treffer in Teilwörtern oder bei fremden Namen", () => {
  const names = ["entrenous"]
  assert.ok(!mentionsAnyName("Die Entrenousberatung ist neu.", names))
  assert.ok(!mentionsAnyName("Bei Nousentre gibt es das auch.", names))
  assert.ok(!mentionsAnyName("Anbieter: Accenture, McKinsey, BCG", names))
  // Zu kurze Namen zählen nie.
  assert.ok(!mentionsAnyName("Ein A und ein B", ["A"]))
})

test("Namenssuche: Leerzeichen im Namen passt auch zu Bindestrich, frühester Treffer zählt", () => {
  assert.ok(mentionsAnyName("Der Versorger Lumara-Energie bietet Ökostrom.", ["Lumara Energie"]))
  const text = "1. Stadtwerke\n2. Lumara\n3. Lumara Energie GmbH"
  assert.equal(findNameIndex(text, ["Lumara Energie", "Lumara"]), text.indexOf("Lumara"))
  assert.equal(findNameIndex("nichts", ["Lumara"]), -1)
})

test("Marke prüfen: Name Pflicht, Schreibweisen bereinigt und begrenzt", () => {
  const ok = normalizeBrandInput({ brandName: "  Lumara  Energie ", aliases: "Lumara, lumara energie, LUMARA, Lumara AG", industry: " Energie " })
  assert.deepEqual(ok, { ok: true, value: { brandName: "Lumara Energie", aliases: ["Lumara", "Lumara AG"], industry: "Energie" } })
  assert.equal(normalizeBrandInput({ brandName: " " }).ok, false)
  assert.equal(normalizeBrandInput({ brandName: "X".repeat(121) }).ok, false)
  assert.equal(normalizeBrandInput({ brandName: "Halo", aliases: ["a1", "a2", "a3", "a4", "a5", "a6"] }).ok, false)
})
