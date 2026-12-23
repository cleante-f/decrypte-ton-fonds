// Contrôle d'une nouvelle liste de fonds avant publication (scripts/comparer_annuaire.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { comparerAnnuaires } from "../scripts/comparer_annuaire.mjs";
import { lireDonnees } from "../scripts/construire_fichiers_legers.mjs";

const { annuaire } = lireDonnees();
const adresse = e => `${e.nom}-${e.isins[0]}`;

test("même liste : rien à signaler ; quelques fonds en moins : admis et comptés", () => {
  const r = comparerAnnuaires(annuaire, annuaire, adresse);
  assert.deepEqual([r.erreurs, r.perdues, r.neuves], [[], [], []]);
  const g = annuaire.filter(l => l[0] === "G" && l[7] && l[14]).slice(0, 20);
  const peu = comparerAnnuaires(annuaire, annuaire.filter(l => !g.includes(l)), adresse);
  assert.deepEqual(peu.erreurs, []);
});

test("source vide ou très incomplète : refusé", () => {
  for (const source of ["G", "E", "N", "U"]) {
    const r = comparerAnnuaires(annuaire, annuaire.filter((l, i) => l[0] !== source || i % 10), adresse);
    assert.ok(r.erreurs.some(e => /incomplète/.test(e)), source);
  }
});

test("noms tous changés (adresses changées) : refusé", () => {
  const r = comparerAnnuaires(annuaire, annuaire.map(l => Object.assign([...l], { 3: l[3] + " X" })), adresse);
  assert.ok(r.erreurs.some(e => /adresses de pages/.test(e)));
});
