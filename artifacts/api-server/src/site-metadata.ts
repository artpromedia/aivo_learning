import { Router } from "express";
import robots from "../imported/app/robots";
import sitemap from "../imported/app/sitemap";
import { GET as appleLinks } from "../imported/app/.well-known/apple-app-site-association/route";
import { GET as androidLinks } from "../imported/app/.well-known/assetlinks.json/route";
const router = Router();
const xml = (value: unknown) => String(value).replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"}[c]!));
router.get("/robots.txt",(_req,res)=>{
  const config = robots();
  const rules = Array.isArray(config.rules)?config.rules:[config.rules];
  const lines: string[] = [];
  for (const rule of rules) {
    for (const ua of [rule.userAgent].flat()) lines.push(`User-agent: ${ua}`);
    for (const allow of [rule.allow??[]].flat()) lines.push(`Allow: ${allow}`);
    for (const deny of [rule.disallow??[]].flat()) lines.push(`Disallow: ${deny}`);
  }
  for (const url of [config.sitemap??[]].flat()) lines.push(`Sitemap: ${url}`);
  if (config.host) lines.push(`Host: ${config.host}`);
  res.type("text/plain").send(lines.join("\n")+"\n");
});
router.get("/sitemap.xml",(_req,res)=>{
  const entries = sitemap();
  res.type("application/xml").send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+entries.map(e=>`<url><loc>${xml(e.url)}</loc>${e.lastModified?`<lastmod>${xml(e.lastModified instanceof Date?e.lastModified.toISOString():e.lastModified)}</lastmod>`:""}${e.changeFrequency?`<changefreq>${xml(e.changeFrequency)}</changefreq>`:""}${e.priority!==undefined?`<priority>${e.priority}</priority>`:""}${Object.entries(e.alternates?.languages??{}).map(([lang,url])=>`<xhtml:link rel="alternate" hreflang="${xml(lang)}" href="${xml(url)}"/>`).join("")}</url>`).join("")+"</urlset>");
});
for (const [path,handler] of [
  ["/.well-known/apple-app-site-association",appleLinks],
  ["/.well-known/assetlinks.json",androidLinks],
] as const) router.get(path,async (_req,res)=>{
  const response=await handler();
  response.headers.forEach((v,k)=>res.setHeader(k,v));
  res.status(response.status).send(await response.text());
});
export default router;
