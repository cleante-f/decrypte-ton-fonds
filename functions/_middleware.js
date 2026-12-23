// Cloudflare Pages Functions : contrôle d'accès du simulateur (logique et tests dans serveur/acces.js) et en-têtes de sécurité.
import "../js/config-compte.js";   // adresse et clé publique de Supabase, si Cloudflare n'a pas de variables
import { controlerAcces } from "../serveur/acces.js";
import { avecEntetes } from "../serveur/entetes.js";

export const onRequest = async contexte =>
  avecEntetes(await controlerAcces(contexte.request, contexte.env, () => contexte.next(), { cache: caches.default }));
