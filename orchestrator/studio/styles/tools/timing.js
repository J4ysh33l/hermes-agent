// Script-line references → video seconds, shared by every reel scene (browser) and tools/mix.mjs (node).
//
// audio/words.json: [{ w, t, e, line, i }] — the script's own words (spelling and punctuation as written) with
// start/end seconds in the voice track, the script line id (script.json) and the word's index in that line.
// A reference names a place in the script, never a word index into the whole video, so rewording one line only
// moves what is in that line:
//   { "line": "l4" }                       the line's first word
//   { "line": "l4", "word": 5 }            its 6th word (0-based)
//   { "line": "l4", "word": "silent" }     that word in the line (case and punctuation ignored; "nth": 2 for the
//                                          second one). Words added or cut elsewhere in the line do not move it,
//                                          and a reworded line without it fails loudly instead of landing elsewhere.
//   { "line": "l4", "word": 5, "offset": -0.9, "edge": "end" }   0.9 s before that word ends
//   12.5                                   a plain video time in seconds (e.g. demos without a voice)
//   null / undefined                       the start of the video
// Video time = voice time + voOffset (the voice starts voOffset seconds into the video).
export function refTime(words, ref, voOffset = 0) {
  if (ref == null) return 0;
  if (typeof ref === 'number') return ref;
  const word = ref.word ?? 0;
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9']/g, '');
  const w = typeof word === 'string'
    ? words.filter((x) => x.line === ref.line && norm(x.w) === norm(word))[(ref.nth ?? 1) - 1]
    : words.find((x) => x.line === ref.line && x.i === word);
  if (!w) {
    if (typeof word === 'string' && words.some((x) => x.line === ref.line)) {
      throw new Error(`no word "${word}" in line "${ref.line}": ${words.filter((x) => x.line === ref.line).map((x) => x.w).join(' ')}`);
    }
    const have = [...new Set(words.map((x) => x.line))].join(', ');
    throw new Error(`no word ${word} in line "${ref.line}" (lines: ${have || 'none: audio/words.json has no line ids'})`);
  }
  return (ref.edge === 'end' ? w.e ?? w.t : w.t) + voOffset + (ref.offset ?? 0);
}

// The end of the narration in video time (the last word's end, else its start).
export function voiceEnd(words, voOffset = 0) {
  const w = words.at(-1);
  return w ? (w.e ?? w.t) + voOffset : 0;
}
