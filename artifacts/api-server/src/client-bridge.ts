/** Explicit bridges for operations previously run in React server components.
 * Do not expose arbitrary module names or generic database execution to clients.
 */
import { Router } from "express";
import { requestContext } from "./compat/request-context";
import { getSession } from "../imported/lib/auth/session";
import * as actions from "../imported/lib/auth/actions";
import { getDb } from "../imported/server/db/client";
import { listPublishedPosts, getPublishedPost } from "../imported/server/services/blog/service";
import serverLoaders from "./server-loaders";

const bridge = Router();
bridge.use(async (req,res,next) => {
  const headers = new Headers();
  for (const [name,value] of Object.entries(req.headers)) {
    if (value) headers.set(name,Array.isArray(value)?value.join(","):value);
  }
  const request = new Request(`${req.protocol}://${req.get("host")}${req.originalUrl}`,{headers});
  const outgoingCookies: string[] = [];
  // Set-Cookie must be sent before response headers are committed.
  const originalWriteHead = res.writeHead.bind(res);
  res.writeHead = ((...args: any[]) => {
    if (outgoingCookies.length) res.append("set-cookie",outgoingCookies);
    return (originalWriteHead as any)(...args);
  }) as typeof res.writeHead;
  requestContext.run({request,outgoingCookies},next);
});
bridge.get("/auth/session/me",async (_req,res) => {
  const session = await getSession();
  res.setHeader("cache-control","private, no-store");
  if (!session) { res.json({session:null}); return; }
  // Explicit allowlist: never expose identity/access tokens, Clerk bindings,
  // or future secret properties added to the server session model.
  const {userId,role,tenantId,name,email,learnerId,lti} = session;
  res.json({session:{userId,role,tenantId,name,email,learnerId,lti}});
});
const allowedActions = new Set([
  "signInWithRole","verifyMfaAction","startWebauthnMfaAction",
  "verifyWebauthnMfaAction","resendMfaAction","acceptInviteWithPassword",
  "signInLearner","signOutAction",
]);
bridge.post("/server-actions/:name",async (req,res) => {
  const origin = req.get("origin");
  const host = req.get("x-forwarded-host")?.split(",")[0]?.trim() ?? req.get("host");
  if (req.get("sec-fetch-site")==="cross-site" || (origin && new URL(origin).host!==host)) {
    res.status(403).json({error:"Cross-origin actions are not allowed."}); return;
  }
  const name = String(req.params.name);
  if (!allowedActions.has(name)) { res.status(404).json({error:"Unknown action."}); return; }
  let args: unknown[];
  try {
    const body = JSON.parse(req.body.toString("utf8"));
    if (!Array.isArray(body.args) || body.args.length>8) throw new Error("Invalid arguments.");
    args = body.args.map((arg:any) => {
      if (!arg || !Array.isArray(arg.__formData)) return arg;
      const form = new FormData();
      for (const pair of arg.__formData) {
        if (!Array.isArray(pair) || pair.length!==2 || pair.some(v=>typeof v!=="string")) throw new Error("Invalid form.");
        form.append(pair[0],pair[1]);
      }
      return form;
    });
  } catch { res.status(400).json({error:"Invalid action arguments."}); return; }
  res.setHeader("cache-control","private, no-store");
  try {
    const action = (actions as any)[name];
    const result = await action(...args);
    res.json({result:result??null});
  } catch (error:any) {
    if (error.location) { res.json({redirect:error.location}); return; }
    req.log.error({err:error,action:name},"Server action failed");
    res.status(503).json({error:"The action could not be completed. Please try again."});
  }
});
bridge.get("/public/blog",async (_req,res) => {
  res.json({posts:await listPublishedPosts(await getDb())});
});
bridge.get("/public/blog/:slug",async (req,res) => {
  const post = await getPublishedPost(await getDb(),String(req.params.slug));
  res.status(post?200:404).json({post});
});
bridge.use(serverLoaders);
export default bridge;
