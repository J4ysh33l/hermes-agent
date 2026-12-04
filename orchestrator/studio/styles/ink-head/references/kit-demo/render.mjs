// Usage: node render.mjs            -> full render to out/final.mp4
//        node render.mjs --stills   -> one still per shot into out/stills/
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "out");
const stills = process.argv.includes("--stills");
const TYPES = { ".wav": "audio/wav", ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" };

const server = http.createServer((req, res) => {
  const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split("?")[0])));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const url = `http://localhost:${server.address().port}/index.html`;

// shortcut: reuses an already-cached Chromium build; set CHROME to override, or run `npx playwright install chromium`
const CHROME = process.env.CHROME || path.join(process.env.LOCALAPPDATA, "ms-playwright/chromium-1248/chrome-win64/chrome.exe");
const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
page.on("console", (m) => m.type() === "error" && console.error("[page]", m.text()));
page.on("pageerror", (e) => console.error("[pageerror]", e.message));
await page.goto(url);
console.log("WebGL renderer:", await page.evaluate(() => window.ready));
const frames = await page.evaluate(() => window.FRAMES);

const save = async (i, file) => {
  const data = await page.evaluate((i) => window.grabFrame(i), i);
  fs.writeFileSync(file, Buffer.from(data.split(",")[1], "base64"));
};

const META = await page.evaluate(() => window.META);
if (stills) {
  const dir = path.join(OUT, "stills"); fs.mkdirSync(dir, { recursive: true });
  const times = [...META.shots.map((s) => (s.start + s.end) / 2), META.T.silent + 0.9, META.T.ran + 0.35];
  for (const [k, t] of times.entries()) await save(Math.round(t * 30), path.join(dir, `still${k + 1}.jpg`));
  console.log("stills written to", dir);
} else {
  const dir = path.join(OUT, "frames"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    await save(i, path.join(dir, String(i).padStart(4, "0") + ".jpg"));
    if (i % 30 === 0) console.log(`frame ${i}/${frames}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  // SFX only, no music (v2/v3 are almost music-free): canary trill until it goes silent, whoosh on the whip-pan,
  // low sting on the shock cut, clang when the pick lands, rumble under the explanation, faint mine room tone.
  const { T, shots, duration: D } = META, ms = (t) => Math.max(0, Math.round(t * 1000));
  const sfx = [
    [`aevalsrc='0.5*sin(2*PI*3300*t+5*sin(2*PI*32*t))*exp(-16*mod(t,0.31))*lt(mod(t,1.7),1.05)':s=48000:d=${T.silent.toFixed(2)}`, "volume=0.16,afade=t=out:st=" + (T.silent - 0.06).toFixed(2) + ":d=0.06", 0],
    ["anoisesrc=c=pink:d=0.4:r=48000", "highpass=f=600,lowpass=f=5000,afade=t=in:d=0.15,afade=t=out:st=0.2:d=0.2,volume=0.9", shots[2].start - 0.12],
    ["aevalsrc='0.8*sin(2*PI*(160-90*t)*t)*exp(-5*t)':s=48000:d=0.7", "volume=1", shots[3].start],
    ["aevalsrc='0.35*(sin(2*PI*620*t)+0.6*sin(2*PI*1490*t)+0.4*sin(2*PI*2710*t))*exp(-9*t)':s=48000:d=0.8", "volume=1", T.drop + 0.36],
    [`anoisesrc=c=brown:d=${(D - shots[4].start).toFixed(2)}:r=48000`, "lowpass=f=140,afade=t=in:d=1.2,volume=1.6", shots[4].start],
    [`anoisesrc=c=brown:d=${D}:r=48000`, "lowpass=f=300,volume=0.12", 0],
  ];
  const ins = sfx.flatMap(([src]) => ["-f", "lavfi", "-i", src]);
  const fx = sfx.map(([, f, t], k) => `[${k + 2}:a]${f},adelay=${ms(t)}:all=1,apad[s${k}]`).join(";");
  execFileSync("ffmpeg", ["-y", "-v", "error",
    "-framerate", "30", "-i", path.join(dir, "%04d.jpg"),
    "-i", path.join(ROOT, "audio/vo.wav"), ...ins,
    "-filter_complex",
    `[1:a]aresample=48000,adelay=300:all=1,apad[vo];${fx};` +
    `[vo]${sfx.map((_, k) => `[s${k}]`).join("")}amix=inputs=${sfx.length + 1}:duration=first:normalize=0,atrim=0:${D},loudnorm=I=-14:TP=-1[aout]`,
    "-map", "0:v", "-map", "[aout]", "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", "17",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", path.join(OUT, "final.mp4")], { stdio: "inherit" });
  console.log("wrote", path.join(OUT, "final.mp4"));
}
await browser.close();
server.close();
