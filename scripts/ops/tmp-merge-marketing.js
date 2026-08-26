// One-shot: deep-merge the marketing GTM message pack into en.json (zip wins on leaves).
const fs = require("fs");
const zip = JSON.parse(fs.readFileSync("scripts/ops/tmp-w1proto/design_handoff_marketing_gtm/code/apps/web/messages/en.marketing.json", "utf8"));
const enPath = "apps/web/messages/en.json";
const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
function merge(dst, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === "object" && !Array.isArray(v) && dst[k] && typeof dst[k] === "object" && !Array.isArray(dst[k])) merge(dst[k], v);
    else dst[k] = v;
  }
}
merge(en.marketing, zip.marketing);
fs.writeFileSync(enPath, JSON.stringify(en, null, 2) + "\n");
const flat = (o) => Object.values(o).reduce((n, v) => n + (v && typeof v === "object" ? flat(v) : 1), 0);
console.log("merged; marketing leaf count now", flat(en.marketing));
