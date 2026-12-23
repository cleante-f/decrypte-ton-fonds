// Version des scripts dans les pages (scripts/versionner.mjs) : jamais de nouvelles pages avec d'anciens scripts gardés par le navigateur.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { versionDuSite, versionnerPage } from "../scripts/versionner.mjs";

const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const liste = d => readdirSync(new URL(`../${d}/`, import.meta.url)).filter(n => n.endsWith(".html"));
const VERSION = versionDuSite();
const chargements = html => [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="((?:\.\.\/)?(?:js|css)\/[^"]+)"/g)].map(m => m[1]);

test("pages à jour (sinon : node scripts/versionner.mjs && node scripts/construire_pages.mjs)", () => {
  const fiches = liste("fonds");
  const pages = [...liste("."), ...liste("classements").map(n => `classements/${n}`), ...[0, 1, 2, 3].map(i => `fonds/${fiches[Math.floor(i * (fiches.length - 1) / 3)]}`)];
  for (const p of pages) {
    const l = chargements(lire(p));
    assert.ok(l.length >= 3, p);
    for (const src of l) assert.ok(src.endsWith(`?v=${VERSION}`), `${p} : ${src} (attendu ?v=${VERSION})`);
  }
});

test("la version passe à js/langue.js puis à js/langue-en.js, et le préchargement vise la même adresse", () => {
  const ecrits = [];
  const src = f => `https://exemple.fr/${f}?v=${VERSION}`;
  const document = { currentScript: { src: src("js/mode-site.js"), getAttribute: () => `js/mode-site.js?v=${VERSION}` }, readyState: "loading", write: t => ecrits.push(t),
    documentElement: { dataset: {}, setAttribute() {}, classList: { add() {}, remove() {} } }, addEventListener() {}, querySelectorAll: () => [], createElement: () => ({}), head: { appendChild() {} } };
  const c = vm.createContext({ document, location: { hostname: "x.fr", pathname: "/", search: "?lang=en", hash: "", replace() {} }, URLSearchParams, setTimeout() {}, localStorage: { getItem: () => null, setItem() {} } });
  vm.runInContext(lire("js/mode-site.js"), c);
  document.currentScript.src = src("js/langue.js");
  vm.runInContext(lire("js/langue.js"), c);
  assert.deepEqual(ecrits, ["js/langue.js", "js/langue-en.js"].map(f => `<script src="${src(f)}"></script>`));
  assert.ok(lire("index.html").includes(`<link rel="preload" href="js/langue.js?v=${VERSION}" as="script">`));
});

test("versionnerPage : remplace l'ancienne version, ne touche pas aux données ni aux liens", () => {
  assert.equal(versionnerPage('<script src="js/a.js?v=00000000"></script><script src="data/b.js"></script><a href="mentions.html">', "12345678"),
    '<script src="js/a.js?v=12345678"></script><script src="data/b.js"></script><a href="mentions.html">');
});

test("mot de passe et e-mail jamais dans l'adresse, même si le formulaire part avant le chargement des scripts", () => {
  for (const p of ["connexion.html", "compte.html"]) for (const f of lire(p).match(/<form\b[^>]*>/g)) assert.match(f, /method="post"/, `${p} : ${f}`);
});
