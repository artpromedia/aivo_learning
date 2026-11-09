// One-time vendor fetch for deterministic prototype reference capture.
//
// The design-handoff prototypes load React/ReactDOM/Babel from unpkg and
// fonts from Google Fonts. Reference screenshots must not depend on live
// CDNs, so this script freezes those assets into ./vendor/ plus a
// url-map.json consumed by capture-references.mjs route interception.
//
// Run (needs network):  node fetch-vendor.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const vendorDir = path.join(here, "vendor");
mkdirSync(vendorDir, { recursive: true });

const CHROME_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const SCRIPTS = [
  "https://unpkg.com/react@18.3.1/umd/react.production.min.js",
  "https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js",
  "https://unpkg.com/@babel/standalone@7.29.0/babel.min.js",
];

const FONT_CSS = [
  "https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800&family=Inter:wght@400;500;600;700&display=swap",
  "https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap",
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap",
];

const map = {}; // absolute URL -> { file, contentType }

function nameFor(url, ext) {
  const h = createHash("sha256").update(url).digest("hex").slice(0, 12);
  return `${h}${ext}`;
}

async function fetchBin(url, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

for (const url of SCRIPTS) {
  const buf = await fetchBin(url);
  const file = nameFor(url, ".js");
  writeFileSync(path.join(vendorDir, file), buf);
  map[url] = { file, contentType: "application/javascript" };
  console.log("script", url, "->", file, buf.length);
}

for (const cssUrl of FONT_CSS) {
  // Chrome UA so Google serves woff2 sources.
  let css = (await fetchBin(cssUrl, { "user-agent": CHROME_UA })).toString("utf8");
  const fontUrls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g)].map((m) => m[1]);
  for (const fu of new Set(fontUrls)) {
    if (!map[fu]) {
      const buf = await fetchBin(fu);
      const file = nameFor(fu, ".woff2");
      writeFileSync(path.join(vendorDir, file), buf);
      map[fu] = { file, contentType: "font/woff2" };
      console.log("font", fu.slice(0, 80), "->", file, buf.length);
    }
  }
  const file = nameFor(cssUrl, ".css");
  writeFileSync(path.join(vendorDir, file), css);
  map[cssUrl] = { file, contentType: "text/css" };
  console.log("css", cssUrl.slice(0, 80), "->", file);
}

writeFileSync(path.join(vendorDir, "url-map.json"), JSON.stringify(map, null, 2) + "\n");
console.log("wrote url-map.json with", Object.keys(map).length, "entries");
