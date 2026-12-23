// Base GECO de l'AMF en panne, muette ou partielle : délai maximal, et jamais « aucun DIC publié » sans l'avoir vérifié.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const PARTS = [{ isin: "FR0000000001", idInterne: 1, parId: 1, parNom: "A", parStatutCode: "VIV", documentEsEntities: [] }];
const ENTREE = { source: "G", cmpId: 1, prdId: 1, nom: "Fonds", isins: ["FR0000000001"] };
const ok = corps => ({ ok: true, status: 200, json: async () => corps, arrayBuffer: async () => new ArrayBuffer(0) });
// repondre(adresse) : réponse, promesse, ou exception
function page(repondre) {
  const c = vm.createContext({ console, setTimeout, clearTimeout, AbortController, fetch: async (url, o) => repondre(String(url), o) });
  for (const f of ["js/outils.js", "js/geco.js", "js/affichage.js", "js/fiche-auto.js"]) vm.runInContext(lire(f), c, { filename: f });
  return c;
}
const normal = url => ok(url.endsWith("/shares") ? PARTS : []);

test("GECO muette : abandon après le délai, et les appels suivants repartent", async () => {
  let muette = true, abandons = 0;
  const c = page((url, o) => { if (!muette) return ok([]); o.signal.addEventListener("abort", () => abandons++); return new Promise(() => {}); });
  vm.runInContext("DELAI_GECO = 30", c);
  const appels = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => c.gecoJson(`/${i}`)));
  assert.ok(appels.every(a => a.status === "rejected" && a.reason.message === "pas de réponse à temps"));
  assert.equal(abandons, 6);
  muette = false;
  assert.equal((await c.gecoJson("/x")).length, 0);
});

test("réponse commencée puis interrompue : le délai compte aussi la lecture", async () => {
  const c = page(() => ({ ok: true, status: 200, json: () => new Promise(() => {}) }));
  vm.runInContext("DELAI_GECO = 30", c);
  await assert.rejects(c.gecoJson("/x"), /pas de réponse à temps/);
});

test("réseau coupé : message en français ; maintenance (418) : message inchangé", async () => {
  await assert.rejects(page(() => { const e = new Error("Failed to fetch"); e.name = "TypeError"; throw e; }).gecoJson("/x"), e => e.message === "pas de réponse");
  await assert.rejects(page(() => ({ ok: false, status: 418 })).gecoJson("/x"), /maintenance/);
});

test("DIC : « aucun publié » seulement si GECO a donné la liste ; sinon panne, ou document illisible", async () => {
  const sans = await page(normal).chargerDonneesGeco(ENTREE, "FR0000000001");
  assert.equal(sans.sansDic, undefined);
  assert.ok(sans.erreurs.includes("aucun DIC publié dans GECO pour ce fonds"));
  const panne = await page(url => (url.includes("/document/") ? { ok: false, status: 500 } : normal(url))).chargerDonneesGeco(ENTREE, "FR0000000001");
  assert.equal(panne.sansDic, "panne");
  assert.ok(!panne.erreurs.join().includes("aucun DIC"));
  const illisible = await page(url => (url.includes("byCompart") ? ok([{ docTypeLib: "DIC PRIIPS", docName: "x", idInterne: 9 }]) : url.includes("/download/") ? { ok: false, status: 500 } : normal(url)))
    .chargerDonneesGeco(ENTREE, "FR0000000001");
  assert.equal(illisible.sansDic, "illisible");
});

test("textes de la fiche selon la raison, tous traduits en anglais", () => {
  const { sansDic } = page(normal);
  assert.equal(sansDic("SRI non disponible", {}, "aucun DIC n'est publié dans GECO pour ce fonds"), "SRI non disponible : aucun DIC n'est publié dans GECO pour ce fonds.");
  assert.match(sansDic("Frais non disponibles", { sansDic: "panne" }, "x"), /ne répond pas/);
  const anglais = lire("js/langue-en.js");
  for (const quoi of ["SRI non disponible", "Frais non disponibles"]) for (const raison of ["panne", "illisible"])
    assert.ok(anglais.includes(`"${sansDic(quoi, { sansDic: raison }, "")}": `), `${quoi}, ${raison}`);
});
