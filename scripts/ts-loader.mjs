// scripts/ts-loader.mjs
// Lässt Node die TypeScript-Quellen der App direkt ausführen (für Skripte in
// scripts/, nicht im Build): ergänzt fehlende Endungen (.ts/.tsx/index.ts)
// und löst den Pfad-Alias "@/" wie in tsconfig.json auf.
// Aufruf: node --experimental-strip-types --import ./scripts/ts-loader.mjs <skript.ts>

import { register } from "node:module"
import { existsSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))

function existingFile(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

export async function resolve(specifier, context, next) {
  let base = null
  if (specifier.startsWith("@/")) base = path.join(ROOT, specifier.slice(2))
  else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
  }
  const file = base && existingFile(base)
  return next(file ? pathToFileURL(file).href : specifier, context)
}

if (!process.env.__HALO_TS_LOADER) {
  process.env.__HALO_TS_LOADER = "1"
  register(import.meta.url)
}
