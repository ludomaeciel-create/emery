// Follows an LED's loop on the student's bench and says, in words, where it breaks.
// Used by the course lab tests, so "it doesn't light" becomes "column 23 has nothing in it".

import { insertion, type Circuit } from "./model";
import { nodeKey } from "./netlist";

type T = { en: string; fr: string; sw: string };

/** "column 23 (top half)", "the + rail"… for a node key like "bb:col23top". */
function where(key: string): T {
  const m = /:col(\d+)(top|bot)$/.exec(key);
  if (m) {
    const top = m[2] === "top";
    return {
      en: `column ${m[1]} (${top ? "top" : "bottom"} half)`,
      fr: `la colonne ${m[1]} (moitié ${top ? "du haut" : "du bas"})`,
      sw: `safu ${m[1]} (nusu ya ${top ? "juu" : "chini"})`,
    };
  }
  if (/rail-(tp|bp)$/.test(key)) return { en: "the + rail", fr: "le rail +", sw: "reli ya +" };
  if (/rail-(tn|bn)$/.test(key)) return { en: "the − rail", fr: "le rail −", sw: "reli ya −" };
  const pin = key.split(":").pop() ?? key;
  return { en: `pin ${pin}`, fr: `la broche ${pin}`, sw: `pini ${pin}` };
}

const fill = (m: T, w: T): T => ({ en: m.en.replaceAll("{w}", w.en), fr: m.fr.replaceAll("{w}", w.fr), sw: m.sw.replaceAll("{w}", w.sw) });

const NOT_IN = (what: T): T => ({
  en: `The ${what.en} is not plugged into the breadboard: one of its legs is not in a hole. Drag it onto the breadboard until it snaps in.`,
  fr: `${what.fr} n'est pas enfoncé(e) dans la platine : une de ses pattes n'est pas dans un trou. Fais-le glisser sur la platine jusqu'à ce qu'il s'enclenche.`,
  sw: `${what.sw} hakijachomekwa kwenye breadboard: mguu wake mmoja hauko kwenye tundu. Kiburute juu ya breadboard hadi kiingie.`,
});
const LED_WORD: T = { en: "LED", fr: "La LED", sw: "LED" };
const BTN_WORD: T = { en: "button", fr: "Le bouton", sw: "Kitufe" };

const SAME_COL: T = {
  en: "Both legs of the LED are in {w}, so the current goes around it. Put its two legs in two different columns.",
  fr: "Les deux pattes de la LED sont dans {w}, donc le courant passe à côté. Mets ses deux pattes dans deux colonnes différentes.",
  sw: "Miguu yote miwili ya LED iko kwenye {w}, kwa hiyo mkondo unaipita pembeni. Weka miguu yake kwenye safu mbili tofauti.",
};
const SHORT_FREE: T = {
  en: "The LED's short leg is in {w}, but that column is not joined to the − rail. Add a wire from {w} to the − rail.",
  fr: "La patte courte de la LED est dans {w}, mais cette colonne n'est pas reliée au rail −. Ajoute un fil de {w} au rail −.",
  sw: "Mguu mfupi wa LED uko kwenye {w}, lakini safu hiyo haijaunganishwa na reli ya −. Ongeza waya kutoka {w} hadi reli ya −.",
};
const BTN_BRIDGED: T = {
  en: "The two sides of the button are already joined (a wire or a part jumps across it), so it cannot switch anything. Put the button across the middle gap: the + wire on one side, the resistor on the other side.",
  fr: "Les deux côtés du bouton sont déjà reliés (un fil ou une pièce passe par-dessus), donc il ne peut rien couper. Mets le bouton à cheval sur le creux du milieu : le fil + d'un côté, la résistance de l'autre.",
  sw: "Pande mbili za kitufe tayari zimeunganishwa (waya au kipande kinapita juu yake), kwa hiyo hakiwezi kuzima chochote. Weka kitufe juu ya pengo la katikati: waya wa + upande mmoja, resista upande mwingine.",
};
const BTN_NO_POWER: T = {
  en: "Power from the + rail does not reach the button. Add a wire from the + rail to the button's column, {w}.",
  fr: "Le courant du rail + n'arrive pas au bouton. Ajoute un fil du rail + à la colonne du bouton, {w}.",
  sw: "Umeme kutoka reli ya + haufiki kwenye kitufe. Ongeza waya kutoka reli ya + hadi safu ya kitufe, {w}.",
};
const BTN_OTHER_FREE: T = {
  en: "Power reaches one side of the button, but nothing is connected to its other side, {w}. Put one end of the 220 Ω resistor in {w}.",
  fr: "Le courant arrive d'un côté du bouton, mais rien n'est branché de l'autre côté, {w}. Mets un bout de la résistance de 220 Ω dans {w}.",
  sw: "Umeme unafika upande mmoja wa kitufe, lakini hakuna kitu upande wake mwingine, {w}. Weka ncha moja ya resista ya 220 Ω kwenye {w}.",
};
const LONG_FREE: T = {
  en: "Nothing brings power to the LED's long leg, in {w}. The resistor must end in {w} (the same column as the long leg).",
  fr: "Rien n'amène le courant à la longue patte de la LED, dans {w}. La résistance doit finir dans {w} (la même colonne que la longue patte).",
  sw: "Hakuna kinacholeta umeme kwenye mguu mrefu wa LED, kwenye {w}. Resista lazima iishie kwenye {w} (safu ileile ya mguu mrefu).",
};

/** Where the first LED's loop breaks (buttons counted as pressed), or null if it looks whole. */
export function traceLoop(c: Circuit): T | null {
  const led = c.parts.find((p) => p.type === "led");
  const uno = c.parts.find((p) => p.type === "uno");
  if (!led || !uno) return null;
  const li = insertion(c, led);
  if (!li) return NOT_IN(LED_WORD);
  const buttons = c.parts.filter((p) => p.type === "button");
  const bi = new Map<string, NonNullable<ReturnType<typeof insertion>>>();
  for (const b of buttons) {
    const i = insertion(c, b);
    if (!i) return NOT_IN(BTN_WORD);
    bi.set(b.id, i);
  }

  // Nets: wires join holes, and each side of a button is one piece of metal.
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const join = (a: string, b: string) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const l of c.links) if (l.type === "wire") join(nodeKey(c, l.a), nodeKey(c, l.b));
  for (const [, i] of bi) {
    join(nodeKey(c, i["1a"]), nodeKey(c, i["1b"]));
    join(nodeKey(c, i["2a"]), nodeKey(c, i["2b"]));
  }
  const plus = find(`${uno.id}:5V`), minus = find(`${uno.id}:GND`);
  const aKey = nodeKey(c, li.A), kKey = nodeKey(c, li.K);
  const A = find(aKey), K = find(kKey);
  if (A === K) return fill(SAME_COL, where(aKey));

  // What current can cross, other than the LED: resistors, and pressed buttons.
  const res = c.links.filter((l) => l.type === "resistor").map((l) => [find(nodeKey(c, l.a)), find(nodeKey(c, l.b))] as const);
  const btnEdges = [...bi.values()].map((i) => [find(nodeKey(c, i["1a"])), find(nodeKey(c, i["2a"]))] as const);
  const reach = (from: string, withButtons: boolean) => {
    const seen = new Set([from]);
    const todo = [from];
    const edges = withButtons ? [...res, ...btnEdges] : res;
    while (todo.length) {
      const n = todo.pop()!;
      for (const [a, b] of edges) {
        const o = a === n ? b : b === n ? a : null;
        if (o && !seen.has(o)) seen.add(o), todo.push(o);
      }
    }
    return seen;
  };
  const fromPlus = reach(plus, true), fromMinus = reach(minus, true);
  if (fromPlus.has(K) && fromMinus.has(A)) return null; // backwards: the test says so itself
  if (!fromPlus.has(A)) {
    const p0 = reach(plus, false);
    for (const b of buttons) {
      const i = bi.get(b.id)!;
      const s1 = find(nodeKey(c, i["1a"])), s2 = find(nodeKey(c, i["2a"]));
      if (s1 === s2) return BTN_BRIDGED;
      if (!p0.has(s1) && !p0.has(s2)) return fill(BTN_NO_POWER, where(nodeKey(c, i["1a"])));
      const otherKey = nodeKey(c, p0.has(s1) ? i["2a"] : i["1a"]);
      const other = find(otherKey);
      // Anything else on that side: a wire, a resistor or another part's leg?
      const touched =
        c.links.some((l) => find(nodeKey(c, l.a)) === other || find(nodeKey(c, l.b)) === other) ||
        c.parts.some((p) => p.id !== b.id && Object.values(insertion(c, p) ?? {}).some((r) => find(nodeKey(c, r)) === other));
      if (!touched) return fill(BTN_OTHER_FREE, where(otherKey));
    }
    return fill(LONG_FREE, where(aKey));
  }
  if (!fromMinus.has(K)) return fill(SHORT_FREE, where(kKey));
  return null;
}
