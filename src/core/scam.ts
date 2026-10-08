// Scam guard: quick red-flag checks on a message, offline and instant, so a
// WhatsApp message with a bad link is flagged the moment it arrives. Each flag
// is a plain reason; two or more (or one very strong one) mean "suspicious".
// The full "is this a scam?" explanation is the AI's job; this only decides
// when to raise the flag, and errs towards saying nothing on normal chat.

export interface ScamCheck {
  /** 0 = nothing, 1 = careful, 2 = very likely a scam. */
  level: 0 | 1 | 2;
  /** i18n keys under "scam.flag." */
  flags: string[];
}

const SHORTENERS = /\b(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|rb\.gy|shorturl\.at|ow\.ly|s\.id|t\.ly|lnkd\.in)\//i;
const LINK = /\b(https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|info|xyz|top|click|link|site|online|shop|live|icu|cc|ru|cn|tk|ml|ga|cf|gq|me|io|co)(\/[^\s]*)?\b/i;
const RISKY_TLD = /\.(xyz|top|click|link|icu|tk|ml|ga|cf|gq|rest|cyou|cfd|sbs|buzz|monster|support)\b/i;
const IP_LINK = /https?:\/\/\d{1,3}(\.\d{1,3}){3}/i;
/** Brand names that scammers fake, when the link doesn't belong to them. */
const BRANDS = ["paypal", "amazon", "netflix", "dhl", "ups", "fedex", "laposte", "colissimo", "postnord", "correos", "ctt", "whatsapp", "apple", "microsoft", "bank", "banque", "banco", "visa", "mastercard", "vinted", "leboncoin", "instagram", "facebook"];

const WORDS: [string, RegExp][] = [
  ["urgent", /\b(urgent|immediately|within 24 ?h|last (warning|chance)|final notice|act now|suspended|blocked|will be (closed|deleted)|imm[ée]diatement|dernier avis|suspendu|bloqu[ée]|urgente|inmediatamente|bloquead[oa]|suspendid[oa]|imediatamente|bloquead[oa]|suspens[oa])\b/i],
  ["money", /\b(pay|payment|fee|customs|refund|invoice|transfer|bitcoin|crypto|gift ?card|iTunes card|western union|send (me )?money|money|bill|payer|payez|paiement|frais|remboursement|virement|argent|pagar|pague|pago|tasa|reembolso|transferencia|dinero|pagamento|taxa|dinheiro)\b|[$€£]\s?\d|\d\s?[$€£]/i],
  ["code", /\b(code|OTP|verification code|PIN|password|mot de passe|c[oó]digo|contrase[nñ]a|senha)\b.*\b(send|share|give|tell|envoie|donne|env[ií]a|manda|passe)\b|\b(send|share|give|envoie|donne|env[ií]a|manda)\b.*\b(code|OTP|PIN|password|mot de passe|c[oó]digo|senha)\b/i],
  ["prize", /\b(you('ve| have)? won|winner|congratulations|prize|lottery|free iphone|gagn[ée]|f[ée]licitations|ganaste|ganador|premio|parab[eé]ns|ganhou|pr[eê]mio)\b/i],
  ["parcel", /\b(parcel|package|delivery|shipment|colis|livraison|paquete|env[ií]o|encomenda|entrega)\b.*\b(failed|held|pending|unpaid|address|fee|bloqu|retenu|attente|frais|pendiente|espera|pendente|aguardando|retid)/i],
  ["family", /\b(hi mum|hi mom|hi dad|new number|nouveau num[ée]ro|nuevo n[uú]mero|novo n[uú]mero|my phone (broke|is broken))\b/i],
  ["investment", /\b(invest(ment)?|guaranteed (profit|return)|double your|trading|forex|rendement garanti|ganancias garantizadas|lucro garantido)\b/i],
];

/** The domain of a link, lower-case. */
function domainOf(link: string): string {
  const m = link.toLowerCase().match(/^(?:https?:\/\/)?(?:www\.)?([^/\s:?#]+)/);
  return m ? m[1] : "";
}

export function checkScam(text: string): ScamCheck {
  const flags: string[] = [];
  const links = [...text.matchAll(new RegExp(LINK.source, "gi"))].map((m) => m[0]);
  for (const [key, re] of WORDS) if (re.test(text)) flags.push(key);
  // Shortened links hide where they go (and "bit.ly/x" doesn't look like a link to the pattern above).
  const short = new RegExp(SHORTENERS.source, "i").test(text);
  if (short) {
    flags.push("shortLink");
    links.push(text.match(new RegExp(SHORTENERS.source + "\\S*", "i"))?.[0] ?? "short.link");
  }
  if (links.length) {
    if (links.some((l) => RISKY_TLD.test(domainOf(l)) || IP_LINK.test(l))) flags.push("oddLink");
    // A brand named in the message or the link, but the link isn't theirs.
    for (const l of links) {
      const d = domainOf(l);
      const brand = BRANDS.find((b) => d.includes(b) || text.toLowerCase().includes(b));
      if (brand && !(d === `${brand}.com` || d.endsWith(`.${brand}.com`) || d.split(".").slice(-2, -1)[0] === brand)) {
        flags.push("fakeBrand");
        break;
      }
    }
  }
  const unique = [...new Set(flags)];
  // A link plus pressure or money is the classic pattern; codes and prizes are strong alone.
  const strong = unique.includes("code") || unique.includes("fakeBrand") ||
    (links.length > 0 && unique.some((f) => ["money", "urgent", "parcel", "prize"].includes(f)) && unique.length >= 2);
  const level: ScamCheck["level"] = strong && unique.length >= 2 ? 2 : unique.length >= 2 || (links.length > 0 && unique.length >= 1 && unique.some((f) => f.endsWith("Link") || f === "fakeBrand")) ? 1 : 0;
  return { level, flags: level ? unique : [] };
}
