// Sound design + mix for the ink-head demo (ported from the kit's render.mjs): SFX only, no music. Canary trill until it
// goes silent, whoosh on the whip-pan, low sting on the shock cut, clang when the pick lands, rumble under the
// explanation, faint mine room tone; voice dry and up front; loudnorm to -14 LUFS / -1 dBTP.
//   node mix.mjs <silent.mp4> <out.mp4>      (reads audio/vo.wav + audio/words.json next to this file)
// Event times come from the word times with the same indices scene.js uses, so any voice lines up.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), [, , silent, out] = process.argv;
fs.mkdirSync(path.join(dir, 'audio/sfx'), { recursive: true }); // made here, never by hand (gitignored)
const W = JSON.parse(fs.readFileSync(path.join(dir, 'audio/words.json'), 'utf8'));
const VO = 0.3, at = (k) => W[k].t + VO;
const D = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', silent]).toString();
const T = { silent: at(25) + 0.25, drop: at(27) + 0.1 }, shots = [0, at(11), at(19), at(26), at(31)];
const ms = (t) => Math.max(0, Math.round(t * 1000));
const sfx = [
  [`aevalsrc='0.5*sin(2*PI*3300*t+5*sin(2*PI*32*t))*exp(-16*mod(t,0.31))*lt(mod(t,1.7),1.05)':s=48000:d=${T.silent.toFixed(2)}`, 'volume=0.16,afade=t=out:st=' + (T.silent - 0.06).toFixed(2) + ':d=0.06', 0],
  ['anoisesrc=c=pink:d=0.4:r=48000', 'highpass=f=600,lowpass=f=5000,afade=t=in:d=0.15,afade=t=out:st=0.2:d=0.2,volume=0.9', shots[2] - 0.12],
  ["aevalsrc='0.8*sin(2*PI*(160-90*t)*t)*exp(-5*t)':s=48000:d=0.7", 'volume=1', shots[3]],
  ["aevalsrc='0.35*(sin(2*PI*620*t)+0.6*sin(2*PI*1490*t)+0.4*sin(2*PI*2710*t))*exp(-9*t)':s=48000:d=0.8", 'volume=1', T.drop + 0.36],
  [`anoisesrc=c=brown:d=${(D - shots[4]).toFixed(2)}:r=48000`, 'lowpass=f=140,afade=t=in:d=1.2,volume=1.6', shots[4]],
  [`anoisesrc=c=brown:d=${D}:r=48000`, 'lowpass=f=300,volume=0.12', 0],
];
const ins = sfx.flatMap(([src]) => ['-f', 'lavfi', '-i', src]);
const fx = sfx.map(([, f, t], k) => `[${k + 2}:a]${f},adelay=${ms(t)}:all=1,apad[s${k}]`).join(';');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', path.join(dir, 'audio/vo.wav'), ...ins, '-filter_complex',
  `[1:a]aresample=48000,adelay=${ms(VO)}:all=1,apad[vo];${fx};` +
  `[vo]${sfx.map((_, k) => `[s${k}]`).join('')}amix=inputs=${sfx.length + 1}:duration=first:normalize=0,atrim=0:${D},loudnorm=I=-14:TP=-1[aout]`,
  '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', out], { stdio: 'inherit' });
console.log('mixed', out);
