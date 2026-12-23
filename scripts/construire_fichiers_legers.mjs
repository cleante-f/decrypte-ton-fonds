/*
 * Fichiers légers pour les pages du site, tirés de data/annuaire.js, data/firds.js et data/identite.js (qui restent la référence
 * des autres scripts et ne sont plus chargés par les pages) :
 *   - data/annuaire-pages.js : le même ANNUAIRE, rangé par colonnes (environ 20 % de moins à télécharger), reconstruit à l'ouverture ;
 *   - data/identite/commun.js : ce qui vaut pour tous les fonds (noms, places de cotation, autorités, dates) ;
 *   - data/identite/00.js … 63.js : registres européens (FIRDS, BCE, GLEIF, ESMA) des fonds étrangers, un morceau par groupe de fonds.
 *     La fiche ne charge que le morceau de son fonds (chargerIdentite, js/fiche-auto.js) ; un fonds français n'en charge aucun.
 *
 * À relancer après chaque changement de ces trois fichiers (tests/fichiers-legers.test.mjs le vérifie). Sans réseau, 1 seconde.
 * Usage : node scripts/construire_fichiers_legers.mjs
 */
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ecrireSiChange, supprimerDisparues } from "./construire_pages.mjs";

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const ENTETE = "/* Généré par scripts/construire_fichiers_legers.mjs — ne pas modifier à la main. */\n";
const json = x => JSON.stringify(x);

// Règle de rangement partagée avec le navigateur
const site = vm.createContext({ console });
for (const f of ["js/geco.js", "js/fiche-auto.js"]) vm.runInContext(readFileSync(join(RACINE, f), "utf8"), site, { filename: f });
const [lireEntree, morceauIdentite, NB_MORCEAUX] = ["lireEntree", "morceauIdentite", "NB_MORCEAUX_IDENTITE"].map(n => vm.runInContext(n, site));

// Colonnes ; [2] vaut null quand elle répète [1] ; gestionnaires [4] et catégories [5] : numéros dans deux listes
export function annuaireCompact(annuaire, date) {
  const largeur = annuaire.length ? annuaire[0].length : 0;
  if (annuaire.some(l => l.length !== largeur || l[2] === null)) throw new Error("data/annuaire.js : lignes de forme inattendue");
  const colonnes = Array.from({ length: largeur }, (_, i) => annuaire.map(l => l[i]));
  colonnes[2] = annuaire.map(l => (l[2] === l[1] ? null : l[2]));
  const listes = {};
  for (const i of [4, 5]) {
    const numeros = new Map();
    colonnes[i] = colonnes[i].map(v => { if (!numeros.has(v)) numeros.set(v, numeros.size); return numeros.get(v); });
    listes[i] = [...numeros.keys()];
  }
  return `${ENTETE}const ANNUAIRE_DATE = ${json(date)};
const ANNUAIRE = (() => {
  const c = ${json(colonnes)}, noms = ${json(listes[4])}, categories = ${json(listes[5])};
  return c[0].map((_, i) => { const l = c.map(x => x[i]); if (l[2] === null) l[2] = l[1]; l[4] = noms[l[4]]; l[5] = categories[l[5]]; return l; });
})();
`;
}

// { commun: texte, morceaux: [texte…] }. Chaque morceau : [FIRDS.fonds, IDENTITE.fonds, IDENTITE.liquidite, IDENTITE.notifFR, IDENTITE.esmaFonds]
// réduits à ses fonds. parNom (fonds N) reste dans commun.
export function identiteEnMorceaux(annuaire, firds, identite) {
  const a = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const notifies = new Set(identite.notifFR || []);
  const morceaux = Array.from({ length: NB_MORCEAUX }, () => [{}, {}, {}, new Set(), {}]);
  for (const l of annuaire) {
    const e = lireEntree(l);
    if (e.source === "G" || e.source === "S") continue;
    const [f, bce, liquidite, notif, esma] = morceaux[morceauIdentite(e)];
    for (const isin of e.isins) {
      if (a(identite.liquidite, isin)) liquidite[isin] = identite.liquidite[isin];
      if (!a(firds.fonds, isin)) continue;
      f[isin] = firds.fonds[isin];
      const lei = firds.fonds[isin][0];
      if (a(identite.fonds, lei)) bce[lei] = identite.fonds[lei];
      if (notifies.has(lei)) notif.add(lei);
      if (a(identite.esmaFonds || {}, lei)) esma[lei] = identite.esmaFonds[lei];
    }
    const cle = e.source + e.cmpId;   // fonds N sans ISIN, rapproché par son nom
    if (e.source === "N" && a(identite.esmaFonds || {}, cle)) esma[cle] = identite.esmaFonds[cle];
  }
  const vides = { fonds: {}, liquidite: {}, notifFR: [], esmaFonds: {} };
  return {
    commun: `${ENTETE}var FIRDS = ${json({ ...firds, fonds: {} })};\nvar IDENTITE = ${json({ ...identite, ...vides })};\n`,
    morceaux: morceaux.map(m => `${ENTETE}(globalThis.MORCEAUX_IDENTITE = globalThis.MORCEAUX_IDENTITE || []).push(${json([m[0], m[1], m[2], [...m[3]].sort(), m[4]])});\n`)
  };
}

export function lireDonnees(racine = RACINE) {
  const c = vm.createContext({});
  for (const f of ["annuaire", "firds", "identite"]) vm.runInContext(readFileSync(join(racine, `data/${f}.js`), "utf8"), c, { filename: f });
  return JSON.parse(vm.runInContext("JSON.stringify({ annuaire: ANNUAIRE, date: ANNUAIRE_DATE, firds: FIRDS, identite: IDENTITE })", c));
}

// { chemin: contenu } de tous les fichiers légers
export function fichiersLegers({ annuaire, date, firds, identite }) {
  const { commun, morceaux } = identiteEnMorceaux(annuaire, firds, identite);
  return { "data/annuaire-pages.js": annuaireCompact(annuaire, date), "data/identite/commun.js": commun,
    ...Object.fromEntries(morceaux.map((m, i) => [`data/identite/${String(i).padStart(2, "0")}.js`, m])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fichiers = fichiersLegers(lireDonnees());
  const ecrits = Object.entries(fichiers).filter(([chemin, texte]) => ecrireSiChange(join(RACINE, chemin), texte)).length;
  supprimerDisparues(join(RACINE, "data/identite"), new Set(Object.keys(fichiers).map(c => c.slice("data/identite/".length))), /\.js$/);
  console.log(`${Object.keys(fichiers).length} fichiers légers (${ecrits} écrits)`);
}
