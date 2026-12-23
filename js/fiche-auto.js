/*
 * Fiche générée automatiquement pour les fonds de l'annuaire (data/annuaire.js).
 *
 * - Fonds français (source "G") : données en direct depuis GECO + lecture du DIC (voir geco.js)
 * - ETF étrangers (source "E")  : identité seulement (Euronext / Xetra) + indices tirés du nom
 * - Fonds étrangers sans ISIN (source "N") : identité seulement (GECO)
 * - Fonds européens du registre de l'ESMA, hors France (source "R", zone « registres-ue ») : identité seulement, sans ISIN :
 *   société de gestion, autorité de contrôle, pays de commercialisation, type (OPCVM, FIA…), LEI, politique et taille (BCE)
 * - Fonds américains (source "S", annuaire des États-Unis) : identité, composition N-PORT, rendements en euros et frais,
 *   déclarés à la SEC (d.sec, voir etats-unis.js). Un fonds européen qui est aussi une série américaine (E, U, N) reçoit
 *   les mêmes blocs SEC en plus de son identité européenne.
 *
 * Tout ce qui ne peut pas être obtenu automatiquement est signalé comme « non disponible » : on n'invente rien.
 */

const LIENS = {
  geco: e => `https://geco.amf-france.org/produit-d-epargne/c${e.cmpId}`,
  document: d => `${GECO_API}/document/download/${d.idInterne}`,
  justetf: isin => `https://www.justetf.com/fr/etf-profile.html?isin=${isin}`,
  // prospectus (485) d'une série ; tous les dépôts de la société déposante pour un fonds sans numéro de série (cikDeSerie, js/etats-unis.js)
  edgar: serie => {
    const cik = typeof cikDeSerie === "function" ? cikDeSerie(serie) : null;
    return cik === null ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${serie}&type=485&count=10`
      : `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${String(cik).padStart(10, "0")}&count=10`;
  },
  banqueCentraleIrlande: "https://registers.centralbank.ie/"   // lien seulement : aucune donnée de ce registre n'est reprise
};

// Ce que chaque classification AMF implique (définitions réglementaires simplifiées)
const CLASSIFICATIONS = {
  "Actions françaises": "Au moins 60 % du fonds est investi en actions françaises.",
  "Actions de pays de la zone euro": "Au moins 60 % du fonds est investi en actions de la zone euro.",
  "Actions des pays de l'Union Européenne": "Au moins 60 % du fonds est investi en actions de l'Union européenne.",
  "Actions internationales": "Au moins 60 % du fonds est investi en actions, sans contrainte géographique.",
  "Obligations et/ou titres de créances libellés en euros": "Fonds investi en obligations et titres de dette libellés en euros.",
  "Obligations et/ou titres de créances internationaux": "Fonds investi en obligations de différents pays et devises.",
  "Fonds mixtes": "Fonds qui mélange actions, obligations et placements monétaires, dans des proportions variables.",
  "Fonds à formule": "Le résultat dépend d'une formule de calcul fixée à l'avance, souvent avec une échéance et des conditions de sortie.",
  "Garanti ou assorti d'une protection": "Le capital est garanti ou protégé, en général seulement à une date précise et sous conditions.",
  "Fonds commun à risques": "Fonds de capital-investissement (entreprises non cotées) : argent bloqué plusieurs années, risque de perte élevé.",
  "Fonds commun de placement à innovation": "FCPI : fonds de capital-investissement dans des PME innovantes non cotées, argent bloqué 7 à 10 ans.",
  "Fonds d'investissement de proximité": "FIP : fonds de capital-investissement dans des PME régionales non cotées, argent bloqué 7 à 10 ans.",
  "Investis en titres de l’entreprise": "Fonds d'épargne salariale investi en actions de votre entreprise.",
  "Fonds monétaire à valeur liquidative variable (VNAV) standard": "Placement de trésorerie à très faible risque, rendement proche des taux courts.",
  "Fonds monétaire à valeur liquidative variable (VNAV) court terme": "Placement de trésorerie à très faible risque, rendement proche des taux courts.",
  "Fonds Immobilier": "Fonds investi dans l'immobilier : la revente de vos parts peut prendre du temps.",
  "Fonds de multigestion alternative": "Fonds investi dans des fonds « alternatifs » aux stratégies complexes.",
  "Fonds spéculatifs": "Fonds aux stratégies complexes, avec levier possible : réservé aux investisseurs avertis."
};

// ---------- Indices tirés du nom (utile surtout pour les ETF) ----------

function indicesDuNom(nom) {
  const n = " " + nom.toUpperCase() + " ";
  return {
    synthetique: /\bSWAP\b/.test(n),
    couvert: /HEDGED|\bHDG\b|\bH\b.*\bEUR\b|COUVERT/.test(n),
    levier: /LEVERAG|\b[2-5]X\b|\(2X\)|\(3X\)|\bDAILY\b.*\b(SHORT|LONG)\b|\bSHORT\b|LEVIER|\bINVERSE\b/.test(n),
    distribution: /\bDIST\b|\bDIS\b|\bDISTRIBUTING\b|\bD\b(?=\s*$)|\bINC\b/.test(n),
    capitalisation: /\bACC\b|\bACCUMULATING\b|\bCAPI\b|\bC\b(?=\s*$)/.test(n),
    pea: /\bPEA\b/.test(n),
    indiciel: /\bETF\b|\bINDEX\b|\bINDICE\b|TRACKER|\bMSCI\b|S&P|STOXX|\bCAC\b|FTSE|NASDAQ|RUSSELL/.test(n),
    horsEurope: /S&P|NASDAQ|\bUSA?\b|\bWORLD\b|\bMONDE\b|EMERG|JAPAN|JAPON|\bASIA|CHINA|CHINE|\bINDIA|INDE\b|MSCI ACWI|ALL COUNTRY/.test(n),
    usa: /S&P 500|S&P500|NASDAQ|\bUSA?\b|RUSSELL|DOW JONES/.test(n)
  };
}

// Un ETF éligible au PEA qui suit un indice hors Europe est forcément à réplication synthétique
function estSynthetique(e, nom, dic) {
  return nom.synthetique || (nom.pea && nom.horsEurope) || !!(dic && dic.synthetique && (e.etf || nom.indiciel));
}

// ---------- « En bref » : une phrase pour comprendre le fonds ----------

// Ce que contiennent les indices les plus suivis (description simplifiée, stable dans le temps)
const DESCRIPTIONS_INDICES = {
  "S&P 500": "environ 500 grandes entreprises américaines",
  "Nasdaq-100": "les 100 plus grandes entreprises non financières cotées au Nasdaq, surtout des géants américains de la technologie",
  "MSCI World": "plus de 1 300 grandes et moyennes entreprises de 23 pays développés (Amérique du Nord, Europe, Japon, Australie…), dont environ 70 % aux États-Unis",
  "MSCI ACWI": "environ 2 500 grandes et moyennes entreprises des pays développés et émergents, dont près des deux tiers aux États-Unis",
  "MSCI Emerging Markets": "plus de 1 000 grandes et moyennes entreprises des pays émergents (Chine, Inde, Taïwan, Corée du Sud, Brésil…)",
  "Euro Stoxx 50": "les 50 plus grandes entreprises de la zone euro",
  "Stoxx Europe 600": "600 grandes, moyennes et petites entreprises européennes, Royaume-Uni et Suisse compris",
  "MSCI Europe": "environ 400 grandes et moyennes entreprises des pays développés d'Europe, Royaume-Uni et Suisse compris",
  "MSCI EMU": "les grandes et moyennes entreprises des pays de la zone euro",
  "CAC 40": "40 des plus grandes entreprises françaises cotées à Paris",
  "Topix": "les grandes entreprises cotées à la Bourse de Tokyo (Japon)",
  "MSCI Japan": "les grandes et moyennes entreprises japonaises",
  "MSCI USA": "les grandes et moyennes entreprises américaines",
  "MSCI China": "les grandes et moyennes entreprises chinoises",
  "MSCI India": "les grandes et moyennes entreprises indiennes",
  "DAX": "les 40 plus grandes entreprises allemandes cotées à Francfort"
};
// Variantes d'un indice (le nom de l'indice ne suffit plus à décrire le contenu)
const VARIANTES_INDICE = [
  [/SMALL\s?CAP/i, "centrée sur les petites entreprises"], [/MID\s?CAP/i, "centrée sur les entreprises de taille moyenne"],
  [/EQUAL|EQUIPOND|EQUI-POND/i, "où chaque entreprise pèse le même poids"], [/MIN(IMUM)?\s?VOL/i, "limitée aux actions qui varient le moins"],
  [/MOMENTUM/i, "centrée sur les actions qui ont le plus monté récemment"], [/\bVALUE\b/i, "centrée sur les entreprises jugées bon marché"],
  [/GROWTH/i, "centrée sur les entreprises à forte croissance"], [/QUALITY/i, "centrée sur les entreprises les plus solides financièrement"],
  [/DIVIDEND|HIGH DIV/i, "centrée sur les entreprises qui versent des dividendes élevés"],
  [/INFORMATION TECH|\bIT\b/i, "limitée au secteur technologique"], [/HEALTH|SANT[EÉ]/i, "limitée au secteur de la santé"],
  [/FINANCIAL|\bBANKS?\b/i, "limitée au secteur financier"], [/ENERGY|[EÉ]NERGIE/i, "limitée au secteur de l'énergie"],
  [/REAL ESTATE|IMMOBILIER/i, "limitée à l'immobilier coté"], [/INDUSTRIAL/i, "limitée au secteur industriel"],
  [/CONSUMER|CONSOMMATION/i, "limitée aux entreprises de biens de consommation"], [/UTILITIES/i, "limitée aux services aux collectivités (eau, électricité…)"]
];
const RESPONSABLE = /\bESG\b|\bSRI\b|\bISR\b|SCREENED|CLIMAT|\bPAB\b|\bCTB\b|PARIS[\s-]ALIGN|SUSTAINAB|DURABLE/i;

// Ce que fait chaque catégorie AMF, en mots simples (quand la composition n'est pas connue)
const EN_BREF_CLASSIFICATION = {
  "Actions françaises": "Fonds qui investit surtout en actions d'entreprises françaises (au moins 60 %).",
  "Actions de pays de la zone euro": "Fonds qui investit surtout en actions d'entreprises de la zone euro (au moins 60 %).",
  "Actions des pays de l'Union Européenne": "Fonds qui investit surtout en actions d'entreprises de l'Union européenne (au moins 60 %).",
  "Actions internationales": "Fonds qui investit surtout en actions (au moins 60 %), sans contrainte géographique.",
  "Obligations et/ou titres de créances libellés en euros": "Fonds qui prête à des États ou à des entreprises en achetant leurs obligations, en euros.",
  "Obligations et/ou titres de créances internationaux": "Fonds qui prête à des États ou à des entreprises du monde entier en achetant leurs obligations.",
  "Fonds mixtes": "Fonds qui mélange actions, obligations et placements monétaires, dans des proportions qui peuvent varier.",
  "Fonds à formule": "Fonds dont le résultat dépend d'une formule fixée à l'avance, avec une date d'échéance.",
  "Garanti ou assorti d'une protection": "Fonds qui garantit ou protège le capital, en général seulement à une date précise et sous conditions.",
  "Fonds commun à risques": "Fonds qui investit dans des entreprises non cotées en Bourse (capital-investissement) : argent bloqué plusieurs années.",
  "Fonds commun de placement à innovation": "Fonds qui investit dans des PME innovantes non cotées : argent bloqué 7 à 10 ans.",
  "Fonds d'investissement de proximité": "Fonds qui investit dans des PME régionales non cotées : argent bloqué 7 à 10 ans.",
  "Investis en titres de l’entreprise": "Fonds d'épargne salariale investi en actions de l'entreprise qui t'emploie.",
  "Fonds monétaire à valeur liquidative variable (VNAV) standard": "Placement de trésorerie qui prête à très court terme : très faible risque, rendement proche des taux de la BCE.",
  "Fonds monétaire à valeur liquidative variable (VNAV) court terme": "Placement de trésorerie qui prête à très court terme : très faible risque, rendement proche des taux de la BCE.",
  "Fonds Immobilier": "Fonds investi dans l'immobilier : la revente des parts peut prendre du temps.",
  "Fonds investis en biens immobiliers": "Fonds investi dans l'immobilier : la revente des parts peut prendre du temps.",
  "Fonds actions": "Fonds qui investit surtout en actions d'entreprises.",
  "Fonds obligations": "Fonds qui prête à des États ou à des entreprises en achetant leurs obligations.",
  "Fonds de prêt/de crédit": "Fonds qui prête directement de l'argent à des entreprises (dette privée, non cotée) : argent souvent bloqué plusieurs années.",
  "Fonds d'infrastructures": "Fonds qui investit dans des infrastructures (énergie, transports, télécoms…), souvent non cotées : argent bloqué plusieurs années.",
  "Investis à moins d’un tiers en titres de l’entreprise": "Fonds d'épargne salariale investi en partie (moins d'un tiers) en actions de l'entreprise qui t'emploie, le reste étant diversifié.",
  "Fonds monétaire à valeur liquidative à faible volatilité (LVNAV)": "Placement de trésorerie qui prête à très court terme : très faible risque, rendement proche des taux de la BCE.",
  "Fonds de multigestion alternative": "Fonds qui place l'argent dans d'autres fonds aux stratégies « alternatives » (complexes).",
  "Fonds spéculatifs": "Fonds aux stratégies complexes, avec effet de levier possible, réservé aux investisseurs avertis."
};
const DANS_ZONE = { "Amérique du Nord": "en Amérique du Nord", "Zone euro": "dans la zone euro", "Europe hors zone euro": "en Europe hors zone euro",
  "Asie-Pacifique développée": "en Asie-Pacifique", "Pays émergents": "dans les pays émergents" };
const DANS_PAYS = { "France": "en France", "États-Unis": "aux États-Unis", "Japon": "au Japon", "Allemagne": "en Allemagne", "Royaume-Uni": "au Royaume-Uni",
  "Suisse": "en Suisse", "Chine": "en Chine", "Inde": "en Inde", "Italie": "en Italie", "Espagne": "en Espagne", "Pays-Bas": "aux Pays-Bas" };
const NOM_CLASSE = { "Actions": "en actions", "Obligations": "en obligations", "Monétaire": "en placements monétaires", "Fonds (OPC)": "dans d'autres fonds" };

// Où va l'argent, en quelques mots, d'après la composition calculée
function ouEnMots(c) {
  const pays = (c.pays || []).filter(x => DANS_PAYS[x.nom]);
  if (pays[0] && pays[0].poids >= 60) return `surtout ${DANS_PAYS[pays[0].nom]}`;
  const za = c.principale === "style" && c.style && c.style.zonesActions && c.style.zonesActions.total >= 20 ? c.style.zonesActions.zones : c.zones;
  const zones = (za || []).filter(x => DANS_ZONE[x.nom]);
  if (!zones.length) return "";
  if (zones[0].poids >= 60) return `surtout ${DANS_ZONE[zones[0].nom]}`;
  if (zones.filter(x => x.poids >= 10).length >= 3) return "dans plusieurs régions du monde";
  return zones[1] && zones[1].poids >= 15 ? `surtout ${DANS_ZONE[zones[0].nom]} et ${DANS_ZONE[zones[1].nom]}` : `surtout ${DANS_ZONE[zones[0].nom]}`;
}

// Faute de mieux : ce que le nom du fonds laisse deviner (signalé comme tel)
const ZONES_DU_NOM = [[/EMERGING|[EÉ]MERGENT/, "des pays émergents"], [/\bUSA?\b|\bUS[\s-]|AMERICA|AM[EÉ]RIQUE/, "des États-Unis"],
  [/JAPAN|JAPON/, "du Japon"], [/CHINA|CHINE/, "de Chine"], [/\bASIA|\bASIE/, "d'Asie"], [/FRANCE|FRAN[CÇ]AIS/, "de France"],
  [/EUROZONE|ZONE EURO|\bEMU\b|\bEURO\b(?! ?(STOXX|OVERNIGHT|CASH|SHORT|MONEY))/, "de la zone euro"], [/EUROP/, "d'Europe"],
  [/GLOBAL|WORLD|MONDE|INTERNATIONAL/, "du monde entier"]];
function enBrefDuNom(e) {
  const n = e.nom.toUpperCase();
  const zone = (ZONES_DU_NOM.find(([re]) => re.test(n)) || [])[1];
  const esg = RESPONSABLE.test(n) ? ", avec des critères environnementaux, sociaux et de gouvernance (ESG)" : "";
  let quoi = null;
  if (/MONEY MARKET|MON[EÉ]TAIRE|OVERNIGHT|TR[EÉ]SORERIE|\bCASH\b|\bESTR\b|€STR/.test(n)) quoi = "fonds monétaire : placement de trésorerie qui prête à très court terme, à très faible risque";
  else if (/BOND|OBLIG|CREDIT|CR[EÉ]DIT|FIXED INCOME|TREASURY|GOVERNMENT|SOUVERAIN|AGGREGATE|HIGH YIELD|CORPORATE|\bTAUX\b|DURATION|SHORT TERM|COURT TERME/.test(n)) {
    const qui = /TREASURY|GOVERNMENT|GOVT|SOUVERAIN|\bETAT/.test(n) ? "à des États" : /CORPORATE|CREDIT|CR[EÉ]DIT|HIGH YIELD|ENTREPRISE/.test(n) ? "à des entreprises" : "à des États ou à des entreprises";
    quoi = `fonds obligataire : il prête ${qui}${zone ? " " + zone : ""} en achetant leurs obligations${/HIGH YIELD|HAUT RENDEMENT/.test(n) ? " (emprunteurs plus risqués, dits « à haut rendement »)" : ""}`;
  } else if (/PATRIMOINE|MIXTE|BALANCED|ALLOCATION|MULTI[\s-]?ASSET|FLEXIBLE|PROFIL|DIVERSIFI|[EÉ]QUILIBR|PRUDENT|DYNAMIQUE|MOD[EÉ]R[EÉ]/.test(n))
    quoi = "fonds mixte : il mélange actions, obligations et placements monétaires";
  else if (/IMMOBILI|REAL ESTATE|PROPERTY|\bREIT/.test(n)) quoi = `fonds investi dans l'immobilier${zone ? " " + zone : ""}`;
  else if (/EQUIT|ACTIONS|STOCK|SHARES|SMALL CAP|MID CAP|LARGE CAP|COMPANIES|DIVIDEND/.test(n))
    quoi = `fonds qui investit en actions d'entreprises ${/SMALL CAP|PETITES/.test(n) ? "de petite taille " : ""}${zone || ""}`.trim();
  return quoi ? `D'après son nom, ${quoi}${esg}.` : "";
}

function enBref(e, d) {
  const nomIdx = indicesDuNom(e.nom);
  const dic = d && d.dic;
  const indice = indiceDuNom(e.nom);
  const type = e.etf ? "ETF" : "Fonds indiciel";
  const aFormule = /formule|Garanti/i.test(e.classification || "");   // ex. fonds à formule « Euro Stoxx 50 » : l'indice ne décrit pas le contenu
  let phrase = "";
  if (indice && (e.etf || nomIdx.indiciel) && !aFormule) {
    const variante = VARIANTES_INDICE.find(([re]) => re.test(e.nom) && !(indice === "Nasdaq-100" && /TECH/.test(re.source)));
    const responsable = RESPONSABLE.test(e.nom);
    if (nomIdx.levier) phrase = `${type} à effet de levier ou inversé sur l'indice <strong>${esc(indice)}</strong> : il amplifie ou inverse chaque jour les variations de l'indice. Réservé aux investisseurs très avertis.`;
    else if (variante) phrase = `${type} qui reproduit une variante de l'indice <strong>${esc(indice)}</strong>, ${variante[1]}${responsable ? ", avec des critères environnementaux, sociaux et de gouvernance (ESG)" : ""}.`;
    else phrase = `${type} qui reproduit ${responsable ? "une version « responsable » (ESG) de " : ""}l'indice <strong>${esc(indice)}</strong> : il investit dans ${DESCRIPTIONS_INDICES[indice]}${responsable ? ", en excluant certaines entreprises selon des critères environnementaux, sociaux ou de gouvernance" : ""}.`;
    if (!nomIdx.levier && nomIdx.pea && nomIdx.horsEurope) phrase += ` Éligible au PEA grâce à une ${terme("replication_synthetique", "réplication synthétique")}.`;
  } else {
    const c = d && d.composition && d.composition.c && d.composition.c.principale ? d.composition.c : null;
    const classes = c ? (c.classes || []).filter(x => NOM_CLASSE[x.nom] && x.poids >= 5) : [];
    if (classes.length) {
      const genre = /mixte/i.test(e.classification) ? "Fonds mixte" : /^Actions/.test(e.classification) ? "Fonds d'actions"
        : /^Obligations/.test(e.classification) ? "Fonds obligataire" : /monétaire/i.test(e.classification) ? "Fonds monétaire" : e.etf ? "ETF" : "Fonds";
      // arrondi à 5 % près, sans dépasser 100 % au total
      const arrondis = classes.slice(0, 3).map(x => Math.max(5, Math.round(x.poids / 5) * 5));
      const exces = arrondis.reduce((t, x) => t + x, 0) - 100;
      if (exces > 0) arrondis[0] -= exces;
      const parts = classes.slice(0, 3).map((x, i) => `${pct(arrondis[i], 0)} ${NOM_CLASSE[x.nom]}`);
      const liste = parts.length > 1 ? parts.slice(0, -1).join(", ") + " et " + parts[parts.length - 1] : parts[0];
      const ou = classes.some(x => x.nom === "Actions" || x.nom === "Obligations") ? ouEnMots(c) : "";
      phrase = `${genre} investi à environ ${liste}${ou ? ", " + ou : ""}${c.principale === "style" ? " (estimation d'après ses rendements)" : ""}.`;
    } else if (EN_BREF_CLASSIFICATION[e.classification]) phrase = EN_BREF_CLASSIFICATION[e.classification];
    else if (enBrefDuNom(e)) phrase = enBrefDuNom(e);
    else if (dic && dic.objectif) {
      const premiere = dic.objectif.split(/(?<=\.)\s/)[0];
      phrase = `D'après son DIC : « ${esc(premiere.length > 220 ? premiere.slice(0, 217).replace(/\s\S*$/, "") + "…" : premiere)} »`;
    }
    if (phrase && indice && aFormule) phrase += ` Son résultat dépend de l'indice <strong>${esc(indice)}</strong>.`;
    if (phrase && nomIdx.levier) phrase += " Produit à effet de levier ou inversé : réservé aux investisseurs très avertis.";
  }
  if (phrase && (nomIdx.couvert || /hedged/i.test((d && d.part && d.part.parNom) || ""))) phrase += " Le risque de change est couvert.";
  return phrase ? `<p class="en-bref"><span class="en-bref-titre">En bref</span> ${phrase}</p>` : "";
}

// Pourquoi un chiffre du DIC manque : on ne dit « aucun DIC publié » que si GECO l'a vraiment répondu (d.sansDic : js/geco.js, js/app.js)
function sansDic(quoi, d, absent) {
  const raison = d && d.sansDic;
  return `${quoi} : ${raison === "panne" ? "la base GECO de l'AMF ne répond pas. Réessaie plus tard"
    : raison === "illisible" ? "le DIC publié dans GECO n'a pas pu être lu. Réessaie plus tard" : absent}.`;
}

// ---------- Identité officielle dans le registre européen FIRDS (data/firds.js, ESMA) ----------

// Les registres (FIRDS, IDENTITE) pèsent 680 Ko : la page ne les charge pas d'avance. data/identite/ les découpe
// (scripts/construire_fichiers_legers.mjs) : une partie commune, et les fonds étrangers répartis en morceaux par la règle ci-dessous.
const NB_MORCEAUX_IDENTITE = 64;
function morceauIdentite(e) {
  const cle = e.isins[0] || e.source + e.cmpId;
  let n = 0;
  for (let i = 0; i < cle.length; i++) n += (i + 1) * cle.charCodeAt(i);
  return n % NB_MORCEAUX_IDENTITE;
}

// Charge ce que les registres européens disent d'un fonds. Rien pour un fonds français ou américain ; la partie commune seule pour
// un fonds R (ses informations sont dans data/registres-ue-infos.js). Un échec n'empêche pas la fiche : ces lignes manquent, c'est tout.
async function chargerIdentite(e) {
  if (e.source === "G" || e.source === "S") return;
  const fichiers = ["commun"];
  if (e.source !== "R") fichiers.push(String(morceauIdentite(e)).padStart(2, "0"));
  try { await Promise.all(fichiers.map(f => chargerScript(`data/identite/${f}.js`))); } catch (err) { console.warn("Registres européens non chargés :", err.message); }
  if (typeof FIRDS === "undefined" || typeof IDENTITE === "undefined") return;
  for (const [fonds, bce, liquidite, notifies, esma] of (globalThis.MORCEAUX_IDENTITE || []).splice(0)) {
    Object.assign(FIRDS.fonds, fonds);
    Object.assign(IDENTITE.fonds, bce);
    Object.assign(IDENTITE.liquidite, liquidite);
    IDENTITE.notifFR.push(...notifies);
    Object.assign(IDENTITE.esmaFonds, esma);
    _notifFR = null;
  }
}

// Fonds notifié pour la France d'après le registre ESMA (data/identite.js, liste des LEI) ; faux si les données manquent
let _notifFR = null;   // ensemble des LEI, reconstruit quand un morceau des registres arrive (chargerIdentite)
function notifieFrance(e) {
  if (typeof FIRDS === "undefined" || typeof IDENTITE === "undefined" || !IDENTITE.notifFR) return false;
  if (!_notifFR) _notifFR = new Set(IDENTITE.notifFR);
  return e.isins.some(i => { const f = FIRDS.fonds[i]; return !!(f && f[0] && _notifFR.has(f[0])); });
}

// ---------- Registre de la commercialisation transfrontière de l'ESMA : autorité, pays, type ----------

const CITATION_ESMA = "ESMA – registre de la commercialisation transfrontière des OPCVM et FIA (réutilisation autorisée en citant la source)";
// Cadres juridiques du registre → libellés du site (data/annuaire-registres-ue.js écrit déjà ces libellés dans la ligne d'un fonds R)
const CADRES = { UCITS: "OPCVM (UCITS)", AIF: "FIA", ELTIF: "ELTIF", EuVECA: "EuVECA", EuSEF: "EuSEF" };
const CADRE_DE_LIBELLE = Object.fromEntries(Object.entries(CADRES).map(([cadre, libelle]) => [libelle, cadre]));   // « FIA » → AIF

const possedeCle = (objet, cle) => !!objet && Object.prototype.hasOwnProperty.call(objet, cle);

// Pays d'une liste « FR IT NL » du registre : sans doublon (le registre en répète parfois), la France en tête
function listePays(texte) {
  const pays = [...new Set(String(texte || "").split(" ").filter(Boolean))];
  return pays.includes("FR") ? ["FR", ...pays.filter(p => p !== "FR")] : pays;
}

// Ce que le registre de l'ESMA dit d'un fonds : { gestion, autorite (code du pays de l'autorité), cadre (UCITS, AIF, ELTIF, EuVECA,
// EuSEF), pays (codes des pays de commercialisation, France en tête ; null si on ne les connaît pas), lei, politique, tranche,
// parapluie }, ou null quand le registre ne dit rien.
//  - fonds R (zone registres-ue) : REGISTRES_UE_INFOS (fichier chargé à l'ouverture de la fiche) et sa ligne de l'annuaire. Sans
//    le fichier, on ne connaît que la société de gestion et le cadre : ni autorité ni pays (pays null), et surtout pas « aucun pays ».
//  - fonds européens (E, U, N) : IDENTITE.esmaFonds, par le LEI de FIRDS d'abord (un LEI peut commencer par N, comme la clé d'un
//    fonds GECO sans ISIN : on ne distingue jamais les deux par leur première lettre), puis par « N<numéro> » pour un fonds N.
//  - fonds français (G) et américains (S) : null.
function esmaDe(e, isin) {
  if (e.source === "G" || e.source === "S") return null;
  if (e.source === "R") {
    const base = { gestion: e.gestionnaire || "", cadre: possedeCle(CADRE_DE_LIBELLE, e.nature) ? CADRE_DE_LIBELLE[e.nature] : "" };
    const x = typeof REGISTRES_UE_INFOS !== "undefined" && possedeCle(REGISTRES_UE_INFOS, e.cmpId) ? REGISTRES_UE_INFOS[e.cmpId] : null;
    if (!x) return { ...base, autorite: "", pays: null, lei: "", politique: "", tranche: 0, parapluie: "" };
    const [lei, autorite, pays, politique, tranche, parapluie] = x;
    return { ...base, autorite: autorite || "", pays: listePays(pays), lei: lei || "", politique: politique || "", tranche: tranche || 0, parapluie: parapluie || "" };
  }
  if (typeof IDENTITE === "undefined" || !IDENTITE.esmaFonds) return null;
  const parLei = typeof FIRDS !== "undefined" && FIRDS ? FIRDS.fonds : null;
  let lei = "", x = null;
  for (const i of [isin, ...e.isins]) {
    const l = parLei && typeof i === "string" && possedeCle(parLei, i) ? parLei[i][0] : "";
    if (l && possedeCle(IDENTITE.esmaFonds, l)) { lei = l; x = IDENTITE.esmaFonds[l]; break; }
  }
  if (!x && e.source === "N" && possedeCle(IDENTITE.esmaFonds, e.source + e.cmpId)) x = IDENTITE.esmaFonds[e.source + e.cmpId];
  if (!x) return null;
  const [gestion, autorite, cadre, pays] = x;
  const nomGestion = gestion >= 0 ? (IDENTITE.noms || [])[gestion] : "";
  return { gestion: nomGestion || "", autorite: autorite || "", cadre: cadre || "", pays: listePays(pays), lei, politique: "", tranche: 0, parapluie: "" };
}

const nomPays = code => PAYS[code] || code;

// « Central Bank of Ireland (CBI), Irlande » ; le pays seul quand le registre ne donne pas le nom de l'autorité (Italie, Danemark…)
function libelleAutorite(code) {
  const nom = typeof IDENTITE !== "undefined" && IDENTITE && possedeCle(IDENTITE.autorites, code) ? IDENTITE.autorites[code] : "";
  return nom ? `${nom}, ${nomPays(code)}` : nomPays(code);
}

// Lignes d'identité venues du registre. `gestionDeja` : la société de gestion est déjà affichée (liste de la BCE).
// Pour un fonds R, le registre donne aussi le LEI, et la BCE et le GLEIF la politique, la taille et le fonds parapluie.
function lignesEsma(e, esma, gestionDeja) {
  const lignes = [];
  if (esma.gestion && !e.gestionnaire && !gestionDeja) lignes.push([terme("societe_gestion", "Société de gestion"), esc(esma.gestion)]);
  if (esma.autorite) lignes.push([terme("autorite_controle", "Autorité de contrôle"), esc(libelleAutorite(esma.autorite))]);
  if (esma.pays && esma.pays.length) lignes.push([terme("commercialisation", "Commercialisé dans"), esc(`${esma.pays.map(nomPays).join(", ")} (${esma.pays.length} pays)`)]);
  if (esma.cadre) lignes.push([terme("fia", "Type (registre européen)"), esc(CADRES[esma.cadre] || esma.cadre)]);
  if (e.source === "R") {
    const bce = typeof IDENTITE !== "undefined" && IDENTITE ? IDENTITE.bce : "";
    if (esma.lei) lignes.push([terme("lei", "Identifiant LEI"), esc(esma.lei)]);
    if (esma.politique) lignes.push(["Politique d'investissement", `principalement en ${esc(POLITIQUES_BCE[esma.politique] || "autres actifs")}`]);
    if (esma.tranche && TRANCHES_ENCOURS[esma.tranche - 1]) lignes.push([terme("encours", "Encours"),
      `${TRANCHES_ENCOURS[esma.tranche - 1]} <small>(tranche publiée par la BCE${bce ? ` au ${dateFr(bce)}` : ""}, toutes parts confondues)</small>`]);
    if (esma.parapluie) lignes.push([terme("compartiment", "Compartiment de"), esc(esma.parapluie)]);
  }
  return lignes;
}

// Citation de la BCE et du GLEIF pour les informations d'un fonds R qui en viennent (le reste vient de l'ESMA, cité avec l'annuaire)
function sourceBceGleifRegistre(esma) {
  if (typeof IDENTITE === "undefined" || !IDENTITE) return "";
  const srcs = [(esma.politique || esma.tranche) && "BCE – liste des fonds d'investissement de la zone euro", esma.parapluie && "GLEIF – registre des LEI (licence CC0)"].filter(Boolean);
  return srcs.length ? source({ document: srcs.join(", ") + " (réutilisation autorisée en citant la source)", date: IDENTITE.maj }) : "";
}

// Alerte du cadre juridique d'un fonds qui n'est pas un OPCVM (FIA, ELTIF, EuVECA, EuSEF), ou null (même forme que celles de
// detecterPiegesAuto). `geco` : le cadre vient de la base GECO de l'AMF (fonds étranger commercialisé en France), pas du registre de l'ESMA.
function alerteCadre(cadre, geco = false) {
  if (cadre === "AIF") return { niveau: "attention", terme: "fia", titre: "Réservé aux investisseurs professionnels",
    texte: geco ? "D'après la base GECO de l'AMF, ce fonds est un FIA étranger : sa commercialisation en France vise les investisseurs professionnels. Un particulier ne peut en général pas y souscrire."
      : "D'après le registre européen de l'ESMA, ce fonds est un FIA : sa commercialisation dans d'autres pays de l'Union vise les investisseurs professionnels. Un particulier ne peut en général pas y souscrire." };
  if (cadre === "ELTIF") return { niveau: "attention", terme: "fia", titre: "ELTIF : argent bloqué longtemps",
    texte: "Fonds européen d'investissement à long terme (entreprises non cotées, infrastructures) : l'argent est en général bloqué plusieurs années." };
  if (cadre === "EuVECA" || cadre === "EuSEF") return { niveau: "attention", terme: "fia", titre: "Réservé aux investisseurs avertis",
    texte: "Fonds européen de capital-risque ou d'entrepreneuriat social : réservé aux investisseurs professionnels ou qui investissent au moins 100 000 €." };
  return null;
}

// Alertes tirées du registre pour un fonds de la zone registres-ue (même forme que celles de detecterPiegesAuto) :
// le cadre juridique (FIA, ELTIF, EuVECA, EuSEF) puis la commercialisation en France. Sans les pays (informations pas chargées),
// pas d'alerte de commercialisation : on ne sait pas.
function alertesRegistre(e, esma) {
  if (!esma) return [];
  const a = [];
  const cadre = alerteCadre(esma.cadre);
  if (cadre) a.push(cadre);
  if (Array.isArray(esma.pays)) {
    if (!esma.pays.includes("FR")) a.push({ niveau: "attention", terme: "commercialisation", titre: "Fonds non notifié pour la France",
      texte: "D'après le registre européen de l'ESMA, ce fonds n'est pas déclaré pour être proposé en France : ton intermédiaire ne peut en général pas te le vendre." });
    else a.push({ niveau: "info", terme: "commercialisation", titre: "Notifié pour la commercialisation en France (registre européen)",
      texte: esma.cadre && esma.cadre !== "UCITS"
        // FIA, ELTIF, EuVECA, EuSEF : l'alerte du cadre dit déjà « réservé aux professionnels », l'information ne dit pas le contraire
        ? "D'après le registre européen de l'ESMA, ce fonds est déclaré pour être commercialisé en France, en principe auprès d'investisseurs professionnels."
        : "Le fonds est déclaré pour être proposé en France, mais aucune part cotée en bourse n'est connue : demande à ton intermédiaire s'il le propose et où trouver son DIC en français." });
  }
  return a;
}

// Fonds étrangers seulement : les fonds français ont déjà la fiche complète de l'AMF, et les fonds américains (S) ne sont pas dans
// les registres européens (leur identité vient de la SEC). Un fonds R n'a pas d'ISIN : son identité vient du seul registre de l'ESMA.
function identiteEsma(e, isin) {
  if (e.source === "G" || e.source === "S") return { lignes: [], devise: "", source: "" };
  const firds = typeof FIRDS !== "undefined" ? FIRDS : null;
  if (!firds && e.source !== "R") return { lignes: [], devise: "", source: "" };
  const f = firds && isin && firds.fonds[isin];
  const parNom = !!firds && e.source === "N" && firds.parNom.includes(e.source + e.cmpId);
  const lignes = [];
  if (f && f[0]) lignes.push([terme("lei", "Identifiant LEI"), esc(f[0])]);
  if (f && f[2].length) {
    const places = f[2].map(m => ({ mic: m, p: firds.places[m] })).filter(x => x.p);
    const reglementes = places.filter(x => x.p[2]), autres = places.filter(x => !x.p[2]);
    const cites = [...reglementes, ...autres].slice(0, 4);
    const total = f[3] || places.length;   // firds.js ne garde que les 6 principales places
    const reste = total - cites.length;
    lignes.push([terme("cotation_ue", "Cotations dans l'Union européenne"),
      `${cites.map(x => esc(x.p[0])).join(", ")}${reste > 0 ? ` et ${reste} autre${reste > 1 ? "s" : ""} plateforme${reste > 1 ? "s" : ""}` : ""}`
      + `<br><small>${total} place${total > 1 ? "s" : ""} de cotation au total (bourses et plateformes de négociation).</small>`, true]);
  }
  if ((parNom || e.source === "U") && e.isins.length > 1) {
    const autres = e.isins.filter(i => i !== isin);
    lignes.push([terme("part", "Autres parts cotées"), autres.slice(0, 8).map(i => `<a href="#${esc(i)}">${esc(i)}</a>`).join(", ")
      + (autres.length > 8 ? ` et ${autres.length - 8} autres` : ""), true]);
  }
  const notifie = (e.source === "E" || e.source === "U") && notifieFrance(e);
  // la notification vise le fonds (son LEI) : une part en autre devise ou couverte peut ne pas être proposée
  if (notifie) lignes.push([terme("commercialisation", "Commercialisation en France"),
    "fonds notifié (registre européen de l'ESMA)<br><small>La notification vise le fonds dans son ensemble : vérifie que cette part (devise, couverture) est proposée par ton intermédiaire.</small>", true]);
  const reg = identiteRegistres(e, f && f[0], isin);
  const registre = esmaDe(e, isin);
  const lignesRegistre = registre ? lignesEsma(e, registre, !!reg.gestion) : [];
  // Un fonds R cite le registre avec son annuaire (afficherFicheAuto) ; il ne reste ici que la BCE et le GLEIF
  const sourceRegistre = e.source === "R" ? (registre ? sourceBceGleifRegistre(registre) : "") : (notifie || registre ? source({ document: CITATION_ESMA, date: IDENTITE.esma }) : "");
  return { lignes: [...reg.lignes, ...lignes, ...lignesRegistre], parNom, devise: f ? f[1] : "", maitre: reg.maitre, liquidite: reg.liquidite, politique: reg.politique,
    source: (f || parNom ? source({ document: "ESMA – registre FIRDS des instruments cotés (réutilisation autorisée en citant la source) et liste ISO 10383 des places de marché", date: firds.maj }) : "") + reg.source
      + sourceRegistre };
}

// ---------- Agrément de la société de gestion (data/societes.js, liste AMF) ----------

// [n° AMF, début d'autorisation, site internet, statut] de la société, ou null (données absentes, nom vide ou inconnu)
function societeAmf(nom) {
  if (typeof SOCIETES === "undefined") return null;
  return SOCIETES.societes[cleSociete(nom)] || null;
}

function ligneAgrement(e) {
  const s = societeAmf(e.gestionnaire);
  if (!s || s[3] !== "Vivant") return null;   // statut autre : l'alerte de detecterPiegesAuto porte seule l'information
  const [no, debut, site] = s;
  const url = esc(/^https?:\/\//.test(site) ? site : "https://" + site);
  return [terme("agrement_amf", "Agréée par l'AMF"),
    `n° ${esc(no)}, depuis le ${dateFr(debut)}${site ? ` · <a href="${url}" target="_blank" rel="noopener">site de la société</a>` : ""}`];
}

// ---------- Registres publics BCE et GLEIF (data/identite.js), reliés au fonds par son LEI ----------
const POLITIQUES_BCE = { A: "actions", O: "obligations", M: "actions et obligations (fonds mixte)", I: "immobilier", C: "prêts aux entreprises",
  H: "stratégies alternatives (hedge fund)", N: "infrastructures", P: "matières premières", X: "autres actifs" };
const TRANCHES_ENCOURS = ["moins de 1 million d'euros", "1 à 5 millions d'euros", "5 à 50 millions d'euros", "50 à 100 millions d'euros",
  "100 à 500 millions d'euros", "500 millions à 1 milliard d'euros", "1 à 5 milliards d'euros", "plus de 5 milliards d'euros"];

function identiteRegistres(e, lei, isin) {
  const vide = { lignes: [], source: "", maitre: "", liquidite: null, politique: "", gestion: "" };
  if (typeof IDENTITE === "undefined") return vide;
  const x = lei && IDENTITE.fonds[lei];
  const nom = k => (x && x[k] >= 0 ? IDENTITE.noms[x[k]] : "");
  const liq = isin && IDENTITE.liquidite[isin];
  if (!x && !liq) return vide;
  const lignes = [];
  if (x) {
    const [, , politique, etf, ucits, tranche, creation] = x;
    if (nom(0) && !e.gestionnaire) lignes.push([terme("societe_gestion", "Société de gestion"), esc(nom(0))]);
    if (nom(1)) lignes.push([terme("compartiment", "Compartiment de"), esc(nom(1))]);
    if (politique) lignes.push(["Type de fonds", `${etf ? terme("etf", "ETF") + " investi" : "Fonds investi"} principalement en ${esc(POLITIQUES_BCE[politique] || "autres actifs")}${ucits ? ` · ${terme("opcvm", "OPCVM (UCITS)")}` : ""}`]);
    if (tranche) lignes.push([terme("encours", "Encours"), `${TRANCHES_ENCOURS[tranche - 1]} <small>(tranche publiée par la BCE au ${dateFr(IDENTITE.bce)}, toutes parts confondues)</small>`]);
    if (creation && !e.dateCreation) lignes.push(["Création", `${dateFr(creation)} <small>(création de l'entité juridique, d'après le registre LEI)</small>`]);
    if (nom(7)) lignes.push([terme("nourricier", "Fonds nourricier de"), esc(nom(7)), true]);
  }
  const srcs = [x && "BCE – liste des fonds d'investissement de la zone euro", x && "GLEIF – registre des LEI (licence CC0)",
    liq && "ESMA – registre FITRS"].filter(Boolean);
  return {
    lignes, maitre: nom(7), gestion: nom(0), politique: x ? x[2] : "",
    liquidite: liq ? { montant: liq[0], liquide: liq[1] === 1, annee: liq[2] || IDENTITE.fitrs } : null,
    source: source({ document: srcs.join(", ") + " (réutilisation autorisée en citant la source)", date: IDENTITE.maj })
  };
}

// ---------- Cours en bourse des fonds étrangers (js/cours.js) ----------
function blocCoursEtranger(cours, fini, etf) {
  if (!cours) return fini ? nonDispo("Aucun cours relevé en euros sur Xetra ou à la Bourse de Francfort pour cette part.") : "";
  const h = cours.historique, n = h.valeurs.length, dernier = h.valeurs[n - 1];
  const fmt = v => v.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"), { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + " €";
  const evolution = n > 1 ? (dernier / h.valeurs[0] - 1) * 100 : null;
  const s = n > 200 && typeof statistiques === "function" ? statistiques(h) : null;
  return `<h3>${terme("cours_bourse", "Cours en bourse")}</h3>
    ${listeInfos([
      ["Dernier cours", `${fmt(dernier)} <small>le ${h.dates[n - 1].toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"))} (${esc(cours.lieu)})</small>`],
      evolution !== null && [`Évolution depuis le ${h.dates[0].toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"))}`, (evolution > 0 ? "+" : "") + pct(evolution)],
      s && s.perf.a1 !== null && [terme("performance_annualisee", "Performance") + " 1 an", pct(s.perf.a1)],
      s && s.volatilite.a1 !== null && [terme("volatilite", "Volatilité") + " 1 an", pct(s.volatilite.a1)]
    ])}
    ${n >= 5 ? graphiqueVL(h, "Cours de clôture en bourse") : ""}
    <p class="note">Historique en construction : le site relève ce cours chaque jour de bourse depuis le ${h.dates[0].toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"))}.
      La performance et la volatilité sur 1 an apparaîtront quand l'historique couvrira une année.
      ${etf ? "Le cours d'un ETF suit de près sa valeur liquidative." : "Pour un fonds classique, le prix en bourse est fixé par un intermédiaire spécialiste, au plus près de la dernière valeur liquidative connue."}</p>
    ${source({ document: "Deutsche Börse – cours différés gratuits de Xetra et de la Bourse de Francfort (MiFIR art. 13)", date: cours.maj })}`;
}

function ligneLiquiditeEtranger(liq, e) {
  if (!liq) return null;
  const montant = liq.montant >= 1 ? `${liq.montant.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"), { maximumFractionDigits: 1 })} millions d'euros`
    : `${Math.round(liq.montant * 1000).toLocaleString((globalThis.LOCALE_SITE || "fr-FR"))} milliers d'euros`;
  return liq.liquide
    ? { niveau: "faible", texte: `${montant} échangés en moyenne chaque jour en bourse dans l'Union européenne en ${liq.annee} : la part se revend facilement.` }
    : { niveau: e.etf ? "moyen" : "faible", texte: `Seulement ${montant} échangés par jour en bourse en moyenne en ${liq.annee} (part jugée peu liquide par l'ESMA).${e.etf ? " L'écart entre prix d'achat et de vente peut être plus large : préfère les ordres à cours limité." : ""}` };
}

// ---------- Fonds américains (SEC) : données déclarées dans d.sec (voir etats-unis.js) ----------

// « Non précisé » (pays) et « Non précisée » (devise) : la SEC n'a pas donné l'information. Ce n'est ni un pays dominant,
// ni une devise étrangère : ces parts restent dans les graphiques, mais ne comptent dans aucune alerte.
const estNonPrecis = x => /^non precis/.test(normaliser(x && x.nom));

// Part de la composition en devises autres que l'euro (en %), ou null si aucune devise n'est connue
function partHorsEuro(devises) {
  const connues = (devises || []).filter(x => !estNonPrecis(x));
  if (!connues.some(x => x.poids > 0)) return null;
  return connues.filter(x => x.nom !== "EUR").reduce((t, x) => t + x.poids, 0);
}

// Ligne « Risque de change » d'un fonds dont la composition vient de la SEC (null sans devise connue)
function risqueChangeSec(c) {
  const horsEuro = c && c.principale === "sec" ? partHorsEuro(c.devises) : null;
  if (horsEuro === null) return null;
  return { niveau: horsEuro < 10 ? "faible" : horsEuro < 50 ? "moyen" : "élevé",
    texte: `${pct(horsEuro, 0)} des actifs en devises hors euro, d'après la composition déclarée à la SEC.` };
}

// Source avec une date, ou sans date quand la SEC n'en donne pas
function sourceSec(document, date) {
  return date ? source({ document, date }) : `<p class="source">Source : ${esc(document)}</p>`;
}

// Alertes sur les frais d'un fonds américain (résultat de fraisSec, etats-unis.js). Les frais annuels jugés sont les frais
// retenus (nets sauf s'ils dépassent les bruts) ; les droits d'entrée et les frais de sortie comptent chacun pour eux-mêmes.
// Un champ absent (null) ne donne rien : jamais d'exception sur un fonds sans frais lisibles.
function alertesFraisSec(frais) {
  const alertes = [];
  if (!frais) return alertes;
  const annuel = frais.retenu !== undefined ? frais.retenu : frais.net ?? frais.brut ?? null;
  if (typeof annuel === "number") {
    const cout = euros(valeurFinale(10000, 5, 10) - valeurFinale(10000, 5 - annuel, 10));
    if (annuel >= SEUILS_FRAIS.rouge) alertes.push({ niveau: "alerte", terme: "frais_courants", titre: `Frais annuels élevés : ${pct(annuel, 2)}`,
      texte: `Sur 10 000 € placés 10 ans à 5 % brut par an, ces frais coûteraient environ ${cout}. Un ETF comparable coûte souvent moins de 0,3 % par an.` });
    else if (annuel >= SEUILS_FRAIS.orange) alertes.push({ niveau: "attention", terme: "frais_courants", titre: `Frais annuels assez élevés : ${pct(annuel, 2)}`,
      texte: `Sur 10 000 € placés 10 ans à 5 % brut par an, ces frais coûteraient environ ${cout}.` });
  }
  if (frais.entree > 0) alertes.push({ niveau: "attention", terme: "frais_entree", titre: `Droits d'entrée jusqu'à ${pct(frais.entree, 2)}`,
    texte: `Sur 10 000 € investis, jusqu'à ${euros(100 * frais.entree)} peuvent être prélevés dès le départ. Vérifie dans le prospectus s'ils s'appliquent à la façon dont tu achètes.` });
  if (frais.sortie > 0) alertes.push({ niveau: "attention", terme: "frais_sortie", titre: `Frais de sortie jusqu'à ${pct(frais.sortie, 2)}`,
    texte: `Revendre tes parts peut te coûter jusqu'à ${pct(frais.sortie, 2)} du montant retiré, souvent seulement pendant les premières années (frais « différés »).` });
  return alertes;
}

// Bloc « Frais (prospectus déposé à la SEC) » : ce qui existe, « non publié » sinon
function blocFraisSec(frais) {
  const annuel = x => (x === null || x === undefined ? "non publié" : pct(x, 2) + " / an");
  const unique = x => (x === null || x === undefined ? "non publié" : x === 0 ? "aucun" : "jusqu'à " + pct(x, 2));
  return listeInfos([
    [terme("frais_courants", "Frais annuels bruts"), annuel(frais.brut)],
    [terme("frais_nets", "Frais annuels nets"), annuel(frais.net)],
    [terme("frais_courants", "Frais de gestion"), annuel(frais.gestion)],
    [terme("frais_entree", "Droits d'entrée maximum"), unique(frais.entree)],
    [terme("frais_sortie", "Frais de sortie différés"), unique(frais.sortie)]
  ]);
}

const aDesFraisSec = f => !!f && [f.brut, f.net, f.gestion, f.entree, f.sortie].some(x => typeof x === "number");

// Bloc « Performances et risque » d'après les rendements mensuels de la part, convertis en euros. Les points mensuels sont le
// rythme de déclaration à la SEC, pas la fréquence de valorisation du fonds (les fonds américains sont valorisés chaque jour) :
// aucune note sur une « valeur calculée de façon mensuelle ». Sans fonds américain (d.sec absent), rien, sauf pour une série SEC.
function blocPerformancesSec(sec, e) {
  if (!sec) return e.source === "S" ? nonDispo("Performances non disponibles : nous n'avons pas de données de la SEC sur ce fonds.") : "";
  const p = sec.part && !partImplicite(sec.part) ? sec.part : null, h = sec.historique, s = sec.stats;   // part implicite : pas nommée
  if (!h) return nonDispo(`${p ? "Cette part n'a" : "Ce fonds n'a"} pas d'historique de rendements déclaré à la SEC.`);
  const stats = s ? listeInfos([
    [terme("performance_annualisee", "Performance annualisée") + " 1 an", pct(s.perf.a1)],
    [terme("performance_annualisee", "Performance annualisée") + " 3 ans", pct(s.perf.a3)],
    [terme("performance_annualisee", "Performance annualisée") + " 5 ans", pct(s.perf.a5)],
    [terme("volatilite", "Volatilité") + " 1 an", pct(s.volatilite.a1)],
    [terme("volatilite", "Volatilité") + " 3 ans", pct(s.volatilite.a3)],
    [terme("volatilite", "Volatilité") + " 5 ans", pct(s.volatilite.a5)],
    [terme("max_drawdown", "Perte maximale"), `${pct(s.maxDrawdown.valeur)} <small>(${esc(s.maxDrawdown.periode)})</small>`]
  ]) : nonDispo("Historique de moins d'un an : la performance annualisée et la volatilité ne sont pas calculées.");
  return `<h3>Performances et risque${p ? ` <small>(part « ${esc(p.nom)} »)</small>` : ""}</h3>
    ${stats}
    ${h.ignores ? `<p class="note">Un ou plusieurs rendements mensuels aberrants déclarés à la SEC ont été écartés.</p>` : ""}
    ${graphiqueVL(h, "Valeur d'une part en euros (base 100)")}
    <p class="note">Rendements mensuels déclarés à la SEC (${terme("n_port", "formulaire N-PORT")}), frais déduits, convertis en euros (taux BCE de fin de mois).
      Les performances passées ne préjugent pas des performances futures.</p>
    ${sourceSec("SEC – EDGAR (formulaires N-PORT), converti en euros (taux BCE)", sec.detail && sec.detail.date)}`;
}

// Frais d'une part pour la liste de la section 6
function libelleFraisPart(part) {
  const f = fraisSec(part);
  if (!f || f.retenu === null) return "frais non publiés";
  return `frais ${f.retenu === f.net ? "nets" : "bruts"} ${pct(f.retenu, 2)} par an`;
}

// Section 6 d'un fonds américain : les parts du fonds (même portefeuille, frais et tickers différents)
function comparaisonSec(sec) {
  const parts = ((sec.detail && sec.detail.parts) || []).map(lirePartSec);
  if (!parts.length) return `<p>Aucune part n'est déclarée pour ce fonds dans les données de la SEC.</p>`;
  if (parts.length === 1 && partImplicite(parts[0])) return `<p>Ce fonds n'a qu'une seule part${parts[0].ticker ? ` (ticker ${esc(parts[0].ticker)})` : ""}.</p>`;
  const affichee = sec.part ? sec.part.classe : null;
  const intro = parts.length > 1
    ? `Ce fonds existe en <strong>${parts.length} parts</strong>. Elles ont le même portefeuille, mais des frais et des tickers différents. Une autre part est parfois moins chère.`
    : "Ce fonds n'a qu'une seule part.";
  return `<p>${intro}</p>
    <ul class="similaires">${parts.map(pa => {
      const nom = `${esc(pa.nom)}${pa.ticker ? ` — ${esc(pa.ticker)}` : ""}`;
      return `<li>${pa.classe === affichee ? `<strong>${nom} (cette part)</strong>` : nom} <small>${esc(libelleFraisPart(pa))}</small></li>`;
    }).join("")}</ul>`;
}

// ---------- Détection des pièges (fonds automatiques) ----------

// Fonds réservés aux investisseurs avertis, reconnaissables à leur nom (même règle dans scripts/construire_annuaire.py)
const RESERVE_AVERTIS = /\bSIF\b|\bRAIF\b|Specialist Investment Fund|Spezial-?(AIF|fonds|sondervermögen)/i;

function detecterPiegesAuto(e, d) {
  const p = [];
  const nom = indicesDuNom(e.nom);
  const dic = d && d.dic;
  const k = e.classification;

  // Fonds du registre de l'ESMA (zone registres-ue) : cadre juridique (FIA, ELTIF…) et commercialisation en France d'après le registre ;
  // FIA étranger commercialisé en France : son cadre d'après GECO (nature « FIA », « ELTIF », « EuVECA » ou « EuSEF »)
  const cadreGeco = e.source === "N" && possedeCle(CADRE_DE_LIBELLE, e.nature) ? alerteCadre(CADRE_DE_LIBELLE[e.nature], true) : null;
  const registre = e.source === "R" ? alertesRegistre(e, esmaDe(e)) : cadreGeco ? [cadreGeco] : [];

  // Où le fonds peut être vendu
  if (horsEee(e)) p.push({ niveau: "alerte", terme: "dic", titre: `Fonds de droit non européen (${PAYS[e.pays] || e.pays})`,
    texte: "Ce fonds n'a pas de DIC européen : les banques et courtiers ne peuvent en général pas le proposer aux particuliers en France, et il n'offre pas les protections des fonds européens (règles UCITS). Cherche plutôt un ETF ou un fonds européen qui suit le même indice." });
  else if (e.source === "U" && notifieFrance(e)) p.push({ niveau: "info", terme: "commercialisation", titre: "Notifié pour la commercialisation en France (registre européen)",
    texte: "D'après le registre européen de l'ESMA, ce fonds est déclaré pour être proposé en France, mais nous ne l'avons pas trouvé dans la base GECO de l'AMF sous cet ISIN. Vérifie auprès de ton intermédiaire qu'il le propose et que son DIC existe en français." });
  else if (e.source === "U") p.push({ niveau: "attention", terme: "commercialisation", titre: "Fonds absent de la liste des fonds vendus en France",
    texte: "Ce fonds est coté sur une bourse européenne, mais nous ne l'avons pas trouvé parmi les fonds étrangers déclarés à l'AMF (base GECO) : il n'est peut-être pas proposé en France. Ton intermédiaire peut refuser l'ordre, et ses documents sont souvent en anglais ou en allemand seulement." });

  p.push(...registre);

  const agrement = e.source === "S" ? null : societeAmf(e.gestionnaire);   // la structure déposante d'un fonds américain n'est pas dans la liste de l'AMF
  if (agrement && agrement[3] !== "Vivant") p.push({ niveau: "attention", terme: "societe_gestion", titre: `Agrément de la société de gestion : ${agrement[3]}`,
    texte: "La liste des sociétés de gestion agréées publiée par l'AMF indique ce statut pour la société qui gère ce fonds. Renseigne-toi auprès de ton intermédiaire avant d'investir." });

  // (un fonds du registre dit déjà « Réservé aux investisseurs… » d'après son cadre : pas de deuxième alerte du même genre)
  if (e.source !== "G" && RESERVE_AVERTIS.test(e.nom) && !registre.some(a => a.titre.startsWith("Réservé aux investisseurs"))) p.push({ niveau: "attention", terme: "opcvm", titre: "Fonds réservé aux investisseurs avertis",
    texte: "D'après son nom, c'est un fonds spécialisé (SIF ou RAIF luxembourgeois, ou fonds « spécial » allemand) : il est réservé aux investisseurs professionnels ou avertis, avec en général un montant minimum élevé (au moins 125 000 € pour un SIF luxembourgeois)." });

  // Structure du fonds
  if (/formule/i.test(k)) p.push({ niveau: "alerte", terme: "formule", titre: "Fonds à formule",
    texte: "Le gain dépend d'une formule fixée à l'avance et n'est acquis qu'à l'échéance. Une sortie anticipée se fait au prix du jour, souvent pénalisée. Lisez la formule dans le DIC." });
  if (/Garanti|protection/i.test(k)) p.push({ niveau: "attention", terme: "formule", titre: "Capital garanti ou protégé… sous conditions",
    texte: "La garantie ne vaut en général qu'à une date précise, et dépend de la solidité de la banque garante." });
  if (/risques|innovation|proximit/i.test(k)) p.push({ niveau: "alerte", terme: "risque_liquidite", titre: "Capital-investissement : argent bloqué plusieurs années",
    texte: "Ces fonds investissent dans des entreprises non cotées. Votre argent est généralement bloqué 7 à 10 ans et le risque de perte en capital est élevé. Les frais sont souvent importants." });
  if (/sp[ée]culatif|alternative/i.test(k)) p.push({ niveau: "alerte", terme: "derives", titre: "Stratégies complexes",
    texte: "Ce type de fonds peut utiliser le levier et des produits dérivés. Il est réservé à des investisseurs avertis." });
  if (/Immobilier/i.test(k)) p.push({ niveau: "attention", terme: "risque_liquidite", titre: "Fonds immobilier : revente parfois lente",
    texte: "En cas de nombreuses demandes de sortie, le remboursement de vos parts peut prendre du temps ou être suspendu." });
  if (/FCPE/.test(e.nature)) p.push({ niveau: "info", terme: "liquidite", titre: "Épargne salariale (FCPE)",
    texte: "Les sommes sont en général bloquées 5 ans (PEE) ou jusqu'à la retraite (PERCO/PERECO), sauf cas de déblocage anticipé prévus par la loi." });
  if (/titres de l.entreprise/i.test(k)) p.push({ niveau: "alerte", terme: "top10", titre: "Investi dans une seule entreprise : la vôtre",
    texte: "Si l'entreprise traverse des difficultés, vous risquez de perdre à la fois une partie de votre épargne et votre emploi. C'est une concentration extrême." });
  if (!e.public && e.source !== "R" && !cadreGeco) p.push({ niveau: "info", terme: "opcvm", titre: "Fonds réservé",
    texte: "Ce fonds est réservé à une catégorie d'investisseurs (institutionnels, salariés d'une entreprise, 20 porteurs au plus…)." });

  // Informations lues dans le DIC
  if (dic) {
    if (dic.nourricier) p.push({ niveau: "alerte", terme: "nourricier", titre: "Fonds nourricier : une couche de frais en plus",
      texte: `Le DIC indique que ce fonds investit dans un fonds « maître »${dic.maitre ? ` (${dic.maitre})` : ""}. Il ajoute ses propres frais : comparez ses frais avec ceux du fonds maître, qui est parfois accessible directement.`,
      lien: dic.maitre ? destinationFonds(fondsParNom(dic.maitre)) : null, lienTexte: dic.maitre });
    if (dic.fondsDeFonds) p.push({ niveau: "attention", terme: "fonds_de_fonds", titre: "Fonds de fonds : double niveau de frais",
      texte: "Le DIC indique que ce fonds investit une grande partie de son actif dans d'autres fonds, qui prélèvent aussi leurs frais." });
    const courants = (dic.gestion || 0) + (dic.transaction || 0);
    if (dic.gestion !== null && dic.gestion !== undefined) {
      if (courants >= SEUILS_FRAIS.rouge) p.push({ niveau: "alerte", terme: "frais_courants", titre: `Frais annuels élevés : ${pct(courants, 2)}`,
        texte: `Sur 10 000 € placés 10 ans à 5 % brut par an, ces frais coûteraient environ ${euros(valeurFinale(10000, 5, 10) - valeurFinale(10000, 5 - courants, 10))}. Un ETF comparable coûte souvent moins de 0,3 % par an.` });
      else if (courants >= SEUILS_FRAIS.orange) p.push({ niveau: "attention", terme: "frais_courants", titre: `Frais annuels assez élevés : ${pct(courants, 2)}`,
        texte: `Sur 10 000 € placés 10 ans à 5 % brut par an, ces frais coûteraient environ ${euros(valeurFinale(10000, 5, 10) - valeurFinale(10000, 5 - courants, 10))}.` });
    }
    if (dic.entree > 0) p.push({ niveau: "attention", terme: "frais_entree", titre: `Droits d'entrée jusqu'à ${pct(dic.entree)}`,
      texte: `Sur 10 000 € investis, jusqu'à ${euros(100 * dic.entree)} peuvent être prélevés dès le départ. Souvent négociables, voire nuls en assurance-vie en ligne.` });
    if (dic.sortie > 0) p.push({ niveau: "attention", terme: "frais_sortie", titre: `Frais de sortie jusqu'à ${pct(dic.sortie)}`,
      texte: `Revendre vos parts peut vous coûter jusqu'à ${pct(dic.sortie)} du montant retiré.` });
    if (dic.performance) p.push({ niveau: "attention", terme: "surperformance", titre: "Commission de surperformance",
      texte: `Extrait du DIC : « ${dic.performance.slice(0, 220)}${dic.performance.length > 220 ? "…" : ""} ». Les bonnes années, elle s'ajoute aux frais annuels.`, extraitDic: true });
    if (dic.levier) p.push({ niveau: "attention", terme: "levier", titre: "Effet de levier possible",
      texte: "Le DIC mentionne un effet de levier : les gains comme les pertes peuvent être amplifiés." });
  }

  // Frais déclarés dans le prospectus déposé à la SEC (fonds américain, ou fonds européen qui est aussi une série américaine)
  if (d && d.sec) p.push(...alertesFraisSec(d.sec.frais));

  // Révélé par l'inventaire (moteur 1)
  const compo = e.source === "G" && d && d.composition && d.composition.c;
  const inv = compo && compo.inventaire;
  if (inv && inv.swapsPct >= 50 && !estSynthetique(e, nom, dic)) {
    const panier = (inv.top10 || []).slice(0, 3).map(l => l.nom).join(", ");
    p.push({ niveau: "attention", terme: "replication_synthetique", titre: "Réplication synthétique révélée par l'inventaire",
      texte: `Le rapport annuel montre un contrat d'échange (swap) couvrant environ ${Math.round(inv.swapsPct)} % de l'actif. Le fonds détient en réalité d'autres titres (${panier}…) et échange leur performance contre celle de son objectif. Si la banque contrepartie faisait défaut, le fonds pourrait perdre une partie de sa valeur (risque limité à 10 % de l'actif par la réglementation UCITS).` });
  }
  if (inv && inv.partFonds >= 50 && !(dic && (dic.nourricier || dic.fondsDeFonds))) {
    const premier = (inv.top10 || [])[0];
    if (premier && premier.poids >= 80) p.push({ niveau: "alerte", terme: "nourricier", titre: "Fonds nourricier (révélé par l'inventaire)",
      texte: `${pct(premier.poids)} de l'actif est placé dans un seul autre fonds : « ${premier.nom} ». Ce fonds ajoute ses propres frais à ceux du fonds qu'il détient. Vérifiez si ce fonds sous-jacent est accessible directement, avec moins de frais.`,
      lien: destinationFondsDetenu(premier), lienTexte: premier.nom });
    else p.push({ niveau: "attention", terme: "fonds_de_fonds", titre: "Fonds de fonds (révélé par l'inventaire)",
      texte: `Environ ${Math.round(inv.partFonds)} % de l'actif est placé dans d'autres fonds, qui prélèvent aussi leurs propres frais : vous payez deux niveaux de frais.` });
  }

  // Indices tirés du nom
  if (nom.levier) p.push({ niveau: "alerte", terme: "levier", titre: "Produit à effet de levier ou inversé",
    texte: "Le nom indique un levier ou une position « short ». Ces produits sont conçus pour du très court terme : sur la durée, leur performance peut fortement s'écarter de celle de l'indice." });
  if (estSynthetique(e, nom, dic)) p.push({ niveau: "attention", terme: "replication_synthetique", titre: "Réplication synthétique (via swap)",
    texte: "Le fonds obtient la performance de l'indice grâce à un contrat avec une banque. Si cette banque faisait défaut, le fonds pourrait perdre une partie de sa valeur (risque limité à 10 % de l'actif par la réglementation UCITS)." +
      (nom.pea && nom.horsEurope ? " C'est ce mécanisme qui rend éligible au PEA un fonds qui suit un indice hors Europe." : "") });

  // Données de marché
  if (d && d.stats && d.stats.frequence !== "quotidienne") p.push({ niveau: "attention", terme: "liquidite", titre: `Valeur calculée de façon ${d.stats.frequence}`,
    texte: "Vous ne pouvez acheter ou vendre qu'aux dates de calcul de la valeur liquidative, pas n'importe quel jour." });
  if (d && d.encours && !d.encours.horsEuro && d.encours.montant < 50) p.push({ niveau: "attention", terme: "encours", titre: `Petit fonds : ${d.encours.montant.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"), { maximumFractionDigits: 1 })} M€`,
    texte: "Les petits fonds sont plus souvent fermés ou fusionnés, ce qui peut vous obliger à vendre au mauvais moment." });

  // Informations
  const part = d && d.part;
  if (part && part.parAffctnRevnuLib) p.push({ niveau: "info", terme: /distrib/i.test(part.parAffctnRevnuLib) ? "distribution" : "capitalisation",
    titre: part.parAffctnRevnuLib, texte: /distrib/i.test(part.parAffctnRevnuLib) ? "Les revenus vous sont versés régulièrement." : "Les revenus sont réinvestis automatiquement dans le fonds." });
  else if (nom.distribution || nom.capitalisation) p.push({ niveau: "info", terme: nom.distribution ? "distribution" : "capitalisation",
    titre: nom.distribution ? "Part distribuante (d'après le nom)" : "Part capitalisante (d'après le nom)", texte: "" });
  if (nom.couvert) p.push({ niveau: "info", terme: "couverture_change", titre: "Part couverte contre le risque de change (d'après le nom)", texte: "" });
  if (nom.pea) p.push({ niveau: "info", terme: "pea", titre: "Éligible au PEA (d'après le nom)", texte: "" });
  return p;
}

// ---------- Rendu ----------

const ICONE_SIMULER = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 20h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 16l4-4 3 2 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 8l4-3M16 8l4 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.5 2.5"/></svg>`;

function badgeSource(texte) {
  return `<span class="badge-source">${esc(texte)}</span>`;
}

function listeInfos(infos) {
  return `<dl class="grille-infos">${infos.filter(Boolean).map(([t, v, large]) =>
    `<div${large ? ' class="large"' : ""}><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
}

function nonDispo(texte) {
  return `<p class="non-dispo">${texte}</p>`;
}

// Petit graphique de la valeur liquidative (SVG), avec info au survol
function graphiqueVL(h, legende = "Valeur liquidative de la part") {
  if (!h) return "";
  const n = h.valeurs.length, L = 640, H = 180, marge = 4;
  const min = Math.min(...h.valeurs), max = Math.max(...h.valeurs);
  const x = i => marge + (i / (n - 1)) * (L - 2 * marge);
  const y = v => H - marge - ((v - min) / (max - min || 1)) * (H - 2 * marge);
  let chemin = "";
  const pas = Math.max(1, Math.floor(n / 600)); // on allège les longues séries
  for (let i = 0; i < n; i += pas) chemin += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(h.valeurs[i]).toFixed(1);
  chemin += "L" + x(n - 1).toFixed(1) + " " + y(h.valeurs[n - 1]).toFixed(1);
  const fmt = d => d.toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"), { month: "short", year: "numeric" });
  return `<figure class="graphique-vl" data-n="${n}">
    <figcaption>${esc(legende)}, du ${h.dates[0].toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"))} au ${h.dates[n - 1].toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"))}</figcaption>
    <div class="graphique-zone">
      <svg viewBox="0 0 ${L} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(legende)} : évolution">
        <path d="${chemin}" class="ligne-vl" vector-effect="non-scaling-stroke"/>
        <line class="curseur-vl" x1="0" x2="0" y1="0" y2="${H}" vector-effect="non-scaling-stroke" visibility="hidden"/>
      </svg>
      <div class="bulle-vl" hidden></div>
    </div>
    <div class="axe-vl"><span>${fmt(h.dates[0])}</span><span>min ${min.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"))} · max ${max.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"))}</span><span>${fmt(h.dates[n - 1])}</span></div>
  </figure>`;
}

// `rang` : numéro du graphique dans la page (0 = le premier), quand une fiche en a plusieurs
function activerGraphiqueVL(racine, h, rang = 0) {
  const fig = racine.querySelectorAll(".graphique-vl")[rang];
  if (!fig || !h) return;
  const zone = fig.querySelector(".graphique-zone"), curseur = fig.querySelector(".curseur-vl"), bulle = fig.querySelector(".bulle-vl");
  const n = h.valeurs.length;
  const bouger = ev => {
    const r = zone.getBoundingClientRect();
    const px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width;
    const i = Math.min(n - 1, Math.max(0, Math.round(px * (n - 1))));
    const xSvg = 4 + (i / (n - 1)) * (640 - 8);
    curseur.setAttribute("x1", xSvg); curseur.setAttribute("x2", xSvg); curseur.setAttribute("visibility", "visible");
    bulle.hidden = false;
    bulle.textContent = `${h.dates[i].toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR"))} : ${h.valeurs[i].toLocaleString((globalThis.LOCALE_SITE || "fr-FR"))}`;
    bulle.style.left = Math.min(Math.max(0, px * r.width - 60), r.width - 130) + "px";
  };
  const cacher = () => { curseur.setAttribute("visibility", "hidden"); bulle.hidden = true; };
  zone.addEventListener("mousemove", bouger);
  zone.addEventListener("touchmove", bouger, { passive: true });
  zone.addEventListener("mouseleave", cacher);
  zone.addEventListener("touchend", cacher);
}

// ---------- Sections 2 et 3 : composition calculée ----------

function badgeQualite(q) {
  return q ? `<span class="pastille pastille-${q.niveau === "vert" ? "vert" : q.niveau === "orange" ? "orange" : "rouge"}">${esc(q.texte)}</span>` : "";
}

function blocStyle(st, q) {
  if (!st) return "";
  const dollar = st.r2 < 0.8 ? "" : st.dollar.couche <= -10 && st.dollar.actions >= 15 ? `<p class="note">Couche « dollar » négative (${st.dollar.couche} %) : le fonds semble <strong>couvrir</strong> une partie de son exposition au dollar.</p>`
    : st.dollar.couche >= 10 ? `<p class="note">Couche « dollar » positive (+${st.dollar.couche} %) : le fonds semble détenir des actifs en dollars en plus de ses actions américaines (obligations ou liquidités en dollars).</p>` : "";
  return `
    <h3>${terme("analyse_style", "Ce que révèlent les rendements")} ${badgeQualite(q)}</h3>
    <p class="aide">Mélange de références qui reproduit le mieux les variations hebdomadaires du fonds, du ${st.debut.toLocaleDateString ? st.debut.toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR")) : dateFr(st.debut)} au ${st.fin.toLocaleDateString ? st.fin.toLocaleDateString((globalThis.LOCALE_SITE || "fr-FR")) : dateFr(st.fin)}
      (${st.semaines} semaines, ${terme("r2", "R²")} = ${pct(st.r2 * 100, 0)}, écart résiduel ${pct(st.ecartSuivi)} par an).</p>
    ${barres(st.expositions.map(x => ({ nom: x.nom, poids: x.poids })))}
    ${dollar}`;
}

function sectionRepartitionAuto(e, isin, d, dic, docsHtml, srcDic, chargement) {
  const objectif = dic && dic.objectif ? `<h3>Objectif et politique d'investissement <small>(extrait du DIC)</small></h3><blockquote class="extrait">${esc(dic.objectif)}</blockquote>` : "";
  const docs = docsHtml ? `<details class="documents-details"><summary>Documents officiels</summary>${docsHtml}</details>` : "";
  const compo = d && d.composition;
  const c = compo && compo.c;
  let corps = "";

  if (chargement) corps = `<p class="chargement">Chargement des données…</p>`;
  else if (compo && compo.jumeau) corps += `<p class="note">Pas de données publiques pour ce fonds étranger. Estimation à partir d'un fonds français qui suit le <strong>même indice (${esc(compo.jumeau.indice)})</strong> :
      <a href="${esc(lienAutreFonds(compo.jumeau.fonds.isins[0]))}">${esc(compo.jumeau.fonds.nom)}</a>${/ESG|SRI|SCREENED|CLIMATE|PAB|CTB|SELECTION|PARIS/i.test(compo.jumeau.fonds.nom) ? " (version ESG ou climat de l'indice : la composition peut légèrement différer)" : ""}. Les frais et la méthode de réplication peuvent différer.</p>`;

  if (!chargement && c && c.principale) {
    const seuils = chargerSeuils();
    const methodes = {
      inventaire: () => `calculée par nos soins à partir des <strong>${c.inventaire.nbLignes} lignes</strong> de l'${terme("inventaire", "inventaire")} publié dans le ${esc(c.inventaire.document.docTypeLib.toLowerCase())} du ${dateFr(c.inventaire.document.dateEffet)}`,
      tableaux: () => `lue dans les tableaux de répartition du ${esc(c.inventaire.document.docTypeLib.toLowerCase())} du ${dateFr(c.inventaire.document.dateEffet)}`,
      style: () => `estimée par l'${terme("analyse_style", "analyse des rendements")} (fiabilité : ${esc(c.qualite ? c.qualite.texte : "n.d.")})`,
      sec: () => `déclarée par le fonds à la SEC (${terme("n_port", "formulaire N-PORT")}${c.sec.lignes ? `, ${c.sec.lignes.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"))} lignes` : ""}) au ${dateFr(c.sec.date)}`
    };
    const methode = methodes[c.principale]();
    const top = (c.top10 || []).slice(0, 10);
    const totalTop = top.reduce((t, l) => t + l.poids, 0);
    const synth = c.notes.some(n => n.type === "synthetique");
    corps += `
      <p class="methode">Répartition ${methode}.</p>
      ${c.notes.map(n => `<p class="note">${esc(n.texte)}</p>`).join("")}
      <div class="deux-colonnes">
        ${c.pays && c.pays.length ? `<div><h3>Par pays${c.principale === "style" ? " <small>(pays identifiables)</small>" : c.inventaire && c.inventaire.sourcePays === "tableau" ? " <small>(principaux pays publiés)</small>" : c.inventaire && c.inventaire.sourcePays === "devise" ? " <small>(déduit de la devise de cotation)</small>" : ""}</h3>${barres(c.pays, seuils.pays.rouge)}</div>` : ""}
        ${c.zones && c.zones.length ? `<div><h3>Par zone</h3>${barres(c.zones)}</div>` : ""}
        ${c.secteurs && c.secteurs.length ? `<div><h3>Par secteur</h3>${barres(c.secteurs, seuils.secteur.rouge)}</div>` : ""}
        ${c.classes && c.classes.length ? `<div><h3>Par ${terme("classe_actifs", "classe d'actifs")}</h3>${barres(c.classes)}</div>` : ""}
        ${c.devises && c.devises.length ? `<div><h3>Par devise</h3>${barres(c.devises)}</div>` : ""}
      </div>
      ${top.length ? `<h3>${terme("top10", synth ? "Titres détenus (panier de substitution)" : c.lignesSontDesFonds ? "Principaux fonds détenus" : "Principales lignes")} <span class="total">(${pct(totalTop)} du fonds)</span></h3>
        ${(() => { const liens = top.map(l => synth ? null : destinationFondsDetenu(l));
          return barres(top.map((l, i) => ({ nom: l.nom, poids: l.poids, lien: liens[i] })), null, Math.min(100, Math.ceil(Math.max(...top.map(l => l.poids), 1) / 10) * 10)) + aideLiensFonds(liens); })()}` : ""}
      ${top.length && !synth && !c.lignesSontDesFonds && typeof blocActusEntreprises === "function" ? blocActusEntreprises(top) : ""}
      ${c.principale !== "style" && c.style ? blocStyle(c.style, c.qualite) : c.principale === "style" ? blocStyle(c.style, c.qualite) : ""}`;
  } else if (!chargement && (compo ? compo.fini : e.source === "S")) {
    corps += nonDispo(e.source === "G"
      ? d && d.sansDic === "panne" ? "Composition non calculable : la base GECO de l'AMF ne répond pas. Réessaie plus tard."
      : "Composition non calculable : aucun rapport annuel lisible dans GECO et historique de valeurs liquidatives insuffisant."
      : e.source === "S" ? "Composition non disponible : ce fonds n'a pas déposé d'inventaire N-PORT récent à la SEC."
      : "Composition non calculable : aucune donnée publique gratuite pour ce fonds et aucun fonds français ne suit un indice reconnu dans son nom.");
  }
  if (!chargement && compo && !compo.fini) {
    corps += `<p class="chargement" id="progression-compo">${esc(compo.progression || "Analyse de la composition en cours…")}</p>`;
  }
  if (!chargement && !compo && e.source !== "G" && e.source !== "S") corps += `<p class="chargement">Recherche d'un fonds français comparable…</p>`;

  const sources = [];
  if (c && c.inventaire && c.inventaire.document) sources.push(`<a href="${GECO_API}/document/download/${c.inventaire.document.idInterne}" target="_blank" rel="noopener">${esc(c.inventaire.document.docTypeLib)} du ${dateFr(c.inventaire.document.dateEffet)}</a> (AMF – GECO)`);
  if (c && c.style) sources.push("valeurs liquidatives (AMF – GECO) et taux de la Banque centrale européenne");
  if (c && c.sec) sources.push("formulaire N-PORT (SEC – EDGAR)");
  return `<section class="carte"><h2><span class="num-section">2.</span> Où est investi l'argent ?</h2>
    ${objectif}${corps}
    ${sources.length ? `<p class="source">Données brutes : ${sources.join(" ; ")}. Calculs : ce site.</p>` : ""}
    ${srcDic ? source(srcDic) : ""}
    ${docs}
  </section>`;
}

function sectionConcentrationAuto(e, d, chargement) {
  const c = d && d.composition && d.composition.c;
  const alertes = [];
  if (c && c.principale) {
    const seuils = chargerSeuils();
    // Une part « Non précisé(e) » (pays ou devise inconnus de la SEC) reste dans les graphiques mais ne compte dans aucune alerte
    const pf = pseudoFonds(c);
    pf.repartition.pays = pf.repartition.pays.filter(x => !estNonPrecis(x));
    pf.repartition.devises = pf.repartition.devises.filter(x => !estNonPrecis(x));
    const brutes = alertesConcentration(pf, seuils);
    for (const a of brutes) {
      if (a.cle === "devise" && c.principale === "sec" && !pf.repartition.devises.length) continue;   // aucune devise connue : ni alerte ni « peu d'exposition »
      // Avec l'analyse des rendements, seuls les États-Unis et le Japon sont identifiables comme pays
      if (a.cle === "pays" && c.principale === "style" && a.niveau === "vert") {
        // on juge la concentration géographique sur la seule partie actions
        const za = c.style && c.style.zonesActions;
        const z = za && za.zones[0];
        if (z && za.total >= 20) alertes.push({ niveau: z.poids > seuils.pays.rouge ? "orange" : "vert",
          titre: z.poids > seuils.pays.rouge ? `Actions concentrées sur une zone : ${z.nom} (${pct(z.poids, 0)} des actions)` : "Actions réparties entre plusieurs zones",
          explication: z.poids > seuils.pays.rouge ? `La partie actions (≈ ${za.total} % du fonds) dépend surtout d'une seule grande zone géographique : si ses marchés chutent, cette partie du fonds baisse d'un bloc.` : `La première zone (${z.nom}) représente ${pct(z.poids, 0)} de la partie actions.` });
        continue;
      }
      if (a.cle === "secteur" && c.principale === "style") continue;
      if ((a.cle === "top10" || a.cle === "ligne") && (!c.top10 || !c.top10.length)) continue;
      if (a.cle === "top10" && a.niveau === "info" && c.notes.some(n => n.type === "synthetique")) {
        alertes.push({ ...a, titre: "Lignes détenues = panier de substitution",
          explication: "Les titres détenus ne servent que de garantie au swap : leur poids ne mesure pas la concentration réelle, qui est celle de l'indice suivi." });
        continue;
      }
      if (a.cle === "secteur" && (!c.secteurs || !c.secteurs.length)) continue;
      alertes.push(a);
    }
    if (c.style && c.style.techUs > seuils.secteur.orange) alertes.push({ niveau: c.style.techUs > seuils.secteur.rouge ? "rouge" : "orange",
      titre: `Forte dépendance aux valeurs technologiques américaines (≈ ${pct(c.style.techUs, 0)})`,
      explication: "Les rendements du fonds suivent de près ceux du Nasdaq-100 : en cas de chute des grandes valeurs technologiques, le fonds serait fortement touché." });
  } else {
    if (/françaises/i.test(e.classification)) alertes.push({ niveau: "rouge", titre: "Concentré sur un seul pays : la France",
      explication: "D'après sa classification AMF, au moins 60 % du fonds est investi en actions françaises." });
    if (/zone euro|Union Europ/i.test(e.classification)) alertes.push({ niveau: "orange", titre: "Concentré sur une seule zone géographique",
      explication: "D'après sa classification AMF, au moins 60 % des actions viennent d'une même zone (Europe)." });
  }
  if (/titres de l.entreprise/i.test(e.classification)) alertes.push({ niveau: "rouge", titre: "Une seule entreprise",
    explication: "Le fonds est investi dans l'entreprise qui vous emploie : concentration maximale." });

  const enCours = !chargement && d && d.composition && !d.composition.fini;
  return `
  <section class="carte">
    <h2><span class="num-section">3.</span> Surexposition et concentration</h2>
    ${c && c.principale ? `<p class="aide">Alertes calculées sur la composition ci-dessus. Seuils modifiables dans « Réglages des alertes ».</p>` : ""}
    ${alertes.length ? `<ul class="liste-alertes">${alertes.map(a => `<li class="alerte alerte-${a.niveau}">${pastille(a.niveau)}<div><strong>${esc(a.titre)}</strong><p>${esc(a.explication)}</p></div></li>`).join("")}</ul>` : ""}
    ${chargement || enCours ? `<p class="chargement">Calcul en attente de la composition…</p>` : !(c && c.principale)
      ? nonDispo(e.source === "S" ? "Composition non disponible : ce fonds n'a pas déposé d'inventaire N-PORT récent à la SEC, donc aucune alerte de concentration n'est calculée."
        : "Composition non disponible : les alertes ci-dessus (s'il y en a) sont déduites de la classification AMF.") : ""}
  </section>`;
}

// ---------- Suivre ce fonds (mode comptes seulement, js/mode-site.js) ----------
// En mode gratuit, aucun bouton n'est rendu (et data-seulement="comptes" le masquerait de toute façon).
// Sans session : lien vers la connexion, qui ramène sur la fiche. Connecté : bouton « ☆ Suivre ce fonds » / « ★ Suivi ».
// Liste des fonds suivis (clés), lue une fois dans le compte par chargerSuivis() (js/app.js) ; null tant qu'elle n'est pas lue.
let FONDS_SUIVIS = null;
const TEXTE_SUIVRE = "☆ Suivre ce fonds", TEXTE_SUIVI = "★ Suivi";
function suiviPossible() {
  return typeof modeSite === "function" && typeof location !== "undefined" && modeSite(location.hostname) === "comptes" && typeof Compte !== "undefined";
}
// Sans session (ou session expirée) : lien vers la connexion, qui ramène sur la fiche
function lienConnexionSuivi(cle) {
  return `<a class="btn btn-secondaire btn-suivre" data-seulement="comptes" title="Connecte-toi pour suivre ce fonds et recevoir ses alertes par e-mail"
      href="${esc(racineSite())}connexion.html?vue=connexion&amp;retour=${encodeURIComponent("decrypte.html#" + cle)}">${TEXTE_SUIVRE}</a>`;
}
function boutonSuivi(cle) {
  if (!suiviPossible()) return "";
  if (!Compte.session()) return lienConnexionSuivi(cle);
  const suivi = !!FONDS_SUIVIS && FONDS_SUIVIS.has(cle);
  return `<button type="button" class="btn btn-secondaire btn-suivre" data-seulement="comptes" data-suivre="${esc(cle)}" aria-pressed="${suivi}">${suivi ? TEXTE_SUIVI : TEXTE_SUIVRE}</button>
      <span class="message-suivi" data-seulement="comptes" data-message-suivi role="status" aria-live="polite"></span>`;
}
// Met tous les boutons de la page à l'état de FONDS_SUIVIS
function majBoutonsSuivi() {
  document.querySelectorAll("[data-suivre]").forEach(b => {
    const suivi = !!FONDS_SUIVIS && FONDS_SUIVIS.has(b.dataset.suivre);
    b.setAttribute("aria-pressed", String(suivi));
    b.textContent = suivi ? TEXTE_SUIVI : TEXTE_SUIVRE;
  });
}
async function chargerSuivis() {
  if (!suiviPossible() || !Compte.session()) return;
  try { FONDS_SUIVIS = new Set(await Compte.fondsSuivis()); majBoutonsSuivi(); } catch (e) { /* boutons laissés à « Suivre » */ }
}
// Message près du bouton après un premier suivi : alertes actives ou coupées (sans ligne de préférences : actives)
async function messageAlertes() {
  const lien = texte => `<a href="${esc(racineSite())}compte.html">${texte}</a>`;
  let actives = true;
  try { actives = (await Compte.preferencesAlertes()).actives !== false; } catch (e) { /* on suppose les alertes actives */ }
  return actives ? `Tu recevras un e-mail si ce fonds change. ${lien("Désactiver les alertes")}`
    : `Alertes par e-mail coupées : réactive-les dans ${lien("Mon compte")}.`;
}
// Clic : suit le fonds, ou ne le suit plus s'il l'est déjà. Erreur (limite de 30 fonds…) : message près du bouton ;
// session expirée : le bouton redevient le lien vers la connexion.
async function cliquerSuivi(bouton) {
  const cle = bouton.dataset.suivre, suivi = bouton.getAttribute("aria-pressed") === "true";
  const message = bouton.parentNode && bouton.parentNode.querySelector("[data-message-suivi]");
  if (message) message.textContent = "";
  bouton.disabled = true;
  try {
    if (suivi) await Compte.nePlusSuivre(cle); else await Compte.suivreFonds(cle);
    if (!FONDS_SUIVIS) FONDS_SUIVIS = new Set();
    if (suivi) FONDS_SUIVIS.delete(cle); else FONDS_SUIVIS.add(cle);
    majBoutonsSuivi();
    if (message && !suivi) message.innerHTML = await messageAlertes();
  } catch (err) {
    if (err.code === "non_connecte") bouton.outerHTML = lienConnexionSuivi(cle);   // session expirée : se reconnecter
    else if (message) message.textContent = err.message;
  } finally {
    bouton.disabled = false;
  }
}

function afficherFicheAuto(e, isin, d, chargement) {
  const nomIdx = indicesDuNom(e.nom);
  const dic = d && d.dic;
  const part = d && d.part;
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const srcGeco = { document: "AMF – base GECO (en direct)", date: aujourdHui };
  const estSec = e.source === "S";                           // fonds américain : identité et données viennent de la SEC
  const sec = d && d.sec;                                    // données de la SEC (série américaine, ou fonds européen qui en est aussi une)
  const detailSec = sec && sec.detail;
  const serieSec = estSec ? cleEntree(e) : sec && sec.serie;
  const cikSec = serieSec && typeof cikDeSerie === "function" ? cikDeSerie(serieSec) : null;   // fonds sans numéro de série (SPY, fonds fermés…)
  const partSecVisible = sec && sec.part && !partImplicite(sec.part);   // sec n'existe que si js/etats-unis.js est chargé
  const estR = e.source === "R";                             // fonds européen du registre de l'ESMA (hors France) : pas d'ISIN
  const zoneUS = typeof ANNUAIRE_ZONES !== "undefined" ? ANNUAIRE_ZONES["etats-unis"] : null;
  const zoneUE = typeof ANNUAIRE_ZONES !== "undefined" ? ANNUAIRE_ZONES["registres-ue"] : null;
  const srcAnnuaire = estSec ? { document: "SEC – EDGAR (liste des séries et parts, tickers)", date: zoneUS && zoneUS.maj }
    : estR ? { document: CITATION_ESMA, date: zoneUE && zoneUE.maj }
    : { document: e.source === "E" ? "ESMA (registre FIRDS), liste Xetra et OpenFIGI" : e.source === "U" ? "ESMA (registre FIRDS) et GLEIF (registre des LEI)" : "AMF – base GECO", date: ANNUAIRE_DATE };
  const esma = identiteEsma(e, isin);
  const agrement = estSec ? null : ligneAgrement(e);
  const srcDic = dic ? { document: `DIC « ${dic.document.docName} »${dic.autrePart ? ` (part ${dic.autrePart})` : ""}`, date: dic.document.dateEffet } : null;

  // Types
  const types = [];
  if (e.etf) types.push(["etf", "ETF"]);
  if (nomIdx.indiciel || e.etf) types.push(["indiciel", "Indiciel (probable)"]);
  if ((dic && dic.nourricier) || esma.maitre) types.push(["nourricier", "Fonds nourricier"]);
  if (dic && dic.fondsDeFonds) types.push(["fonds_de_fonds", "Fonds de fonds"]);
  if (/formule/i.test(e.classification)) types.push(["formule", "Fonds à formule"]);

  const docsHtml = d && d.documents && d.documents.length
    ? `<ul class="documents">${d.documents.slice(0, 8).map(doc =>
        `<li><a href="${LIENS.document(doc)}" target="_blank" rel="noopener">${esc(doc.docTypeLib)}</a> <small>du ${dateFr(doc.dateEffet)}</small></li>`).join("")}</ul>`
    : "";

  // Page fixe du fonds (FICHE_FIXE, js/app.js) : son résumé porte déjà le titre principal (h1), le nom de la fiche passe en h2
  const titreNom = typeof FICHE_FIXE === "string" && e.isins && e.isins[0] === FICHE_FIXE ? "h2" : "h1";
  const entete = `
    <p class="bandeau-auto">Fiche générée <strong>automatiquement</strong> à partir de sources publiques.
      Les éléments non disponibles sont signalés : vérifie toujours ${estSec ? "les documents officiels du fonds (prospectus)" : "le DIC officiel"}.</p>
    <header class="fiche-entete">
      <${titreNom}>${esc(e.nom)}</${titreNom}>
      <p>${estSec ? `${esc(typeof texteSec === "function" ? texteSec(serieSec) : `Série SEC ${serieSec}`)}${partSecVisible ? ` · part « ${esc(sec.part.nom)} »${sec.part.ticker ? ` (${esc(sec.part.ticker)})` : ""}` : ""}`
        : estR ? `Registre de l'ESMA, fiche n° ${esc(e.cmpId)}`
        : `${esc(isin || "ISIN non publié")}${part ? ` · part « ${esc(part.parNom)} »` : ""}`}${e.gestionnaire ? ` · ${esc(e.gestionnaire)}` : ""}</p>
      ${types.length ? `<div class="etiquettes">${types.map(([k, t]) => `<span class="etiquette">${terme(k, t)}</span>`).join("")}</div>` : ""}
      ${enBref(e, d)}
      <div class="actions-fiche">
        <a class="btn btn-simuler" href="${esc(racineSite())}simulateur.html#${esc(cleEntree(e, isin))}">${ICONE_SIMULER} Simuler mon investissement</a>
        <a class="btn btn-secondaire" href="${esc(racineSite())}performances.html#${esc(cleEntree(e, isin))}">Voir le graphique des performances →</a>
        ${boutonSuivi(cleEntree(e, isin))}
      </div>
    </header>`;

  // ----- 1. Identité -----
  const identite = `
  <section class="carte">
    <h2><span class="num-section">1.</span> Identité du fonds</h2>
    <div class="etiquettes">${types.map(([k, t]) => `<span class="etiquette">${terme(k, t)}</span>`).join("")}</div>
    ${listeInfos([
      estSec ? (cikSec === null ? [terme("serie_sec", "Numéro de série SEC"), esc(serieSec)] : [terme("serie_sec", "Numéro CIK (SEC)"), esc(String(cikSec))])
        : estR ? [terme("isin", "ISIN"), "aucun connu<br><small>Aucune part de ce fonds n'est cotée en bourse dans l'Union européenne d'après les registres publics : pas d'ISIN connu.</small>", true]
        : [terme("isin", "ISIN"), esc(isin || "non publié") + (esma.parNom ? `<br><small>Retrouvé par le nom du fonds dans le registre européen FIRDS : vérifie-le dans le DIC.</small>` : ""), esma.parNom],
      !estSec && serieSec && [terme("serie_sec", cikSec === null ? "Série SEC (États-Unis)" : "CIK SEC (États-Unis)"), esc(cikSec === null ? serieSec : String(cikSec))
        + `<br><small>Ce fonds est aussi déclaré à la SEC : sa composition, ses rendements en euros et ses frais viennent de là.</small>`, true],
      e.tickers.length && [terme("ticker", "Ticker(s)"), esc(e.tickers.slice(0, 6).join(", ")) + (estSec && e.tickers.length > 6 ? ` et ${e.tickers.length - 6} autres` : "")],
      e.marches && ["Cotation", esc(e.marches)],
      e.gestionnaire && [terme("societe_gestion", estSec ? "Structure déposante (SEC)" : "Société de gestion"), esc(e.gestionnaire)],
      agrement,
      [terme("domicile", "Domiciliation"), esc(PAYS[e.pays] || e.pays || "n.d.")],
      [`Devise${part ? " de la part" : ""}`, esc((part && part.parRefDevCode) || e.devise || esma.devise || "n.d.")],
      e.nature && !estR && ["Forme juridique", esc(e.nature)],   // pour un fonds R, la « nature » est le cadre du registre : ligne « Type (registre européen) »
      d && d.encours ? [terme("encours", "Encours"), `${d.encours.montant.toLocaleString((globalThis.LOCALE_SITE || "fr-FR"), { maximumFractionDigits: 0 })} M€ <small>au ${dateFr(d.encours.date)}${d.encours.horsEuro ? ", parts en euros uniquement" : ""}</small>`]
        : e.source === "G" && [terme("encours", "Encours"), chargement ? "chargement…" : "non disponible"],
      e.dateCreation && [e.source === "N" ? "Commercialisé en France depuis" : "Création", dateFr(e.dateCreation)],
      d && d.parts && d.parts.length > 1 && [terme("part", "Parts du fonds"), `${d.parts.length} parts (voir section 6)`],
      estSec && detailSec && detailSec.parts && detailSec.parts.length > 1 && [terme("part", "Parts du fonds"), `${detailSec.parts.length} parts (voir section 6)`],
      estSec && detailSec && detailSec.actif > 0 && [terme("encours", "Actif net"),
        `${(detailSec.actif / 1e6).toLocaleString((globalThis.LOCALE_SITE || "fr-FR"), { maximumFractionDigits: detailSec.actif >= 1e7 ? 0 : 1 })} M€ <small>${detailSec.date ? `au ${dateFr(detailSec.date)} ` : ""}(converti au taux BCE de fin de mois)</small>`],
      estSec && detailSec && detailSec.lei && [terme("lei", "Identifiant LEI"), esc(detailSec.lei)],
      e.classification && [terme("classification_amf", "Classification AMF"), `${esc(e.classification)}${CLASSIFICATIONS[e.classification] ? `<br><small>${esc(CLASSIFICATIONS[e.classification])}</small>` : ""}`, true],
      ...esma.lignes
    ])}
    ${e.source === "G" ? `<p class="aide"><a href="${LIENS.geco(e)}" target="_blank" rel="noopener">Voir la fiche officielle sur GECO (AMF)</a></p>` : ""}
    ${serieSec ? `<p class="aide"><a href="${esc(LIENS.edgar(serieSec))}" target="_blank" rel="noopener">Documents officiels du fonds sur EDGAR (SEC)</a></p>` : ""}
    ${e.pays === "IE" ? `<p class="aide"><a href="${LIENS.banqueCentraleIrlande}" target="_blank" rel="noopener">Vérifier l'agrément sur le registre de la Banque centrale d'Irlande</a></p>` : ""}
    ${source(srcAnnuaire)}${esma.source}${agrement ? source({ document: "AMF – liste des sociétés de gestion de portefeuille agréées, data.gouv.fr (Licence Ouverte 2.0)", date: SOCIETES.publication }) : ""}
  </section>`;

  // ----- 2 et 3. Composition calculée par nos deux moteurs (voir composition.js) -----
  const sectionRepartition = sectionRepartitionAuto(e, isin, d, dic, docsHtml, srcDic, chargement);
  const sectionConcentration = sectionConcentrationAuto(e, d, chargement);

  // ----- 4. Risque -----
  // Marchés et devises du jour pour les zones où investit le fonds (data/marches.js)
  const compoMarches = d && d.composition && d.composition.c && d.composition.c.principale ? d.composition.c : null;
  const marchesDuJour = !chargement && typeof blocMarchesDevises === "function"
    ? blocMarchesDevises(poidsParZone(compoMarches), { couvert: !!(compoMarches && compoMarches.couvertureChange) || nomIdx.couvert }) : "";
  const blocMarches = marchesDuJour ? `<h3>Les marchés et devises de ce fonds</h3>${marchesDuJour}` : "";
  const ligne = (cle, lib, x) => `<div><dt>${terme(cle, lib)}</dt><dd><span class="niveau niveau-${normaliser(x.niveau).replace(/\s/g, "-")}">${esc(x.niveau)}</span> ${esc(x.texte)}</dd></div>`;
  let sectionRisque;
  if (chargement) {
    sectionRisque = `<section class="carte"><h2><span class="num-section">4.</span> Risque</h2><p class="chargement">${e.source === "G" ? "Calcul à partir de l'historique des valeurs liquidatives…" : "Chargement des données…"}</p></section>`;
  } else if (e.source !== "G") {
    const liquidite = ligneLiquiditeEtranger(esma.liquidite, e);
    const changeSec = risqueChangeSec(compoMarches);
    const lignesRisque = [changeSec && ligne("risque_change", "Risque de change", changeSec), liquidite && ligne("risque_liquidite", "Risque de liquidité", liquidite)].filter(Boolean);
    sectionRisque = `<section class="carte"><h2><span class="num-section">4.</span> Risque</h2>
      ${nonDispo(estSec ? "Pas d'indicateur SRI : il vient du DIC européen, que les fonds américains n'ont pas."
        : "L'indicateur SRI n'est pas disponible gratuitement pour ce fonds de droit étranger : consulte son DIC sur le site de la société de gestion.")}
      ${nomIdx.levier ? `<p class="resume">Produit à levier ou inversé : réservé à des investisseurs très avertis, sur de courtes durées.</p>` : ""}
      ${blocPerformancesSec(sec, e)}
      ${estSec || estR ? "" : blocCoursEtranger(d && d.cours, d && d.coursFini, e.etf)}
      ${lignesRisque.length ? `<dl class="grille-risques">${lignesRisque.join("")}</dl>` : ""}
      ${liquidite ? source({ document: "ESMA – registre FITRS des calculs de transparence MiFID (montant moyen échangé par jour)", date: IDENTITE.maj }) : ""}
      ${blocMarches}</section>`;
  } else {
    const s = d.stats;
    const sri = dic && dic.sri;
    const duree = dic && dic.duree;
    const profil = sri ? `Ce fonds est adapté à un profil ${PROFILS_SRI[sri]}${s && s.maxDrawdown.valeur < -1 ? `, prêt à voir son placement baisser temporairement d'environ ${pct(Math.abs(s.maxDrawdown.valeur), 0)}` : ""}${duree ? ` et à rester investi au moins ${duree}` : ""}.` : null;
    const deviseEtr = part && part.parRefDevCode && part.parRefDevCode !== "EUR";
    const compo = d.composition && d.composition.c && d.composition.c.principale ? d.composition.c : null;
    const horsEuroCalc = compo && compo.devises && compo.devises.length ? partHorsEuro(compo.devises) : null;   // une devise « Non précisée » ne compte pas comme hors euro
    const change = deviseEtr ? { niveau: "élevé", texte: `Part libellée en ${part.parRefDevCode}.` }
      : compo && compo.couvertureChange ? { niveau: "faible", texte: "Couverture de change détectée (part « hedged », contrats de change à terme ou analyse des rendements)." }
      : horsEuroCalc !== null ? { niveau: horsEuroCalc < 10 ? "faible" : horsEuroCalc < 50 ? "moyen" : "élevé", texte: `${pct(horsEuroCalc, 0)} des actifs en devises hors euro, d'après notre analyse de la composition.` }
      : nomIdx.couvert || /hedged/i.test(part && part.parNom || "") ? { niveau: "faible", texte: "Part couverte contre le risque de change." }
      : nomIdx.usa ? { niveau: "élevé", texte: "D'après le nom, le fonds suit des actions américaines en dollars, sans couverture de change." }
      : nomIdx.horsEurope ? { niveau: "élevé", texte: "D'après le nom, le fonds est exposé à des devises hors euro, sans couverture de change." }
      : /internationa|mixte/i.test(e.classification) ? { niveau: "moyen", texte: "Probable : le fonds peut investir hors zone euro (composition non disponible)." }
      : /euro|françaises|monétaire/i.test(e.classification) ? { niveau: "faible", texte: "Fonds investi principalement en euros (d'après sa classification)." }
      : { niveau: "non déterminé", texte: "Composition non disponible." };
    const liquidite = s ? (s.frequence === "quotidienne" ? { niveau: "faible", texte: "Valeur calculée chaque jour." } : { niveau: "élevé", texte: `Valeur calculée de façon ${s.frequence}.` })
      : { niveau: "non déterminé", texte: "Historique non disponible." };
    const credit = /Obligations|obligations|monétaire/.test(e.classification) ? { niveau: "moyen", texte: "Fonds obligataire ou monétaire : dépend de la qualité des emprunteurs." }
      : /mixte/i.test(e.classification) ? { niveau: "moyen", texte: "Partie obligataire probable." }
      : /Actions/.test(e.classification) ? { niveau: "non concerné", texte: "Fonds principalement investi en actions." }
      : { niveau: "non déterminé", texte: "" };
    sectionRisque = `
    <section class="carte">
      <h2><span class="num-section">4.</span> Risque</h2>
      ${profil ? `<p class="resume">${esc(profil)}</p>` : ""}
      ${sri ? `<h3>Indicateur de risque ${terme("sri", "SRI")} : ${sri}/7</h3>${echelleSri(sri)}` : nonDispo(dic ? "SRI non lisible dans le DIC (il est probablement affiché sous forme d'image)." : sansDic("SRI non disponible", d, "aucun DIC n'est publié dans GECO pour ce fonds"))}
      ${s ? listeInfos([
        [terme("volatilite", "Volatilité") + " 1 an", pct(s.volatilite.a1)],
        [terme("volatilite", "Volatilité") + " 3 ans", pct(s.volatilite.a3)],
        [terme("volatilite", "Volatilité") + " 5 ans", pct(s.volatilite.a5)],
        [terme("max_drawdown", "Perte maximale"), `${pct(s.maxDrawdown.valeur)} <small>(${esc(s.maxDrawdown.periode)})</small>`],
        [terme("performance_annualisee", "Perf. annualisée") + " 1 an", pct(s.perf.a1)],
        [terme("performance_annualisee", "Perf. annualisée") + " 3 ans", pct(s.perf.a3)],
        [terme("performance_annualisee", "Perf. annualisée") + " 5 ans", pct(s.perf.a5)],
        [terme("performance_annualisee", "Perf. annualisée") + " 10 ans", pct(s.perf.a10)],
        duree && [terme("duree_recommandee", "Durée conseillée"), esc(duree)]
      ]) : nonDispo("Historique des valeurs liquidatives non disponible dans GECO.")}
      ${s && s.frequence !== "quotidienne" && s.frequence !== "hebdomadaire" ? `<p class="note">Valeur calculée de façon ${s.frequence} : la volatilité n'est pas calculée car elle ne serait pas significative.</p>` : ""}
      ${graphiqueVL(d.historique)}
      ${d.historique ? `<p class="aide"><a href="${esc(racineSite())}performances.html#${esc(cleEntree(e, isin))}">Ouvrir le graphique interactif (périodes, comparaisons, performances par année) →</a></p>` : ""}
      <p class="note">Performances calculées sur la ${terme("valeur_liquidative", "valeur liquidative")}, frais de gestion déduits. Pour une part distribuante, les revenus versés ne sont pas inclus. Les performances passées ne préjugent pas des performances futures.</p>
      <dl class="grille-risques">
        ${ligne("risque_change", "Risque de change", change)}
        ${ligne("risque_liquidite", "Risque de liquidité", liquidite)}
        ${ligne("risque_credit", "Risque de crédit", credit)}
      </dl>
      ${blocMarches}
      ${source(srcGeco)}${srcDic ? source(srcDic) : ""}
    </section>`;
  }

  // ----- 5. Pièges -----
  let sectionPiegesHtml;
  if (chargement) sectionPiegesHtml = `<section class="carte carte-pieges"><h2><span class="num-section">5.</span> Conditions particulières et pièges</h2><p class="chargement">Analyse en cours…</p></section>`;
  else {
    const pieges = detecterPiegesAuto(e, d);
    const importants = pieges.filter(p => p.niveau !== "info"), infos = pieges.filter(p => p.niveau === "info");
    const rendu = p => `<li class="alerte alerte-${p.niveau}">${pastille(p.niveau)}<div><strong>${terme(p.terme, p.titre)}</strong>${p.texte ? `<p${p.extraitDic ? " data-extrait-dic" : ""}>${esc(p.texte)}</p>` : ""}${p.lien ? `<p>${p.lien.type === "fiche" ? "Voir la fiche du fonds détenu" : "Voir la page officielle du fonds détenu"} : ${lienFonds(p.lien, p.lienTexte || "ce fonds")}</p>` : ""}</div></li>`;
    // Sans DIC (fonds américains), les frais viennent du résumé du prospectus déposé à la SEC (fraisSec, etats-unis.js)
    const avecFraisSec = !dic && (estSec || !!sec);
    const fraisSecLus = !dic && !!sec && aDesFraisSec(sec.frais);
    const frais = dic ? listeInfos([
      [terme("frais_courants", "Frais de gestion"), dic.gestion !== null && dic.gestion !== undefined ? pct(dic.gestion, 2) + " / an" : "non lu"],
      [terme("frais_transaction", "Frais de transaction"), dic.transaction !== null && dic.transaction !== undefined ? pct(dic.transaction, 2) + " / an" : "non lu"],
      [terme("frais_entree", "Droits d'entrée"), dic.entree === 0 ? "aucun" : dic.entree ? "jusqu'à " + pct(dic.entree) : "non lu"],
      [terme("frais_sortie", "Frais de sortie"), dic.sortie === 0 ? "aucun" : dic.sortie ? "jusqu'à " + pct(dic.sortie) : "non lu"],
      [terme("surperformance", "Surperformance"), dic.performance ? "oui" : "aucune détectée"]
    ]) : avecFraisSec ? (!sec ? nonDispo("Frais non disponibles : nous n'avons pas de données de la SEC sur ce fonds. Consulte son prospectus sur EDGAR.")
        : fraisSecLus ? blocFraisSec(sec.frais)
        : nonDispo("Frais non publiés : aucun chiffre de frais n'a pu être lu dans le prospectus déposé à la SEC."))
      : nonDispo(e.source === "G" ? sansDic("Frais non disponibles", d, "aucun DIC publié dans GECO pour ce fonds") : "Frais non disponibles automatiquement pour ce fonds étranger : consulte son DIC.");
    const analyseLimitee = !dic && !fraisSecLus ? `<p class="note">Analyse limitée : sans DIC, les pièges liés aux frais, à la structure (fonds nourricier, fonds de fonds) et au levier ne peuvent pas être vérifiés.</p>` : "";
    sectionPiegesHtml = `
    <section class="carte carte-pieges">
      <h2><span class="num-section">5.</span> Conditions particulières et pièges</h2>
      ${importants.length ? `<ul class="liste-alertes">${importants.map(rendu).join("")}</ul>`
        : `<p class="rien">✓ Rien de particulier détecté${dic ? "" : " dans les informations disponibles"}.</p>`}
      ${analyseLimitee}
      <h3>Frais${dic ? " (lus dans le DIC)" : avecFraisSec ? " (prospectus déposé à la SEC)" : ""}</h3>
      ${frais}
      ${avecFraisSec && sec ? `<p class="aide">Données déclarées à la SEC : vérifie le prospectus officiel avant toute décision.</p>` : ""}
      ${infos.length ? `<ul class="liste-alertes liste-infos">${infos.map(rendu).join("")}</ul>` : ""}
      ${srcDic ? source(srcDic) : ""}
      ${fraisSecLus ? sourceSec("SEC – EDGAR (résumés des prospectus)", sec.frais.date) : ""}
    </section>`;
  }

  // ----- 6. Comparaison : autres parts du même fonds -----
  let comparaison = typeof blocAlternatives === "function" ? blocAlternatives(e, d, chargement, isin)   // js/alternatives.js
    : nonDispo("Comparaison des frais indisponible pour le moment.");
  if (sec) comparaison = comparaisonSec(sec) + comparaison;
  else if (d && d.parts && d.parts.length > 1) {
    comparaison = `<p>Ce fonds existe en <strong>${d.parts.length} parts</strong>. Elles ont le même portefeuille, mais des frais, des devises ou des montants minimums différents. Une autre part est parfois moins chère ou accessible dans ton contrat.</p>
      <ul class="similaires">${d.parts.map(pa => `<li>${pa.isin === (part && part.isin) ? "<strong>" : `<a href="#${esc(pa.isin)}">`}${esc(pa.parNom)} — ${esc(pa.isin)}${pa.isin === (part && part.isin) ? " (cette part)</strong>" : "</a>"}
        <small>${esc(pa.parRefDevCode || "")} ${pa.parAffctnRevnuLib ? "· " + esc(pa.parAffctnRevnuLib) : ""} ${pa.parStatutCode && pa.parStatutCode !== "VIV" ? "· fermée" : ""}</small></li>`).join("")}</ul>` + comparaison;
  }
  const sectionComparaison = `<section class="carte"><h2><span class="num-section">6.</span> Comparaison</h2>${comparaison}</section>`;

  const erreurs = d && d.erreurs && d.erreurs.length ? `<p class="aide">Informations manquantes : ${esc(d.erreurs.join(" ; "))}.</p>` : "";

  return `<article class="fiche">${entete}${identite}${sectionRepartition}${sectionConcentration}${sectionRisque}${sectionPiegesHtml}${sectionComparaison}${erreurs}
    <p class="rappel-legal">Information pédagogique, pas un conseil en investissement. Vérifie ${estSec ? "les documents officiels du fonds (prospectus)" : "le DIC officiel"} avant toute décision.</p></article>`;
}
