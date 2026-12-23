// En-têtes de sécurité : mêmes valeurs dans _headers et dans la fonction Cloudflare, et rien de cassé dans les réponses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ENTETES, POLITIQUE_COMPLETE, avecEntetes } from "../serveur/entetes.js";

const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("_headers et serveur/entetes.js : mêmes en-têtes, dans les limites de Cloudflare", () => {
  const lignes = lire("_headers").split("\n").filter(l => l && !l.startsWith("#"));
  assert.equal(lignes[0], "/*");
  assert.deepEqual(Object.fromEntries(lignes.slice(1).map(l => { const [n, ...v] = l.trim().split(": "); return [n, v.join(": ")]; })), ENTETES);
  assert.ok(lignes.every(l => l.length <= 2000));
});

test("les 4 protections attendues", () => {
  assert.match(ENTETES["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.equal(ENTETES["X-Frame-Options"], "DENY");
  assert.equal(ENTETES["X-Content-Type-Options"], "nosniff");
  assert.equal(ENTETES["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.ok(!/unsafe-eval|script-src[^;]*unsafe-inline/.test(POLITIQUE_COMPLETE));
});

test("réponses de la fonction : contenu, statut, cookies et cache gardés ; redirection et 304 comprises", async () => {
  const page = avecEntetes(new Response("bonjour", { status: 200, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } }));
  assert.equal(await page.text(), "bonjour");
  assert.equal(page.headers.get("Cache-Control"), "private, no-store");
  for (const [n, v] of Object.entries(ENTETES)) assert.equal(page.headers.get(n), v);
  const renvoi = avecEntetes(new Response(null, { status: 302, headers: { Location: "https://decrypte-ton-fonds.fr/compte.html" } }));
  assert.deepEqual([renvoi.status, renvoi.headers.get("Location")], [302, "https://decrypte-ton-fonds.fr/compte.html"]);
  assert.equal(avecEntetes(new Response(null, { status: 304 })).status, 304);
  assert.match(lire("functions/_middleware.js"), /avecEntetes\(await controlerAcces\(/);
});

test("politique complète : chaque service appelé par le navigateur y figure", () => {
  const js = readdirSync(new URL("../js/", import.meta.url)).filter(f => f.endsWith(".js")).map(f => lire(`js/${f}`)).join("\n");
  for (const service of ["geco.amf-france.org", "data-api.ecb.europa.eu", "njykqalgjwhcuosrpaje.supabase.co", "challenges.cloudflare.com"])
    assert.ok(js.includes(service) && POLITIQUE_COMPLETE.includes(`https://${service}`), service);
});
