// Tâches GitHub (.github/workflows) : règles de sécurité vérifiées dans le texte des fichiers, sans réseau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const DOSSIER = new URL("../.github/workflows/", import.meta.url);
const lire = f => readFileSync(new URL(f, DOSSIER), "utf8");
const FICHIERS = readdirSync(DOSSIER).filter(f => f.endsWith(".yml"));

test("base des vrais comptes : déployée seulement depuis main (envoi et lancement à la main)", () => {
  const yml = lire("supabase.yml");
  assert.match(yml, /\n  push:\n    branches: \[main\]/);
  assert.match(yml, /\n    if: github\.ref == 'refs\/heads\/main'\n/);
  for (const f of FICHIERS.filter(f => f !== "supabase.yml")) assert.ok(!/supabase (db|functions|secrets|link)/.test(lire(f)), f);
});
