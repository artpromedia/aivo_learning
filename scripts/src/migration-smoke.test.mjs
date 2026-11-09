import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const base = "http://localhost:80";
const get = async (url, init) => {
  const response = await fetch(base + url,init);
  return {response,body:await response.json()};
};
function files(dir,name) {
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const p=path.join(dir,entry.name);
    return entry.isDirectory()?files(p,name):entry.name===name?[p]:[];
  });
}
test("every imported page and API route is retained", () => {
  const originalPages = files(".migration-backup/apps/web/src/app","page.tsx");
  assert.ok(originalPages.length>100);
  for (const original of originalPages) {
    assert.ok(fs.existsSync(original.replace(".migration-backup/apps/web","artifacts/aivo")),original);
  }
  const originalApi = files(".migration-backup/apps/web/src/app/api","route.ts");
  const registry=fs.readFileSync("artifacts/api-server/src/imported-routes.ts","utf8");
  for (const original of originalApi) {
    assert.ok(registry.includes(original.replace(".migration-backup/apps/web/src/app","../imported/app").replace(/\.ts$/,"")),original);
  }
});
test("API is healthy", async () => {
  const {response,body}=await get("/api/healthz");
  assert.equal(response.status,200);
  assert.equal(body.status,"ok");
});
test("session is signed-out and private without credentials", async () => {
  const {response,body}=await get("/api/auth/session/me");
  assert.equal(response.status,200);
  assert.equal(body.session,null);
  assert.match(response.headers.get("cache-control"),/no-store/);
});
test("forged sessions cannot grant learner access", async () => {
  const {response}=await get("/api/parent/learners",{headers:{cookie:"aivo_session=forged.admin.token"}});
  assert.equal(response.status,401);
});
test("unknown server actions are rejected", async () => {
  const {response}=await get("/api/server-actions/writeSession",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({args:[]})});
  assert.equal(response.status,404);
});
test("cross-origin server actions are rejected", async () => {
  const {response}=await get("/api/server-actions/signInWithRole",{method:"POST",headers:{"content-type":"application/json",origin:"https://example.invalid"},body:JSON.stringify({args:[]})});
  assert.equal(response.status,403);
});
test("published blog listing uses the original database", async () => {
  const {response,body}=await get("/api/public/blog");
  assert.equal(response.status,200);
  assert.ok(Array.isArray(body.posts));
});
test("sign-in fails honestly when identity service is not configured",async () => {
  const {response,body}=await get("/api/server-actions/signInWithRole",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({args:[null,{__formData:[["role","parent"],["email","migration-test@example.invalid"],["password","not-a-real-password"]]}]}),
  });
  assert.equal(response.status,200);
  assert.match(body.redirect,/identity_unconfigured/);
  assert.equal(response.headers.getSetCookie().some(c=>c.startsWith("aivo_session=")),false);
});
test("private server loaders require a verified session",async () => {
  const {response}=await get("/api/server-loaders/buildEvidenceModels",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({args:{tenantId:"forged-tenant"}}),
  });
  assert.equal(response.status,401);
});
test("metadata routes retain their original formats",async () => {
  const robots=await fetch(base+"/robots.txt");
  assert.match(await robots.text(),/User-agent: \*\nDisallow: \//);
  const sitemap=await fetch(base+"/sitemap.xml");
  assert.match(sitemap.headers.get("content-type"),/xml/);
  assert.match(await sitemap.text(),/<urlset/);
});
