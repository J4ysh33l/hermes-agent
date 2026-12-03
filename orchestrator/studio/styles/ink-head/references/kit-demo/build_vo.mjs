// Joins audio/s_N.wav (trimmed to speech) with story.json gaps -> audio/vo.wav + audio/words.json [{w, t}]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const A = (f) => path.join(ROOT, "audio", f);
const story = JSON.parse(fs.readFileSync(path.join(ROOT, "story.json")));
const sapi = JSON.parse(fs.readFileSync(A("sapi.json"), "utf8").replace(/^﻿/, ""));
const SAPI_SCALE = 16000 / 22050; // SAPI AudioPosition assumes 16 kHz; our wavs are 22.05 kHz (measured: comma pauses line up at 0.73x)

const speechSpan = (wav) => {
  const log = spawnSync("ffmpeg", ["-v", "info", "-i", wav, "-af", "silencedetect=n=-40dB:d=0.1", "-f", "null", "-"]).stderr.toString();
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]);
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  const s = starts[0] === 0 ? ends[0] : 0;
  const e = starts.at(-1) > s ? starts.at(-1) : +log.match(/time=00:00:([\d.]+)/g).at(-1).split(":").at(-1);
  return [Math.max(0, s - 0.02), e + 0.06];
};

const words = [], inputs = [], filters = [];
let t = 0;
sapi.forEach((sent, i) => {
  const [s, e] = speechSpan(A(`s_${i}.wav`));
  const shown = story.sentences[i].split(/\s+/); // caption text keeps punctuation
  if (shown.length !== sent.length) throw new Error(`sentence ${i}: ${shown.length} words vs ${sent.length} SAPI events`);
  sent.forEach((w, k) => words.push({ w: shown[k], t: +(t + Math.max(0, w.ms / 1000 * SAPI_SCALE - s)).toFixed(3) }));
  const gap = story.gaps[i] ?? 0;
  inputs.push("-i", A(`s_${i}.wav`));
  filters.push(`[${i}:a]atrim=${s}:${e},asetpts=N/SR/TB,apad=pad_dur=${gap}[a${i}]`);
  t += e - s + gap;
});
execFileSync("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex",
  filters.join(";") + ";" + sapi.map((_, i) => `[a${i}]`).join("") + `concat=n=${sapi.length}:v=0:a=1,aresample=48000[o]`,
  "-map", "[o]", A("vo.wav")]);
fs.writeFileSync(A("words.json"), JSON.stringify(words));
console.log(`vo.wav ${t.toFixed(2)} s, ${words.length} words`);
