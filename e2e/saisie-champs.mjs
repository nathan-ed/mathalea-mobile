// Chaque champ de réponse se remplit au doigt avec le clavier de MathALÉA.
// Décembre 2026 : dans les études de fonction (3mA3-2…), les champs à
// « Ajouter » (zéros, asymptotes, extremums) restaient vides sur iOS et
// Android : le champ de saisie de la liste n'avait pas d'id, et le clavier,
// qui retrouve le champ actif par son id, levait une erreur à chaque touche.
// Au clavier d'ordinateur tout marchait, rien ne le signalait.
//
// Pour chaque exercice, la suite affiche ses questions comme l'app
// (moteur.afficher, clavier monté par moteur.monterClavier), dans une fenêtre
// de téléphone tactile, touche chaque champ visible (même dans un
// multi-mathfield ou un tableau), puis une touche du clavier, et vérifie que
// le champ a changé, sans erreur de page ni saut de la page.
// Exercices, par défaut :
//   - ceux dont le code utilise une liste à « Ajouter » (option `liste` d'un
//     multi-mathfield), cherchés dans le clone de MathALÉA du moteur
//     (scripts/moteur.sh, commit moteur/COMMIT) : un nouvel exercice de ce
//     type est contrôlé sans rien changer ici ;
//   - ceux des parcours des fichiers de PARCOURS_EN_PLUS (dossiers ou .json
//     séparés par « : »), pour les classes de CLASSES seulement (par défaut
//     4M1, 1re du Collège et 3M2, les classes de Nathan au Collège : fichier
//     téléchargé par scripts/verifier-release.sh).
// Tout contrôler serait trop long. Sur demande :
//   TOUS=1 : en plus, les parcours de explorer/ et de la démonstration, et les
//     exercices interactifs du référentiel suisse dont la référence suit
//     REFERENTIEL (par défaut 3M et 4M : ^(3m|4m)) ;
//   SEULEMENT=3mA3-2,4mExpLog-8 : ces exercices seulement.
// Les champs créés après un toucher (colonne ajoutée à un tableau, ligne du ⊕)
// ne sont pas vus.
//   node e2e/saisie-champs.mjs   (app construite servie sur 1420, ou BASE)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { chromium } from "playwright";
import { jusqua, SANS_BRIDAGE } from "./attente.mjs";

const base = process.env.BASE ?? "http://localhost:1420/";
const TOUS = !!process.env.TOUS;
const REFERENTIEL = new RegExp(process.env.REFERENTIEL ?? "^(3m|4m)");
const SEULEMENT = process.env.SEULEMENT?.split(",").filter(Boolean);
const CLONE =
  process.env.MATHALEA_CACHE ??
  join(
    process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"),
    "mathalea-mobile",
    "mathalea",
  );

/** Références des exercices dont le code utilise une liste à « Ajouter » */
function exercicesAvecListe() {
  const dossier = join(CLONE, "src", "exercices");
  if (!existsSync(dossier)) {
    console.log(`Clone de MathALÉA absent (${CLONE}) : pnpm moteur`);
    process.exit(1);
  }
  return readdirSync(dossier, { recursive: true })
    .map(String)
    .filter(
      (f) =>
        f.endsWith(".ts") &&
        /\bliste:\s*\{/.test(readFileSync(join(dossier, f), "utf8")),
    )
    .map((f) => basename(f, ".ts"));
}
const SUISSES = [
  "9e",
  "10e",
  "11e",
  "Préqualifiant",
  "1re Collège",
  "2e Collège",
  "3e Collège",
  "4e Collège",
];
let echecs = 0;
const ok = (cond, msg, detail = "") => {
  if (!cond) echecs++;
  if (!cond || process.env.DETAIL)
    console.log(cond ? "✔" : "✘", msg, cond ? "" : detail);
  return cond;
};

// ---------- Exercices à contrôler ----------
const jsonDe = (chemin) =>
  statSync(chemin).isDirectory()
    ? readdirSync(chemin, { recursive: true })
        .filter((f) => String(f).endsWith(".json"))
        .map((f) => join(chemin, String(f)))
    : [chemin];
const CLASSES = (process.env.CLASSES ?? "4M1,1re du Collège,3M2")
  .split(",")
  .map((c) => c.trim())
  .filter(Boolean);
const fichiers = [
  ...(TOUS
    ? readdirSync("explorer")
        .filter((f) => f.endsWith(".json"))
        .map((f) => `explorer/${f}`)
    : []),
  ...(TOUS ? ["static/demo/parcours-demonstration.json"] : []),
  ...(process.env.PARCOURS_EN_PLUS ?? "")
    .split(":")
    .filter((c) => c && existsSync(c))
    .flatMap(jsonDe),
];
/** Exercices à contrôler, un par jeu de réglages */
const exercices = new Map();
const ajoute = (e, pays) => {
  const params = {
    uuid: e.uuid,
    id: e.id,
    nbQuestions: Math.min(Number(e.nbQuestions) || 1, 3),
    sup: e.sup,
    sup2: e.sup2,
    sup3: e.sup3,
    sup4: e.sup4, sup5: e.sup5,
    sup5: e.sup5,
  };
  const cle = JSON.stringify({ ...params, pays });
  if (!exercices.has(cle)) exercices.set(cle, { params, pays });
};
for (const chemin of fichiers) {
  let d;
  try {
    d = JSON.parse(readFileSync(chemin, "utf8"));
  } catch {
    continue;
  }
  // Fichier de classes (PARCOURS_EN_PLUS) : seulement les classes voulues
  const classes = (d.classes ?? []).filter(
    (c) =>
      chemin.startsWith("explorer/") ||
      chemin.startsWith("static/") ||
      CLASSES.includes(c.nom),
  );
  const parcours = [
    ...classes.flatMap((c) => c.parcours ?? []),
    ...(TOUS ? (d.bibliotheque?.parcours ?? []) : []),
  ];
  for (const p of parcours)
    for (const e of p.etapes ?? [])
      if (e?.uuid) ajoute(e, SUISSES.includes(p.niveau) ? "CH" : "FR");
}

const nav = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: SANS_BRIDAGE,
});
const ctx = await nav.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
await ctx.route("**/*", (r) =>
  ["localhost", "127.0.0.1"].includes(new URL(r.request().url()).hostname)
    ? r.continue()
    : r.abort(),
);
const page = await ctx.newPage();
let erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
// Page vide de l'app : seulement le moteur, son style et son clavier, comme dans une séance
await page.goto(`${base}moteur/manifest.json`);
await page.evaluate(async () => {
  document.documentElement.innerHTML = "<head></head><body></body>";
  const man = await (await fetch("/moteur/manifest.json")).json();
  for (const href of [`/moteur/${man.css ?? "moteur.css"}`]) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    document.head.append(l);
    await new Promise((r) => ((l.onload = r), (l.onerror = r)));
  }
  const m = await import("/moteur/" + man.entree);
  await m.initialiser();
  window.__moteur = m;
  const hote = document.createElement("div");
  document.body.append(hote);
  m.monterClavier(hote);
});
const referentiel = await page.evaluate(async () => {
  const lire = async (pays) =>
    (await window.__moteur.listerExercices(pays)).map((e) => ({
      uuid: e.uuid,
      id: e.id,
      interactif: e.interactif,
      pays,
    }));
  return [...(await lire("CH")), ...(await lire("FR"))];
});
const voulus = SEULEMENT ?? (TOUS ? [] : exercicesAvecListe());
for (const e of referentiel) {
  if (
    voulus.includes(e.id) ||
    (TOUS && e.pays === "CH" && e.interactif && REFERENTIEL.test(e.id))
  )
    ajoute({ uuid: e.uuid, id: e.id, nbQuestions: 1 }, e.pays);
}
const absents = voulus.filter(
  (id) => !referentiel.some((e) => e.id === id) && !/-old$/.test(id),
);
if (absents.length)
  console.log(
    "Hors du référentiel (archives ou exercices non classés), non contrôlés :",
    absents.join(", "),
  );

const liste = [...exercices.values()].filter(
  ({ params }) => !SEULEMENT || SEULEMENT.includes(params.id),
);
console.log(`${liste.length} exercices`);

/** Touche visible du clavier qui écrit quelque chose : un chiffre, sinon une lettre */
const toucheQuiEcrit = () =>
  page.evaluate(() => {
    const clavier = document.getElementById("mathalea-virtual-keyboard");
    if (!clavier) return null;
    const visibles = [...clavier.querySelectorAll("button")].filter((b) => {
      const r = b.getBoundingClientRect();
      return (
        r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight
      );
    });
    const texte = (b) => b.textContent.trim();
    const b =
      visibles.find((x) => /^[1-9]$/.test(texte(x))) ??
      visibles.find((x) => /^[a-zA-Z]$/.test(texte(x)));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, texte: texte(b) };
  });

let champsVus = 0;
for (const [rang, { params, pays }] of liste.entries()) {
  const nom = `${params.id} (${params.uuid}${params.sup !== undefined ? `, sup=${params.sup}` : ""})`;
  erreurs = [];
  // Questions affichées comme dans BlocQuestion.svelte ; marge du bas : tout champ peut monter au-dessus du clavier
  const prepare = await page.evaluate(
    async ({ params, pays, rang }) => {
      const m = window.__moteur;
      document.activeElement?.blur?.();
      document.getElementById("exercice-teste")?.remove();
      m.definirLangue(pays === "CH" ? "fr-CH" : "fr-FR");
      let ex;
      try {
        ex = await m.preparerExercice({ ...params, alea: "saisie" }, rang % 50);
      } catch (err) {
        return { erreur: String(err?.message ?? err).slice(0, 200) };
      }
      const zone = document.createElement("main");
      zone.id = "exercice-teste";
      zone.className = "contenu-mathalea px-4";
      zone.style.paddingBottom = "100vh";
      document.body.prepend(zone);
      for (const q of ex.questions) {
        const bloc = document.createElement("div");
        bloc.className = "question-eleve";
        bloc.innerHTML = `<div>${q.enonce}</div>`;
        zone.append(bloc);
        await m.afficher(bloc);
      }
      // Les champs se montent après coup (MathLive, éléments de MathALÉA)
      await new Promise((r) => setTimeout(r, 300));
      return { questions: ex.questions.length };
    },
    { params, pays, rang },
  );
  if (prepare.erreur) {
    // Un exercice qui ne se prépare pas relève de catalogue-moteur.mjs
    console.log("·", nom, ": ne se prépare pas,", prepare.erreur);
    continue;
  }
  // Champs modifiables et visibles, jusque dans les shadow DOM
  const nbChamps = await page.evaluate(() => {
    const champs = [];
    const parcourir = (racine) => {
      for (const el of racine.querySelectorAll("*")) {
        if (el.localName === "math-field") champs.push(el);
        if (el.shadowRoot) parcourir(el.shadowRoot);
      }
    };
    parcourir(document.getElementById("exercice-teste"));
    window.__champs = champs.filter((c) => {
      const r = c.getBoundingClientRect();
      return (
        !c.readOnly &&
        r.width > 0 &&
        r.height > 0 &&
        getComputedStyle(c).visibility !== "hidden"
      );
    });
    return window.__champs.length;
  });
  let defauts = [];
  for (let k = 0; k < nbChamps; k++) {
    const nomChamp = await page.evaluate((k) => {
      const c = window.__champs[k];
      return (
        c.id || c.getAttribute("data-name") || c.className || `champ ${k + 1}`
      );
    }, k);
    // Le champ en haut de l'écran, au-dessus du clavier, puis touché en son centre
    const point = await page.evaluate((k) => {
      const c = window.__champs[k];
      if (!c.isConnected) return null;
      c.scrollIntoView({ block: "start" });
      scrollBy(0, -120);
      const r = c.getBoundingClientRect();
      return {
        x: r.x + Math.min(r.width / 2, 40),
        y: r.y + r.height / 2,
        scrollY,
      };
    }, k);
    if (!point) continue;
    champsVus++;
    await page.touchscreen.tap(point.x, point.y);
    let focalise = true;
    try {
      await jusqua(
        () =>
          page.evaluate((k) => {
            const c = window.__champs[k];
            return (
              c.getRootNode().activeElement === c ||
              document.activeElement === c
            );
          }, k),
        { timeout: 2_000, quoi: "focus" },
      );
    } catch {
      focalise = false;
    }
    const touche = await jusqua(async () => !!(await toucheQuiEcrit()), {
      timeout: 2_000,
      quoi: "clavier",
    }).then(toucheQuiEcrit, () => null);
    const avant = await page.evaluate((k) => window.__champs[k].value, k);
    const apresToucherChamp = await page.evaluate(() => scrollY);
    if (!focalise || !touche) {
      defauts.push(
        `${nomChamp} : ${!focalise ? "ne prend pas le focus au toucher" : "aucun clavier ne s’ouvre"}`,
      );
      continue;
    }
    await page.touchscreen.tap(touche.x, touche.y);
    let ecrit = true;
    try {
      await jusqua(
        () =>
          page.evaluate(({ k, avant }) => window.__champs[k].value !== avant, {
            k,
            avant,
          }),
        { timeout: 1_500, quoi: "saisie" },
      );
    } catch {
      ecrit = false;
    }
    const apresTouche = await page.evaluate(() => scrollY);
    if (!ecrit)
      defauts.push(`${nomChamp} : la touche « ${touche.texte} » n’écrit rien`);
    const saut = Math.max(
      Math.abs(apresToucherChamp - point.scrollY),
      Math.abs(apresTouche - apresToucherChamp),
    );
    if (saut > 150)
      defauts.push(`${nomChamp} : la page saute de ${Math.round(saut)} px`);
  }
  const erreursUniques = [...new Set(erreurs)];
  ok(
    defauts.length === 0 && erreursUniques.length === 0,
    `${nom} : ${nbChamps} champ(s) remplis au clavier`,
    [
      ...defauts,
      ...erreursUniques.map((e) => `erreur de page : ${e.slice(0, 160)}`),
    ].join(" | "),
  );
}

console.log(`\n${liste.length} exercices, ${champsVus} champs touchés`);
console.log(
  echecs
    ? `ÉCHEC : ${echecs} exercice(s) avec un champ impossible à remplir`
    : "OK : chaque champ se remplit au clavier de MathALÉA",
);
await nav.close();
process.exit(echecs ? 1 : 0);
