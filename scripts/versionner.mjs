/*
 * Version des scripts et de la feuille de style dans les pages : « js/app.js?v=1a2b3c4d ».
 * Le navigateur garde ces fichiers 4 heures. Sans version, un visiteur récent recevrait les nouvelles pages avec les anciens scripts
 * (fiches vides, compte bloqué). La version est l'empreinte de tout js/ et css/ : une seule pour toutes les pages, car les fichiers
 * vont ensemble. js/mode-site.js et js/langue.js la transmettent aux fichiers de langue.
 *
 * À relancer après toute modification de js/ ou css/ (tests/versions.test.mjs le vérifie) :
 *   node scripts/versionner.mjs && node scripts/construire_pages.mjs
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ecrireSiChange } from "./construire_pages.mjs";

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));

export function versionDuSite(racine = RACINE) {
  const h = createHash("sha256");
  for (const dossier of ["css", "js"])
    for (const f of readdirSync(join(racine, dossier)).filter(n => /\.(js|css)$/.test(n)).sort()) h.update(`${dossier}/${f}\0`).update(readFileSync(join(racine, dossier, f))).update("\0");
  return h.digest("hex").slice(0, 8);
}

// Balises de la page qui chargent js/… ou css/… (pas data/ : ces fichiers changent chaque jour, leur forme reste la même)
export const versionnerPage = (html, version) =>
  html.replace(/(\b(?:src|href)=")((?:js|css)\/[^"?]+\.(?:js|css))(?:\?v=[0-9a-f]+)?"/g, (m, debut, chemin) => `${debut}${chemin}?v=${version}"`);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = versionDuSite();
  const pages = readdirSync(RACINE).filter(n => n.endsWith(".html"));
  const ecrites = pages.filter(n => { const p = join(RACINE, n); return ecrireSiChange(p, versionnerPage(readFileSync(p, "utf8"), version)); }).length;
  console.log(`version ${version} : ${ecrites} page(s) modifiée(s) sur ${pages.length}${ecrites ? " ; lance ensuite node scripts/construire_pages.mjs" : ""}`);
}
