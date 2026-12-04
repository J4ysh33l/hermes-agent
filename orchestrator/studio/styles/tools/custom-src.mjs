// The custom modules a shots.json names ("custom": {name: {kind, file, brief, fallback}}), read from the job's folder
// and turned into init scripts: each one sets window.__CUSTOM_BUILD[name] to its build function before the page runs
// (one script each, so a syntax error loses only that module; the page then uses its fallback). reel/custom.py has
// already refused anything that reaches outside the page; the browser also blocks every request that is not a file
// (block(page) below), so a module can neither fetch nor send anything.
import fs from 'node:fs';
import path from 'node:path';

const NAME = /^[a-z][A-Za-z0-9]{0,31}$/;

// [{name, script}] for doc.custom (files relative to data; missing files are skipped: the page falls back)
export function customScripts(data, shotsText) {
  let doc;
  try { doc = JSON.parse(shotsText); } catch { return []; }
  const out = [];
  for (const [name, c] of Object.entries(doc?.custom || {})) {
    if (!NAME.test(name)) continue;
    const file = path.resolve(data, c?.file || `custom/${name}.js`);
    if (!file.startsWith(path.resolve(data) + path.sep) || !fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8').replace(/export\s+default\s+function(\s+\w+)?\s*\(/, 'return function$1(');
    out.push({ name, src, script: `(window.__CUSTOM_BUILD ||= {})[${JSON.stringify(name)}] = (function () {\n${src}\n})();` });
  }
  return out;
}

export async function addCustom(page, data, shotsText) {
  for (const { script } of customScripts(data, shotsText)) await page.addInitScript(script);
}

// only file:// requests (the page, its modules, fonts): no network for any page that may run custom code
export async function block(page) {
  await page.route('**/*', (r) => (r.request().url().startsWith('file:') || r.request().url().startsWith('data:') ? r.continue() : r.abort()));
}
