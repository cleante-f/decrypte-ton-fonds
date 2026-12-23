/*
 * En-têtes de sécurité envoyés avec chaque page. Deux chemins sur Cloudflare Pages, deux endroits à garder identiques :
 *   - fichier _headers : adresses exclues de la fonction (_routes.json : fonds/, classements/, la plupart des scripts et des données) ;
 *   - functions/_middleware.js : tout le reste (accueil, connexion, compte, simulateur…), avec les valeurs ci-dessous.
 * tests/entetes.test.mjs vérifie que les deux disent la même chose. GitHub Pages ne permet pas d'en-têtes (cette copie renvoie au domaine).
 */

// Ce que le navigateur a le droit de charger. Un nouveau service se déclare ici, dans _headers et sur confidentialite.html.
export const POLITIQUE_COMPLETE = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com",   // Turnstile ; mesure d'audience Cloudflare
  "style-src 'self' 'unsafe-inline'",   // attributs style="…" des graphiques et des barres
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://njykqalgjwhcuosrpaje.supabase.co https://geco.amf-france.org https://data-api.ecb.europa.eu https://cloudflareinsights.com",
  "worker-src 'self'",   // pdf.js
  "frame-src https://challenges.cloudflare.com",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"
].join("; ");

export const ENTETES = {
  // Appliquée tout de suite : ce qui ne peut gêner aucun service (site affiché dans un autre site, formulaire envoyé ailleurs…)
  "Content-Security-Policy": "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  // En observation : le navigateur signale dans sa console ce qu'elle bloquerait, sans rien bloquer. Après quelques jours sans
  // signalement (accueil, fiche, simulateur, connexion), mettre POLITIQUE_COMPLETE dans la ligne du dessus et retirer celle-ci.
  "Content-Security-Policy-Report-Only": POLITIQUE_COMPLETE,
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};

export function avecEntetes(reponse) {
  const r = new Response(reponse.body, reponse);
  for (const [nom, valeur] of Object.entries(ENTETES)) r.headers.set(nom, valeur);
  return r;
}
