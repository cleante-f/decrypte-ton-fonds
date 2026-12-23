/*
 * Compare deux versions de data/annuaire.js avant d'en publier une nouvelle : combien de fonds et de pages apparaissent ou disparaissent.
 * Une page qui disparaît est perdue pour Google ; une source en panne donne une liste trop courte.
 * Usage : node scripts/comparer_annuaire.mjs <ancien annuaire.js> <nouveau annuaire.js>     (code 1 : à ne pas publier)
 */
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { fondsDesPages } from "./construire_pages.mjs";

const BAISSE_MAX = 0.02;   // part des fonds d'une source, ou des adresses de pages, qui peut disparaître d'une fois à l'autre
const NOMS = { G: "fonds français", E: "ETF étrangers", N: "étrangers vendus en France", U: "autres fonds cotés en Europe" };

// adresseDe : adresse de la page d'un fonds (js/adresses.js)
export function comparerAnnuaires(ancien, nouveau, adresseDe) {
  const erreurs = [], rapport = [];
  for (const [source, nom] of Object.entries(NOMS)) {
    const a = ancien.filter(l => l[0] === source).length, n = nouveau.filter(l => l[0] === source).length;
    rapport.push(`${nom} : ${a} → ${n}`);
    if (n < a * (1 - BAISSE_MAX)) erreurs.push(`${nom} : ${a - n} de moins (${a} → ${n}), source sans doute incomplète`);
  }
  const pages = l => new Set(fondsDesPages(l).map(adresseDe));
  const avant = pages(ancien), apres = pages(nouveau);
  const perdues = [...avant].filter(p => !apres.has(p)), neuves = [...apres].filter(p => !avant.has(p));
  rapport.push(`pages : ${avant.size} → ${apres.size} (${neuves.length} nouvelles, ${perdues.length} disparues)`);
  if (perdues.length > avant.size * BAISSE_MAX) erreurs.push(`${perdues.length} adresses de pages disparaîtraient`);
  return { erreurs, rapport, perdues, neuves };
}

function lire(fichier) {
  const c = vm.createContext({});
  vm.runInContext(readFileSync(fichier, "utf8"), c);
  return JSON.parse(vm.runInContext("JSON.stringify(ANNUAIRE)", c));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const site = vm.createContext({ console });
  for (const f of ["js/geco.js", "js/style.js", "js/adresses.js"]) vm.runInContext(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), site);
  const { erreurs, rapport, perdues } = comparerAnnuaires(lire(process.argv[2]), lire(process.argv[3]), vm.runInContext("adresseFonds", site));
  console.log(rapport.join("\n"));
  if (perdues.length) console.log(`Exemples de pages disparues : ${perdues.slice(0, 10).join(", ")}`);
  for (const e of erreurs) console.log(`::error::${e}`);
  process.exit(erreurs.length ? 1 : 0);
}
