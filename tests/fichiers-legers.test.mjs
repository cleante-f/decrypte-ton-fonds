// Fichiers légers des pages (scripts/construire_fichiers_legers.mjs) : mêmes données que data/annuaire.js, firds.js et identite.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { fichiersLegers, lireDonnees } from "../scripts/construire_fichiers_legers.mjs";

const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const D = lireDonnees();
const FICHIERS = fichiersLegers(D);

test("fichiers publiés à jour (sinon : node scripts/construire_fichiers_legers.mjs)", () => {
  for (const [chemin, texte] of Object.entries(FICHIERS)) assert.ok(lire(chemin) === texte, `${chemin} n'est pas à jour`);
  assert.equal(readdirSync(new URL("../data/identite/", import.meta.url)).filter(f => f.endsWith(".js")).length, 65);
});

test("annuaire des pages : exactement les mêmes lignes, dans le même ordre", () => {
  const c = vm.createContext({});
  vm.runInContext(FICHIERS["data/annuaire-pages.js"], c);
  assert.ok(vm.runInContext("JSON.stringify(ANNUAIRE)", c) === JSON.stringify(D.annuaire));
  assert.equal(vm.runInContext("ANNUAIRE_DATE", c), D.date);
});

// Page du navigateur : charge les morceaux comme le site
function page({ complet = false, casse = () => false } = {}) {
  const charges = [];
  const c = vm.createContext({ console: { ...console, warn() {} }, setTimeout, clearTimeout, charges });
  for (const f of ["js/outils.js", "js/geco.js", "js/zones.js", "js/affichage.js", "js/glossaire.js", "js/style.js", "js/fiche-auto.js", "js/alternatives.js"])
    vm.runInContext(lire(f), c, { filename: f });
  if (complet) for (const f of ["data/firds.js", "data/identite.js"]) vm.runInContext(lire(f), c);
  else {
    c.__charger = src => {
      if (casse(src)) return Promise.reject(new Error("coupé"));
      if (!charges.includes(src)) { charges.push(src); vm.runInContext(FICHIERS[src], c); }
      return Promise.resolve();
    };
    vm.runInContext("chargerScript = src => __charger(src)", c);
  }
  return c;
}

test("chaque fonds étranger : même identité et même réponse « achetable en France » qu'avec les fichiers complets", async () => {
  const avant = page({ complet: true }), apres = page();
  const lignes = D.annuaire.filter(l => l[0] !== "G");
  const calcul = `(l => { const e = lireEntree(l), i = e.isins[0]; return JSON.stringify([identiteEsma(e, i), esmaDe(e, i), achetableEnFrance(e)]); })`;
  const fAvant = vm.runInContext(calcul, avant), fApres = vm.runInContext(calcul, apres), charger = vm.runInContext("l => chargerIdentite(lireEntree(l))", apres);
  let differents = 0;
  for (const l of lignes) { await charger(l); if (fAvant(l) !== fApres(l)) { differents++; if (differents < 3) console.error(l, fAvant(l), fApres(l)); } }
  assert.ok(lignes.length > 20000);
  assert.equal(differents, 0);
});

test("fonds français et américain : aucun morceau ; fonds R : la partie commune seule ; fonds étranger : la sienne", async () => {
  const c = page();
  const charger = e => vm.runInContext("chargerIdentite", c)(e);
  await charger({ source: "G", cmpId: 1, isins: ["FR0010135103"] });
  await charger({ source: "S", cmpId: 1, isins: [] });
  assert.equal(c.charges.length, 0);
  await charger({ source: "R", cmpId: 1, isins: [] });
  assert.deepEqual([...c.charges], ["data/identite/commun.js"]);
  await charger({ source: "E", cmpId: 0, isins: ["LU1681043599"] });
  assert.equal(c.charges.length, 2);
});

test("morceau introuvable : pas d'exception, la fiche se passe de ces lignes", async () => {
  for (const casse of [() => true, src => !src.includes("commun")]) {
    const c = page({ casse });
    const e = { source: "E", cmpId: 0, isins: ["LU1681043599"], nom: "x" };
    await vm.runInContext("chargerIdentite", c)(e);
    assert.equal(vm.runInContext("achetableEnFrance", c)(e), false);
  }
});

test("les pages ne chargent plus les fichiers complets", () => {
  for (const nom of ["decrypte", "performances", "simulateur"]) assert.ok(!/data\/(annuaire|firds|identite)\.js/.test(lire(`${nom}.html`)), nom);
});
