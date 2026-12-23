// Réglages d'une simulation enregistrée (js/projection.js, planEnregistre) : jamais de code venu de la base dans la page.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const c = vm.createContext({ console });
for (const f of ["js/outils.js", "js/projection.js"]) vm.runInContext(lire(f), c, { filename: f });
const { planEnregistre, pct } = c;
const DEFAUT = { capital: 10000, versement: 300, frequence: 1, augmentation: 0, annees: 10, debut: "2026-12", reinvestir: true, risque: "equilibre",
  inflation: null, fraisCourants: null, garde: 0, entree: 0, change: 0, courtageFixe: 0, courtagePct: 0, pays: "FR", enveloppe: "aucune", couple: false, primeActions: 4 };
const PROFILS = { prudent: {}, equilibre: {}, dynamique: {}, offensif: {} };
const relire = plan => ({ ...planEnregistre(plan, DEFAUT, PROFILS) });
const PIEGE = '4<img src=x onerror=alert(1)>';

test("réglages normaux repris tels quels : nombres, textes saisis, virgule, champ vidé", () => {
  const plan = { capital: "2500,5", versement: "", frequence: "3", augmentation: 1.5, annees: "15", reinvestir: false, risque: "offensif", inflation: "1.8",
    fraisCourants: "", garde: "0.6", entree: ".5", change: 0, courtageFixe: "1e2", courtagePct: "0,1", pays: "autre", enveloppe: "pea", couple: true, primeActions: "4.5" };
  assert.deepEqual(relire(plan), { ...DEFAUT, ...plan });
  assert.deepEqual(relire({ inflation: null, fraisCourants: null }), DEFAUT);
});

test("chaque réglage piégé reprend sa valeur par défaut ; réglages inconnus ignorés", () => {
  for (const mauvais of [PIEGE, {}, [PIEGE], { toString: "x" }, true, NaN, Infinity, "javascript:alert(1)", "9".repeat(60)])
    for (const cle of Object.keys(DEFAUT)) {
      if (mauvais === true && ["reinvestir", "couple"].includes(cle)) continue;
      assert.equal(relire({ [cle]: mauvais })[cle], DEFAUT[cle], `${cle} : ${String(JSON.stringify(mauvais))}`);
    }
  assert.equal(relire({ risque: "constructor" }).risque, "equilibre");
  assert.equal(relire({ frequence: 7 }).frequence, 1);
  assert.deepEqual(relire({ inconnu: PIEGE }), DEFAUT);
  for (const vide of [null, undefined, "texte", 3, []]) assert.deepEqual(relire(vide), DEFAUT);
});

test("pct : un texte est échappé, un nombre s'affiche comme avant", () => {
  assert.ok(!pct(PIEGE, 1).includes("<"));
  assert.equal(pct("4.5", 1), "4.5 %");
  assert.equal(pct(4.5, 1).replace(/\s/g, " "), "4,5 %");
  assert.equal(pct(null), "n.d.");
});

test("le simulateur relit les simulations enregistrées par ce contrôle", () => {
  const js = lire("js/simulateur.js");
  assert.ok(js.includes("planEnregistre(etat.plan, PLAN_DEFAUT, PROFILS_RISQUE)"));
  assert.ok(!js.includes("...(etat.plan"));
});
