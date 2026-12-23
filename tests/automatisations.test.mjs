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

test("composants extérieurs figés sur une version exacte (empreinte complète), version lisible à côté", () => {
  let nb = 0;
  for (const f of FICHIERS) for (const [ligne, action] of lire(f).matchAll(/^\s*- uses: (\S+)(.*)$/gm)) {
    nb++;
    assert.match(action, /^[\w-]+\/[\w-]+@[0-9a-f]{40}$/, `${f} : ${action}`);
    assert.match(ligne, /# v\d+\.\d+\.\d+$/, `${f} : version à indiquer en commentaire`);
  }
  assert.ok(nb >= 18);
  assert.match(lire("supabase.yml"), /\n {10}version: \d+\.\d+\.\d+ /);
});

test("supabase.yml : clés données étape par étape, jamais à tout le travail", () => {
  const avant = lire("supabase.yml").split("    steps:")[0];
  assert.ok(!avant.includes("secrets.SUPABASE_ACCESS_TOKEN") && !avant.includes("secrets.SUPABASE_DB_PASSWORD"));
});

test("aucune tâche ne lance les tests de la vraie base", () => {
  for (const f of FICHIERS) assert.ok(!/run:.*test_supabase|TESTS_SUPABASE/.test(lire(f)), f);
});
