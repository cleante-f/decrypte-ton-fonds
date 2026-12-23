/*
 * Les parcours essentiels, dans un vrai navigateur (Chromium piloté par Playwright) : accueil, recherche, fiche, simulateur
 * (et simulation enregistrée), connexion.
 * Aucun appel réel : le site est servi en local, et l'AMF (GECO), Supabase et Turnstile sont simulés ; tout autre service est coupé.
 *
 *   node tests/navigateur/parcours.mjs                        tous les parcours (code 1 si l'un échoue)
 *   node tests/navigateur/parcours.mjs --instantane <dossier> en plus, garde le contenu affiché (comparaison avant / après)
 *
 * Playwright n'est pas une dépendance du site : on prend celui de l'ordinateur (variable PLAYWRIGHT_DEPUIS = dossier qui contient
 * node_modules/playwright ; par défaut, le kit d'animation). S'il manque, le script le dit et sort avec le code 2.
 */
import http from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { ENTETES, POLITIQUE_COMPLETE } from "../../serveur/entetes.js";

export const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".json": "application/json", ".xml": "text/xml" };

export function chargerPlaywright() {
  const depuis = process.env.PLAYWRIGHT_DEPUIS || join(homedir(), "claude-animation-skills/kit");
  try { return createRequire(join(depuis, "package.json"))("playwright"); } catch (e) {
    console.error(`Playwright introuvable dans ${depuis} : parcours non lancés.`);
    process.exit(2);
  }
}

// Petit serveur, sur cet ordinateur seulement. La politique de sécurité complète y est APPLIQUÉE (en ligne, elle est d'abord en
// observation) : un script ou un service oublié fait échouer le parcours.
const STRICT = { ...ENTETES, "Content-Security-Policy": POLITIQUE_COMPLETE };
delete STRICT["Content-Security-Policy-Report-Only"];
export async function servir(entetes = () => STRICT) {
  const s = http.createServer((q, r) => {
    let chemin = decodeURIComponent(new URL(q.url, "http://x").pathname);
    if (chemin.endsWith("/")) chemin += "index.html";
    const f = resolve(RACINE, "." + chemin);
    if (!f.startsWith(RACINE + sep) || /[/\\]\.|mise-a-niveau/.test(f.slice(RACINE.length)) || !existsSync(f)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream", ...entetes(chemin) }).end(readFileSync(f));
  });
  await new Promise(ok => s.listen(0, "127.0.0.1", ok));
  return { port: s.address().port, fermer: () => s.close() };
}

// ---------- Faux services ----------
const FAUX_JETON = "faux-jeton-de-test";
// 10 ans de valeurs quotidiennes, toujours les mêmes
function fausseSerie() {
  const x = [], y = [];
  let v = 100;
  const d = new Date(Date.now() - 3650 * 864e5);
  for (let i = 0; i < 3650; i++, d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    v *= 1 + 0.0002 + 0.008 * Math.sin(i * 12.9898) * Math.cos(i * 4.1414);
    x.push(`${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`);
    y.push(Math.round(v * 100) / 100);
  }
  return { x, y };
}
const SERIE = fausseSerie();
export function fausseReponse(url, methode) {
  const json = (corps, status = 200) => ({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(corps) });
  if (methode === "OPTIONS") return json({});
  if (url.hostname === "geco.amf-france.org") {
    if (url.pathname.endsWith("/shares")) return json([{ isin: "FR0010135103", idInterne: 1, parId: 1, parNom: "Part A", parStatutCode: "VIV", parDateCreation: "1989-11-07", documentEsEntities: [] }]);
    if (url.pathname.includes("/funds/chart/")) return json(SERIE);
    if (url.pathname.includes("/vlsCouponsAndOst/")) return json({ netAssetValueDTO: [{ valuationDate: new Date().toISOString().slice(0, 10), quotationCurrency: "EUR", assetUnderManagementK: 5000000 }] });
    return json([]);
  }
  if (url.hostname.endsWith(".supabase.co")) {
    const user = { id: "00000000-0000-0000-0000-000000000001", email: "test@example.com" };
    if (url.pathname === "/auth/v1/token") return json({ access_token: FAUX_JETON, refresh_token: "r", expires_in: 3600, user });
    if (url.pathname === "/auth/v1/user") return json({ ...user, created_at: "2026-01-01T00:00:00Z" });
    if (url.pathname.endsWith("/rpc/droit_acces")) return json({ acces: true, abonne: false, paiement_actif: false, offertes_restantes: 3 });
    return json([]);
  }
  if (url.hostname === "challenges.cloudflare.com") return { status: 200, contentType: "text/javascript",
    body: "window.turnstile = { render: (z, o) => { setTimeout(() => o.callback('faux'), 0); return '1'; }, reset() {} }; window[new URL(document.currentScript.src).searchParams.get('onload')]();" };
  return null;
}

export async function ouvrir(nav, origine, { repondre = fausseReponse, viewport = { width: 1280, height: 900 } } = {}) {
  const ctx = await nav.newContext({ viewport, reducedMotion: "reduce", locale: "fr-FR" });
  const page = await ctx.newPage();
  page.erreurs = []; page.appels = [];
  page.on("pageerror", e => page.erreurs.push(e.message));
  page.on("console", m => { if (m.type() === "error" && /Content.Security.Policy|Refused to/i.test(m.text())) page.erreurs.push(m.text()); });
  await ctx.route(u => u.origin !== origine, async r => {
    const u = new URL(r.request().url());
    page.appels.push(u);
    if (u.hostname === page.panne) return r.abort();
    if (page.lenteur) await new Promise(ok => setTimeout(ok, page.lenteur));
    const rep = page.simulation && u.pathname === "/rest/v1/simulations" ? { ...repondre(u, "GET"), body: JSON.stringify(page.simulation) } : repondre(u, r.request().method());
    return rep ? r.fulfill(rep) : r.abort();
  });
  return page;
}

// Attend qu'une fonction, lancée dans la page, réponde vrai (waitForFunction de Playwright a besoin d'« eval », interdit par la politique)
async function jusqua(page, f, arg, delai = 25000) {
  for (const fin = Date.now() + delai; ;) {
    if (await page.evaluate(f, arg).catch(() => false)) return;
    if (Date.now() > fin) throw new Error(`délai dépassé : ${String(f).slice(0, 160)}`);
    await new Promise(ok => setTimeout(ok, 50));
  }
}
const texte = (page, sel) => page.locator(sel).innerText();
const attendre = (page, sel, motif) => jusqua(page, ([s, m]) => new RegExp(m).test(document.querySelector(s)?.innerText || ""), [sel, motif]);
const ficheFinie = page => jusqua(page, () => { const r = document.getElementById("resultat"); return r.querySelector("h2") && !/Chargement|Analyse en cours|Lecture de|Recherche d'un fonds|Analyse des rendements/.test(r.innerText); }, null);

// ---------- Parcours ----------
export const PARCOURS = {
  async accueil({ page, gratuit }) {
    await page.goto(gratuit + "/index.html");
    assert.match(await texte(page, "#nb-total"), /^\d[\d\s\u202f\u00a0]+$/, "nombre de fonds affiché");
    assert.match(await texte(page, "#date-maj"), /mise à jour le \d/);
    assert.ok(!(await page.locator("#lien-compte").isVisible()), "pas de bouton de compte en mode gratuit");
    await page.locator(".recherche-accueil input").first().fill("carmignac patrimoine");
    await page.locator(".recherche-accueil button.btn").click();
    await page.waitForURL(/decrypte\.html\?q=/);
  },
  async recherche({ page, gratuit }) {
    await page.goto(gratuit + "/decrypte.html");
    await page.fill("#champ-recherche", "carmignac patrimoine");
    await page.press("#champ-recherche", "Enter");
    await attendre(page, "#resultat", "[Cc][Aa][Rr][Mm][Ii][Gg][Nn][Aa][Cc]");
    await page.fill("#champ-recherche", "FR0010135103");
    await page.press("#champ-recherche", "Enter");
    await page.waitForURL(/#FR0010135103$/);
  },
  async fiche({ page, gratuit, garder }) {
    const { adresseFonds, lireEntree, ANNUAIRE } = await adresses();
    for (const [isin, attendu] of [["FR0010135103", /Carmignac/i], ["LU1681043599", /Luxembourg/], ["IE000KXCEXR3", /Irlande/]]) {
      const entree = lireEntree(ANNUAIRE.find(l => (l[7] || "").split(" ").includes(isin)));
      for (const adresse of [`/decrypte.html#${isin}`, `/${adresseFonds(entree)}`]) {
        await page.goto("about:blank");
        await page.goto(gratuit + adresse);
        await ficheFinie(page);
        const t = await texte(page, "#resultat");
        assert.match(t, attendu, `${adresse} : contenu de la fiche`);
        assert.doesNotMatch(t, /undefined|NaN|\[object/, adresse);
        if (isin !== "FR0010135103") {
          assert.match(t, /Identifiant LEI/i, `${adresse} : identité du registre européen`);
          if (isin === "LU1681043599") assert.match(t, /fonds notifié/i, `${adresse} : notifié en France`);
          else assert.match(t, /Alternative|moins ch/i, `${adresse} : autres fonds proposés (fonds non notifié en France)`);
        } else assert.ok(await page.locator("#resultat svg").count(), "graphique affiché");
        garder(`fiche-${adresse.includes("#") ? "page" : "fixe"}-${isin}`, await page.locator("#resultat").innerHTML());
      }
    }
    // Comparaison avant / après seulement : autres sortes de fonds (indice et PEA, étrangers avec ou sans ISIN, registre européen)
    if (garder.actif) for (const cle of ["FR0011871128", "LU0778787183", "N76104", "IT0005090870", "ES0109642035", "R2228433"]) {
      await page.goto("about:blank");
      await page.goto(`${gratuit}/decrypte.html#${cle}`);
      await ficheFinie(page);
      garder(`fiche-page-${cle}`, await page.locator("#resultat").innerHTML());
    }
  },
  async "AMF en panne"({ page, gratuit }) {
    page.panne = "geco.amf-france.org";
    await page.goto(gratuit + "/decrypte.html#FR0010135103");
    await ficheFinie(page);
    const t = await texte(page, "#resultat");
    assert.match(t, /SRI non disponible : la base GECO de l'AMF ne répond pas/);
    assert.match(t, /Frais non disponibles : la base GECO de l'AMF ne répond pas/);
    assert.match(t, /Composition non calculable : la base GECO de l'AMF ne répond pas/);
    assert.doesNotMatch(t, /aucun DIC|aucun rapport annuel|Failed to fetch/i);
  },
  async clavier({ page, gratuit }) {
    page.lenteur = 400;   // réponses lentes : la fiche est réécrite pendant que le clavier est dedans
    await page.goto(gratuit + "/decrypte.html#FR0010135103");
    const lien = page.locator("#resultat a", { hasText: "Simuler" }).first();
    await lien.focus();
    await page.evaluate(() => { window.__avant = document.activeElement; });
    await ficheFinie(page);
    assert.ok(await page.evaluate(() => window.__avant !== document.activeElement && !window.__avant.isConnected), "la fiche a bien été réécrite");
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Simuler/, "le clavier garde sa place");
    await attendre(page, "#etat-fiche", "^Fiche affichée\\.$");
  },
  async simulateur({ page, gratuit, garder }) {
    await page.goto(gratuit + "/simulateur.html#FR0010135103");
    await jusqua(page, () => /Lancer|Suivant/.test(document.getElementById("assistant").innerText) && !/Préparation/.test(document.getElementById("fonds-simu").innerText), null);
    for (let i = 0; i < 4; i++) await page.locator("#form-etape button[type=submit]").click();
    await attendre(page, "#resultats-simu", "€");
    const t = await texte(page, "#resultats-simu");
    assert.doesNotMatch(t, /undefined|NaN|\[object/);
    garder("simulateur", t);
  },
  // Simulation enregistrée : les réglages reviennent, et un réglage piégé n'exécute rien
  async "simulation enregistrée"({ page, comptes }) {
    const plan = { capital: "2500", versement: "0", annees: "5", primeActions: "4<img src=x onerror=window.__piege=1>" };
    page.simulation = [{ id: "1", nom: "Essai", fonds: "FR0010135103", etat: { plan, mode: "projection" } }];
    await page.goto(comptes + "/connexion.html");
    await page.evaluate(() => localStorage.setItem("compte-session-v1", JSON.stringify({ access_token: "a", refresh_token: "r", expires_at: Date.now() / 1000 + 3600, user: { id: "1" } })));
    await page.goto(comptes + "/simulateur.html?sim=1#FR0010135103");
    await attendre(page, "#resultats-simu", "€");
    assert.equal(await page.locator('#plan-compact [data-champ="capital"]').inputValue(), "2500");
    await page.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    assert.equal(await page.evaluate(() => window.__piege || document.querySelectorAll("#resultats-simu img").length), 0, "code piégé exécuté ou inséré");
  },
  async connexion({ page, comptes }) {
    await page.goto(comptes + "/connexion.html?vue=connexion");
    await page.fill("#form-connexion [name=email]", "test@example.com");
    await page.fill("#form-connexion [name=mdp]", "mot-de-passe-de-test-1");
    await page.waitForTimeout(200);
    await page.locator("#form-connexion button[type=submit]").click();
    await page.waitForURL(/compte\.html/);
    assert.equal(await texte(page, "#lien-compte"), "Mon compte");
    await jusqua(page, () => document.querySelector("#form-email [name=email]").value === "test@example.com", null);
  }
};

async function adresses() {
  const vm = await import("node:vm");
  const c = vm.createContext({ console, normaliser: x => x });
  for (const f of ["data/annuaire.js", "js/geco.js", "js/style.js", "js/adresses.js"]) vm.runInContext(readFileSync(join(RACINE, f), "utf8"), c, { filename: f });
  return vm.runInContext("({ adresseFonds, lireEntree, ANNUAIRE })", c);
}

export async function lancerParcours({ entetes, dossier = "" } = {}) {
  const { chromium } = chargerPlaywright();
  const serveur = await servir(entetes);
  const gratuit = `http://127.0.0.1:${serveur.port}`, comptes = `http://localhost:${serveur.port}`;
  const nav = await chromium.launch();
  if (dossier) mkdirSync(dossier, { recursive: true });
  const garder = (nom, contenu) => { if (dossier) writeFileSync(join(dossier, nom + ".txt"), contenu.replace(/\s+/g, " ").replaceAll(String(serveur.port), "PORT")); };
  garder.actif = !!dossier;
  const resultats = await Promise.all(Object.entries(PARCOURS).map(async ([nom, f]) => {
    const page = await ouvrir(nav, ["connexion", "simulation enregistrée"].includes(nom) ? comptes : gratuit);
    try {
      await f({ page, gratuit, comptes, garder });
      assert.deepEqual(page.erreurs, [], "erreurs JavaScript");
      console.log(`✔ ${nom}`);
      return true;
    } catch (e) { console.log(`✘ ${nom} : ${e.message}\n  ${page.url()} ${page.erreurs.join(" | ")}`); return false; } finally { await page.context().close(); }
  }));
  await nav.close();
  serveur.fermer();
  return resultats.every(Boolean);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--instantane");
  process.exit(await lancerParcours({ dossier: i > 0 ? resolve(process.argv[i + 1]) : "" }) ? 0 : 1);
}
