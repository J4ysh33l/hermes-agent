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
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" };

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

if (stills) {
  const dir = path.join(OUT, "stills"); fs.mkdirSync(dir, { recursive: true });
  const times = [1.5, 4.6, 6.8, 8.7, 10.3, 12.3, 14.2]; // middle of each shot
  for (const [k, t] of times.entries()) await save(Math.round(t * 30), path.join(dir, `shot${k + 1}.jpg`));
  console.log("stills written to", dir);
} else {
  const dir = path.join(OUT, "frames"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    await save(i, path.join(dir, String(i).padStart(4, "0") + ".jpg"));
    if (i % 30 === 0) console.log(`frame ${i}/${frames}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  // music bed: A-minor pluck arpeggio at 100 BPM eighths + soft bass; two pops (snail reveal, "dead")
  const pluck = "0.22*sin(2*PI*if(lt(mod(floor(t/0.3),8),1),220,if(lt(mod(floor(t/0.3),8),2),261.63,if(lt(mod(floor(t/0.3),8),3),329.63,if(lt(mod(floor(t/0.3),8),4),440,if(lt(mod(floor(t/0.3),8),5),392,if(lt(mod(floor(t/0.3),8),6),329.63,if(lt(mod(floor(t/0.3),8),7),261.63,329.63)))))))*t)*exp(-7*mod(t,0.3))+0.12*sin(2*PI*110*t)*exp(-1.2*mod(t,2.4))";
  const pop = "0.8*sin(2*PI*(1200-5000*t)*t)*exp(-45*t)";
  const wordsT = JSON.parse(fs.readFileSync(path.join(ROOT, "audio/words.json")));
  const deadMs = Math.round((wordsT.at(-1).t + 0.4) * 1000), revealMs = 3650;
  execFileSync("ffmpeg", ["-y", "-v", "error",
    "-framerate", "30", "-i", path.join(dir, "%04d.jpg"),
    "-i", path.join(ROOT, "audio/vo.wav"),
    "-f", "lavfi", "-i", `aevalsrc='${pluck}':s=48000:d=15`,
    "-f", "lavfi", "-i", `aevalsrc='${pop}':s=48000:d=0.12`,
    "-filter_complex",
    "[1:a]aresample=48000,adelay=400:all=1,apad,asplit=2[vo][sc];" +
    "[2:a]volume=0.5,afade=t=out:st=13.6:d=1.2[mus];[mus][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=300[duck];" +
    `[3:a]asplit=2[p1][p2];[p1]adelay=${revealMs}:all=1[a1];[p2]adelay=${deadMs}:all=1[a2];` +
    "[vo][duck][a1][a2]amix=inputs=4:duration=first:normalize=0,atrim=0:15,loudnorm=I=-14:TP=-1[aout]",
    "-map", "0:v", "-map", "[aout]", "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", "17",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", path.join(OUT, "final.mp4")], { stdio: "inherit" });
  console.log("wrote", path.join(OUT, "final.mp4"));
}
await browser.close();
server.close();
