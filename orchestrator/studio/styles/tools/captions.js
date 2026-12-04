// Caption pages for the reels: the same rules as Path 1 (remotion/src/Captions.tsx `pages`), so both paths break
// captions alike. Words are audio/words.json's { w, t, e }. A new page at a sentence end, a pause over 0.35 s, or a
// clause end (2+ words); within a phrase, the cheapest split into pages of 1..most+1 words, where a lone word, a page
// ending on "the"/"of"/"to"…, and an over-long page cost more. Keep in step with Captions.tsx.
const GAP = 0.35;
const HARD = /[.!?।]["')]*$/;
const SOFT = /[,;:—–]["')]*$/;
const WEAK = new Set(["a", "an", "the", "of", "to", "in", "on", "at", "by", "for", "with", "and", "or", "but", "is",
  "my", "your", "our", "its", "their", "this", "that", "from", "as", "ka", "ki", "ke", "ko", "se", "ne", "aur"]);
const bare = (w) => w.w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const end = (w) => w.e ?? w.t;

function phrases(words) {
  const out = [];
  for (const word of words) {
    const phrase = out[out.length - 1], prev = phrase?.[phrase.length - 1];
    const broken = !phrase || word.t - end(prev) > GAP || HARD.test(prev.w) || (SOFT.test(prev.w) && phrase.length >= 2);
    if (broken) out.push([word]); else phrase.push(word);
  }
  return out;
}

function pageCost(phrase, from, size, most) {
  const last = phrase[from + size - 1], final = from + size === phrase.length;
  return 1 + (size === 1 && phrase.length > 1 ? 3 : 0) + (!final && WEAK.has(bare(last)) ? 4 : 0) +
    Math.max(0, size - most) * 2 + 0.3 * (most - Math.min(size, most)) ** 2 - (!final && SOFT.test(last.w) ? 1 : 0);
}

function sizes(phrase, most) {
  const n = phrase.length, best = Array.from({ length: n + 1 }, () => ({ cost: Infinity, size: 0 }));
  best[n] = { cost: 0, size: 0 };
  for (let from = n - 1; from >= 0; from--) {
    for (let size = 1; size <= Math.min(most + 1, n - from); size++) {
      const cost = pageCost(phrase, from, size, most) + best[from + size].cost;
      if (cost < best[from].cost) best[from] = { cost, size };
    }
  }
  const out = [];
  for (let at = 0; at < n; at += best[at].size) out.push(best[at].size);
  return out;
}

// [[word, …], …]: the narration in caption pages of about `most` words
export function pages(words, most = 3) {
  return phrases(words).flatMap((phrase) => { let at = 0; return sizes(phrase, most).map((s) => phrase.slice(at, (at += s))); });
}

// the page on screen at voice time `t` (shown from its first word until the next page, or 0.6 s after it ends)
export function pageAt(all, t) {
  const i = all.findIndex((p, n) => t >= p[0].t && t < (all[n + 1]?.[0].t ?? end(p[p.length - 1]) + 0.6));
  return i < 0 ? null : all[i];
}
