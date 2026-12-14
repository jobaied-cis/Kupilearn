/**
 * Caveman — token-slimming prompt compressor.
 *
 * Rewrites verbose instructions and context into "caveman" style: drops
 * articles, filler words and polite padding, shortens common phrases, and
 * collapses whitespace, while never touching numbers, negations, math
 * symbols, quoted text or Bengali script (meaning must survive). Applied to
 * internal instruction blocks and retrieved context — never to text shown to
 * students.
 */
const FILLER = new Set(
  "a,an,the,very,really,just,basically,actually,simply,quite,please,kindly,certainly,definitely,that,which"
    .split(","),
);

const PHRASES: [RegExp, string][] = [
  [/\bin order to\b/gi, "to"],
  [/\bmake sure (that )?/gi, "ensure "],
  [/\bfor example\b/gi, "e.g."],
  [/\bsuch as\b/gi, "e.g."],
  [/\bas well as\b/gi, "and"],
  [/\bat this point in time\b/gi, "now"],
  [/\bdue to the fact that\b/gi, "because"],
  [/\bis able to\b/gi, "can"],
  [/\bare able to\b/gi, "can"],
  [/\bit is important to\b/gi, "must"],
  [/\byou should\b/gi, "must"],
  [/\bstep by step\b/gi, "stepwise"],
  [/\bin addition\b/gi, "also"],
  [/\bwith respect to\b/gi, "about"],
];

const PROTECTED = /^(not|no|never|without|don't|doesn't|isn't|aren't|can't|cannot|must)$/i;

export function cavemanCompress(text: string): string {
  // Keep quoted spans untouched.
  const parts = text.split(/("[^"]*")/g);
  return parts
    .map((part) => {
      if (part.startsWith('"') && part.endsWith('"')) return part;
      let out = part;
      for (const [re, rep] of PHRASES) out = out.replace(re, rep);
      out = out
        .split(/(\s+)/)
        .filter((tok) => {
          const word = tok.replace(/[^A-Za-z']/g, "");
          if (!word || PROTECTED.test(word)) return true;
          return !FILLER.has(word.toLowerCase());
        })
        .join("");
      return out.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/\n{3,}/g, "\n\n");
    })
    .join("")
    .trim();
}
