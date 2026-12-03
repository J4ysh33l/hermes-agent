// Sound design + mix for any reel, from data: node tools/mix.mjs <reel-dir> <silent.mp4> <out.mp4>
//
// <reel-dir>/shots.json carries the sounds as a list (top level "sfx", and/or "sfx" on any shot):
//   { "kind": "boom", "at": {"line": "l4", "word": 7}, "offset": 0, "gain": 0.9 }
//   { "kind": "drone", "until": {"line": "l12", "word": 4}, "swell": {"at": {...}, "gain": 1.6}, "gain": 0.32 }
//   { "kind": "rumble", "at": {"line": "l6"}, "until": "end" }
// "at"/"until" are script-line references (tools/timing.js); "at" defaults to the start, "until" to the kind's own
// length ("end" = the end of the video). Beds (drone, trill, rumble, roomtone) last from "at" to "until".
// Every sound is synthesised with ffmpeg (no files, no licences). The voice (audio/vo.wav) starts at shots.json
// "voOffset"; the mix is brought to -14 LUFS / -1 dBTP ("mix": {"lra": 11} sets loudnorm's range).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { refTime } from './timing.js';

const R = 48000;
const stereo = (g) => g.replace(/\[out0\]$/, ',aformat=channel_layouts=stereo[out0]'); // roblox's hits were -ac 2; ink's stay mono
// kind → (duration of a bed, options) → a lavfi source graph ending in [out0]. One-shots ignore the duration.
export const KINDS = {
  // roblox-cinematic (was mix.sh)
  drone: (d, o) => `aevalsrc='0.30*sin(2*PI*55*t)*(0.65+0.35*sin(2*PI*0.23*t))+0.22*sin(2*PI*82.41*t+0.4*sin(2*PI*0.11*t))+0.10*sin(2*PI*110.6*t)*(0.5+0.5*sin(2*PI*0.5*t))+0.05*sin(2*PI*164.8*t)|0.30*sin(2*PI*55.3*t)*(0.65+0.35*sin(2*PI*0.21*t))+0.22*sin(2*PI*82.2*t)+0.10*sin(2*PI*110*t)*(0.5+0.5*cos(2*PI*0.5*t))+0.05*sin(2*PI*165.2*t):s=${R}:d=${d}',lowpass=f=700,afade=t=in:d=1.2` +
    (o.swellAt != null ? `,volume='if(gt(t,${o.swellAt.toFixed(3)}),${o.swellGain},1)':eval=frame` : '') + '[out0]',
  whoosh: () => stereo(`anoisesrc=d=1.1:c=pink:r=${R}:a=0.6,highpass=f=300,lowpass=f=5000,afade=t=in:d=0.85:curve=exp,afade=t=out:st=0.85:d=0.25[out0]`),
  boom: () => stereo(`sine=f=46:d=2.2:r=${R},volume=1.0,afade=t=out:st=0.05:d=2.1:curve=exp[a];anoisesrc=d=0.25:c=brown:r=${R}:a=0.9,lowpass=f=180,afade=t=out:d=0.25[b];[a][b]amix=2:normalize=0[out0]`),
  thump: () => stereo(`sine=f=58:d=0.22:r=${R},afade=t=in:d=0.01,afade=t=out:st=0.03:d=0.19:curve=exp,volume=1.6[out0]`),
  hit: () => stereo(`sine=f=38:d=3:r=${R},afade=t=out:st=0.05:d=2.9:curve=exp,volume=1.3[a];anoisesrc=d=0.5:c=white:r=${R}:a=0.5,highpass=f=2000,afade=t=out:d=0.5:curve=exp,volume=0.5[b];[a][b]amix=2:normalize=0[out0]`),
  // ink-head (was mix.cjs, from the kit's render.mjs)
  trill: (d) => `aevalsrc='0.5*sin(2*PI*3300*t+5*sin(2*PI*32*t))*exp(-16*mod(t,0.31))*lt(mod(t,1.7),1.05)':s=${R}:d=${d},afade=t=out:st=${Math.max(0, d - 0.06).toFixed(3)}:d=0.06[out0]`,
  whip: () => `anoisesrc=c=pink:d=0.4:r=${R},highpass=f=600,lowpass=f=5000,afade=t=in:d=0.15,afade=t=out:st=0.2:d=0.2[out0]`,
  sting: () => `aevalsrc='0.8*sin(2*PI*(160-90*t)*t)*exp(-5*t)':s=${R}:d=0.7[out0]`,
  clang: () => `aevalsrc='0.35*(sin(2*PI*620*t)+0.6*sin(2*PI*1490*t)+0.4*sin(2*PI*2710*t))*exp(-9*t)':s=${R}:d=0.8[out0]`,
  rumble: (d) => `anoisesrc=c=brown:d=${d}:r=${R},lowpass=f=140,afade=t=in:d=1.2[out0]`,
  roomtone: (d) => `anoisesrc=c=brown:d=${d}:r=${R},lowpass=f=300[out0]`,
};
export const BEDS = new Set(['drone', 'trill', 'rumble', 'roomtone']);

export function plan(doc, words, videoSeconds) {
  const vo = doc.voOffset ?? 0, list = [...(doc.sfx || []), ...(doc.shots || []).flatMap((s) => s.sfx || [])];
  return list.map((e, n) => {
    if (!KINDS[e.kind]) throw new Error(`sfx ${n}: unknown kind "${e.kind}" (have ${Object.keys(KINDS).join(', ')})`);
    const where = (ref) => { try { return refTime(words, ref, vo); } catch (err) { throw new Error(`sfx ${n} (${e.kind}): ${err.message}`); } };
    const start = Math.max(0, where(e.at) + (e.offset ?? 0));
    const end = e.until === 'end' || (e.until == null && BEDS.has(e.kind)) ? videoSeconds : e.until != null ? where(e.until) : null;
    const d = end != null ? +(end - start).toFixed(3) : 0;
    const swellAt = e.swell ? where(e.swell.at) - start : null;
    return { kind: e.kind, start, d, gain: e.gain ?? 1, graph: KINDS[e.kind](d, { swellAt, swellGain: e.swell?.gain ?? 1 }) };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, silent, out] = process.argv.slice(2).map((p) => path.resolve(p));
  const doc = JSON.parse(fs.readFileSync(path.join(dir, 'shots.json'), 'utf8'));
  const words = JSON.parse(fs.readFileSync(path.join(dir, 'audio/words.json'), 'utf8'));
  const D = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', silent]).toString();
  const sfx = plan(doc, words, D), ms = (t) => Math.max(0, Math.round(t * 1000));
  const ins = sfx.flatMap((e) => ['-f', 'lavfi', '-i', e.graph]);
  const fx = sfx.map((e, k) => `[${k + 2}:a]volume=${e.gain},adelay=${ms(e.start)}:all=1,apad[s${k}]`).join(';');
  const lra = doc.mix?.lra ? `:LRA=${doc.mix.lra}` : '';
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', path.join(dir, 'audio/vo.wav'), ...ins, '-filter_complex',
    `[1:a]aresample=${R},adelay=${ms(doc.voOffset ?? 0)}:all=1,apad[vo]` + (fx ? `;${fx}` : '') + ';' +
    `[vo]${sfx.map((_, k) => `[s${k}]`).join('')}amix=inputs=${sfx.length + 1}:duration=first:normalize=0,atrim=0:${D},loudnorm=I=-14:TP=-1${lra},aresample=${R}[aout]`,
    '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', String(R), '-shortest', out], { stdio: 'inherit' });
  console.log('mixed', out, sfx.map((e) => `${e.kind}@${e.start.toFixed(2)}`).join(' '));
}
