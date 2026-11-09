import { Router } from "express";
import { Readable } from "node:stream";
import { NextRequest } from "./compat/server";
import { requestContext } from "./compat/request-context";
import { importedRoutes } from "./imported-routes";

const router = Router();
for (const route of importedRoutes) {
  router.all(route.pattern, async (req,res) => {
    try {
      const module = await route.load();
      const handler = module[req.method];
      if (!handler) {
        res.setHeader("allow", Object.keys(module).filter(k=>/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(k)).join(", "));
        res.status(405).end();
        return;
      }
      const headers = new Headers();
      for (const [name,value] of Object.entries(req.headers)) {
        if (value) headers.set(name,Array.isArray(value)?value.join(","):value);
      }
      const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
      const request = new NextRequest(url,{
        method:req.method,
        headers,
        ...(!["GET","HEAD"].includes(req.method) && req.body?.length ? {body:req.body} : {}),
      });
      const outgoingCookies: string[] = [];
      const params = Object.fromEntries(Object.entries(req.params).map(([k,v])=>[k,Array.isArray(v)?v.join("/"):v]));
      const response: Response = await requestContext.run({request,outgoingCookies},()=>handler(request,{params:Promise.resolve(params)}));
      if (!(response instanceof Response)) throw new Error("Route returned an invalid response.");
      res.status(response.status);
      response.headers.forEach((v,k)=>{ if(k!=="set-cookie") res.setHeader(k,v); });
      const allCookies = [...response.headers.getSetCookie(),...outgoingCookies];
      if (allCookies.length) res.setHeader("set-cookie",allCookies);
      if (response.body) Readable.fromWeb(response.body as any).pipe(res);
      else res.end();
    } catch (error: any) {
      if (error.location) { res.redirect(error.status??307,error.location); return; }
      req.log.error({route:route.pattern,err:error},"Imported API request failed");
      res.status(error.status??503).json({status:"error",error:{code:"SERVICE_UNAVAILABLE",message:"This service is currently unavailable. Please try again later."}});
    }
  });
}
export default router;
