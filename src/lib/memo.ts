/* (Dec 30, 20:34, Jacob: "Sometimes in the memo from the estimate says marble. Marble we pay more, so I do need it to show that
 * detail… The rest of the stuff is probably not relevant… or if there's a design or like important comments") What an estimate's
 * line says next to the name of the work ("Install Floor Tile FT02 4X4" CEMENT"), down to what matters for his pay: what it's
 * made of, a design, a comment. What only says the work again, a usual size, the tile's number: left out, on the office's screen
 * and on the page of whoever approves it. The installer's own page keeps all of it but the work said twice.
 * The estimator types over QuickBooks' own words: what he put in capitals between small letters is his, and stays.
 * No store and no screen here: it's tested on its own. */

/* stone: it's paid more */
const STONE = "marble|carr?ara|cal+ac+at+a|statuar(?:io|y)|thassos|dolomit[ei]|crema\\s+marfil|onyx|travertine|lime\\s?stone|sand\\s?stone|blue\\s?stone|soap\\s?stone|slate|granite|quartzite|(?:natural\\s+|jerusalem\\s+)?stones?";
/* not stone: a tile that only looks like it, and a street or a town with the word in it */
const LOOK = "[\\s-]*(?:look|like|style|effect|type)\\b", TOWN = "\\s+(?:st|street|rd|road|ave|avenue|ct|court|ln|lane|dr|drive|way|hills?|creek|ridge|gate|brook|mill|bridge|builders?|homes?)\\b";
const MADE = "slabs?|glass(?!\\s*(?:doors?|panels?|enclosures?|shower))|zellige|cement(?!\\s*board)|encaustic|terrazzo|pebbles?|mosaics?|penny|large\\s+format|mother\\s+of\\s+pearl|metal(?:lic)?\\s+tiles?";
const DESIGN = "herring\\s?bones?|chevrons?|basket\\s?-?weave|patterns?|patterned|designs?|designed|in-?lays?|in-?laid|borders?|medallions?|diagonal(?:ly)?|diamonds?|checker(?:ed|board)?|hex(?:agon(?:al|s)?)?|brick(?:ed|\\s*(?:bond|joint|pattern|lay))|offset|stacked|stack\\s+bond|running\\s+bond|vertical(?:ly)?|horizontal(?:ly)?|picture\\s*frame|fram(?:ed|ing)|accents?|feature|stripes?|water\\s?jet|book\\s?-?match(?:ed|ing)?|murals?|versailles|pin\\s?wheel|wind\\s?mill|parquet|arabesque|scallop(?:ed)?|fish\\s?-?scales?|picket|lantern|3-?d|fluted|mixed|random|two\\s?-?tone|mit(?:er|re)(?:ed|s)?|curved|rounded|arch(?:ed|es)?|dome|columns?|wainscot(?:t?ing)?";
const HARD = "epoxy|heated|radiant|warm\\s+floors?|steam|curb\\s?-?less|zero\\s+entry|barrier\\s+free|(?:linear|trench)\\s+drains?|fiber\\s?glass|poly\\s?-?resin|mud\\s?(?:job|bed|set)|wire\\s*(?:lath|mesh)|custom|special";
const HEED = "optional|option|alternate|if\\s+(?:needed|necessary|required)|only|not|no|without|except|exclud(?:es|ed|ing)|extra|additional|double|by\\s+(?:others|owner|customer|client|gc|builder|contractor)|(?:customer|client|owner|builder|homeowner|designer)(?:['’]s)?|must|important|attention|careful(?:ly)?|note|make\\s+sure|please|call|ask|confirm|verify|tbd|pending|changed?|revised|instead|before|after|rush|urgent|separate(?:ly)?|cracked|damaged|uneven|out\\s+of\\s+level";
const re = (x: string) => new RegExp(`(?<![\\p{L}\\d])(?:${x})(?![\\p{L}\\d])`, "iu");
const IS_STONE = re(`(?:${STONE})(?!${LOOK}|${TOWN})`), IS_MADE = re(`(?:${STONE})(?!${TOWN})|${MADE}|${DESIGN}`), IS_HARD = re(HARD), IS_HEED = re(HEED);
/* about the price or the papers, on most estimates: nobody's comment */
const PAPERS = /\bprices?\b|\blabou?r\s+only\b|\bthin\s?set\b|\bsuppl(?:y|ied)\b|\bthank\b|\bdescribed\s+above\b|\bas\s+above\b|\bper\s+plans?\b|\bwarrant|\bpayments?\b|\bdeposit\b|\bvalid\b|\bterms\b|\bbalance\b|\btax\b|\bmaterials?\b|\bto\s+be\s+(?:selected|chosen|picked|determined|provided)\b|\bestimate\b|\bproposal\b|\binvoice/i;
const DOLLARS = /\s*(?:[-–—@x*=:]\s*)?\$\s?[\d,]+(?:\.\d+)?(?:\s*(?:\/|per|a|an|each)\s*[a-z.]*)?/gi, AT = /\s*@\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:\/|per|a|an|each)\s*[a-z.]*)?/gi;
/** never with a price in it: that's what the customer pays ("OPTIONAL @ 595 PER BATHROOM") */
export const noPrice = (t: string): string => String(t || "").replace(DOLLARS, " ").replace(AT, " ").replace(/[ \t]+/g, " ").replace(/ ([,.;:)])/g, "$1").replace(/([,;:])(?:\s*[,;:])+/g, "$1").trim();
/* "24X24" is "24×24" */
const sizes = (t: string) => t.replace(/(\d(?:\.\d+)?["”]?)\s*[x×]\s*(?=\d)/gi, "$1×");
const SIZE = /^\d+(?:\.\d+)?["”]?×\d+(?:\.\d+)?["”]?(?:×[\d.]+["”]?)?$/, CODE = /^(?:[a-z]{1,4}[-.]?\d{1,3}[a-z]?|254|\d+(?:\.\d+)?(?:sf|lf|sqft|["'”’])?)$/i;
const root = (w: string) => w.toLowerCase().replace(/[^\p{L}\d×"”.]/gu, "").replace(/\.+$/, "").replace(/^(tile|floor|wall|corner|edge|niche)(?:s|d)$/, "$1").replace(/^(tile)ing$|^tiling$/, "tile").replace(/^install(?:s|ed|ing|ation)?$/, "install").replace(/^(?:lg|large)$/, "large");
const USUAL = new Set("install supply provide furnish set setting lay work labor of the a an for new all and with on in at to up from as is are be per around room area complete".split(" "));
/* a line that isn't for a kind of work, only for what's typed on it */
const LOOSE = /^(?:misc|other|labou?r|services?|sales|hours?|custom|extras?|additional|general|work|time|change\s+order|t\s*&\s*m)\b/i;
const cap1 = (t: string) => t.replace(/\p{L}/u, (c, i: number) => (/\d/.test(t.slice(0, i)) ? c : c.toUpperCase()));
const loud = (w: string) => (w.match(/\p{Lu}/gu) || []).length >= 3 && w === w.toUpperCase() && !/\d/.test(w);
/** the words with the work's own name taken off both ends: "Install Floor Tile marble herringbone" is "marble herringbone". At the end the
 *  name goes only as a name does ("marble floor tile"): a wall is a wall ("tub back wall") */
function trim(phrase: string, item: string, codes: boolean): string {
  const own = new Set(item.split(/\s+/).map(root)), ws = phrase.split(/\s+/).filter(Boolean), tiled = own.has("tile");
  const plain = (w: string) => { const r = root(w); return !r || USUAL.has(r) || own.has(r) || (tiled && r === "tile") || (codes && CODE.test(r)); };
  while (ws.length && plain(ws[0])) ws.shift();
  for (let named = false; ws.length; ) {
    const r = root(ws[ws.length - 1]), of = r === "tile" ? tiled : own.has(r) && (named || r === "install" || IS_MADE.test(ws[ws.length - 2] || ""));
    if (r && !USUAL.has(r) && !of && !(codes && CODE.test(r) && !SIZE.test(r))) break;
    named ||= r === "tile" || r === "install"; ws.pop();
  }
  return ws.join(" ").replace(/^[\s,.;:\-–—]+|[\s,;:\-–—]+$/g, "");
}
const tidy = (l: string[]) => l.map((x) => x.trim()).filter(Boolean);
const sentences = (t: string) => tidy(sizes(noPrice(t)).split(/\n+|[;()|]+|\.(?=\s|$)|\s[-–—]+\s/)), parts = (t: string) => tidy(t.split(/,+(?!\d)/));
/** typed all in capitals: small letters, but for the first */
const quiet = (t: string) => { const shout = t.split(" ").some(loud); return cap1(t.split(" ").map((w) => (shout && w.length > 1 && /\p{Lu}/u.test(w) && w === w.toUpperCase() && !/\d/.test(w) && !/^(?:TV|GC|LF|SF|AC)$/.test(w) ? w.toLowerCase() : w)).join(" ")); };
const join = (l: string[]) => l.filter((x, i) => l.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).map((x, i) => (i ? x.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) : x)).join(", ");
/* what was put together here, or by poest: read as it is */
const LIST = /^Includes\s/, isList = (t: string) => LIST.test(t) || (/,/.test(t) && t.split(",").every((x) => /^\s*\p{Lu}/u.test(x) && x.trim().split(/\s+/).length <= 5 && !loud(x.trim().split(/\s+/)[0])));

/** what matters of a line's memo. `twin`: the same work is on another line of the room, so what tells them apart matters too */
export function memoSays(note: string | undefined, item: string, twin = false): string {
  const t = String(note || "").trim();
  if (!t) return "";
  if (isList(t)) return noPrice(t);
  if (LOOSE.test(item)) return memoAll(t, item);
  const made = (p: string) => IS_MADE.test(p) || IS_HARD.test(p);
  /* a sentence about what it's made of or how it's laid is kept whole; any other, only the part of it that matters */
  const all = sentences(t).flatMap((x) => (made(x) && !PAPERS.test(x) ? [x] : parts(x))), mixed = /\p{Ll}{2}/u.test(t), kept: string[] = [];
  for (const p of all) {
    if (made(p)) { if (!PAPERS.test(p) || IS_STONE.test(p)) { const w = trim(p, item, true); if (w) kept.push(quiet(w)); } continue; }
    const ws = p.split(/\s+/);
    if (mixed && ws.some(loud)) {
      /* his own words, with the size right by them */
      const a = ws.findIndex(loud), z = ws.length - 1 - [...ws].reverse().findIndex(loud);
      const w = trim(ws.slice(a > 0 && SIZE.test(ws[a - 1]) ? a - 1 : a, z + 1).join(" "), item, true);
      if (w && !PAPERS.test(w)) kept.push(quiet(w));
      continue;
    }
    if (IS_HEED.test(p) && !PAPERS.test(p)) { const w = trim(p, item, true); if (w) kept.push(quiet(w)); continue; }
    /* a big tile: harder to set, unless the work's own name says so */
    if (!/\b(?:lg|large)\b/i.test(item)) { const big = ws.find((w) => SIZE.test(w) && w.replace(/["”]/g, "").split("×").some((n) => Number(n) >= 36)); if (big) kept.push(big); }
  }
  if (!kept.length && twin) all.forEach((p) => { const w = trim(p, item, true); if (w) kept.push(quiet(w)); else { const s = p.split(/\s+/).find((x) => SIZE.test(x)); if (s) kept.push(s); } });
  return join(kept);
}
/** all of it, but for the work said twice: "Install Floor Tile FT02 24X24" on a Floor Tile Install is "FT02 24×24" */
export function memoAll(note: string | undefined, item: string): string {
  const t = String(note || "").trim();
  if (!t || isList(t)) return noPrice(t);
  const own = sizes(noPrice(t)).split(/\n+/).map((x) => trim(x, item, false)).filter(Boolean);
  return own.map(quiet).join(". ");
}
/** a line that's only words, or the memo of the whole estimate: what's in it that matters. Most of the time: nothing */
export const asideSays = (text: string | undefined): string => join(sentences(String(text || "")).flatMap((x) => (PAPERS.test(x) ? parts(x) : [x])).filter((p) => (IS_STONE.test(p)) || ((IS_MADE.test(p) || IS_HARD.test(p) || IS_HEED.test(p)) && !PAPERS.test(p))).map((p) => quiet(/\p{Ll}/u.test(p) ? p : p.toLowerCase())));
/** a line that says only what it's made of or how it's laid, with no place in it: about the work, never the name of a room */
export const onlySays = (text: string): boolean => { const w = trim(sizes(text.replace(/[-–—:]+/g, " ")), "floor wall floors walls", true); return !!w && w.split(/\s+/).every((x) => re(`${STONE}|${MADE}|${DESIGN}`).test(x) || USUAL.has(root(x)) || SIZE.test(x)); };
/** stone, by its name: "Marble". Not a tile that only looks like it. Nothing: '' */
export function stoneIn(...said: (string | undefined)[]): string {
  for (const t of said) { const m = IS_STONE.exec(String(t || "")); if (m) return /marble|carr|cal|statu|thass|dolom|crema/i.test(m[0]) ? "Marble" : cap1(m[0].toLowerCase().replace(/^(?:natural|jerusalem)\s+/, "").replace(/s$/, "")); }
  return "";
}
/** the words, in pieces: the ones that are stone stand out */
export function pieces(text: string): { t: string; stone: boolean }[] {
  const out: { t: string; stone: boolean }[] = [], all = new RegExp(IS_STONE.source, "giu");
  let at = 0;
  for (const m of text.matchAll(all)) { if (m.index > at) out.push({ t: text.slice(at, m.index), stone: false }); out.push({ t: m[0], stone: true }); at = m.index + m[0].length; }
  if (at < text.length) out.push({ t: text.slice(at), stone: false });
  return out;
}
