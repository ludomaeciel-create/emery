// Emery's course: from zero to robots, one lesson at a time.
//
// Every lesson has three parts, always in this order:
//   1. Learn — a short reading, for someone who knows nothing yet.
//   2. Quiz — 5 questions; 4 right (80%) to pass. Try again as often as needed.
//   3. Lab test — build or fix something on the bench. The lab checks it by
//      running it: it passes only if it really works.
// Passing both opens the next lesson. Progress is kept per person (memory.ts).
//
// Code lessons use "pick the right line": every answer was compiled before
// (course-code.json → course/*.hex), so they work on a phone too.

import type { Circuit, Linked, Placed } from "./model";
import { BB, UNO, kit } from "./projects";
import { traceLoop } from "./loopcheck";
import CODE from "./course-code.json";

export type Lang = "en" | "fr" | "sw";
export type T = Record<Lang, string>;
const t = (en: string, fr: string, sw: string): T => ({ en, fr, sw });

export interface Question {
  q: T;
  /** The answers; `right` is the index of the right one. */
  a: T[];
  right: number;
  /** Why the right answer is right (shown after checking). */
  why: T;
}

/** What a lab test can look at and do on the bench. */
export interface LabTestApi {
  circuit: Circuit;
  /** True if the part's legs are in breadboard holes. */
  plugged(id: string): boolean;
  /** Every LED now: 0 = off, 1 = normal; and what is wrong with it, if anything. */
  leds(): { id: string; level: number; problem: string | null }[];
  /** The lab's problem kinds now ("noResistor", "short"…). */
  problems(): string[];
  press(id: string, down: boolean): void;
  /** Starts the code from the beginning and runs it `sec` seconds, calling `each` every `every` seconds. */
  run(sec: number, every: number, each: () => void): void;
  /** Keeps the code running `sec` more seconds (without starting again). */
  wait(sec: number): void;
  /** Everything the code printed to the serial monitor. */
  serial(): string;
}

export type TestResult = { ok: true } | { ok: false; hint: T };

export interface Lesson {
  id: string;
  title: T;
  /** The reading: paragraphs, and code to look at. */
  learn: ({ p: T } | { code: string })[];
  quiz: Question[];
  test: {
    task: T;
    tips: T[];
    /** What is on the bench when the test starts (empty if none). */
    start?: () => Circuit;
    /** A "pick the right line" exercise (course-code.json). */
    code?: keyof typeof CODE;
    /** The right answer of the code exercise (for the hint). */
    answer?: number;
    /** The finished work, for the hint picture. */
    solution?: () => Circuit;
    check(api: LabTestApi): TestResult;
  };
}

export interface Unit {
  title: T;
  lessons: Lesson[];
}

export const PASS = 4;

// ─── Code exercises ─────────────────────────────────────────────────────────

const HEX = import.meta.glob("./course/*.hex", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export function codeExercise(id: keyof typeof CODE) {
  const ex = CODE[id];
  return {
    template: ex.template,
    options: ex.options,
    /** The whole sketch with answer `n`, and its build. */
    pick: (n: number) => ({ ino: ex.template.replaceAll("___", ex.options[n]), hex: HEX[`./course/${id}_${n}.hex`] ?? "" }),
    /** Which answer a sketch is (or -1). */
    which: (ino: string | undefined) => ex.options.findIndex((o) => ex.template.replaceAll("___", o) === ino),
  };
}

// ─── Benches the tests start from ───────────────────────────────────────────

const RED = "#E2464F";
const BLACK = "#2B2F35";
const bench = (parts: Placed[], links: Linked[], program = "blink"): Circuit => ({ parts: [UNO, BB, ...parts], links, program });
/** The Arduino's 5 V and GND on the breadboard's top rails. */
const rails = (): Linked[] => [kit.wire("p5v", ["uno", "5V"], ["bb", "tp3"], RED), kit.wire("pgnd", ["uno", "GND"], ["bb", "tn2"], BLACK)];
/** An LED on pin 13 with its resistor, like the Blink project. */
const blinkBench = (withWire = true): Circuit =>
  bench([kit.led("led1", "e10", "#FF3B4E")], [...(withWire ? [kit.wire("w13", ["uno", "D13"], ["bb", "c10"], RED)] : []), kit.res("r1", "a11", "tn11"), kit.wire("gnd", ["uno", "GND"], ["bb", "tn2"], BLACK)]);

// ─── Checks the tests share ─────────────────────────────────────────────────

const LIT = 0.3;
const fail = (hint: T): TestResult => ({ ok: false, hint });
const OK: TestResult = { ok: true };
const has = (api: LabTestApi, type: string) => api.circuit.parts.some((p) => p.type === type);

const NO_LED = t("There is no LED on the bench yet.", "Il n'y a pas encore de LED sur l'établi.", "Bado hakuna LED kwenye benchi.");
const NOT_LIT = t(
  "The LED does not light yet. Follow the path: from 5V (+), through the resistor, into the LED's long leg, out of its short leg, back to GND (−).",
  "La LED ne s'allume pas encore. Suis le chemin : du 5V (+), par la résistance, dans la longue patte de la LED, par sa patte courte, et retour au GND (−).",
  "LED bado haiwaki. Fuata njia: kutoka 5V (+), kupitia resista, kuingia mguu mrefu wa LED, kutoka mguu mfupi, kurudi GND (−).",
);
const BURNT = t(
  "Careful: too much current goes through the LED — it would burn. Put a resistor in the loop.",
  "Attention : trop de courant passe dans la LED — elle brûlerait. Mets une résistance dans la boucle.",
  "Tahadhari: mkondo mwingi mno unapita kwenye LED — ingeungua. Weka resista kwenye kitanzi.",
);
const BURNT_OUT = t(
  "Your LED burned out! A burnt LED never lights again. Fix the cause (a 220 Ω resistor in the loop), then click \"Replace it with a new one\" on the right.",
  "Ta LED a grillé ! Une LED grillée ne s'allume plus jamais. Corrige la cause (une résistance de 220 Ω dans la boucle), puis clique sur « La remplacer par une neuve » à droite.",
  "LED yako imeungua! LED iliyoungua haiwaki tena. Rekebisha chanzo (resista ya 220 Ω kwenye kitanzi), kisha bofya \"Ibadilishe kwa mpya\" upande wa kulia.",
);
const SMALL_RES = t(
  "There is a resistor, but it is too small: too much current still flows and a real LED would burn. Click the resistor and choose 220 Ω.",
  "Il y a une résistance, mais elle est trop petite : trop de courant passe encore et une vraie LED grillerait. Clique sur la résistance et choisis 220 Ω.",
  "Kuna resista, lakini ni ndogo mno: mkondo mwingi bado unapita na LED halisi ingeungua. Bofya resista na uchague 220 Ω.",
);
const BACKWARDS = t(
  "The LED is the wrong way round: its long leg (+) must face 5V. Turn it with the Turn button (or R).",
  "La LED est à l'envers : sa longue patte (+) doit être du côté du 5V. Tourne-la avec le bouton Tourner (ou R).",
  "LED imegeuzwa: mguu wake mrefu (+) lazima uelekee 5V. Igeuze kwa kitufe cha Geuza (au R).",
);
const SHORT = t(
  "There is a short circuit: 5V is joined straight to GND. Take away the wire that joins them.",
  "Il y a un court-circuit : le 5V est relié directement au GND. Enlève le fil qui les relie.",
  "Kuna mzunguko mfupi: 5V imeunganishwa moja kwa moja na GND. Ondoa waya unaoziunganisha.",
);

/** One LED that lights safely (the usual end of the electricity lessons). */
function oneLedLit(api: LabTestApi): TestResult {
  if (!has(api, "led")) return fail(NO_LED);
  if (api.problems().includes("short")) return fail(SHORT);
  const leds = api.leds();
  if (leds.some((l) => l.problem === "burnt")) return fail(BURNT_OUT);
  if (leds.some((l) => l.problem === "noResistor")) return fail(BURNT);
  if (leds.some((l) => l.level > 1.5)) return fail(SMALL_RES);
  if (leds.some((l) => l.level >= LIT)) return OK;
  if (leds.some((l) => l.problem === "backwards")) return fail(BACKWARDS);
  return fail(traceLoop(api.circuit) ?? NOT_LIT);
}

/** Runs the code and samples how bright each LED is, every 20 ms. */
function sample(api: LabTestApi, sec: number) {
  const rows: Map<string, number>[] = [];
  api.run(sec, 0.02, () => rows.push(new Map(api.leds().map((l) => [l.id, l.level]))));
  const of = (id: string) => rows.map((r) => r.get(id) ?? 0);
  /** How many times an LED turned on. */
  const blinks = (id: string) => of(id).reduce((n, v, i, a) => n + (v >= LIT && (i === 0 || a[i - 1] < LIT) ? 1 : 0), 0);
  const share = (id: string) => of(id).filter((v) => v >= LIT).length / Math.max(1, rows.length);
  return { of, blinks, share };
}

// ─── The lessons ────────────────────────────────────────────────────────────

const UNIT1: Unit = {
  title: t("Get to know the lab", "Découvrir le labo", "Kujua maabara"),
  lessons: [
    {
      id: "bench",
      title: t("Your bench", "Ton établi", "Benchi lako"),
      learn: [
        { p: t(
          "Welcome to Emery Lab! This is a real electronics bench, inside your phone or computer. Everything you build here works like the real parts — so what you learn here works in real life too.",
          "Bienvenue dans Emery Lab ! C'est un vrai établi d'électronique, dans ton téléphone ou ton ordinateur. Tout ce que tu construis ici marche comme les vraies pièces — donc ce que tu apprends ici marche aussi dans la vraie vie.",
          "Karibu Emery Lab! Hili ni benchi halisi la elektroniki, ndani ya simu au kompyuta yako. Kila unachojenga hapa kinafanya kazi kama vifaa halisi — kwa hiyo unachojifunza hapa kinafanya kazi pia katika maisha halisi.",
        ) },
        { p: t(
          "Look around: drag on the bench to turn the view, and pinch (or use the mouse wheel) to come closer. The compass buttons (N, S, E, W, Top) jump to a view; \"Fit all\" shows everything again.",
          "Regarde autour : glisse sur l'établi pour tourner la vue, et pince (ou utilise la molette) pour t'approcher. Les boutons de la boussole (N, S, E, O, Dessus) sautent à une vue ; « Tout voir » montre tout à nouveau.",
          "Angalia pande zote: buruta kwenye benchi kuzungusha mwonekano, na bana vidole (au tumia gurudumu la kipanya) kukaribia. Vitufe vya dira (N, S, E, W, Juu) vinaruka kwenye mwonekano; \"Ona vyote\" inaonyesha kila kitu tena.",
        ) },
        { p: t(
          "Parts are on the shelf (the Parts tab; on a phone, the Parts button at the bottom). Tap a part, then tap the bench where it should go — or drag it there.",
          "Les pièces sont sur l'étagère (l'onglet Pièces ; sur un téléphone, le bouton Pièces en bas). Touche une pièce, puis touche l'établi là où elle doit aller — ou fais-la glisser.",
          "Vifaa viko kwenye rafu (kichupo cha Vifaa; kwenye simu, kitufe cha Vifaa chini). Gusa kifaa, kisha gusa benchi mahali kinapotakiwa kwenda — au kiburute hadi hapo.",
        ) },
        { p: t(
          "Two parts are in almost every project. The Arduino Uno is the small computer — the brain. The breadboard is the white board full of holes: you push parts into its holes to join them, with no soldering.",
          "Deux pièces sont dans presque tous les projets. L'Arduino Uno est le petit ordinateur — le cerveau. La platine d'essai (breadboard) est la plaque blanche pleine de trous : tu y enfonces les pièces pour les relier, sans soudure.",
          "Vifaa viwili viko karibu katika kila mradi. Arduino Uno ni kompyuta ndogo — ubongo. Breadboard ni ubao mweupe uliojaa matundu: unachomeka vifaa kwenye matundu yake kuviunganisha, bila kuchomelea.",
        ) },
      ],
      quiz: [
        { q: t("How do you turn the view of the bench?", "Comment tourner la vue de l'établi ?", "Unazungushaje mwonekano wa benchi?"),
          a: [t("Drag on the bench", "Glisser sur l'établi", "Buruta kwenye benchi"), t("Press Run", "Appuyer sur Lancer", "Bofya Endesha"), t("Delete a part", "Supprimer une pièce", "Futa kifaa")], right: 0,
          why: t("Dragging turns the view; pinching or the wheel zooms.", "Glisser tourne la vue ; pincer ou la molette zoome.", "Kuburuta kunazungusha mwonekano; kubana au gurudumu kunakuza.") },
        { q: t("What is the Arduino Uno?", "Qu'est-ce que l'Arduino Uno ?", "Arduino Uno ni nini?"),
          a: [t("A battery", "Une pile", "Betri"), t("A small computer, the brain of the project", "Un petit ordinateur, le cerveau du projet", "Kompyuta ndogo, ubongo wa mradi"), t("A lamp", "Une lampe", "Taa")], right: 1,
          why: t("The Arduino runs your code and controls the other parts.", "L'Arduino exécute ton code et commande les autres pièces.", "Arduino inaendesha msimbo wako na kudhibiti vifaa vingine.") },
        { q: t("What is a breadboard for?", "À quoi sert une platine d'essai ?", "Breadboard ni ya kazi gani?"),
          a: [t("Cooking", "Cuisiner", "Kupika"), t("Storing code", "Garder le code", "Kuhifadhi msimbo"), t("Joining parts without soldering", "Relier des pièces sans soudure", "Kuunganisha vifaa bila kuchomelea")], right: 2,
          why: t("You push legs and wires into its holes; the holes inside are joined by metal strips.", "Tu enfonces pattes et fils dans ses trous ; à l'intérieur, des bandes de métal relient les trous.", "Unachomeka miguu na waya kwenye matundu yake; ndani, vipande vya chuma vinaunganisha matundu.") },
        { q: t("Where do you find the parts?", "Où trouves-tu les pièces ?", "Unapata vifaa wapi?"),
          a: [t("On the shelf (Parts)", "Sur l'étagère (Pièces)", "Kwenye rafu (Vifaa)"), t("In the code", "Dans le code", "Kwenye msimbo"), t("In the settings", "Dans les réglages", "Kwenye mipangilio")], right: 0,
          why: t("The Parts shelf holds every part; tap one, then tap the bench.", "L'étagère Pièces contient toutes les pièces ; touches-en une, puis touche l'établi.", "Rafu ya Vifaa ina vifaa vyote; gusa kimoja, kisha gusa benchi.") },
        { q: t("Does what you learn in the lab work with real parts?", "Ce que tu apprends au labo marche-t-il avec de vraies pièces ?", "Unachojifunza maabara kinafanya kazi na vifaa halisi?"),
          a: [t("No, it is only a game", "Non, c'est juste un jeu", "Hapana, ni mchezo tu"), t("Yes, the parts behave like real ones", "Oui, les pièces se comportent comme les vraies", "Ndiyo, vifaa vinafanya kazi kama halisi"), t("Only on a computer", "Seulement sur ordinateur", "Kwenye kompyuta tu")], right: 1,
          why: t("The lab follows the same rules as real electricity and a real Arduino.", "Le labo suit les mêmes règles que la vraie électricité et un vrai Arduino.", "Maabara inafuata kanuni zilezile za umeme halisi na Arduino halisi.") },
      ],
      test: {
        task: t("Put an Arduino Uno and a breadboard on the bench.", "Pose un Arduino Uno et une platine d'essai sur l'établi.", "Weka Arduino Uno na breadboard kwenye benchi."),
        tips: [t("Open the Parts shelf and look in \"Boards\".", "Ouvre l'étagère Pièces et regarde dans « Cartes ».", "Fungua rafu ya Vifaa na uangalie \"Bodi\".")],
        start: () => ({ parts: [], links: [], program: "blink" }),
        solution: () => ({ parts: [UNO, BB], links: [], program: "blink" }),
        check: (api) =>
          !has(api, "uno") ? fail(t("The Arduino Uno is not on the bench yet.", "L'Arduino Uno n'est pas encore sur l'établi.", "Arduino Uno bado haiko kwenye benchi."))
          : !has(api, "breadboard") ? fail(t("The breadboard is not on the bench yet.", "La platine d'essai n'est pas encore sur l'établi.", "Breadboard bado haiko kwenye benchi."))
          : OK,
      },
    },
    {
      id: "parts",
      title: t("Placing parts", "Poser des pièces", "Kuweka vifaa"),
      learn: [
        { p: t(
          "Parts with legs — LEDs, buttons, sensors — go into the breadboard. Move a part over the breadboard: when its legs are above holes, they light up green. Let go and the legs go into the holes.",
          "Les pièces à pattes — LED, boutons, capteurs — vont dans la platine d'essai. Déplace une pièce au-dessus de la platine : quand ses pattes sont au-dessus des trous, ils s'allument en vert. Lâche, et les pattes entrent dans les trous.",
          "Vifaa vyenye miguu — LED, vitufe, vihisi — vinaingia kwenye breadboard. Sogeza kifaa juu ya breadboard: miguu yake ikiwa juu ya matundu, yanawaka kijani. Achia na miguu inaingia kwenye matundu.",
        ) },
        { p: t(
          "To move a part, drag it. To turn it, select it and press Turn (or the R key). To remove it, select it and press Delete. Made a mistake? Undo brings it back.",
          "Pour déplacer une pièce, fais-la glisser. Pour la tourner, sélectionne-la et appuie sur Tourner (ou la touche R). Pour l'enlever, sélectionne-la et appuie sur Supprimer. Une erreur ? Annuler la fait revenir.",
          "Kusogeza kifaa, kiburute. Kukigeuza, kichague na ubofye Geuza (au kitufe R). Kukiondoa, kichague na ubofye Futa. Umekosea? Tendua inakirudisha.",
        ) },
        { p: t(
          "Inside the breadboard, the 5 holes of each short column (a–e, and f–j) are joined. Two legs in the same column are connected, like with a wire. The long lines at the top and bottom (the rails, + and −) carry power along the whole board.",
          "Dans la platine, les 5 trous de chaque petite colonne (a–e, et f–j) sont reliés. Deux pattes dans la même colonne sont connectées, comme avec un fil. Les longues lignes en haut et en bas (les rails, + et −) portent le courant tout le long de la plaque.",
          "Ndani ya breadboard, matundu 5 ya kila safu fupi (a–e, na f–j) yameunganishwa. Miguu miwili katika safu moja imeunganishwa, kama kwa waya. Mistari mirefu juu na chini (reli, + na −) inabeba umeme kwenye ubao wote.",
        ) },
        { p: t(
          "Tap a part to see what it is and what each leg does, in the \"This part\" panel.",
          "Touche une pièce pour voir ce que c'est et ce que fait chaque patte, dans le panneau « Cette pièce ».",
          "Gusa kifaa kuona ni nini na kila mguu unafanya nini, kwenye paneli ya \"Kifaa hiki\".",
        ) },
      ],
      quiz: [
        { q: t("How do you know a part's legs will go into holes?", "Comment sais-tu que les pattes vont entrer dans les trous ?", "Unajuaje miguu ya kifaa itaingia kwenye matundu?"),
          a: [t("The holes light up green", "Les trous s'allument en vert", "Matundu yanawaka kijani"), t("The part turns red", "La pièce devient rouge", "Kifaa kinakuwa chekundu"), t("You hear a sound", "Tu entends un son", "Unasikia sauti")], right: 0,
          why: t("Green holes under the legs mean they will plug in when you let go.", "Des trous verts sous les pattes veulent dire qu'elles entreront quand tu lâches.", "Matundu ya kijani chini ya miguu yanamaanisha itachomekwa ukiachia.") },
        { q: t("How do you turn a part?", "Comment tourner une pièce ?", "Unageuzaje kifaa?"),
          a: [t("Shake the phone", "Secouer le téléphone", "Tikisa simu"), t("Select it and press Turn (R)", "La sélectionner et appuyer sur Tourner (R)", "Kichague na ubofye Geuza (R)"), t("Press Run", "Appuyer sur Lancer", "Bofya Endesha")], right: 1,
          why: t("Turn rotates the selected part a quarter turn.", "Tourner fait pivoter la pièce sélectionnée d'un quart de tour.", "Geuza inazungusha kifaa kilichochaguliwa robo mzunguko.") },
        { q: t("Two legs are in the same short column of the breadboard. Are they connected?", "Deux pattes sont dans la même petite colonne de la platine. Sont-elles connectées ?", "Miguu miwili iko katika safu fupi moja ya breadboard. Imeunganishwa?"),
          a: [t("No", "Non", "Hapana"), t("Only if you press Run", "Seulement si tu appuies sur Lancer", "Ukibofya Endesha tu"), t("Yes, like with a wire", "Oui, comme avec un fil", "Ndiyo, kama kwa waya")], right: 2,
          why: t("The 5 holes of a short column are joined by a metal strip inside.", "Les 5 trous d'une petite colonne sont reliés par une bande de métal à l'intérieur.", "Matundu 5 ya safu fupi yameunganishwa na kipande cha chuma ndani.") },
        { q: t("What are the long + and − lines of the breadboard?", "Que sont les longues lignes + et − de la platine ?", "Mistari mirefu ya + na − ya breadboard ni nini?"),
          a: [t("Rails that carry power along the board", "Des rails qui portent le courant le long de la plaque", "Reli zinazobeba umeme kwenye ubao"), t("Decorations", "Des décorations", "Mapambo"), t("Places for code", "Des endroits pour le code", "Mahali pa msimbo")], right: 0,
          why: t("Join 5V to + and GND to −, and every part can take power from them.", "Relie le 5V au + et le GND au −, et chaque pièce peut y prendre le courant.", "Unganisha 5V kwa + na GND kwa −, na kila kifaa kinaweza kuchukua umeme hapo.") },
        { q: t("You placed a part by mistake. What brings things back?", "Tu as posé une pièce par erreur. Qu'est-ce qui revient en arrière ?", "Umeweka kifaa kwa makosa. Nini kinarudisha?"),
          a: [t("Closing the lab", "Fermer le labo", "Kufunga maabara"), t("Undo", "Annuler", "Tendua"), t("Run", "Lancer", "Endesha")], right: 1,
          why: t("Undo (Ctrl+Z) takes back the last change.", "Annuler (Ctrl+Z) défait le dernier changement.", "Tendua (Ctrl+Z) inarudisha badiliko la mwisho.") },
      ],
      test: {
        task: t("Plug an LED and a push button into the breadboard (their legs in holes).", "Enfonce une LED et un bouton-poussoir dans la platine (leurs pattes dans les trous).", "Chomeka LED na kitufe cha kubonyeza kwenye breadboard (miguu yao kwenye matundu)."),
        tips: [t("Move each part over the breadboard until its holes turn green, then let go.", "Déplace chaque pièce au-dessus de la platine jusqu'à ce que les trous deviennent verts, puis lâche.", "Sogeza kila kifaa juu ya breadboard hadi matundu yawe ya kijani, kisha achia.")],
        start: () => bench([], []),
        solution: () => bench([kit.led("led1", "e10", "#FF3B4E"), kit.button("btn", 20)], []),
        check: (api) => {
          const led = api.circuit.parts.find((p) => p.type === "led");
          const btn = api.circuit.parts.find((p) => p.type === "button");
          if (!led) return fail(NO_LED);
          if (!btn) return fail(t("There is no push button on the bench yet.", "Il n'y a pas encore de bouton-poussoir sur l'établi.", "Bado hakuna kitufe kwenye benchi."));
          if (!api.plugged(led.id)) return fail(t("The LED is on the bench but not in the breadboard. Move it over the holes until they turn green.", "La LED est sur l'établi mais pas dans la platine. Déplace-la au-dessus des trous jusqu'à ce qu'ils deviennent verts.", "LED iko kwenye benchi lakini si kwenye breadboard. Isogeze juu ya matundu hadi yawe ya kijani."));
          if (!api.plugged(btn.id)) return fail(t("The button is not in the breadboard yet. Move it over the holes until they turn green.", "Le bouton n'est pas encore dans la platine. Déplace-le au-dessus des trous jusqu'à ce qu'ils deviennent verts.", "Kitufe bado hakiko kwenye breadboard. Kisogeze juu ya matundu hadi yawe ya kijani."));
          return OK;
        },
      },
    },
    {
      id: "wires",
      title: t("Wires", "Les fils", "Waya"),
      learn: [
        { p: t(
          "A wire joins two points, so electricity can go from one to the other. Choose the Wire tool, tap the first pin or hole, then tap the second one.",
          "Un fil relie deux points, pour que l'électricité passe de l'un à l'autre. Choisis l'outil Fil, touche la première broche ou le premier trou, puis le second.",
          "Waya unaunganisha sehemu mbili, ili umeme upite kutoka moja hadi nyingine. Chagua zana ya Waya, gusa pini au tundu la kwanza, kisha la pili.",
        ) },
        { p: t(
          "The Arduino has pins along its edges. Two are special: 5V gives power (the + side), and GND is ground (the − side, where the current goes back). Every circuit needs both.",
          "L'Arduino a des broches le long de ses bords. Deux sont spéciales : 5V donne le courant (le côté +), et GND est la masse (le côté −, où le courant revient). Chaque circuit a besoin des deux.",
          "Arduino ina pini kando ya kingo zake. Mbili ni maalum: 5V inatoa umeme (upande wa +), na GND ni ardhi (upande wa −, ambapo mkondo unarudi). Kila saketi inahitaji zote mbili.",
        ) },
        { p: t(
          "Good habit: one wire from 5V to the breadboard's + rail, one from GND to the − rail. Then every part takes power from the rails. Use red wires for + and black for −, so you can read your circuit.",
          "Bonne habitude : un fil du 5V au rail + de la platine, un du GND au rail −. Ensuite chaque pièce prend le courant sur les rails. Utilise des fils rouges pour le + et noirs pour le −, pour bien lire ton circuit.",
          "Tabia nzuri: waya mmoja kutoka 5V hadi reli ya + ya breadboard, mmoja kutoka GND hadi reli ya −. Kisha kila kifaa kinachukua umeme kwenye reli. Tumia waya mwekundu kwa + na mweusi kwa −, ili usome saketi yako vizuri.",
        ) },
        { p: t(
          "Never join 5V straight to GND with nothing in between: that is a short circuit. The lab will warn you.",
          "Ne relie jamais le 5V directement au GND sans rien entre les deux : c'est un court-circuit. Le labo te préviendra.",
          "Usiunganishe kamwe 5V moja kwa moja na GND bila kitu katikati: huo ni mzunguko mfupi. Maabara itakuonya.",
        ) },
      ],
      quiz: [
        { q: t("What does the 5V pin give?", "Que donne la broche 5V ?", "Pini ya 5V inatoa nini?"),
          a: [t("Power (the + side)", "Le courant (le côté +)", "Umeme (upande wa +)"), t("Code", "Du code", "Msimbo"), t("Light", "De la lumière", "Mwanga")], right: 0,
          why: t("5V is the + side of the Arduino's power.", "Le 5V est le côté + du courant de l'Arduino.", "5V ni upande wa + wa umeme wa Arduino.") },
        { q: t("What is GND?", "Qu'est-ce que le GND ?", "GND ni nini?"),
          a: [t("A sensor", "Un capteur", "Kihisi"), t("Ground, the − side where current goes back", "La masse, le côté − où le courant revient", "Ardhi, upande wa − ambapo mkondo unarudi"), t("A button", "Un bouton", "Kitufe")], right: 1,
          why: t("Current leaves from + and must come back to GND.", "Le courant part du + et doit revenir au GND.", "Mkondo unatoka + na lazima urudi GND.") },
        { q: t("What happens if you join 5V straight to GND?", "Que se passe-t-il si tu relies le 5V directement au GND ?", "Nini kinatokea ukiunganisha 5V moja kwa moja na GND?"),
          a: [t("Nothing", "Rien", "Hakuna kitu"), t("The LED gets brighter", "La LED brille plus", "LED inang'aa zaidi"), t("A short circuit", "Un court-circuit", "Mzunguko mfupi")], right: 2,
          why: t("With nothing in between, too much current flows. Never do it with real parts.", "Sans rien entre les deux, trop de courant passe. Ne le fais jamais avec de vraies pièces.", "Bila kitu katikati, mkondo mwingi mno unapita. Usifanye hivyo na vifaa halisi.") },
        { q: t("Which colour is best for a wire to GND?", "Quelle couleur est la meilleure pour un fil vers le GND ?", "Rangi gani ni bora kwa waya wa GND?"),
          a: [t("Black", "Noir", "Nyeusi"), t("Red", "Rouge", "Nyekundu"), t("It must be green", "Il doit être vert", "Lazima iwe kijani")], right: 0,
          why: t("Colours do not change the electricity, but black for − and red for + make circuits easy to read.", "Les couleurs ne changent pas l'électricité, mais noir pour − et rouge pour + rendent les circuits faciles à lire.", "Rangi hazibadilishi umeme, lakini nyeusi kwa − na nyekundu kwa + zinafanya saketi rahisi kusoma.") },
        { q: t("How do you draw a wire?", "Comment poser un fil ?", "Unawekaje waya?"),
          a: [t("Press Run twice", "Appuyer deux fois sur Lancer", "Bofya Endesha mara mbili"), t("Wire tool, tap the first point, then the second", "Outil Fil, toucher le premier point, puis le second", "Zana ya Waya, gusa sehemu ya kwanza, kisha ya pili"), t("Shake the breadboard", "Secouer la platine", "Tikisa breadboard")], right: 1,
          why: t("The Wire tool joins the two points you tap.", "L'outil Fil relie les deux points que tu touches.", "Zana ya Waya inaunganisha sehemu mbili unazogusa.") },
      ],
      test: {
        task: t("Join the Arduino's 5V to the breadboard's + rail, and GND to the − rail. No new part is needed: only the Wire tool.", "Relie le 5V de l'Arduino au rail + de la platine, et le GND au rail −. Aucune nouvelle pièce : seulement l'outil Fil.", "Unganisha 5V ya Arduino na reli ya + ya breadboard, na GND na reli ya −. Hakuna kifaa kipya kinachohitajika: zana ya Waya tu."),
        tips: [
          t("5V and GND are not on the shelf: they are pins on the Arduino, with their names printed next to them. The rails are the long red (+) and blue (−) lines along the breadboard's edge.", "5V et GND ne sont pas sur l'étagère : ce sont des broches de l'Arduino, avec leur nom écrit à côté. Les rails sont les longues lignes rouge (+) et bleue (−) le long du bord de la platine.", "5V na GND haziko kwenye rafu: ni pini za Arduino, majina yao yameandikwa kando yake. Reli ni mistari mirefu nyekundu (+) na bluu (−) kando ya ukingo wa breadboard."),
          t("Choose the Wire tool, tap the 5V pin on the Arduino, then a hole of the red + line.", "Choisis l'outil Fil, touche la broche 5V de l'Arduino, puis un trou de la ligne rouge +.", "Chagua zana ya Waya, gusa pini ya 5V kwenye Arduino, kisha tundu la mstari mwekundu wa +."),
          t("Then the same from GND to a hole of the blue − line.", "Puis pareil du GND vers un trou de la ligne bleue −.", "Kisha vivyo hivyo kutoka GND hadi tundu la mstari wa bluu wa −."),
        ],
        start: () => bench([], []),
        solution: () => bench([], rails()),
        check: (api) => {
          const ends = (pin: string, rail: RegExp) => api.circuit.links.some((l) => l.type === "wire" && [[l.a, l.b], [l.b, l.a]].some(([x, y]) => x.part === "uno" && x.pin === pin && y.part === "bb" && rail.test(y.pin)));
          if (api.problems().includes("short")) return fail(SHORT);
          if (!ends("5V", /^[tb]p\d+$/)) return fail(t("No wire goes from 5V to a + rail yet.", "Aucun fil ne va encore du 5V à un rail +.", "Bado hakuna waya kutoka 5V hadi reli ya +."));
          if (!ends("GND", /^[tb]n\d+$/)) return fail(t("No wire goes from GND to a − rail yet.", "Aucun fil ne va encore du GND à un rail −.", "Bado hakuna waya kutoka GND hadi reli ya −."));
          return OK;
        },
      },
    },
    {
      id: "keep",
      title: t("Notes and saving", "Notes et sauvegarde", "Maelezo na kuhifadhi"),
      learn: [
        { p: t(
          "Your work is kept by itself every few seconds — even if the battery dies or the browser closes. Next time, the lab opens where you left it.",
          "Ton travail est gardé tout seul toutes les quelques secondes — même si la batterie se vide ou si le navigateur se ferme. La prochaine fois, le labo s'ouvre là où tu t'es arrêté.",
          "Kazi yako inahifadhiwa yenyewe kila sekunde chache — hata betri ikiisha au kivinjari kikifungwa. Wakati ujao, maabara inafunguka pale ulipoachia.",
        ) },
        { p: t(
          "All your projects are in My projects (File menu). There you can open, rename, copy and delete them. Download makes one file you can send, or upload on another phone or on the school's PC.",
          "Tous tes projets sont dans Mes projets (menu Fichier). Là, tu peux les ouvrir, renommer, copier et supprimer. Télécharger crée un fichier que tu peux envoyer, ou ouvrir sur un autre téléphone ou le PC de l'école.",
          "Miradi yako yote iko kwenye Miradi yangu (menyu ya Faili). Hapo unaweza kuifungua, kubadilisha jina, kunakili na kufuta. Pakua inatengeneza faili moja unaloweza kutuma, au kupakia kwenye simu nyingine au kompyuta ya shule.",
        ) },
        { p: t(
          "Sharing a device? Each person adds their name (People on this device), with a 4-number PIN if they want. Everyone sees only their own projects and course progress.",
          "Vous partagez un appareil ? Chacun ajoute son nom (Personnes sur cet appareil), avec un PIN à 4 chiffres s'il le veut. Chacun ne voit que ses projets et sa progression dans le cours.",
          "Mnashiriki kifaa? Kila mtu anaongeza jina lake (Watu kwenye kifaa hiki), na PIN ya namba 4 akitaka. Kila mtu anaona miradi yake na maendeleo yake ya kozi tu.",
        ) },
        { p: t(
          "The Note tool sticks a small note on the bench: write what a part does, or what you still have to do. Notes are kept with the project.",
          "L'outil Note colle une petite note sur l'établi : écris ce que fait une pièce, ou ce qu'il te reste à faire. Les notes sont gardées avec le projet.",
          "Zana ya Maelezo inabandika kikaratasi kidogo kwenye benchi: andika kifaa kinafanya nini, au unachobaki kufanya. Maelezo yanahifadhiwa pamoja na mradi.",
        ) },
      ],
      quiz: [
        { q: t("The battery dies while you work. What happens to your project?", "La batterie se vide pendant que tu travailles. Que devient ton projet ?", "Betri inaisha ukiwa unafanya kazi. Mradi wako unakuwaje?"),
          a: [t("It is lost", "Il est perdu", "Unapotea"), t("It was kept; the lab opens where you left it", "Il a été gardé ; le labo s'ouvre là où tu t'es arrêté", "Ulihifadhiwa; maabara inafunguka pale ulipoachia"), t("Only the code is kept", "Seul le code est gardé", "Msimbo tu unahifadhiwa")], right: 1,
          why: t("The lab keeps your work by itself every few seconds.", "Le labo garde ton travail tout seul toutes les quelques secondes.", "Maabara inahifadhi kazi yako yenyewe kila sekunde chache.") },
        { q: t("How do you move a project to another phone?", "Comment emporter un projet sur un autre téléphone ?", "Unahamishaje mradi kwenda simu nyingine?"),
          a: [t("Download it, then upload the file on the other phone", "Le télécharger, puis ouvrir le fichier sur l'autre téléphone", "Upakue, kisha upakie faili kwenye simu nyingine"), t("Take a photo of the screen", "Prendre une photo de l'écran", "Piga picha ya skrini"), t("It is not possible", "Ce n'est pas possible", "Haiwezekani")], right: 0,
          why: t("A downloaded project file opens exactly as it was on any device.", "Un fichier projet téléchargé s'ouvre exactement pareil sur n'importe quel appareil.", "Faili la mradi lililopakuliwa linafunguka kama lilivyokuwa kwenye kifaa chochote.") },
        { q: t("Where are all your projects?", "Où sont tous tes projets ?", "Miradi yako yote iko wapi?"),
          a: [t("In the code panel", "Dans le panneau du code", "Kwenye paneli ya msimbo"), t("On the breadboard", "Sur la platine", "Kwenye breadboard"), t("In My projects", "Dans Mes projets", "Kwenye Miradi yangu")], right: 2,
          why: t("My projects (File menu) lists them with pictures.", "Mes projets (menu Fichier) les montre avec des images.", "Miradi yangu (menyu ya Faili) inaiorodhesha na picha.") },
        { q: t("Three students share one phone. How do they keep their work apart?", "Trois élèves partagent un téléphone. Comment séparer leur travail ?", "Wanafunzi watatu wanashiriki simu moja. Wanatenganishaje kazi zao?"),
          a: [t("Each one adds their name in People on this device", "Chacun ajoute son nom dans Personnes sur cet appareil", "Kila mmoja anaongeza jina lake kwenye Watu kwenye kifaa hiki"), t("They cannot", "Ils ne peuvent pas", "Hawawezi"), t("They delete each other's work", "Ils suppriment le travail des autres", "Wanafuta kazi za wenzao")], right: 0,
          why: t("Each person then sees only their own projects.", "Chacun ne voit alors que ses propres projets.", "Kisha kila mtu anaona miradi yake tu.") },
        { q: t("What is a note on the bench for?", "À quoi sert une note sur l'établi ?", "Maelezo kwenye benchi ni ya nini?"),
          a: [t("Making the LED brighter", "Rendre la LED plus forte", "Kufanya LED ing'ae zaidi"), t("Writing a reminder or what a part does", "Écrire un rappel ou ce que fait une pièce", "Kuandika ukumbusho au kifaa kinafanya nini"), t("Running code", "Lancer le code", "Kuendesha msimbo")], right: 1,
          why: t("Notes are words for you (and others), kept with the project.", "Les notes sont des mots pour toi (et les autres), gardés avec le projet.", "Maelezo ni maneno kwako (na wengine), yanahifadhiwa na mradi.") },
      ],
      test: {
        task: t("Stick a note on the bench with your name on it.", "Colle une note sur l'établi avec ton nom dessus.", "Bandika maelezo kwenye benchi yenye jina lako."),
        tips: [t("Choose the Note tool, tap the bench, and type your name.", "Choisis l'outil Note, touche l'établi, et écris ton nom.", "Chagua zana ya Maelezo, gusa benchi, na uandike jina lako.")],
        start: () => bench([], []),
        check: (api) => ((api.circuit.notes ?? []).some((n) => n.text.trim().length > 0)
          ? OK
          : fail(t("There is no note with words on the bench yet.", "Il n'y a pas encore de note avec des mots sur l'établi.", "Bado hakuna maelezo yenye maneno kwenye benchi."))),
      },
    },
  ],
};

const UNIT2: Unit = {
  title: t("Electricity", "L'électricité", "Umeme"),
  lessons: [
    {
      id: "loop",
      title: t("A circuit is a loop", "Un circuit est une boucle", "Saketi ni kitanzi"),
      learn: [
        { p: t(
          "Electricity only flows in a closed loop: out of the + side, through the parts, and back to the − side. If the loop is broken anywhere, nothing works. That loop is called a circuit.",
          "L'électricité ne circule que dans une boucle fermée : elle sort du côté +, traverse les pièces, et revient au côté −. Si la boucle est coupée quelque part, rien ne marche. Cette boucle s'appelle un circuit.",
          "Umeme unapita tu kwenye kitanzi kilichofungwa: unatoka upande wa +, unapita kwenye vifaa, na unarudi upande wa −. Kitanzi kikikatika popote, hakuna kinachofanya kazi. Kitanzi hicho kinaitwa saketi.",
        ) },
        { p: t(
          "An LED is a small light. It has two legs: the long leg (anode, +) and the short leg (cathode, −). Current must go in by the long leg and out by the short leg.",
          "Une LED est une petite lumière. Elle a deux pattes : la longue (anode, +) et la courte (cathode, −). Le courant doit entrer par la longue patte et sortir par la courte.",
          "LED ni taa ndogo. Ina miguu miwili: mguu mrefu (anodi, +) na mguu mfupi (kathodi, −). Mkondo lazima uingie kwa mguu mrefu na utoke kwa mguu mfupi.",
        ) },
        { p: t(
          "An LED also needs a resistor in its loop — a small part that slows the current down. Without it, the LED takes too much current and burns. A 220 Ω resistor is right for an LED on 5V.",
          "Une LED a aussi besoin d'une résistance dans sa boucle — une petite pièce qui freine le courant. Sans elle, la LED prend trop de courant et brûle. Une résistance de 220 Ω convient pour une LED sur 5V.",
          "LED pia inahitaji resista kwenye kitanzi chake — kifaa kidogo kinachopunguza mkondo. Bila resista, LED inachukua mkondo mwingi mno na kuungua. Resista ya 220 Ω inafaa kwa LED kwenye 5V.",
        ) },
        { p: t(
          "So the loop is: + rail → resistor → LED long leg → LED short leg → − rail. On the breadboard, parts in the same short column are joined, so you can build the loop column by column.",
          "Donc la boucle est : rail + → résistance → longue patte de la LED → patte courte → rail −. Sur la platine, les pièces dans la même petite colonne sont reliées, donc tu peux construire la boucle colonne par colonne.",
          "Kwa hiyo kitanzi ni: reli ya + → resista → mguu mrefu wa LED → mguu mfupi → reli ya −. Kwenye breadboard, vifaa katika safu fupi moja vimeunganishwa, kwa hiyo unaweza kujenga kitanzi safu kwa safu.",
        ) },
      ],
      quiz: [
        { q: t("When does electricity flow?", "Quand l'électricité circule-t-elle ?", "Umeme unapita lini?"),
          a: [t("Only in a closed loop, from + back to −", "Seulement dans une boucle fermée, du + jusqu'au −", "Kwenye kitanzi kilichofungwa tu, kutoka + kurudi −"), t("Whenever a wire is near", "Dès qu'un fil est proche", "Wakati wowote waya ukiwa karibu"), t("Only at night", "Seulement la nuit", "Usiku tu")], right: 0,
          why: t("A broken loop stops the current everywhere.", "Une boucle coupée arrête le courant partout.", "Kitanzi kilichokatika kinasimamisha mkondo kila mahali.") },
        { q: t("Which leg of an LED is the + side?", "Quelle patte de la LED est le côté + ?", "Mguu upi wa LED ni upande wa +?"),
          a: [t("The short leg", "La patte courte", "Mguu mfupi"), t("The long leg", "La longue patte", "Mguu mrefu"), t("Both", "Les deux", "Yote miwili")], right: 1,
          why: t("The long leg (anode) goes toward +.", "La longue patte (anode) va vers le +.", "Mguu mrefu (anodi) unaelekea +.") },
        { q: t("What does a resistor do?", "Que fait une résistance ?", "Resista inafanya nini?"),
          a: [t("Makes light", "Elle fait de la lumière", "Inatengeneza mwanga"), t("Stores code", "Elle garde du code", "Inahifadhi msimbo"), t("Slows the current down", "Elle freine le courant", "Inapunguza mkondo")], right: 2,
          why: t("It limits the current so the LED does not burn.", "Elle limite le courant pour que la LED ne brûle pas.", "Inazuia mkondo ili LED isiungue.") },
        { q: t("What happens to an LED with no resistor on 5V?", "Que devient une LED sans résistance sur 5V ?", "Nini kinatokea kwa LED bila resista kwenye 5V?"),
          a: [t("It burns", "Elle brûle", "Inaungua"), t("It stays off", "Elle reste éteinte", "Inabaki imezimwa"), t("It plays music", "Elle joue de la musique", "Inapiga muziki")], right: 0,
          why: t("Too much current flows through it.", "Trop de courant la traverse.", "Mkondo mwingi mno unaipita.") },
        { q: t("Which resistor is right for one LED on 5V?", "Quelle résistance convient à une LED sur 5V ?", "Resista ipi inafaa kwa LED moja kwenye 5V?"),
          a: [t("0 Ω", "0 Ω", "0 Ω"), t("220 Ω", "220 Ω", "220 Ω"), t("No resistor", "Aucune résistance", "Bila resista")], right: 1,
          why: t("220 Ω lets about 13 mA flow: bright and safe.", "220 Ω laisse passer environ 13 mA : brillant et sans danger.", "220 Ω inaruhusu takriban mA 13: inang'aa na salama.") },
      ],
      test: {
        task: t("The 5V and GND are already on the rails. Add an LED and a resistor so the LED lights.", "Le 5V et le GND sont déjà sur les rails. Ajoute une LED et une résistance pour que la LED s'allume.", "5V na GND tayari ziko kwenye reli. Ongeza LED na resista ili LED iwake."),
        tips: [
          t("Plug the LED into the breadboard. Its long leg is the left leg in the lab.", "Enfonce la LED dans la platine. Sa longue patte est la patte gauche dans le labo.", "Chomeka LED kwenye breadboard. Mguu wake mrefu ni mguu wa kushoto kwenye maabara."),
          t("A 220 Ω resistor from the + rail to the column of the long leg; a wire from the column of the short leg to the − rail.", "Une résistance de 220 Ω du rail + à la colonne de la longue patte ; un fil de la colonne de la patte courte au rail −.", "Resista ya 220 Ω kutoka reli ya + hadi safu ya mguu mrefu; waya kutoka safu ya mguu mfupi hadi reli ya −."),
        ],
        start: () => bench([], rails()),
        solution: () => bench([kit.led("led1", "e10", "#FF3B4E")], [...rails(), kit.res("r1", "tp10", "a10"), kit.wire("back", ["bb", "a11"], ["bb", "tn11"], BLACK)]),
        check: oneLedLit,
      },
    },
    {
      id: "resistor",
      title: t("Resistors keep LEDs alive", "Les résistances protègent les LED", "Resista zinalinda LED"),
      learn: [
        { p: t(
          "Three words describe electricity. Voltage (volts, V) is the push. Current (amps; small currents in milliamps, mA) is how much flows. Resistance (ohms, Ω) is how hard it is to flow.",
          "Trois mots décrivent l'électricité. La tension (volts, V) est la poussée. Le courant (ampères ; les petits courants en milliampères, mA) est la quantité qui passe. La résistance (ohms, Ω) dit à quel point c'est difficile de passer.",
          "Maneno matatu yanaeleza umeme. Volteji (volti, V) ni msukumo. Mkondo (ampea; mikondo midogo kwa miliampea, mA) ni kiasi kinachopita. Ukinzani (ohm, Ω) ni ugumu wa kupita.",
        ) },
        { p: t(
          "Think of water in a pipe: voltage is the pressure, current is the water flowing, and a resistor is a narrow part of the pipe. A narrower pipe (more ohms) lets less water through.",
          "Pense à l'eau dans un tuyau : la tension est la pression, le courant est l'eau qui coule, et une résistance est un endroit étroit du tuyau. Plus il est étroit (plus d'ohms), moins l'eau passe.",
          "Fikiria maji ndani ya bomba: volteji ni shinikizo, mkondo ni maji yanayotiririka, na resista ni sehemu nyembamba ya bomba. Bomba likiwa jembamba zaidi (ohm zaidi), maji machache yanapita.",
        ) },
        { p: t(
          "An LED is happy with about 10 to 20 mA. On 5V with a 220 Ω resistor it gets about 13 mA. Straight on 5V, with no resistor, the current is far too big and the LED burns out in a moment.",
          "Une LED est contente avec environ 10 à 20 mA. Sur 5V avec une résistance de 220 Ω, elle reçoit environ 13 mA. Directement sur 5V, sans résistance, le courant est beaucoup trop fort et la LED grille en un instant.",
          "LED inafurahi na takriban mA 10 hadi 20. Kwenye 5V na resista ya 220 Ω inapata takriban mA 13. Moja kwa moja kwenye 5V, bila resista, mkondo ni mkubwa mno na LED inaungua mara moja.",
        ) },
        { p: t(
          "In the lab, a part in danger glows and the \"This part\" panel shows its current. Tap a resistor or LED any time to see how many mA go through it.",
          "Dans le labo, une pièce en danger brille et le panneau « Cette pièce » montre son courant. Touche une résistance ou une LED quand tu veux pour voir combien de mA la traversent.",
          "Kwenye maabara, kifaa kilicho hatarini kinang'aa na paneli ya \"Kifaa hiki\" inaonyesha mkondo wake. Gusa resista au LED wakati wowote kuona mA ngapi zinapita.",
        ) },
      ],
      quiz: [
        { q: t("What is voltage?", "Qu'est-ce que la tension ?", "Volteji ni nini?"),
          a: [t("The push", "La poussée", "Msukumo"), t("The colour of a wire", "La couleur d'un fil", "Rangi ya waya"), t("A kind of LED", "Une sorte de LED", "Aina ya LED")], right: 0,
          why: t("Voltage pushes the current around the loop.", "La tension pousse le courant dans la boucle.", "Volteji inasukuma mkondo kwenye kitanzi.") },
        { q: t("In the water picture, what is the resistor?", "Dans l'image de l'eau, qu'est-ce que la résistance ?", "Kwenye mfano wa maji, resista ni nini?"),
          a: [t("The water", "L'eau", "Maji"), t("A narrow part of the pipe", "Un endroit étroit du tuyau", "Sehemu nyembamba ya bomba"), t("The tap", "Le robinet", "Bomba la kufungulia")], right: 1,
          why: t("It makes it harder to flow, so less current passes.", "Il rend le passage plus difficile, donc moins de courant passe.", "Inafanya kupita kuwe kugumu, kwa hiyo mkondo mchache unapita.") },
        { q: t("How much current does an LED like?", "Combien de courant une LED aime-t-elle ?", "LED inapenda mkondo kiasi gani?"),
          a: [t("1000 mA", "1000 mA", "mA 1000"), t("0 mA", "0 mA", "mA 0"), t("About 10 to 20 mA", "Environ 10 à 20 mA", "Takriban mA 10 hadi 20")], right: 2,
          why: t("That is bright and safe for a normal LED.", "C'est brillant et sans danger pour une LED normale.", "Hiyo inang'aa na ni salama kwa LED ya kawaida.") },
        { q: t("You change 220 Ω for 1000 Ω. What happens to the LED?", "Tu remplaces 220 Ω par 1000 Ω. Que fait la LED ?", "Unabadilisha 220 Ω kwa 1000 Ω. LED inafanyaje?"),
          a: [t("It gets dimmer", "Elle brille moins", "Inang'aa kidogo"), t("It burns", "Elle brûle", "Inaungua"), t("It changes colour", "Elle change de couleur", "Inabadilisha rangi")], right: 0,
          why: t("More ohms means less current, so less light.", "Plus d'ohms, moins de courant, donc moins de lumière.", "Ohm zaidi inamaanisha mkondo mchache, kwa hiyo mwanga mdogo.") },
        { q: t("How do you see the current through a part in the lab?", "Comment voir le courant dans une pièce au labo ?", "Unaonaje mkondo kwenye kifaa maabara?"),
          a: [t("You cannot", "On ne peut pas", "Huwezi"), t("Tap the part and look at This part", "Toucher la pièce et regarder Cette pièce", "Gusa kifaa na uangalie Kifaa hiki"), t("Press Undo", "Appuyer sur Annuler", "Bofya Tendua")], right: 1,
          why: t("The panel shows the mA flowing through it.", "Le panneau montre les mA qui la traversent.", "Paneli inaonyesha mA zinazopita.") },
      ],
      test: {
        task: t("This LED has no resistor — it would burn! Fix the circuit so the LED lights safely.", "Cette LED n'a pas de résistance — elle brûlerait ! Répare le circuit pour que la LED s'allume sans danger.", "LED hii haina resista — ingeungua! Rekebisha saketi ili LED iwake kwa usalama."),
        tips: [
          t("Delete the wire that goes from the + rail to the LED's long leg.", "Supprime le fil qui va du rail + à la longue patte de la LED.", "Futa waya unaotoka reli ya + hadi mguu mrefu wa LED."),
          t("Put a 220 Ω resistor in its place.", "Mets une résistance de 220 Ω à sa place.", "Weka resista ya 220 Ω mahali pake."),
        ],
        start: () => bench([kit.led("led1", "e10", "#FF3B4E")], [...rails(), kit.wire("hot", ["bb", "tp10"], ["bb", "a10"], RED), kit.wire("back", ["bb", "a11"], ["bb", "tn11"], BLACK)]),
        solution: () => bench([kit.led("led1", "e10", "#FF3B4E")], [...rails(), kit.res("r1", "tp10", "a10"), kit.wire("back", ["bb", "a11"], ["bb", "tn11"], BLACK)]),
        check: oneLedLit,
      },
    },
    {
      id: "legs",
      title: t("LED legs: + and −", "Les pattes de la LED : + et −", "Miguu ya LED: + na −"),
      learn: [
        { p: t(
          "An LED lets current pass in one direction only — like a door that opens one way. LED means Light Emitting Diode, and a diode is exactly that: a one-way door.",
          "Une LED ne laisse passer le courant que dans un sens — comme une porte qui s'ouvre d'un seul côté. LED veut dire diode électroluminescente, et une diode, c'est exactement ça : une porte à sens unique.",
          "LED inaruhusu mkondo kupita upande mmoja tu — kama mlango unaofunguka upande mmoja. LED ni Light Emitting Diode, na diode ndiyo hiyo: mlango wa njia moja.",
        ) },
        { p: t(
          "Put it the wrong way round and it simply stays off. Nothing breaks: turn it and it lights. On a real LED, the short leg and the flat edge of the rim show the − side.",
          "Mise à l'envers, elle reste simplement éteinte. Rien ne casse : tourne-la et elle s'allume. Sur une vraie LED, la patte courte et le bord plat montrent le côté −.",
          "Ukiiweka kinyume, inabaki tu imezimwa. Hakuna kinachoharibika: igeuze na inawaka. Kwenye LED halisi, mguu mfupi na upande bapa wa ukingo vinaonyesha upande wa −.",
        ) },
        { p: t(
          "Many parts have a direction like this: LEDs, buzzers, batteries, some sensors. Before you plug a part in, look for its + and − (tap it in the lab to see each leg's name).",
          "Beaucoup de pièces ont un sens comme ça : LED, buzzers, piles, certains capteurs. Avant d'enfoncer une pièce, cherche son + et son − (touche-la dans le labo pour voir le nom de chaque patte).",
          "Vifaa vingi vina mwelekeo kama huu: LED, buzzer, betri, baadhi ya vihisi. Kabla ya kuchomeka kifaa, tafuta + na − yake (kiguse maabara kuona jina la kila mguu).",
        ) },
      ],
      quiz: [
        { q: t("An LED is like…", "Une LED est comme…", "LED ni kama…"),
          a: [t("A one-way door for current", "Une porte à sens unique pour le courant", "Mlango wa njia moja kwa mkondo"), t("A wire", "Un fil", "Waya"), t("A battery", "Une pile", "Betri")], right: 0,
          why: t("A diode lets current through in one direction only.", "Une diode ne laisse passer le courant que dans un sens.", "Diode inaruhusu mkondo upande mmoja tu.") },
        { q: t("What happens to an LED put the wrong way round?", "Que fait une LED mise à l'envers ?", "LED iliyowekwa kinyume inafanyaje?"),
          a: [t("It explodes", "Elle explose", "Inalipuka"), t("It stays off", "Elle reste éteinte", "Inabaki imezimwa"), t("It blinks", "Elle clignote", "Inawaka na kuzima")], right: 1,
          why: t("No current passes, so no light — turn it and it works.", "Aucun courant ne passe, donc pas de lumière — tourne-la et ça marche.", "Hakuna mkondo unaopita, kwa hiyo hakuna mwanga — igeuze na inafanya kazi.") },
        { q: t("On a real LED, what shows the − side?", "Sur une vraie LED, qu'est-ce qui montre le côté − ?", "Kwenye LED halisi, nini kinaonyesha upande wa −?"),
          a: [t("Its colour", "Sa couleur", "Rangi yake"), t("Its price", "Son prix", "Bei yake"), t("The short leg and the flat edge", "La patte courte et le bord plat", "Mguu mfupi na upande bapa")], right: 2,
          why: t("Short leg and flat edge: cathode, the − side.", "Patte courte et bord plat : cathode, le côté −.", "Mguu mfupi na upande bapa: kathodi, upande wa −.") },
        { q: t("What does LED stand for?", "Que veut dire LED ?", "LED inamaanisha nini?"),
          a: [t("Light Emitting Diode", "Diode électroluminescente (Light Emitting Diode)", "Light Emitting Diode"), t("Long Electric Door", "Long Electric Door", "Long Electric Door"), t("Low Energy Display", "Low Energy Display", "Low Energy Display")], right: 0,
          why: t("A diode that gives light.", "Une diode qui fait de la lumière.", "Diode inayotoa mwanga.") },
        { q: t("Which of these parts also has a + and a − side?", "Laquelle de ces pièces a aussi un côté + et un côté − ?", "Kifaa kipi kati ya hivi pia kina upande wa + na −?"),
          a: [t("A wire", "Un fil", "Waya"), t("A buzzer", "Un buzzer", "Buzzer"), t("A resistor", "Une résistance", "Resista")], right: 1,
          why: t("Buzzers, batteries and LEDs have a direction; wires and resistors do not.", "Les buzzers, piles et LED ont un sens ; les fils et résistances non.", "Buzzer, betri na LED zina mwelekeo; waya na resista hazina.") },
      ],
      test: {
        task: t("Someone plugged this LED in backwards. Make it light.", "Quelqu'un a mis cette LED à l'envers. Fais-la s'allumer.", "Mtu ameweka LED hii kinyume. Ifanye iwake."),
        tips: [t("Select the LED and press Turn twice (half a turn), so its long leg faces the resistor.", "Sélectionne la LED et appuie deux fois sur Tourner (un demi-tour), pour que sa longue patte soit du côté de la résistance.", "Chagua LED na ubofye Geuza mara mbili (nusu mzunguko), ili mguu wake mrefu uelekee resista.")],
        start: () => {
          const l = kit.led("led1", "e10", "#37D67A");
          return bench([{ ...l, rot: 2 }], [...rails(), kit.res("r1", "tp10", "a10"), kit.wire("back", ["bb", "a11"], ["bb", "tn11"], BLACK)]);
        },
        solution: () => bench([kit.led("led1", "e10", "#37D67A")], [...rails(), kit.res("r1", "tp10", "a10"), kit.wire("back", ["bb", "a11"], ["bb", "tn11"], BLACK)]),
        check: oneLedLit,
      },
    },
    {
      id: "button",
      title: t("Buttons open and close the loop", "Les boutons ouvrent et ferment la boucle", "Vitufe vinafungua na kufunga kitanzi"),
      learn: [
        { p: t(
          "A push button is a small bridge. Released, the bridge is open: the loop is broken and no current flows. Pressed, it closes the loop and current flows.",
          "Un bouton-poussoir est un petit pont. Relâché, le pont est ouvert : la boucle est coupée et aucun courant ne passe. Appuyé, il ferme la boucle et le courant passe.",
          "Kitufe cha kubonyeza ni daraja dogo. Kikiachiliwa, daraja liko wazi: kitanzi kimekatika na hakuna mkondo. Kikibonyezwa, kinafunga kitanzi na mkondo unapita.",
        ) },
        { p: t(
          "Put a button in the loop of an LED and you have a torch: the LED is on only while you hold the button.",
          "Mets un bouton dans la boucle d'une LED et tu as une lampe de poche : la LED est allumée seulement pendant que tu appuies.",
          "Weka kitufe kwenye kitanzi cha LED na una tochi: LED inawaka tu ukiwa umebonyeza kitufe.",
        ) },
        { p: t(
          "The button sits across the middle gap of the breadboard. Its legs on the left are joined together, and so are its legs on the right; pressing joins left to right.",
          "Le bouton se met à cheval sur le creux du milieu de la platine. Ses pattes de gauche sont reliées entre elles, ses pattes de droite aussi ; appuyer relie la gauche à la droite.",
          "Kitufe kinakaa juu ya pengo la katikati la breadboard. Miguu yake ya kushoto imeunganishwa, na ya kulia pia; kubonyeza kunaunganisha kushoto na kulia.",
        ) },
        { p: t(
          "In the lab, click (or hold your finger on) a button to press it.",
          "Dans le labo, clique (ou garde le doigt) sur un bouton pour l'appuyer.",
          "Kwenye maabara, bofya (au shikilia kidole) kwenye kitufe kukibonyeza.",
        ) },
      ],
      quiz: [
        { q: t("A button is released. What about the loop?", "Un bouton est relâché. Et la boucle ?", "Kitufe kimeachiliwa. Kitanzi kikoje?"),
          a: [t("It is open: no current", "Elle est ouverte : pas de courant", "Kiko wazi: hakuna mkondo"), t("It is closed", "Elle est fermée", "Kimefungwa"), t("It is burnt", "Elle est brûlée", "Kimeungua")], right: 0,
          why: t("Released, the bridge is open and the loop is broken.", "Relâché, le pont est ouvert et la boucle est coupée.", "Kikiachiliwa, daraja liko wazi na kitanzi kimekatika.") },
        { q: t("LED + button in one loop: when is the LED on?", "LED + bouton dans une boucle : quand la LED est-elle allumée ?", "LED + kitufe kwenye kitanzi kimoja: LED inawaka lini?"),
          a: [t("Always", "Toujours", "Kila wakati"), t("Only while the button is pressed", "Seulement pendant qu'on appuie", "Kitufe kikibonyezwa tu"), t("Never", "Jamais", "Kamwe")], right: 1,
          why: t("Pressing closes the loop; letting go opens it.", "Appuyer ferme la boucle ; lâcher l'ouvre.", "Kubonyeza kunafunga kitanzi; kuachia kunakifungua.") },
        { q: t("Where does a button sit on the breadboard?", "Où se met un bouton sur la platine ?", "Kitufe kinakaa wapi kwenye breadboard?"),
          a: [t("On the + rail", "Sur le rail +", "Kwenye reli ya +"), t("On the Arduino", "Sur l'Arduino", "Kwenye Arduino"), t("Across the middle gap", "À cheval sur le creux du milieu", "Juu ya pengo la katikati")], right: 2,
          why: t("Across the gap, so its two sides are in different columns.", "À cheval, pour que ses deux côtés soient dans des colonnes différentes.", "Juu ya pengo, ili pande zake mbili ziwe kwenye safu tofauti.") },
        { q: t("Which everyday thing works like a button in a loop?", "Quel objet de tous les jours marche comme un bouton dans une boucle ?", "Kitu gani cha kila siku kinafanya kazi kama kitufe kwenye kitanzi?"),
          a: [t("A light switch", "Un interrupteur", "Swichi ya taa"), t("A spoon", "Une cuillère", "Kijiko"), t("A book", "Un livre", "Kitabu")], right: 0,
          why: t("A switch opens and closes the loop of the lamp.", "Un interrupteur ouvre et ferme la boucle de la lampe.", "Swichi inafungua na kufunga kitanzi cha taa.") },
        { q: t("How do you press a button in the lab?", "Comment appuyer sur un bouton dans le labo ?", "Unabonyezaje kitufe maabara?"),
          a: [t("Delete it", "Le supprimer", "Kukifuta"), t("Click it or hold your finger on it", "Cliquer dessus ou garder le doigt dessus", "Kukibofya au kushikilia kidole juu yake"), t("Turn it", "Le tourner", "Kukigeuza")], right: 1,
          why: t("Hold it to keep it pressed.", "Garde-le appuyé pour qu'il reste enfoncé.", "Kishikilie ili kibaki kimebonyezwa.") },
      ],
      test: {
        task: t("Make a torch: the LED must light only while the button is pressed.", "Fais une lampe de poche : la LED doit s'allumer seulement pendant qu'on appuie sur le bouton.", "Tengeneza tochi: LED iwake tu kitufe kikibonyezwa."),
        tips: [
          t("Loop: + rail → button → 220 Ω resistor → LED → − rail.", "Boucle : rail + → bouton → résistance 220 Ω → LED → rail −.", "Kitanzi: reli ya + → kitufe → resista 220 Ω → LED → reli ya −."),
          t("Hold the button down to try it.", "Garde le bouton appuyé pour essayer.", "Shikilia kitufe kujaribu."),
        ],
        start: () => bench([], rails()),
        solution: () => bench([kit.led("led1", "e26", "#FF3B4E"), kit.button("btn", 20)], [...rails(), kit.wire("in", ["bb", "tp20"], ["bb", "a20"], RED), kit.res("r1", "a23", "a26"), kit.wire("back", ["bb", "a27"], ["bb", "tn27"], BLACK)]),
        check: (api) => {
          const btn = api.circuit.parts.find((p) => p.type === "button");
          if (!has(api, "led")) return fail(NO_LED);
          if (!btn) return fail(t("There is no push button on the bench yet.", "Il n'y a pas encore de bouton-poussoir sur l'établi.", "Bado hakuna kitufe kwenye benchi."));
          api.press(btn.id, false);
          if (api.problems().includes("short")) return fail(SHORT);
          if (api.leds().some((l) => l.level >= LIT)) return fail(t("The LED is on even when the button is not pressed. The button must be part of the LED's loop.", "La LED est allumée même quand on n'appuie pas. Le bouton doit faire partie de la boucle de la LED.", "LED inawaka hata kitufe kisipobonyezwa. Kitufe lazima kiwe sehemu ya kitanzi cha LED."));
          api.press(btn.id, true);
          const res = oneLedLit(api);
          api.press(btn.id, false);
          if (!res.ok && res.hint !== NOT_LIT) return res;
          if (!res.ok) return fail(t("With the button pressed the LED still does not light (safely). Check the loop: + → button → resistor → LED → −.", "Bouton appuyé, la LED ne s'allume toujours pas (sans danger). Vérifie la boucle : + → bouton → résistance → LED → −.", "Kitufe kikibonyezwa LED bado haiwaki (kwa usalama). Kagua kitanzi: + → kitufe → resista → LED → −."));
          return OK;
        },
      },
    },
  ],
};

const UNIT3: Unit = {
  title: t("First code", "Premier code", "Msimbo wa kwanza"),
  lessons: [
    {
      id: "code",
      title: t("What is code?", "Qu'est-ce que le code ?", "Msimbo ni nini?"),
      learn: [
        { p: t(
          "Until now, power flowed straight from 5V. Now the Arduino decides: its numbered pins (2 to 13) can be switched on (5V) or off (0V) by code. Code is a list of orders the Arduino follows, one after the other, very fast.",
          "Jusqu'ici, le courant venait directement du 5V. Maintenant, c'est l'Arduino qui décide : ses broches numérotées (2 à 13) peuvent être allumées (5V) ou éteintes (0V) par le code. Le code est une liste d'ordres que l'Arduino suit, l'un après l'autre, très vite.",
          "Hadi sasa, umeme ulitoka moja kwa moja kwenye 5V. Sasa Arduino inaamua: pini zake zenye namba (2 hadi 13) zinaweza kuwashwa (5V) au kuzimwa (0V) na msimbo. Msimbo ni orodha ya amri ambazo Arduino inafuata, moja baada ya nyingine, haraka sana.",
        ) },
        { p: t(
          "Every Arduino program has two parts. setup() runs once, when the Arduino starts. loop() then runs again and again, forever.",
          "Chaque programme Arduino a deux parties. setup() s'exécute une fois, quand l'Arduino démarre. Puis loop() s'exécute encore et encore, sans fin.",
          "Kila programu ya Arduino ina sehemu mbili. setup() inaendeshwa mara moja, Arduino inapoanza. Kisha loop() inaendeshwa tena na tena, milele.",
        ) },
        { code: "void setup() {\n  // runs once\n}\n\nvoid loop() {\n  // runs again and again\n}" },
        { p: t(
          "The Blink program switches pin 13 on, waits, switches it off, waits — and loop() repeats it. With an LED (and its resistor) on pin 13, the LED blinks. Press Run to send the code to the Arduino and start it.",
          "Le programme Blink allume la broche 13, attend, l'éteint, attend — et loop() recommence. Avec une LED (et sa résistance) sur la broche 13, la LED clignote. Appuie sur Lancer pour envoyer le code à l'Arduino et le démarrer.",
          "Programu ya Blink inawasha pini 13, inasubiri, inaizima, inasubiri — na loop() inarudia. Ukiwa na LED (na resista yake) kwenye pini 13, LED inawaka na kuzima. Bofya Endesha kutuma msimbo kwa Arduino na kuuanzisha.",
        ) },
      ],
      quiz: [
        { q: t("What is code?", "Qu'est-ce que le code ?", "Msimbo ni nini?"),
          a: [t("A list of orders the Arduino follows", "Une liste d'ordres que l'Arduino suit", "Orodha ya amri ambazo Arduino inafuata"), t("A kind of wire", "Une sorte de fil", "Aina ya waya"), t("A password", "Un mot de passe", "Nenosiri")], right: 0,
          why: t("The Arduino follows the orders one by one.", "L'Arduino suit les ordres un par un.", "Arduino inafuata amri moja moja.") },
        { q: t("How many times does setup() run?", "Combien de fois setup() s'exécute-t-il ?", "setup() inaendeshwa mara ngapi?"),
          a: [t("Forever", "Sans fin", "Milele"), t("Once, at the start", "Une fois, au début", "Mara moja, mwanzoni"), t("Never", "Jamais", "Kamwe")], right: 1,
          why: t("setup() is for things done once, like getting pins ready.", "setup() sert aux choses faites une fois, comme préparer les broches.", "setup() ni kwa vitu vinavyofanywa mara moja, kama kuandaa pini.") },
        { q: t("What does loop() do?", "Que fait loop() ?", "loop() inafanya nini?"),
          a: [t("Runs once", "S'exécute une fois", "Inaendeshwa mara moja"), t("Turns the Arduino off", "Éteint l'Arduino", "Inazima Arduino"), t("Runs again and again", "S'exécute encore et encore", "Inaendeshwa tena na tena")], right: 2,
          why: t("Whatever is in loop() repeats as long as the Arduino has power.", "Ce qui est dans loop() se répète tant que l'Arduino a du courant.", "Chochote kilicho ndani ya loop() kinarudiwa muda wote Arduino ina umeme.") },
        { q: t("Which pins can code switch on and off?", "Quelles broches le code peut-il allumer et éteindre ?", "Pini zipi msimbo unaweza kuwasha na kuzima?"),
          a: [t("The numbered pins, like 2 to 13", "Les broches numérotées, comme 2 à 13", "Pini zenye namba, kama 2 hadi 13"), t("Only GND", "Seulement le GND", "GND tu"), t("The breadboard rails", "Les rails de la platine", "Reli za breadboard")], right: 0,
          why: t("On is 5V, off is 0V.", "Allumé c'est 5V, éteint c'est 0V.", "Kuwashwa ni 5V, kuzimwa ni 0V.") },
        { q: t("What does pressing Run do?", "Que fait le bouton Lancer ?", "Kubofya Endesha kunafanya nini?"),
          a: [t("Deletes the code", "Supprime le code", "Inafuta msimbo"), t("Sends the code to the Arduino and starts it", "Envoie le code à l'Arduino et le démarre", "Inatuma msimbo kwa Arduino na kuuanzisha"), t("Saves a picture", "Enregistre une image", "Inahifadhi picha")], right: 1,
          why: t("Like plugging in a real Arduino with the program on it.", "Comme brancher un vrai Arduino avec le programme dedans.", "Kama kuchomeka Arduino halisi yenye programu ndani.") },
      ],
      test: {
        task: t("The LED is not joined to the Arduino yet. Add a wire from pin 13 to the LED's long-leg column, then press Run: the LED must blink.", "La LED n'est pas encore reliée à l'Arduino. Ajoute un fil de la broche 13 à la colonne de la longue patte, puis appuie sur Lancer : la LED doit clignoter.", "LED bado haijaunganishwa na Arduino. Ongeza waya kutoka pini 13 hadi safu ya mguu mrefu, kisha bofya Endesha: LED lazima iwake na kuzima."),
        tips: [t("Pin 13 is on the top edge of the Arduino, next to GND.", "La broche 13 est sur le bord du haut de l'Arduino, à côté de GND.", "Pini 13 iko kwenye ukingo wa juu wa Arduino, karibu na GND.")],
        start: () => blinkBench(false),
        solution: () => blinkBench(true),
        check: (api) => {
          if (!has(api, "led")) return fail(NO_LED);
          const s = sample(api, 3.2);
          const id = api.leds()[0]?.id ?? "";
          const best = api.leds().map((l) => l.id).sort((a, b) => s.blinks(b) - s.blinks(a))[0] ?? id;
          if (s.blinks(best) >= 2) return OK;
          if (s.share(best) > 0.9) return fail(t("The LED is always on: it is joined to 5V, not to pin 13.", "La LED est toujours allumée : elle est reliée au 5V, pas à la broche 13.", "LED inawaka kila wakati: imeunganishwa na 5V, si pini 13."));
          return fail(t("The LED does not blink. Is the wire on pin 13 (not 12), and in the same column as the LED's long leg?", "La LED ne clignote pas. Le fil est-il sur la broche 13 (pas 12), et dans la même colonne que la longue patte ?", "LED haiwaki na kuzima. Je, waya uko kwenye pini 13 (si 12), na kwenye safu moja na mguu mrefu wa LED?"));
        },
      },
    },
    {
      id: "write",
      title: t("digitalWrite: on and off", "digitalWrite : allumer et éteindre", "digitalWrite: kuwasha na kuzima"),
      learn: [
        { p: t(
          "digitalWrite switches a pin. digitalWrite(13, HIGH) puts 5V on pin 13: the LED lights. digitalWrite(13, LOW) puts 0V on it: the LED goes off.",
          "digitalWrite change une broche. digitalWrite(13, HIGH) met 5V sur la broche 13 : la LED s'allume. digitalWrite(13, LOW) y met 0V : la LED s'éteint.",
          "digitalWrite inabadilisha pini. digitalWrite(13, HIGH) inaweka 5V kwenye pini 13: LED inawaka. digitalWrite(13, LOW) inaweka 0V: LED inazima.",
        ) },
        { p: t(
          "Before that, the pin must be ready to give power: pinMode(13, OUTPUT) in setup(). OUTPUT means \"this pin sends\". (INPUT means \"this pin listens\" — for buttons and sensors, later.)",
          "Avant ça, la broche doit être prête à donner du courant : pinMode(13, OUTPUT) dans setup(). OUTPUT veut dire « cette broche envoie ». (INPUT veut dire « cette broche écoute » — pour les boutons et capteurs, plus tard.)",
          "Kabla ya hapo, pini lazima iwe tayari kutoa umeme: pinMode(13, OUTPUT) ndani ya setup(). OUTPUT inamaanisha \"pini hii inatuma\". (INPUT inamaanisha \"pini hii inasikiliza\" — kwa vitufe na vihisi, baadaye.)",
        ) },
        { code: "void setup() {\n  pinMode(13, OUTPUT);     // pin 13 sends\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);  // 5V: LED on\n}" },
        { p: t(
          "Every order ends with a semicolon ; — like a full stop at the end of a sentence. Upper and lower case matter: digitalWrite, not digitalwrite; HIGH, not high.",
          "Chaque ordre se termine par un point-virgule ; — comme un point à la fin d'une phrase. Majuscules et minuscules comptent : digitalWrite, pas digitalwrite ; HIGH, pas high.",
          "Kila amri inaishia na nukta-mkato ; — kama kituo mwishoni mwa sentensi. Herufi kubwa na ndogo ni muhimu: digitalWrite, si digitalwrite; HIGH, si high.",
        ) },
      ],
      quiz: [
        { q: t("What does digitalWrite(13, HIGH) do?", "Que fait digitalWrite(13, HIGH) ?", "digitalWrite(13, HIGH) inafanya nini?"),
          a: [t("Puts 5V on pin 13", "Met 5V sur la broche 13", "Inaweka 5V kwenye pini 13"), t("Puts 0V on pin 13", "Met 0V sur la broche 13", "Inaweka 0V kwenye pini 13"), t("Reads pin 13", "Lit la broche 13", "Inasoma pini 13")], right: 0,
          why: t("HIGH is on, 5V.", "HIGH, c'est allumé, 5V.", "HIGH ni kuwashwa, 5V.") },
        { q: t("Which line makes pin 13 ready to send power?", "Quelle ligne prépare la broche 13 à envoyer du courant ?", "Mstari upi unaandaa pini 13 kutuma umeme?"),
          a: [t("digitalWrite(13, LOW);", "digitalWrite(13, LOW);", "digitalWrite(13, LOW);"), t("pinMode(13, OUTPUT);", "pinMode(13, OUTPUT);", "pinMode(13, OUTPUT);"), t("pinMode(13, INPUT);", "pinMode(13, INPUT);", "pinMode(13, INPUT);")], right: 1,
          why: t("OUTPUT means the pin sends.", "OUTPUT veut dire que la broche envoie.", "OUTPUT inamaanisha pini inatuma.") },
        { q: t("What ends every order in Arduino code?", "Qu'est-ce qui termine chaque ordre dans le code Arduino ?", "Nini kinamalizia kila amri kwenye msimbo wa Arduino?"),
          a: [t("A full stop .", "Un point .", "Kituo ."), t("Nothing", "Rien", "Hakuna kitu"), t("A semicolon ;", "Un point-virgule ;", "Nukta-mkato ;")], right: 2,
          why: t("Forgetting the ; is the most common mistake — the code will not build.", "Oublier le ; est l'erreur la plus courante — le code ne se compile pas.", "Kusahau ; ni kosa la kawaida zaidi — msimbo hautajengwa.") },
        { q: t("Which is written right?", "Laquelle est bien écrite ?", "Upi umeandikwa sawa?"),
          a: [t("digitalWrite(13, HIGH);", "digitalWrite(13, HIGH);", "digitalWrite(13, HIGH);"), t("digitalwrite(13, high);", "digitalwrite(13, high);", "digitalwrite(13, high);"), t("DigitalWrite 13 High", "DigitalWrite 13 High", "DigitalWrite 13 High")], right: 0,
          why: t("Capital letters matter, and the ; ends the order.", "Les majuscules comptent, et le ; termine l'ordre.", "Herufi kubwa ni muhimu, na ; inamaliza amri.") },
        { q: t("What does LOW mean?", "Que veut dire LOW ?", "LOW inamaanisha nini?"),
          a: [t("5V, on", "5V, allumé", "5V, kuwashwa"), t("0V, off", "0V, éteint", "0V, kuzimwa"), t("Half on", "À moitié allumé", "Nusu kuwashwa")], right: 1,
          why: t("LOW is 0V: the LED goes off.", "LOW c'est 0V : la LED s'éteint.", "LOW ni 0V: LED inazima.") },
      ],
      test: {
        task: t("Pick the missing line so the LED on pin 13 stays on. Then press Check.", "Choisis la ligne qui manque pour que la LED de la broche 13 reste allumée. Puis appuie sur Vérifier.", "Chagua mstari unaokosekana ili LED ya pini 13 ibaki inawaka. Kisha bofya Kagua."),
        tips: [t("HIGH is on, LOW is off.", "HIGH c'est allumé, LOW c'est éteint.", "HIGH ni kuwashwa, LOW ni kuzimwa.")],
        start: () => blinkBench(),
        code: "c_write",
        answer: 0,
        check: (api) => {
          const s = sample(api, 1.5);
          return s.share("led1") > 0.95 ? OK : fail(t("The LED is not on all the time. Which line puts 5V on pin 13?", "La LED n'est pas allumée tout le temps. Quelle ligne met 5V sur la broche 13 ?", "LED haiwaki muda wote. Mstari upi unaweka 5V kwenye pini 13?"));
        },
      },
    },
    {
      id: "delay",
      title: t("delay: waiting", "delay : attendre", "delay: kusubiri"),
      learn: [
        { p: t(
          "The Arduino is very fast: millions of orders a second. To see a blink, it must wait. delay(1000) waits 1000 milliseconds — that is 1 second. delay(500) waits half a second.",
          "L'Arduino est très rapide : des millions d'ordres par seconde. Pour voir un clignotement, il doit attendre. delay(1000) attend 1000 millisecondes — c'est 1 seconde. delay(500) attend une demi-seconde.",
          "Arduino ni ya haraka sana: mamilioni ya amri kwa sekunde. Ili kuona kuwaka na kuzima, lazima isubiri. delay(1000) inasubiri milisekunde 1000 — hiyo ni sekunde 1. delay(500) inasubiri nusu sekunde.",
        ) },
        { code: "void loop() {\n  digitalWrite(13, HIGH);\n  delay(500);    // on for half a second\n  digitalWrite(13, LOW);\n  delay(500);    // off for half a second\n}" },
        { p: t(
          "One trip through this loop() is 500 + 500 = 1000 ms: the LED blinks once every second. Smaller numbers blink faster; very small ones (like 10) blink so fast your eyes see the LED as always on.",
          "Un passage dans cette loop() dure 500 + 500 = 1000 ms : la LED clignote une fois par seconde. De plus petits nombres clignotent plus vite ; de très petits (comme 10) clignotent si vite que tes yeux voient la LED toujours allumée.",
          "Mzunguko mmoja wa loop() hii ni 500 + 500 = 1000 ms: LED inawaka na kuzima mara moja kila sekunde. Namba ndogo zaidi zinawaka haraka zaidi; ndogo sana (kama 10) ni haraka mno kiasi kwamba macho yako yanaona LED ikiwaka kila wakati.",
        ) },
      ],
      quiz: [
        { q: t("How long does delay(1000) wait?", "Combien de temps attend delay(1000) ?", "delay(1000) inasubiri muda gani?"),
          a: [t("1 second", "1 seconde", "Sekunde 1"), t("1000 seconds", "1000 secondes", "Sekunde 1000"), t("1 minute", "1 minute", "Dakika 1")], right: 0,
          why: t("1000 milliseconds = 1 second.", "1000 millisecondes = 1 seconde.", "Milisekunde 1000 = sekunde 1.") },
        { q: t("How long is delay(500)?", "Combien dure delay(500) ?", "delay(500) ni muda gani?"),
          a: [t("5 seconds", "5 secondes", "Sekunde 5"), t("Half a second", "Une demi-seconde", "Nusu sekunde"), t("500 minutes", "500 minutes", "Dakika 500")], right: 1,
          why: t("500 ms is half of 1000 ms.", "500 ms, c'est la moitié de 1000 ms.", "500 ms ni nusu ya 1000 ms.") },
        { q: t("Why do we need delay in Blink?", "Pourquoi faut-il delay dans Blink ?", "Kwa nini tunahitaji delay kwenye Blink?"),
          a: [t("To save power", "Pour économiser le courant", "Kuokoa umeme"), t("To make the LED red", "Pour rendre la LED rouge", "Kufanya LED iwe nyekundu"), t("Without it, the blink is too fast to see", "Sans lui, le clignotement est trop rapide pour être vu", "Bila hiyo, kuwaka ni haraka mno kuonekana")], right: 2,
          why: t("The Arduino runs millions of orders a second.", "L'Arduino exécute des millions d'ordres par seconde.", "Arduino inaendesha mamilioni ya amri kwa sekunde.") },
        { q: t("On 500 ms, off 500 ms. How many blinks per second?", "Allumé 500 ms, éteint 500 ms. Combien de clignotements par seconde ?", "Inawaka ms 500, inazima ms 500. Mara ngapi kwa sekunde?"),
          a: [t("1", "1", "1"), t("2", "2", "2"), t("500", "500", "500")], right: 0,
          why: t("One on-and-off trip takes 1000 ms.", "Un aller-retour allumé-éteint dure 1000 ms.", "Mzunguko mmoja wa kuwaka na kuzima unachukua ms 1000.") },
        { q: t("You change both delays to 100. The LED…", "Tu changes les deux delay en 100. La LED…", "Unabadilisha delay zote kuwa 100. LED…"),
          a: [t("stops", "s'arrête", "inasimama"), t("blinks faster", "clignote plus vite", "inawaka na kuzima haraka zaidi"), t("burns", "brûle", "inaungua")], right: 1,
          why: t("Shorter waits, faster blinks: 5 per second.", "Attentes plus courtes, clignotements plus rapides : 5 par seconde.", "Kusubiri kufupi, kuwaka haraka zaidi: mara 5 kwa sekunde.") },
      ],
      test: {
        task: t("Pick the number so the LED blinks once every second (on half a second, off half a second).", "Choisis le nombre pour que la LED clignote une fois par seconde (allumée une demi-seconde, éteinte une demi-seconde).", "Chagua namba ili LED iwake na kuzima mara moja kila sekunde (inawaka nusu sekunde, inazima nusu sekunde)."),
        tips: [t("The same number is used in both delays. Half a second is how many milliseconds?", "Le même nombre sert aux deux delay. Une demi-seconde, c'est combien de millisecondes ?", "Namba ileile inatumika kwenye delay zote mbili. Nusu sekunde ni milisekunde ngapi?")],
        start: () => blinkBench(),
        code: "c_delay",
        answer: 1,
        check: (api) => {
          const s = sample(api, 4);
          const n = s.blinks("led1");
          if (n >= 3 && n <= 5) return OK;
          if (n > 5) return fail(t("Too fast! Wait longer each time.", "Trop vite ! Attends plus longtemps à chaque fois.", "Haraka mno! Subiri muda mrefu zaidi kila mara."));
          return fail(t("Too slow! Wait less each time.", "Trop lent ! Attends moins longtemps à chaque fois.", "Polepole mno! Subiri muda mfupi zaidi kila mara."));
        },
      },
    },
    {
      id: "mode",
      title: t("Two LEDs, two pins", "Deux LED, deux broches", "LED mbili, pini mbili"),
      learn: [
        { p: t(
          "The Arduino has many pins, so it can control many things. Each pin used to light something needs its own pinMode(pin, OUTPUT) in setup().",
          "L'Arduino a beaucoup de broches, donc il peut commander beaucoup de choses. Chaque broche qui allume quelque chose a besoin de son propre pinMode(broche, OUTPUT) dans setup().",
          "Arduino ina pini nyingi, kwa hiyo inaweza kudhibiti vitu vingi. Kila pini inayotumika kuwasha kitu inahitaji pinMode(pini, OUTPUT) yake ndani ya setup().",
        ) },
        { p: t(
          "Forget it, and the pin stays an INPUT: it can only give a tiny current, and the LED stays dark (or glows very weakly). This is a very common mistake — when one LED works and another does not, check pinMode first.",
          "Si tu l'oublies, la broche reste une INPUT : elle ne donne qu'un tout petit courant, et la LED reste éteinte (ou brille très faiblement). C'est une erreur très courante — quand une LED marche et pas l'autre, vérifie d'abord pinMode.",
          "Ukisahau, pini inabaki INPUT: inaweza kutoa mkondo mdogo sana tu, na LED inabaki giza (au inang'aa hafifu sana). Hili ni kosa la kawaida sana — LED moja ikifanya kazi na nyingine haifanyi, kagua pinMode kwanza.",
        ) },
        { code: "void setup() {\n  pinMode(13, OUTPUT);\n  pinMode(12, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  digitalWrite(12, LOW);\n  delay(500);\n  digitalWrite(13, LOW);\n  digitalWrite(12, HIGH);\n  delay(500);\n}" },
        { p: t(
          "This loop() takes turns: 13 on while 12 is off, then the other way — like the lights at a railway crossing.",
          "Cette loop() alterne : 13 allumée pendant que 12 est éteinte, puis l'inverse — comme les feux d'un passage à niveau.",
          "loop() hii inapokezana: 13 inawaka wakati 12 imezimwa, kisha kinyume — kama taa za kivuko cha reli.",
        ) },
      ],
      quiz: [
        { q: t("You use pins 12 and 13 for LEDs. How many pinMode lines do you need?", "Tu utilises les broches 12 et 13 pour des LED. Combien de lignes pinMode faut-il ?", "Unatumia pini 12 na 13 kwa LED. Unahitaji mistari mingapi ya pinMode?"),
          a: [t("2", "2", "2"), t("1", "1", "1"), t("0", "0", "0")], right: 0,
          why: t("One pinMode for each pin you use.", "Un pinMode pour chaque broche utilisée.", "pinMode moja kwa kila pini unayotumia.") },
        { q: t("You forgot pinMode(12, OUTPUT). What does the LED on 12 do?", "Tu as oublié pinMode(12, OUTPUT). Que fait la LED sur 12 ?", "Umesahau pinMode(12, OUTPUT). LED ya 12 inafanyaje?"),
          a: [t("It burns", "Elle brûle", "Inaungua"), t("It stays dark or glows very weakly", "Elle reste éteinte ou brille très faiblement", "Inabaki giza au inang'aa hafifu sana"), t("It works normally", "Elle marche normalement", "Inafanya kazi kawaida")], right: 1,
          why: t("An INPUT pin gives only a tiny current.", "Une broche INPUT ne donne qu'un tout petit courant.", "Pini ya INPUT inatoa mkondo mdogo sana tu.") },
        { q: t("Where does pinMode go?", "Où se met pinMode ?", "pinMode inakaa wapi?"),
          a: [t("At the end of loop()", "À la fin de loop()", "Mwishoni mwa loop()"), t("Outside both", "En dehors des deux", "Nje ya zote mbili"), t("In setup()", "Dans setup()", "Ndani ya setup()")], right: 2,
          why: t("Getting a pin ready is done once, at the start.", "Préparer une broche se fait une fois, au début.", "Kuandaa pini kunafanywa mara moja, mwanzoni.") },
        { q: t("One LED works, the other does not. What do you check first?", "Une LED marche, l'autre non. Que vérifies-tu d'abord ?", "LED moja inafanya kazi, nyingine haifanyi. Unakagua nini kwanza?"),
          a: [t("Its pinMode line", "Sa ligne pinMode", "Mstari wake wa pinMode"), t("The colour of the bench", "La couleur de l'établi", "Rangi ya benchi"), t("The language of the lab", "La langue du labo", "Lugha ya maabara")], right: 0,
          why: t("A missing pinMode is the most common reason.", "Un pinMode oublié est la raison la plus courante.", "pinMode iliyosahaulika ndiyo sababu ya kawaida zaidi.") },
        { q: t("What does OUTPUT mean?", "Que veut dire OUTPUT ?", "OUTPUT inamaanisha nini?"),
          a: [t("The pin listens", "La broche écoute", "Pini inasikiliza"), t("The pin sends", "La broche envoie", "Pini inatuma"), t("The pin is broken", "La broche est cassée", "Pini imeharibika")], right: 1,
          why: t("OUTPUT sends; INPUT listens.", "OUTPUT envoie ; INPUT écoute.", "OUTPUT inatuma; INPUT inasikiliza.") },
      ],
      test: {
        task: t("Two LEDs, on pins 13 and 12, should take turns. The one on pin 12 stays dark. Pick the missing line.", "Deux LED, sur les broches 13 et 12, doivent alterner. Celle de la broche 12 reste éteinte. Choisis la ligne qui manque.", "LED mbili, kwenye pini 13 na 12, zinapaswa kupokezana. Ya pini 12 inabaki giza. Chagua mstari unaokosekana."),
        tips: [t("Which line gets pin 12 ready to send power?", "Quelle ligne prépare la broche 12 à envoyer du courant ?", "Mstari upi unaandaa pini 12 kutuma umeme?")],
        start: () => bench(
          [kit.led("led1", "e10", "#FF3B4E"), kit.led("led2", "e16", "#FFD23B")],
          [kit.wire("w13", ["uno", "D13"], ["bb", "c10"], RED), kit.res("r1", "a11", "tn11"), kit.wire("w12", ["uno", "D12"], ["bb", "c16"], "#F2C230"), kit.res("r2", "a17", "tn17"), kit.wire("gnd", ["uno", "GND"], ["bb", "tn2"], BLACK)],
        ),
        code: "c_mode",
        answer: 1,
        check: (api) => {
          const s = sample(api, 3);
          if (s.blinks("led1") < 2) return fail(t("The LED on pin 13 should blink too. Do not change its wires.", "La LED de la broche 13 doit aussi clignoter. Ne change pas ses fils.", "LED ya pini 13 nayo inapaswa kuwaka na kuzima. Usibadilishe waya zake."));
          return s.blinks("led2") >= 2 ? OK : fail(t("The LED on pin 12 still does not blink brightly. Is pin 12 ready to send?", "La LED de la broche 12 ne clignote toujours pas fort. La broche 12 est-elle prête à envoyer ?", "LED ya pini 12 bado haiwaki vizuri. Je, pini 12 iko tayari kutuma?"));
        },
      },
    },
    {
      id: "serial",
      title: t("The serial monitor", "Le moniteur série", "Kifuatiliaji cha serial"),
      learn: [
        { p: t(
          "The Arduino can send messages to the screen through its USB cable. You read them in the serial monitor (under the code). It is the best way to see what your code is doing.",
          "L'Arduino peut envoyer des messages à l'écran par son câble USB. Tu les lis dans le moniteur série (sous le code). C'est le meilleur moyen de voir ce que fait ton code.",
          "Arduino inaweza kutuma ujumbe kwenye skrini kupitia kebo yake ya USB. Unausoma kwenye kifuatiliaji cha serial (chini ya msimbo). Ni njia bora ya kuona msimbo wako unafanya nini.",
        ) },
        { p: t(
          "First open the line, in setup(): Serial.begin(9600). 9600 is the speed. Then Serial.println(\"Hello\") prints Hello and starts a new line. Text goes between double quotes \" \"; numbers do not need them.",
          "D'abord ouvre la ligne, dans setup() : Serial.begin(9600). 9600 est la vitesse. Ensuite Serial.println(\"Bonjour\") affiche Bonjour et passe à la ligne. Le texte va entre guillemets \" \" ; les nombres n'en ont pas besoin.",
          "Kwanza fungua njia, ndani ya setup(): Serial.begin(9600). 9600 ni kasi. Kisha Serial.println(\"Habari\") inachapisha Habari na kuanza mstari mpya. Maandishi yanakaa kati ya alama za nukuu \" \"; namba hazihitaji.",
        ) },
        { code: "void setup() {\n  Serial.begin(9600);\n  Serial.println(\"Hello\");  // text: in quotes\n  Serial.println(42);       // a number\n}\n\nvoid loop() {\n}" },
        { p: t(
          "Here everything is in setup(), so the messages are printed once. Put them in loop() and they print again and again.",
          "Ici tout est dans setup(), donc les messages sont affichés une fois. Mets-les dans loop() et ils s'affichent encore et encore.",
          "Hapa kila kitu kiko ndani ya setup(), kwa hiyo ujumbe unachapishwa mara moja. Uweke ndani ya loop() na utachapishwa tena na tena.",
        ) },
      ],
      quiz: [
        { q: t("Where do you read the Arduino's messages?", "Où lis-tu les messages de l'Arduino ?", "Unasoma ujumbe wa Arduino wapi?"),
          a: [t("In the serial monitor", "Dans le moniteur série", "Kwenye kifuatiliaji cha serial"), t("On the LED", "Sur la LED", "Kwenye LED"), t("On the breadboard", "Sur la platine", "Kwenye breadboard")], right: 0,
          why: t("Messages come through the USB cable to the serial monitor.", "Les messages passent par le câble USB jusqu'au moniteur série.", "Ujumbe unapita kwenye kebo ya USB hadi kifuatiliaji cha serial.") },
        { q: t("Which line opens the serial line?", "Quelle ligne ouvre la ligne série ?", "Mstari upi unafungua njia ya serial?"),
          a: [t("Serial.println(9600);", "Serial.println(9600);", "Serial.println(9600);"), t("Serial.begin(9600);", "Serial.begin(9600);", "Serial.begin(9600);"), t("pinMode(9600, OUTPUT);", "pinMode(9600, OUTPUT);", "pinMode(9600, OUTPUT);")], right: 1,
          why: t("begin opens it, at a speed of 9600.", "begin l'ouvre, à la vitesse 9600.", "begin inaifungua, kwa kasi ya 9600.") },
        { q: t("How do you write text in Serial.println?", "Comment écrire du texte dans Serial.println ?", "Unaandikaje maandishi ndani ya Serial.println?"),
          a: [t("Without anything: Hello", "Sans rien : Bonjour", "Bila kitu: Habari"), t("Between brackets [Hello]", "Entre crochets [Bonjour]", "Kati ya mabano [Habari]"), t("Between double quotes \"Hello\"", "Entre guillemets \"Bonjour\"", "Kati ya alama za nukuu \"Habari\"")], right: 2,
          why: t("Quotes tell the Arduino it is text, not a name.", "Les guillemets disent à l'Arduino que c'est du texte, pas un nom.", "Alama za nukuu zinaiambia Arduino ni maandishi, si jina.") },
        { q: t("Serial.println(\"Hi\") is in setup(). How many times is Hi printed?", "Serial.println(\"Salut\") est dans setup(). Combien de fois Salut est-il affiché ?", "Serial.println(\"Hi\") iko ndani ya setup(). Hi inachapishwa mara ngapi?"),
          a: [t("Once", "Une fois", "Mara moja"), t("Forever", "Sans fin", "Milele"), t("Never", "Jamais", "Kamwe")], right: 0,
          why: t("setup() runs once.", "setup() s'exécute une fois.", "setup() inaendeshwa mara moja.") },
        { q: t("Why is the serial monitor useful?", "Pourquoi le moniteur série est-il utile ?", "Kwa nini kifuatiliaji cha serial kina manufaa?"),
          a: [t("It makes the code faster", "Il rend le code plus rapide", "Kinafanya msimbo uwe wa haraka"), t("It shows what your code is doing", "Il montre ce que fait ton code", "Kinaonyesha msimbo wako unafanya nini"), t("It gives power to the LED", "Il donne le courant à la LED", "Kinatoa umeme kwa LED")], right: 1,
          why: t("Printing values is how programmers find their mistakes.", "Afficher des valeurs, c'est comme ça que les programmeurs trouvent leurs erreurs.", "Kuchapisha thamani ndiyo njia wanaprogramu wanavyopata makosa yao.") },
      ],
      test: {
        task: t("Pick the missing line so the Arduino prints Hello Emery in the serial monitor.", "Choisis la ligne qui manque pour que l'Arduino affiche Hello Emery dans le moniteur série.", "Chagua mstari unaokosekana ili Arduino ichapishe Hello Emery kwenye kifuatiliaji cha serial."),
        tips: [t("Text goes between double quotes.", "Le texte va entre guillemets.", "Maandishi yanakaa kati ya alama za nukuu.")],
        start: () => ({ parts: [UNO], links: [], program: "blink" }),
        code: "c_serial",
        answer: 2,
        check: (api) => {
          api.run(0.5, 0.1, () => undefined);
          return api.serial().includes("Hello Emery") ? OK : fail(t("Hello Emery was not printed. Which line prints text?", "Hello Emery n'a pas été affiché. Quelle ligne affiche du texte ?", "Hello Emery haikuchapishwa. Mstari upi unachapisha maandishi?"));
        },
      },
    },
  ],
};

// ─── Units 4 and 5 ──────────────────────────────────────────────────────────

/** LED on 13, and a button in column 20 whose other side goes to GND (like the Button LED project). */
const buttonBench = (wired: boolean, code?: keyof typeof CODE): Circuit => {
  const c = bench(
    [kit.led("led1", "e10", "#FF3B4E"), kit.button("btn", 20)],
    [kit.wire("w13", ["uno", "D13"], ["bb", "c10"], RED), kit.res("r1", "a11", "tn11"), kit.wire("gnd", ["uno", "GND"], ["bb", "tn2"], BLACK), kit.wire("gnd2", ["uno", "GND2"], ["bb", "bn2"], BLACK),
      ...(wired ? [kit.wire("w2", ["uno", "D2"], ["bb", "c20"], "#3A8DDE"), kit.wire("wb", ["bb", "h23"], ["bb", "bn23"], BLACK)] : [])],
  );
  if (code) {
    c.program = "custom";
    c.code = codeExercise(code).pick(0);
  }
  return c;
};

const level = (api: LabTestApi, id: string) => api.leds().find((l) => l.id === id)?.level ?? 0;

/** The LED with the button released, pressed, then released again (the code runs). */
function pressTest(api: LabTestApi): { off: boolean; on: boolean; off2: boolean } | null {
  const btn = api.circuit.parts.find((p) => p.type === "button");
  if (!btn) return null;
  api.press(btn.id, false);
  api.run(0.3, 0.02, () => undefined);
  const off = level(api, "led1") < LIT;
  api.press(btn.id, true);
  api.wait(0.3);
  const on = level(api, "led1") >= LIT;
  api.press(btn.id, false);
  api.wait(0.3);
  return { off, on, off2: level(api, "led1") < LIT };
}

const lastLine = (api: LabTestApi) => api.serial().trim().split("\n").pop()?.trim() ?? "";

const UNIT4: Unit = {
  title: t("Variables and decisions", "Variables et décisions", "Vigeu na maamuzi"),
  lessons: [
    {
      id: "var",
      title: t("Variables: boxes for numbers", "Les variables : des boîtes pour les nombres", "Vigeu: masanduku ya namba"),
      learn: [
        { p: t(
          "A variable is a box with a name, that holds a value. int wait = 500; makes a box called wait, for a whole number (int), and puts 500 in it. After that, writing wait is the same as writing 500.",
          "Une variable est une boîte avec un nom, qui garde une valeur. int wait = 500; crée une boîte appelée wait, pour un nombre entier (int), et y met 500. Ensuite, écrire wait revient à écrire 500.",
          "Kigeu ni sanduku lenye jina, linalobeba thamani. int wait = 500; inatengeneza sanduku linaloitwa wait, kwa namba kamili (int), na kuweka 500 ndani. Baada ya hapo, kuandika wait ni sawa na kuandika 500.",
        ) },
        { code: "int wait = 500;      // a box called wait, holding 500\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(wait);       // the same as delay(500)\n  digitalWrite(13, LOW);\n  delay(wait);\n}" },
        { p: t(
          "Why bother? Change the number in one place and every delay(wait) changes with it. And a name like wait says what the number is for — code you can read is code you can fix.",
          "Pourquoi ? Change le nombre à un seul endroit et chaque delay(wait) change avec lui. Et un nom comme wait dit à quoi sert le nombre — un code qu'on peut lire est un code qu'on peut réparer.",
          "Kwa nini? Badilisha namba mahali pamoja na kila delay(wait) inabadilika pamoja nayo. Na jina kama wait linaeleza namba ni ya nini — msimbo unaosomeka ni msimbo unaoweza kurekebishwa.",
        ) },
        { p: t(
          "A variable can also change while the code runs: wait = wait + 100; makes the box 100 bigger. You will use that to count things soon.",
          "Une variable peut aussi changer pendant que le code tourne : wait = wait + 100; agrandit la boîte de 100. Tu t'en serviras bientôt pour compter.",
          "Kigeu kinaweza pia kubadilika msimbo ukiendelea: wait = wait + 100; inaongeza sanduku kwa 100. Utatumia hiyo kuhesabu vitu hivi karibuni.",
        ) },
      ],
      quiz: [
        { q: t("What is a variable?", "Qu'est-ce qu'une variable ?", "Kigeu ni nini?"),
          a: [t("A box with a name that holds a value", "Une boîte avec un nom qui garde une valeur", "Sanduku lenye jina linalobeba thamani"), t("A kind of wire", "Une sorte de fil", "Aina ya waya"), t("An Arduino pin", "Une broche de l'Arduino", "Pini ya Arduino")], right: 0,
          why: t("You give it a name and put a value in it.", "Tu lui donnes un nom et tu y mets une valeur.", "Unalipa jina na kuweka thamani ndani.") },
        { q: t("What does int mean in int wait = 500; ?", "Que veut dire int dans int wait = 500; ?", "int inamaanisha nini kwenye int wait = 500; ?"),
          a: [t("Internet", "Internet", "Intaneti"), t("A whole number", "Un nombre entier", "Namba kamili"), t("Into", "Dans", "Ndani")], right: 1,
          why: t("int boxes hold whole numbers like 3, 500 or -20.", "Les boîtes int gardent des nombres entiers comme 3, 500 ou -20.", "Masanduku ya int yanabeba namba kamili kama 3, 500 au -20.") },
        { q: t("After int wait = 500; what does delay(wait) do?", "Après int wait = 500; que fait delay(wait) ?", "Baada ya int wait = 500; delay(wait) inafanya nini?"),
          a: [t("Waits 1 second", "Attend 1 seconde", "Inasubiri sekunde 1"), t("Nothing", "Rien", "Hakuna kitu"), t("Waits 500 ms", "Attend 500 ms", "Inasubiri ms 500")], right: 2,
          why: t("wait holds 500, so it is delay(500).", "wait contient 500, donc c'est delay(500).", "wait ina 500, kwa hiyo ni delay(500).") },
        { q: t("Why use a variable instead of writing 500 everywhere?", "Pourquoi une variable plutôt que d'écrire 500 partout ?", "Kwa nini kutumia kigeu badala ya kuandika 500 kila mahali?"),
          a: [t("You change it in one place, and the name explains it", "On le change à un seul endroit, et le nom l'explique", "Unaibadilisha mahali pamoja, na jina linaieleza"), t("It makes the LED brighter", "Ça rend la LED plus forte", "Inafanya LED ing'ae zaidi"), t("It is required", "C'est obligatoire", "Ni lazima")], right: 0,
          why: t("One change updates every place that uses it.", "Un seul changement met à jour chaque endroit qui l'utilise.", "Badiliko moja linasasisha kila mahali inapotumika.") },
        { q: t("wait is 500. After wait = wait + 100; what is wait?", "wait vaut 500. Après wait = wait + 100; combien vaut wait ?", "wait ni 500. Baada ya wait = wait + 100; wait ni ngapi?"),
          a: [t("100", "100", "100"), t("600", "600", "600"), t("500", "500", "500")], right: 1,
          why: t("Take the old value (500), add 100, put it back in the box.", "On prend l'ancienne valeur (500), on ajoute 100, on la remet dans la boîte.", "Chukua thamani ya zamani (500), ongeza 100, irudishe kwenye sanduku.") },
      ],
      test: {
        task: t("Pick the value of wait so the LED blinks twice every second (a quarter second on, a quarter second off).", "Choisis la valeur de wait pour que la LED clignote deux fois par seconde (un quart de seconde allumée, un quart éteinte).", "Chagua thamani ya wait ili LED iwake na kuzima mara mbili kila sekunde (robo sekunde inawaka, robo sekunde inazima)."),
        tips: [t("A quarter of 1000 ms is…", "Un quart de 1000 ms, c'est…", "Robo ya ms 1000 ni…")],
        start: () => blinkBench(),
        code: "c_var",
        answer: 2,
        check: (api) => {
          const n = sample(api, 4).blinks("led1");
          if (n >= 7 && n <= 9) return OK;
          return n > 9 ? fail(t("Too fast! Your wait is too small.", "Trop vite ! Ton wait est trop petit.", "Haraka mno! wait yako ni ndogo mno."))
            : fail(t("Too slow! Your wait is too big.", "Trop lent ! Ton wait est trop grand.", "Polepole mno! wait yako ni kubwa mno."));
        },
      },
    },
    {
      id: "read",
      title: t("Reading a button", "Lire un bouton", "Kusoma kitufe"),
      learn: [
        { p: t(
          "Pins can also listen. digitalRead(2) looks at pin 2 and answers HIGH (5V there) or LOW (0V there). That is how the Arduino knows a button is pressed.",
          "Les broches peuvent aussi écouter. digitalRead(2) regarde la broche 2 et répond HIGH (5V) ou LOW (0V). C'est comme ça que l'Arduino sait qu'un bouton est appuyé.",
          "Pini zinaweza pia kusikiliza. digitalRead(2) inaangalia pini 2 na kujibu HIGH (5V ipo) au LOW (0V ipo). Hivyo ndivyo Arduino inajua kitufe kimebonyezwa.",
        ) },
        { p: t(
          "The easiest wiring: one side of the button to pin 2, the other side to GND. In setup(), pinMode(2, INPUT_PULLUP) makes the pin HIGH by itself. Pressing joins it to GND, so it reads LOW.",
          "Le câblage le plus simple : un côté du bouton à la broche 2, l'autre côté au GND. Dans setup(), pinMode(2, INPUT_PULLUP) rend la broche HIGH toute seule. Appuyer la relie au GND, donc elle lit LOW.",
          "Muunganisho rahisi zaidi: upande mmoja wa kitufe kwa pini 2, upande mwingine kwa GND. Ndani ya setup(), pinMode(2, INPUT_PULLUP) inafanya pini kuwa HIGH yenyewe. Kubonyeza kunaiunganisha na GND, kwa hiyo inasoma LOW.",
        ) },
        { p: t(
          "Remember it this way: with INPUT_PULLUP, pressed = LOW and released = HIGH. It looks upside down, but it is what almost every Arduino project does.",
          "Retiens-le comme ça : avec INPUT_PULLUP, appuyé = LOW et relâché = HIGH. Ça semble à l'envers, mais c'est ce que font presque tous les projets Arduino.",
          "Kumbuka hivi: kwa INPUT_PULLUP, imebonyezwa = LOW na imeachiliwa = HIGH. Inaonekana kinyume, lakini ndivyo karibu kila mradi wa Arduino unavyofanya.",
        ) },
        { code: "void setup() {\n  pinMode(2, INPUT_PULLUP);  // pin 2 listens\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  if (digitalRead(2) == LOW) {   // pressed?\n    digitalWrite(13, HIGH);\n  } else {\n    digitalWrite(13, LOW);\n  }\n}" },
      ],
      quiz: [
        { q: t("What does digitalRead(2) do?", "Que fait digitalRead(2) ?", "digitalRead(2) inafanya nini?"),
          a: [t("Puts 5V on pin 2", "Met 5V sur la broche 2", "Inaweka 5V kwenye pini 2"), t("Looks at pin 2: HIGH or LOW", "Regarde la broche 2 : HIGH ou LOW", "Inaangalia pini 2: HIGH au LOW"), t("Prints the number 2", "Affiche le nombre 2", "Inachapisha namba 2")], right: 1,
          why: t("Read listens; write sends.", "Read écoute ; write envoie.", "Read inasikiliza; write inatuma.") },
        { q: t("With INPUT_PULLUP, what does a pressed button read?", "Avec INPUT_PULLUP, que lit un bouton appuyé ?", "Kwa INPUT_PULLUP, kitufe kilichobonyezwa kinasoma nini?"),
          a: [t("LOW", "LOW", "LOW"), t("HIGH", "HIGH", "HIGH"), t("13", "13", "13")], right: 0,
          why: t("Pressing joins the pin to GND: 0V, LOW.", "Appuyer relie la broche au GND : 0V, LOW.", "Kubonyeza kunaunganisha pini na GND: 0V, LOW.") },
        { q: t("How is the button wired for INPUT_PULLUP?", "Comment câbler le bouton pour INPUT_PULLUP ?", "Kitufe kinaunganishwaje kwa INPUT_PULLUP?"),
          a: [t("Both sides to 5V", "Les deux côtés au 5V", "Pande zote kwa 5V"), t("To an LED only", "Seulement à une LED", "Kwa LED tu"), t("One side to the pin, the other to GND", "Un côté à la broche, l'autre au GND", "Upande mmoja kwa pini, mwingine kwa GND")], right: 2,
          why: t("The pull-up gives HIGH; the button pulls it down to GND.", "Le pull-up donne HIGH ; le bouton la tire vers le GND.", "Pull-up inatoa HIGH; kitufe kinaivuta chini hadi GND.") },
        { q: t("With INPUT_PULLUP and nobody pressing, the pin reads…", "Avec INPUT_PULLUP et personne n'appuie, la broche lit…", "Kwa INPUT_PULLUP na hakuna anayebonyeza, pini inasoma…"),
          a: [t("HIGH", "HIGH", "HIGH"), t("LOW", "LOW", "LOW"), t("Nothing", "Rien", "Hakuna kitu")], right: 0,
          why: t("The pull-up holds it at 5V until the button pulls it down.", "Le pull-up la garde à 5V jusqu'à ce que le bouton la tire vers le bas.", "Pull-up inaishikilia kwenye 5V hadi kitufe kiivute chini.") },
        { q: t("Which line makes pin 2 listen, with the pull-up?", "Quelle ligne fait écouter la broche 2, avec le pull-up ?", "Mstari upi unafanya pini 2 isikilize, kwa pull-up?"),
          a: [t("pinMode(2, OUTPUT);", "pinMode(2, OUTPUT);", "pinMode(2, OUTPUT);"), t("pinMode(2, INPUT_PULLUP);", "pinMode(2, INPUT_PULLUP);", "pinMode(2, INPUT_PULLUP);"), t("digitalWrite(2, LOW);", "digitalWrite(2, LOW);", "digitalWrite(2, LOW);")], right: 1,
          why: t("INPUT_PULLUP: listen, with the inside pull-up switched on.", "INPUT_PULLUP : écouter, avec le pull-up intérieur allumé.", "INPUT_PULLUP: sikiliza, pull-up ya ndani ikiwa imewashwa.") },
      ],
      test: {
        task: t("The code is ready. Wire the button: one side to pin 2, the other side to GND. Then holding the button must light the LED.", "Le code est prêt. Câble le bouton : un côté à la broche 2, l'autre au GND. Ensuite, appuyer sur le bouton doit allumer la LED.", "Msimbo uko tayari. Unganisha kitufe: upande mmoja kwa pini 2, upande mwingine kwa GND. Kisha kubonyeza kitufe lazima kuwashe LED."),
        tips: [
          t("The button's left legs are in column 20; its right legs in column 23 (across the gap).", "Les pattes gauches du bouton sont dans la colonne 20 ; ses pattes droites dans la colonne 23 (de l'autre côté du creux).", "Miguu ya kushoto ya kitufe iko kwenye safu 20; ya kulia kwenye safu 23 (ng'ambo ya pengo)."),
          t("Pin 2 → a hole in column 20. A hole in column 23 → the − rail (GND).", "Broche 2 → un trou de la colonne 20. Un trou de la colonne 23 → le rail − (GND).", "Pini 2 → tundu la safu 20. Tundu la safu 23 → reli ya − (GND)."),
        ],
        start: () => buttonBench(false, "c_button"),
        solution: () => buttonBench(true, "c_button"),
        check: (api) => {
          const r = pressTest(api);
          if (!r) return fail(t("The button is gone. Press Start again.", "Le bouton a disparu. Appuie sur Recommencer.", "Kitufe kimepotea. Bofya Anza upya."));
          if (!r.off || !r.off2) return fail(t("The LED is on without pressing. Is pin 2 joined straight to GND? The button must be between them.", "La LED est allumée sans appuyer. La broche 2 est-elle reliée directement au GND ? Le bouton doit être entre les deux.", "LED inawaka bila kubonyeza. Je, pini 2 imeunganishwa moja kwa moja na GND? Kitufe lazima kiwe katikati yao."));
          if (!r.on) return fail(t("Pressing does not light the LED. Check: pin 2 to one side of the button, GND to the other side.", "Appuyer n'allume pas la LED. Vérifie : la broche 2 d'un côté du bouton, le GND de l'autre côté.", "Kubonyeza hakuwashi LED. Kagua: pini 2 upande mmoja wa kitufe, GND upande mwingine."));
          return OK;
        },
      },
    },
    {
      id: "if",
      title: t("if and else: making decisions", "if et else : prendre des décisions", "if na else: kufanya maamuzi"),
      learn: [
        { p: t(
          "if lets the code choose. if (something is true) { do this } else { do that }. The test goes between round brackets ( ), the orders between curly brackets { }.",
          "if permet au code de choisir. if (quelque chose est vrai) { fais ceci } else { fais cela }. Le test va entre parenthèses ( ), les ordres entre accolades { }.",
          "if inaruhusu msimbo kuchagua. if (kitu ni kweli) { fanya hiki } else { fanya kile }. Kipimo kinakaa kati ya mabano ( ), amri kati ya mabano ya kujipinda { }.",
        ) },
        { p: t(
          "To compare, use == (two equals signs): digitalRead(2) == LOW asks \"is pin 2 LOW?\". One = means \"put into the box\"; two == means \"is it the same?\". Mixing them up is a classic mistake.",
          "Pour comparer, utilise == (deux signes égal) : digitalRead(2) == LOW demande « la broche 2 est-elle LOW ? ». Un seul = veut dire « mets dans la boîte » ; deux == veut dire « est-ce pareil ? ». Les confondre est une erreur classique.",
          "Kulinganisha, tumia == (alama mbili za usawa): digitalRead(2) == LOW inauliza \"je, pini 2 ni LOW?\". = moja inamaanisha \"weka kwenye sanduku\"; == mbili inamaanisha \"je, ni sawa?\". Kuzichanganya ni kosa la kawaida.",
        ) },
        { p: t(
          "Other comparisons: > bigger than, < smaller than, >= bigger or equal, != not equal. For example: if (temperature > 30) { turn on the fan }.",
          "Autres comparaisons : > plus grand que, < plus petit que, >= plus grand ou égal, != différent. Par exemple : if (temperature > 30) { allume le ventilateur }.",
          "Ulinganisho mwingine: > kubwa kuliko, < ndogo kuliko, >= kubwa au sawa, != si sawa. Kwa mfano: if (temperature > 30) { washa feni }.",
        ) },
        { code: "if (digitalRead(2) == LOW) {\n  digitalWrite(13, HIGH);   // pressed: LED on\n} else {\n  digitalWrite(13, LOW);    // not pressed: LED off\n}" },
      ],
      quiz: [
        { q: t("What does if do?", "Que fait if ?", "if inafanya nini?"),
          a: [t("Repeats forever", "Répète sans fin", "Inarudia milele"), t("Lets the code choose what to do", "Permet au code de choisir quoi faire", "Inaruhusu msimbo kuchagua cha kufanya"), t("Waits a second", "Attend une seconde", "Inasubiri sekunde")], right: 1,
          why: t("The orders inside run only when the test is true.", "Les ordres à l'intérieur ne s'exécutent que si le test est vrai.", "Amri za ndani zinaendeshwa tu kipimo kikiwa kweli.") },
        { q: t("Which one compares two values?", "Lequel compare deux valeurs ?", "Kipi kinalinganisha thamani mbili?"),
          a: [t("==", "==", "=="), t("=", "=", "="), t(";", ";", ";")], right: 0,
          why: t("== asks \"the same?\"; = puts a value into a box.", "== demande « pareil ? » ; = met une valeur dans une boîte.", "== inauliza \"sawa?\"; = inaweka thamani kwenye sanduku.") },
        { q: t("When do the orders after else run?", "Quand les ordres après else s'exécutent-ils ?", "Amri baada ya else zinaendeshwa lini?"),
          a: [t("Always", "Toujours", "Kila wakati"), t("Never", "Jamais", "Kamwe"), t("When the if test is false", "Quand le test du if est faux", "Kipimo cha if kikiwa si kweli")], right: 2,
          why: t("else is \"otherwise\".", "else veut dire « sinon ».", "else ni \"vinginevyo\".") },
        { q: t("What does > mean?", "Que veut dire > ?", "> inamaanisha nini?"),
          a: [t("Bigger than", "Plus grand que", "Kubwa kuliko"), t("Smaller than", "Plus petit que", "Ndogo kuliko"), t("Equal", "Égal", "Sawa")], right: 0,
          why: t("if (t > 30) means \"if t is bigger than 30\".", "if (t > 30) veut dire « si t est plus grand que 30 ».", "if (t > 30) inamaanisha \"kama t ni kubwa kuliko 30\".") },
        { q: t("Where does the test of an if go?", "Où se met le test d'un if ?", "Kipimo cha if kinakaa wapi?"),
          a: [t("Between curly brackets { }", "Entre accolades { }", "Kati ya mabano ya kujipinda { }"), t("Between round brackets ( )", "Entre parenthèses ( )", "Kati ya mabano ( )"), t("After a semicolon", "Après un point-virgule", "Baada ya nukta-mkato")], right: 1,
          why: t("if (test) { orders }.", "if (test) { ordres }.", "if (kipimo) { amri }.") },
      ],
      test: {
        task: t("Pick the missing word so the LED is on only while the button is pressed.", "Choisis le mot qui manque pour que la LED soit allumée seulement pendant qu'on appuie.", "Chagua neno linalokosekana ili LED iwake tu kitufe kikibonyezwa."),
        tips: [t("With INPUT_PULLUP, what does a pressed button read?", "Avec INPUT_PULLUP, que lit un bouton appuyé ?", "Kwa INPUT_PULLUP, kitufe kilichobonyezwa kinasoma nini?")],
        start: () => buttonBench(true),
        code: "c_if",
        answer: 1,
        check: (api) => {
          const r = pressTest(api);
          if (!r) return fail(t("The button is gone. Press Start again.", "Le bouton a disparu. Appuie sur Recommencer.", "Kitufe kimepotea. Bofya Anza upya."));
          if (r.on && r.off && r.off2) return OK;
          if (!r.on && !r.off) return fail(t("It is upside down: the LED is on when the button is NOT pressed.", "C'est à l'envers : la LED est allumée quand on N'appuie PAS.", "Ni kinyume: LED inawaka kitufe KISIPObonyezwa."));
          return fail(t("The LED does not follow the button. Which value does a pressed button read?", "La LED ne suit pas le bouton. Quelle valeur lit un bouton appuyé ?", "LED haifuati kitufe. Kitufe kilichobonyezwa kinasoma thamani gani?"));
        },
      },
    },
    {
      id: "count",
      title: t("Counting presses", "Compter les appuis", "Kuhesabu mabonyezo"),
      learn: [
        { p: t(
          "Let's join what you know: a variable, a button and if. int count = 0; at the top makes a box that starts at 0. Each time the button is pressed, we add 1 to it and print it.",
          "Rassemblons ce que tu sais : une variable, un bouton et if. int count = 0; en haut crée une boîte qui commence à 0. Chaque fois qu'on appuie, on lui ajoute 1 et on l'affiche.",
          "Tuunganishe unachojua: kigeu, kitufe na if. int count = 0; juu inatengeneza sanduku linaloanza na 0. Kila kitufe kikibonyezwa, tunaongeza 1 na kuichapisha.",
        ) },
        { p: t(
          "count = count + 1; reads like this: take what is in count, add 1, put the answer back in count. (Programmers also write it count++.)",
          "count = count + 1; se lit comme ça : prends ce qu'il y a dans count, ajoute 1, remets la réponse dans count. (Les programmeurs l'écrivent aussi count++.)",
          "count = count + 1; inasomeka hivi: chukua kilicho ndani ya count, ongeza 1, rudisha jibu ndani ya count. (Wanaprogramu pia wanaandika count++.)",
        ) },
        { p: t(
          "Why the delay(300)? loop() runs thousands of times a second. Without a pause, one press would count hundreds of times while your finger is down.",
          "Pourquoi le delay(300) ? loop() tourne des milliers de fois par seconde. Sans pause, un seul appui compterait des centaines de fois pendant que ton doigt est posé.",
          "Kwa nini delay(300)? loop() inaendeshwa maelfu ya mara kwa sekunde. Bila kusimama, bonyezo moja lingehesabiwa mamia ya mara kidole chako kikiwa chini.",
        ) },
        { p: t(
          "The variable is declared at the top, outside loop(). That way it keeps its value from one loop to the next. Declared inside loop(), it would start again at 0 every time.",
          "La variable est déclarée en haut, en dehors de loop(). Comme ça, elle garde sa valeur d'une boucle à l'autre. Déclarée dans loop(), elle recommencerait à 0 à chaque fois.",
          "Kigeu kimetangazwa juu, nje ya loop(). Hivyo kinabaki na thamani yake kutoka mzunguko mmoja hadi mwingine. Kikitangazwa ndani ya loop(), kingeanza tena na 0 kila mara.",
        ) },
      ],
      quiz: [
        { q: t("count is 4. After count = count + 1; it is…", "count vaut 4. Après count = count + 1; il vaut…", "count ni 4. Baada ya count = count + 1; ni…"),
          a: [t("1", "1", "1"), t("4", "4", "4"), t("5", "5", "5")], right: 2,
          why: t("4 + 1 = 5, put back in the box.", "4 + 1 = 5, remis dans la boîte.", "4 + 1 = 5, inarudishwa kwenye sanduku.") },
        { q: t("Another way to write count = count + 1; is…", "Une autre façon d'écrire count = count + 1; est…", "Njia nyingine ya kuandika count = count + 1; ni…"),
          a: [t("count++;", "count++;", "count++;"), t("count == 1;", "count == 1;", "count == 1;"), t("count = 1;", "count = 1;", "count = 1;")], right: 0,
          why: t("++ adds one.", "++ ajoute un.", "++ inaongeza moja.") },
        { q: t("Why is there a delay(300) after counting?", "Pourquoi y a-t-il un delay(300) après avoir compté ?", "Kwa nini kuna delay(300) baada ya kuhesabu?"),
          a: [t("To make the LED brighter", "Pour rendre la LED plus forte", "Kufanya LED ing'ae zaidi"), t("So one press is not counted many times", "Pour qu'un appui ne compte pas plusieurs fois", "Ili bonyezo moja lisihesabiwe mara nyingi"), t("To save the count", "Pour garder le compte", "Kuhifadhi hesabu")], right: 1,
          why: t("loop() is so fast it would see the same press again and again.", "loop() est si rapide qu'elle verrait le même appui encore et encore.", "loop() ni ya haraka mno ingeona bonyezo lilelile tena na tena.") },
        { q: t("Where should int count = 0; go to keep its value?", "Où mettre int count = 0; pour qu'il garde sa valeur ?", "int count = 0; iwekwe wapi ili ibaki na thamani yake?"),
          a: [t("At the top, outside loop()", "En haut, en dehors de loop()", "Juu, nje ya loop()"), t("Inside loop()", "Dans loop()", "Ndani ya loop()"), t("After the last }", "Après la dernière }", "Baada ya } ya mwisho")], right: 0,
          why: t("Inside loop() it would go back to 0 every time.", "Dans loop(), elle reviendrait à 0 à chaque fois.", "Ndani ya loop() ingerudi 0 kila mara.") },
        { q: t("You press 3 times and count = count - 1; is used. What is printed last?", "Tu appuies 3 fois avec count = count - 1;. Qu'est-ce qui s'affiche en dernier ?", "Unabonyeza mara 3 na count = count - 1; inatumika. Nini kinachapishwa mwisho?"),
          a: [t("3", "3", "3"), t("-3", "-3", "-3"), t("0", "0", "0")], right: 1,
          why: t("0 − 1 − 1 − 1 = −3: it counts down.", "0 − 1 − 1 − 1 = −3 : ça compte à l'envers.", "0 − 1 − 1 − 1 = −3: inahesabu kushuka.") },
      ],
      test: {
        task: t("Pick the missing line so each press adds 1. Then press the button 3 times: the serial monitor must show 1, 2, 3.", "Choisis la ligne qui manque pour que chaque appui ajoute 1. Appuie 3 fois : le moniteur série doit montrer 1, 2, 3.", "Chagua mstari unaokosekana ili kila bonyezo liongeze 1. Bonyeza mara 3: kifuatiliaji cha serial lazima kionyeshe 1, 2, 3."),
        tips: [t("Take what is in count, add 1, put it back.", "Prends ce qu'il y a dans count, ajoute 1, remets-le.", "Chukua kilicho ndani ya count, ongeza 1, rudisha.")],
        start: () => buttonBench(true),
        code: "c_count",
        answer: 1,
        check: (api) => {
          const btn = api.circuit.parts.find((p) => p.type === "button");
          if (!btn) return fail(t("The button is gone. Press Start again.", "Le bouton a disparu. Appuie sur Recommencer.", "Kitufe kimepotea. Bofya Anza upya."));
          api.press(btn.id, false);
          api.run(0.2, 0.02, () => undefined);
          for (let i = 0; i < 3; i++) {
            api.press(btn.id, true);
            api.wait(0.1);
            api.press(btn.id, false);
            api.wait(0.5);
          }
          const last = lastLine(api);
          if (last === "3") return OK;
          if (last === "1") return fail(t("It always says 1: that line puts 1 in the box instead of adding 1.", "Ça dit toujours 1 : cette ligne met 1 dans la boîte au lieu d'ajouter 1.", "Inasema 1 kila mara: mstari huo unaweka 1 kwenye sanduku badala ya kuongeza 1."));
          if (last.startsWith("-")) return fail(t("It counts down! Add 1, do not take 1 away.", "Ça compte à l'envers ! Ajoute 1, n'enlève pas 1.", "Inahesabu kushuka! Ongeza 1, usipunguze 1."));
          return fail(t("After 3 presses the last number should be 3.", "Après 3 appuis, le dernier nombre doit être 3.", "Baada ya mabonyezo 3 namba ya mwisho inapaswa kuwa 3."));
        },
      },
    },
  ],
};

const traffic = (): Circuit => bench(
  [kit.led("red", "e10", "#FF3B4E"), kit.led("yellow", "e16", "#FFD23B"), kit.led("green", "e22", "#37D67A")],
  [kit.wire("w13", ["uno", "D13"], ["bb", "c10"], RED), kit.res("r1", "a11", "tn11"),
    kit.wire("w12", ["uno", "D12"], ["bb", "c16"], "#F2C230"), kit.res("r2", "a17", "tn17"),
    kit.wire("w11", ["uno", "D11"], ["bb", "c22"], "#3BB273"), kit.res("r3", "a23", "tn23"),
    kit.wire("gnd", ["uno", "GND"], ["bb", "tn2"], BLACK)],
);

const UNIT5: Unit = {
  title: t("Loops and functions", "Boucles et fonctions", "Mizunguko na fanksheni"),
  lessons: [
    {
      id: "for",
      title: t("for: do it N times", "for : le faire N fois", "for: fanya mara N"),
      learn: [
        { p: t(
          "loop() repeats forever. But sometimes you want something exactly 3 times. That is what for is for.",
          "loop() répète sans fin. Mais parfois tu veux faire quelque chose exactement 3 fois. C'est à ça que sert for.",
          "loop() inarudia milele. Lakini wakati mwingine unataka kitu mara 3 hasa. Hiyo ndiyo kazi ya for.",
        ) },
        { code: "for (int i = 0; i < 3; i++) {\n  // this runs 3 times: i is 0, then 1, then 2\n}" },
        { p: t(
          "Read it in three parts: start with i = 0; keep going while i < 3; after each round, i++ adds 1. So i is 0, 1, 2 — three rounds — and at 3 it stops.",
          "Lis-le en trois parties : commencer avec i = 0 ; continuer tant que i < 3 ; après chaque tour, i++ ajoute 1. Donc i vaut 0, 1, 2 — trois tours — et à 3 ça s'arrête.",
          "Isome kwa sehemu tatu: anza na i = 0; endelea maadamu i < 3; baada ya kila mzunguko, i++ inaongeza 1. Kwa hiyo i ni 0, 1, 2 — mizunguko mitatu — na ikifika 3 inasimama.",
        ) },
        { p: t(
          "The number after < is how many times. Change 3 to 10 and it runs 10 times. The orders between { } are what gets repeated.",
          "Le nombre après < dit combien de fois. Change 3 en 10 et ça tourne 10 fois. Les ordres entre { } sont ce qui se répète.",
          "Namba baada ya < ni mara ngapi. Badilisha 3 kuwa 10 na inaendeshwa mara 10. Amri kati ya { } ndizo zinazorudiwa.",
        ) },
      ],
      quiz: [
        { q: t("for (int i = 0; i < 5; i++) runs how many times?", "for (int i = 0; i < 5; i++) tourne combien de fois ?", "for (int i = 0; i < 5; i++) inaendeshwa mara ngapi?"),
          a: [t("4", "4", "4"), t("5", "5", "5"), t("6", "6", "6")], right: 1,
          why: t("i is 0, 1, 2, 3, 4: five rounds.", "i vaut 0, 1, 2, 3, 4 : cinq tours.", "i ni 0, 1, 2, 3, 4: mizunguko mitano.") },
        { q: t("What does i++ do?", "Que fait i++ ?", "i++ inafanya nini?"),
          a: [t("Adds 1 to i", "Ajoute 1 à i", "Inaongeza 1 kwa i"), t("Doubles i", "Double i", "Inazidisha i mara mbili"), t("Prints i", "Affiche i", "Inachapisha i")], right: 0,
          why: t("++ adds one, after each round.", "++ ajoute un, après chaque tour.", "++ inaongeza moja, baada ya kila mzunguko.") },
        { q: t("What is the first value of i in for (int i = 0; …)?", "Quelle est la première valeur de i dans for (int i = 0; …) ?", "Thamani ya kwanza ya i kwenye for (int i = 0; …) ni ipi?"),
          a: [t("1", "1", "1"), t("3", "3", "3"), t("0", "0", "0")], right: 2,
          why: t("Counting in code usually starts at 0.", "En code, on compte souvent à partir de 0.", "Kwenye msimbo, kuhesabu kwa kawaida kunaanza na 0.") },
        { q: t("What is repeated by a for?", "Qu'est-ce qui est répété par un for ?", "Nini kinarudiwa na for?"),
          a: [t("The orders between its { }", "Les ordres entre ses { }", "Amri kati ya { } zake"), t("The whole program", "Tout le programme", "Programu yote"), t("Only setup()", "Seulement setup()", "setup() tu")], right: 0,
          why: t("Only what is inside its curly brackets.", "Seulement ce qui est dans ses accolades.", "Kilicho ndani ya mabano yake tu.") },
        { q: t("How is for different from loop()?", "En quoi for est-il différent de loop() ?", "for inatofautianaje na loop()?"),
          a: [t("It is the same", "C'est pareil", "Ni sawa"), t("for stops after a number of times; loop() never stops", "for s'arrête après un nombre de fois ; loop() ne s'arrête jamais", "for inasimama baada ya idadi ya mara; loop() haisimami kamwe"), t("for runs only once", "for ne tourne qu'une fois", "for inaendeshwa mara moja tu")], right: 1,
          why: t("You choose how many rounds for does.", "Tu choisis combien de tours fait for.", "Unachagua for inafanya mizunguko mingapi.") },
      ],
      test: {
        task: t("Pick the number so the LED blinks exactly 3 times, then rests, then 3 times again…", "Choisis le nombre pour que la LED clignote exactement 3 fois, puis se repose, puis encore 3 fois…", "Chagua namba ili LED iwake na kuzima mara 3 hasa, kisha ipumzike, kisha mara 3 tena…"),
        tips: [t("The number after < is how many rounds.", "Le nombre après < est le nombre de tours.", "Namba baada ya < ni idadi ya mizunguko.")],
        start: () => blinkBench(),
        code: "c_for",
        answer: 2,
        check: (api) => {
          const n = sample(api, 1.8).blinks("led1");
          return n === 3 ? OK : fail(t(`Blinks before the rest: ${n}. It should be 3.`, `Clignotements avant la pause : ${n}. Il en faut 3.`, `Mara za kuwaka kabla ya kupumzika: ${n}. Zinapaswa kuwa 3.`));
        },
      },
    },
    {
      id: "func",
      title: t("Functions: your own orders", "Les fonctions : tes propres ordres", "Fanksheni: amri zako mwenyewe"),
      learn: [
        { p: t(
          "A function is a group of orders with a name. You write it once, then use it whenever you want by writing its name. setup() and loop() are functions too — and digitalWrite is a function someone else wrote.",
          "Une fonction est un groupe d'ordres avec un nom. Tu l'écris une fois, puis tu l'utilises quand tu veux en écrivant son nom. setup() et loop() sont aussi des fonctions — et digitalWrite est une fonction écrite par quelqu'un d'autre.",
          "Fanksheni ni kundi la amri lenye jina. Unaiandika mara moja, kisha unaitumia wakati wowote kwa kuandika jina lake. setup() na loop() pia ni fanksheni — na digitalWrite ni fanksheni iliyoandikwa na mtu mwingine.",
        ) },
        { code: "void blinkOnce() {          // make the function\n  digitalWrite(13, HIGH);\n  delay(300);\n  digitalWrite(13, LOW);\n  delay(300);\n}\n\nvoid loop() {\n  blinkOnce();               // use it: name, ( ) and ;\n}" },
        { p: t(
          "void means the function does its job and gives nothing back. To use (\"call\") it, write its name with round brackets and a semicolon: blinkOnce(); — without the ( ) nothing happens.",
          "void veut dire que la fonction fait son travail et ne rend rien. Pour l'utiliser (« l'appeler »), écris son nom avec des parenthèses et un point-virgule : blinkOnce(); — sans les ( ) rien ne se passe.",
          "void inamaanisha fanksheni inafanya kazi yake na hairudishi kitu. Kuitumia (\"kuiita\"), andika jina lake na mabano na nukta-mkato: blinkOnce(); — bila ( ) hakuna kinachotokea.",
        ) },
        { p: t(
          "Functions make long programs easy to read: loop() can say blinkOnce(); beep(); waitForButton(); — almost like a sentence.",
          "Les fonctions rendent les longs programmes faciles à lire : loop() peut dire blinkOnce(); beep(); waitForButton(); — presque comme une phrase.",
          "Fanksheni zinafanya programu ndefu ziwe rahisi kusoma: loop() inaweza kusema blinkOnce(); beep(); waitForButton(); — karibu kama sentensi.",
        ) },
      ],
      quiz: [
        { q: t("What is a function?", "Qu'est-ce qu'une fonction ?", "Fanksheni ni nini?"),
          a: [t("A group of orders with a name", "Un groupe d'ordres avec un nom", "Kundi la amri lenye jina"), t("A number", "Un nombre", "Namba"), t("A wire", "Un fil", "Waya")], right: 0,
          why: t("You write it once and use it many times.", "Tu l'écris une fois et tu l'utilises plusieurs fois.", "Unaiandika mara moja na kuitumia mara nyingi.") },
        { q: t("How do you call the function blinkOnce?", "Comment appeler la fonction blinkOnce ?", "Unaitaje fanksheni blinkOnce?"),
          a: [t("blinkOnce;", "blinkOnce;", "blinkOnce;"), t("void blinkOnce;", "void blinkOnce;", "void blinkOnce;"), t("blinkOnce();", "blinkOnce();", "blinkOnce();")], right: 2,
          why: t("Name, round brackets, semicolon.", "Nom, parenthèses, point-virgule.", "Jina, mabano, nukta-mkato.") },
        { q: t("What does void mean?", "Que veut dire void ?", "void inamaanisha nini?"),
          a: [t("The function is empty", "La fonction est vide", "Fanksheni iko tupu"), t("The function gives nothing back", "La fonction ne rend rien", "Fanksheni hairudishi kitu"), t("The function is broken", "La fonction est cassée", "Fanksheni imeharibika")], right: 1,
          why: t("It does its job; it does not answer with a value.", "Elle fait son travail ; elle ne répond pas par une valeur.", "Inafanya kazi yake; haijibu kwa thamani.") },
        { q: t("Which of these is also a function?", "Lequel est aussi une fonction ?", "Kipi kati ya hivi pia ni fanksheni?"),
          a: [t("loop()", "loop()", "loop()"), t("HIGH", "HIGH", "HIGH"), t("13", "13", "13")], right: 0,
          why: t("setup() and loop() are functions the Arduino calls for you.", "setup() et loop() sont des fonctions que l'Arduino appelle pour toi.", "setup() na loop() ni fanksheni ambazo Arduino inakuitia.") },
        { q: t("Why use functions?", "Pourquoi utiliser des fonctions ?", "Kwa nini kutumia fanksheni?"),
          a: [t("They make the Arduino faster", "Elles rendent l'Arduino plus rapide", "Zinafanya Arduino iwe ya haraka zaidi"), t("Write once, use many times, and code is easier to read", "Écrire une fois, utiliser souvent, et le code est plus lisible", "Andika mara moja, tumia mara nyingi, na msimbo unasomeka kwa urahisi"), t("They are required in every line", "Elles sont obligatoires à chaque ligne", "Ni lazima kila mstari")], right: 1,
          why: t("Good names turn code into almost-sentences.", "De bons noms transforment le code en presque-phrases.", "Majina mazuri yanageuza msimbo kuwa karibu sentensi.") },
      ],
      test: {
        task: t("Pick the line that calls blinkOnce, so the LED blinks, rests, blinks…", "Choisis la ligne qui appelle blinkOnce, pour que la LED clignote, se repose, clignote…", "Chagua mstari unaoita blinkOnce, ili LED iwake na kuzima, ipumzike, iwake…"),
        tips: [t("Name, round brackets, semicolon.", "Nom, parenthèses, point-virgule.", "Jina, mabano, nukta-mkato.")],
        start: () => blinkBench(),
        code: "c_func",
        answer: 0,
        check: (api) => (sample(api, 3.5).blinks("led1") >= 2 ? OK : fail(t("The LED does not blink: the function is not really called.", "La LED ne clignote pas : la fonction n'est pas vraiment appelée.", "LED haiwaki: fanksheni haiitwi kweli."))),
      },
    },
    {
      id: "param",
      title: t("Giving a function a number", "Donner un nombre à une fonction", "Kuipa fanksheni namba"),
      learn: [
        { p: t(
          "A function can take a value, so it does a slightly different job each time. digitalWrite(13, HIGH) takes two: which pin, and HIGH or LOW. Your own functions can do the same.",
          "Une fonction peut recevoir une valeur, pour faire un travail un peu différent à chaque fois. digitalWrite(13, HIGH) en reçoit deux : quelle broche, et HIGH ou LOW. Tes fonctions peuvent faire pareil.",
          "Fanksheni inaweza kupokea thamani, ili ifanye kazi tofauti kidogo kila mara. digitalWrite(13, HIGH) inapokea mbili: pini ipi, na HIGH au LOW. Fanksheni zako zinaweza kufanya vivyo hivyo.",
        ) },
        { code: "void blinkTimes(int n) {       // n: how many times\n  for (int i = 0; i < n; i++) {\n    digitalWrite(13, HIGH);\n    delay(200);\n    digitalWrite(13, LOW);\n    delay(200);\n  }\n}\n\nvoid loop() {\n  blinkTimes(4);                // n is 4 this time\n  delay(1500);\n}" },
        { p: t(
          "int n between the round brackets is a parameter: a box that gets the value you give when you call it. blinkTimes(4) puts 4 in n; blinkTimes(2) puts 2.",
          "int n entre les parenthèses est un paramètre : une boîte qui reçoit la valeur que tu donnes à l'appel. blinkTimes(4) met 4 dans n ; blinkTimes(2) met 2.",
          "int n kati ya mabano ni kigezo: sanduku linalopokea thamani unayotoa unapoiita. blinkTimes(4) inaweka 4 ndani ya n; blinkTimes(2) inaweka 2.",
        ) },
      ],
      quiz: [
        { q: t("In void blinkTimes(int n), what is n?", "Dans void blinkTimes(int n), qu'est-ce que n ?", "Kwenye void blinkTimes(int n), n ni nini?"),
          a: [t("A parameter: it gets the value you give", "Un paramètre : il reçoit la valeur donnée", "Kigezo: kinapokea thamani unayotoa"), t("A pin", "Une broche", "Pini"), t("An error", "Une erreur", "Kosa")], right: 0,
          why: t("It is filled in each time the function is called.", "Il est rempli à chaque appel de la fonction.", "Kinajazwa kila mara fanksheni inapoitwa.") },
        { q: t("blinkTimes(2); — what is n inside the function?", "blinkTimes(2); — que vaut n dans la fonction ?", "blinkTimes(2); — n ni ngapi ndani ya fanksheni?"),
          a: [t("0", "0", "0"), t("2", "2", "2"), t("200", "200", "200")], right: 1,
          why: t("The value in the call goes into the parameter.", "La valeur de l'appel va dans le paramètre.", "Thamani ya mwito inaingia kwenye kigezo.") },
        { q: t("How many values does digitalWrite take?", "Combien de valeurs digitalWrite reçoit-il ?", "digitalWrite inapokea thamani ngapi?"),
          a: [t("None", "Aucune", "Hakuna"), t("One", "Une", "Moja"), t("Two: the pin and HIGH/LOW", "Deux : la broche et HIGH/LOW", "Mbili: pini na HIGH/LOW")], right: 2,
          why: t("Values are separated by commas.", "Les valeurs sont séparées par des virgules.", "Thamani zinatenganishwa kwa koma.") },
        { q: t("What does blinkTimes(0) do?", "Que fait blinkTimes(0) ?", "blinkTimes(0) inafanya nini?"),
          a: [t("Nothing: the for runs 0 times", "Rien : le for tourne 0 fois", "Hakuna kitu: for inaendeshwa mara 0"), t("Blinks forever", "Clignote sans fin", "Inawaka milele"), t("An error", "Une erreur", "Kosa")], right: 0,
          why: t("0 < 0 is false, so the for never starts.", "0 < 0 est faux, donc le for ne commence jamais.", "0 < 0 si kweli, kwa hiyo for haianzi kamwe.") },
        { q: t("Why give a function a parameter?", "Pourquoi donner un paramètre à une fonction ?", "Kwa nini kuipa fanksheni kigezo?"),
          a: [t("To make it slower", "Pour la ralentir", "Kuipunguza kasi"), t("So one function can do a slightly different job each time", "Pour qu'une fonction fasse un travail un peu différent à chaque fois", "Ili fanksheni moja ifanye kazi tofauti kidogo kila mara"), t("It is never useful", "Ce n'est jamais utile", "Haina manufaa kamwe")], right: 1,
          why: t("One blinkTimes works for 1, 2, or 100 blinks.", "Un seul blinkTimes marche pour 1, 2 ou 100 clignotements.", "blinkTimes moja inafanya kazi kwa mara 1, 2, au 100.") },
      ],
      test: {
        task: t("Pick the call so the LED blinks 2 times, rests, 2 times again…", "Choisis l'appel pour que la LED clignote 2 fois, se repose, encore 2 fois…", "Chagua mwito ili LED iwake mara 2, ipumzike, mara 2 tena…"),
        tips: [t("The number in the brackets goes into n.", "Le nombre entre parenthèses va dans n.", "Namba ndani ya mabano inaingia kwenye n.")],
        start: () => blinkBench(),
        code: "c_param",
        answer: 1,
        check: (api) => {
          const n = sample(api, 1.9).blinks("led1");
          return n === 2 ? OK : fail(t(`Blinks before the rest: ${n}. It should be 2.`, `Clignotements avant la pause : ${n}. Il en faut 2.`, `Mara za kuwaka kabla ya kupumzika: ${n}. Zinapaswa kuwa 2.`));
        },
      },
    },
    {
      id: "traffic",
      title: t("Project: a traffic light", "Projet : un feu tricolore", "Mradi: taa za barabarani"),
      learn: [
        { p: t(
          "Time to put it all together. A traffic light has three lamps: red (stop), green (go) and yellow (careful, red is coming). Here: red on pin 13, yellow on 12, green on 11.",
          "Il est temps de tout assembler. Un feu tricolore a trois lampes : rouge (stop), vert (passe) et jaune (attention, le rouge arrive). Ici : rouge sur la broche 13, jaune sur 12, vert sur 11.",
          "Ni wakati wa kuunganisha yote. Taa za barabarani zina taa tatu: nyekundu (simama), kijani (nenda) na njano (tahadhari, nyekundu inakuja). Hapa: nyekundu pini 13, njano 12, kijani 11.",
        ) },
        { code: "void light(int pin, int ms) {   // one lamp on for ms\n  digitalWrite(pin, HIGH);\n  delay(ms);\n  digitalWrite(pin, LOW);\n}\n\nvoid loop() {\n  light(13, 2000);   // red\n  light(11, 2000);   // green\n  light(12, 600);    // yellow\n}" },
        { p: t(
          "One function, light, with two parameters (which pin, how long), does all the work. loop() reads like the real order of a traffic light: red, green, yellow, and again.",
          "Une seule fonction, light, avec deux paramètres (quelle broche, combien de temps), fait tout le travail. loop() se lit comme l'ordre réel d'un feu : rouge, vert, jaune, et encore.",
          "Fanksheni moja, light, yenye vigezo viwili (pini ipi, muda gani), inafanya kazi yote. loop() inasomeka kama mpangilio halisi wa taa: nyekundu, kijani, njano, na tena.",
        ) },
        { p: t(
          "This is how real programmers work: small functions with clear names, put together to make something bigger.",
          "C'est comme ça que travaillent les vrais programmeurs : de petites fonctions avec des noms clairs, assemblées pour faire quelque chose de plus grand.",
          "Hivyo ndivyo wanaprogramu halisi wanavyofanya kazi: fanksheni ndogo zenye majina wazi, zinaunganishwa kutengeneza kitu kikubwa zaidi.",
        ) },
      ],
      quiz: [
        { q: t("In which order does a traffic light go here?", "Dans quel ordre passe le feu ici ?", "Taa za barabarani zinaenda kwa mpangilio gani hapa?"),
          a: [t("Red, green, yellow", "Rouge, vert, jaune", "Nyekundu, kijani, njano"), t("Green, green, red", "Vert, vert, rouge", "Kijani, kijani, nyekundu"), t("All at once", "Tous en même temps", "Zote kwa pamoja")], right: 0,
          why: t("Yellow warns that red is coming.", "Le jaune prévient que le rouge arrive.", "Njano inaonya nyekundu inakuja.") },
        { q: t("How many parameters does light(int pin, int ms) have?", "Combien de paramètres a light(int pin, int ms) ?", "light(int pin, int ms) ina vigezo vingapi?"),
          a: [t("One", "Un", "Kimoja"), t("Two", "Deux", "Viwili"), t("Three", "Trois", "Vitatu")], right: 1,
          why: t("pin and ms, separated by a comma.", "pin et ms, séparés par une virgule.", "pin na ms, zimetenganishwa kwa koma.") },
        { q: t("light(11, 2000); does what?", "light(11, 2000); fait quoi ?", "light(11, 2000); inafanya nini?"),
          a: [t("Red for 11 seconds", "Rouge pendant 11 secondes", "Nyekundu kwa sekunde 11"), t("Nothing", "Rien", "Hakuna kitu"), t("Green on for 2 seconds", "Vert allumé pendant 2 secondes", "Kijani inawaka kwa sekunde 2")], right: 2,
          why: t("Pin 11 is green; 2000 ms is 2 seconds.", "La broche 11 est le vert ; 2000 ms, c'est 2 secondes.", "Pini 11 ni kijani; ms 2000 ni sekunde 2.") },
        { q: t("Why is one function with parameters better than writing everything 3 times?", "Pourquoi une fonction avec paramètres vaut mieux que tout écrire 3 fois ?", "Kwa nini fanksheni moja yenye vigezo ni bora kuliko kuandika kila kitu mara 3?"),
          a: [t("Less code, fewer mistakes, easier to read", "Moins de code, moins d'erreurs, plus lisible", "Msimbo mdogo, makosa machache, rahisi kusoma"), t("The LEDs get brighter", "Les LED brillent plus", "LED zinang'aa zaidi"), t("It is not better", "Ce n'est pas mieux", "Si bora")], right: 0,
          why: t("Fix a mistake once and it is fixed everywhere.", "Corrige une erreur une fois, et elle est corrigée partout.", "Rekebisha kosa mara moja na limerekebishwa kila mahali.") },
        { q: t("You want red to last 5 seconds. What do you change?", "Tu veux que le rouge dure 5 secondes. Que changes-tu ?", "Unataka nyekundu idumu sekunde 5. Unabadilisha nini?"),
          a: [t("light(13, 2000) to light(5, 2000)", "light(13, 2000) en light(5, 2000)", "light(13, 2000) kuwa light(5, 2000)"), t("light(13, 2000) to light(13, 5000)", "light(13, 2000) en light(13, 5000)", "light(13, 2000) kuwa light(13, 5000)"), t("pinMode", "pinMode", "pinMode")], right: 1,
          why: t("The second value is the time in milliseconds.", "La seconde valeur est le temps en millisecondes.", "Thamani ya pili ni muda kwa milisekunde.") },
      ],
      test: {
        task: t("Pick the missing line so the light goes red, then green, then yellow — and again.", "Choisis la ligne qui manque pour que le feu passe au rouge, puis au vert, puis au jaune — et encore.", "Chagua mstari unaokosekana ili taa iwe nyekundu, kisha kijani, kisha njano — na tena."),
        tips: [t("Green is on pin 11.", "Le vert est sur la broche 11.", "Kijani iko kwenye pini 11.")],
        start: traffic,
        code: "c_traffic",
        answer: 0,
        check: (api) => {
          const s = sample(api, 4.7);
          if (s.share("green") < 0.3) return fail(t("The green light never comes on long enough. Which pin is green?", "Le feu vert ne s'allume jamais assez longtemps. Quelle broche est le vert ?", "Taa ya kijani haiwaki muda wa kutosha. Pini ipi ni kijani?"));
          if (s.share("red") > 0.6) return fail(t("Red is on far too long.", "Le rouge reste allumé beaucoup trop longtemps.", "Nyekundu inawaka muda mrefu mno."));
          return OK;
        },
      },
    },
  ],
};

export const UNITS: Unit[] = [UNIT1, UNIT2, UNIT3, UNIT4, UNIT5];
export const LESSONS: Lesson[] = UNITS.flatMap((u) => u.lessons);

/** "2.3": unit and lesson number. */
export function lessonNumber(id: string): string {
  for (let u = 0; u < UNITS.length; u++) {
    const i = UNITS[u].lessons.findIndex((l) => l.id === id);
    if (i >= 0) return `${u + 1}.${i + 1}`;
  }
  return "";
}

// ─── Progress, per person ───────────────────────────────────────────────────

export interface Progress {
  /** Best quiz score (out of 5), and whether the lab test passed, per lesson. */
  lessons: Record<string, { quiz?: number; test?: boolean; at?: number }>;
  /** The lab test being worked on: its lesson, and the project it is saved as. */
  open?: { id: string; name: string };
  /** Teacher mode: every lesson open, and lab tests without the quiz first. */
  teacher?: boolean;
}

const key = (profile: string) => `emery.lab.course.${profile}`;

export function readProgress(profile: string): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(key(profile)) ?? "{}") as Progress;
    return { lessons: p.lessons && typeof p.lessons === "object" ? p.lessons : {}, ...(p.open ? { open: p.open } : {}), ...(p.teacher === true ? { teacher: true } : {}) };
  } catch {
    return { lessons: {} };
  }
}

export function writeProgress(profile: string, p: Progress) {
  try {
    localStorage.setItem(key(profile), JSON.stringify(p));
  } catch {
    /* storage full: the lesson still works */
  }
}

export const quizPassed = (p: Progress, id: string) => (p.lessons[id]?.quiz ?? 0) >= PASS;
export const lessonDone = (p: Progress, id: string) => quizPassed(p, id) && !!p.lessons[id]?.test;

/** A lesson is open when it is the first one, or the one before it is done. */
export function unlocked(p: Progress, id: string): boolean {
  if (p.teacher) return LESSONS.some((l) => l.id === id);
  const i = LESSONS.findIndex((l) => l.id === id);
  return i === 0 || (i > 0 && lessonDone(p, LESSONS[i - 1].id));
}

/** The lesson to do next (the first one not done), or null when all are done. */
export function nextLesson(p: Progress): Lesson | null {
  return LESSONS.find((l) => !lessonDone(p, l.id)) ?? null;
}

/** The questions in a new order, and each question's answers too. */
export function shuffled(qs: Question[]): Question[] {
  const mix = <X>(a: X[]) => {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
  return mix(qs).map((q) => {
    const order = mix(q.a.map((_, i) => i));
    return { ...q, a: order.map((i) => q.a[i]), right: order.indexOf(q.right) };
  });
}

// ─── Teacher PIN (one per device) ───────────────────────────────────────────
// Teacher mode opens every lesson and shows the answers, so it is locked with
// the teacher's PIN. Like profile PINs, it keeps students out; it is not a
// lock against someone who knows computers.

const TEACHER_PIN = "emery.lab.teacherPin";

export function teacherPin(): string | null {
  try {
    return localStorage.getItem(TEACHER_PIN);
  } catch {
    return null;
  }
}

export function setTeacherPin(hash: string) {
  try {
    localStorage.setItem(TEACHER_PIN, hash);
  } catch {
    /* fine */
  }
}
