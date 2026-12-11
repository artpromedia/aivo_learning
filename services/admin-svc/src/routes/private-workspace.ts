import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Database } from "@aivo/db";
import { Permission } from "@aivo/security";
import {
  platformViewListQuerySchema, platformWorkspaceQuerySchema, platformWorkspaceEditSchema,
  platformDeleteViewSchema, platformProofHeadersSchema,
} from "@aivo/admin-contracts";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { controlActor, controlAssignment } from "../lib/control-plane.js";
import { beforeDeadline } from "../lib/notice-scope.js";
import {
  PrivateWorkspaceError, authorize, binding, check, mayUseViews, tenantView, type Change, type Owner,
} from "../lib/private-workspace.js";
import { workspaceStore } from "../lib/private-workspace-store.js";

type Route = "views"|"workspace"|"save"|"remove"|"edit";
const operations = {
  preferences:"workspace.preferences.set",pin:"workspace.pin.set",
  recent:"workspace.recent.record",clear:"workspace.recent.clear",
} as const;

function parseCommand(route: Route, req: FastifyRequest): Change | undefined {
  if (route==="views" || route==="workspace") return;
  check(!req.url.includes("?"),422,"unexpected_query");
  if (route==="save") return {action:"workspace.view.save",view:tenantView(req.body)};
  if (route==="remove") {
    const parsed=platformDeleteViewSchema.safeParse(req.params);
    check(parsed.success,422,"invalid_view");
    return {action:"workspace.view.remove",viewId:parsed.data.viewId};
  }
  const parsed=platformWorkspaceEditSchema.safeParse(req.body);
  check(parsed.success,422,"invalid_edit");
  return {action:operations[parsed.data.action],edit:parsed.data};
}

export function privateHeaders(command:Change,headers:FastifyRequest["headers"]) {
  const create="view" in command && !command.view.id;
  const match=headers["if-match"];
  const version=typeof match==="string" ? /^"(0|[1-9][0-9]{0,8})"$/.exec(match)?.[1] : undefined;
  check(create ? match===undefined : !!version, 412,"revision_required");
  const proof=platformProofHeadersSchema.safeParse({idempotencyKey:headers["idempotency-key"],expectedVersion:version ?? "0"});
  check(proof.success,422,"idempotency_required");
  return {key:proof.data.idempotencyKey,revision:Number(proof.data.expectedVersion)};
}

// The shared namespace, policy table and default-off bootstrap gate run first.
// No owner identity, environment, staff context or grants come from request data.
export function registerPrivateWorkspace(app:FastifyInstance,db:Database) {
  const handle=(route:Route)=>async(req:FastifyRequest,reply:FastifyReply)=>{
    const until=Date.now()+1000;
    try {
      const actor=controlActor(req);
      check(actor.has(Permission.PlatformRead) && !actor.tenantId);
      const env=process.env.AIVO_DEPLOYMENT_ENV ?? process.env.AIVO_ENV;
      check(env && /^[A-Za-z0-9_-]{1,64}$/.test(env),503,"workspace_unconfigured");
      if(route!=="save" && route!=="edit") {
        check(req.body===undefined && !req.headers["transfer-encoding"] &&
          Number(req.headers["content-length"] ?? 0)===0,422,"unexpected_body");
      }
      const command=parseCommand(route,req);
      const query=route==="views" ? platformViewListQuerySchema.safeParse(req.query) :
        platformWorkspaceQuerySchema.safeParse(req.query);
      check(query.success && (!query.data.surface || query.data.surface==="tenants"),422,"invalid_query");
      const input=query.data;
      const current=async():Promise<Owner>=>{
        const proof=await beforeDeadline(controlAssignment(req),until);
        check(proof && proof.staffId===actor.sub && proof.id===proof.context.assignment.id &&
          proof.epoch===proof.context.principal.epoch,503,"workspace_unconfigured");
        const owner={env,actor,context:proof.context};
        authorize(owner,command);
        return owner;
      };
      const owner=await current();
      const response=await beforeDeadline(db.transaction(async tx=>{
        check(Date.now()<until,503,"deadline");
        const store=await workspaceStore(tx,owner,req.id);
        const result=await (async()=>{
          if(command) {
            const {key,revision}=privateHeaders(command,req.headers);
            return store.mutate(command,key,revision);
          }
          if(route==="views") return store.views(platformViewListQuerySchema.parse(input));
          const workspace=await store.workspace();
          reply.header("etag",'"'+workspace.revision+'"');
          return workspace.data;
        })();
        // Reauthorize the assignment, epoch and exact grants before commit or
        // disclosure. A timeout throws inside the transaction and rolls back.
        check(binding(await current())===binding(owner));
        check(Date.now()<until,503,"deadline");
        return result;
      }),until);
      if(route==="views") {
        const actions=(["create","edit","delete"] as const).filter(verb=>mayUseViews(owner,"savedViews."+verb as "savedViews.create"|"savedViews.edit"|"savedViews.delete"));
        if(actions.length) reply.header("x-private-view-actions",actions.join(","));
      }
      return reply.send(response);
    } catch(error) {
      if(error instanceof PrivateWorkspaceError) return reply.code(error.status).send({error:error.code});
      return reply.code(503).send({error:"workspace_unavailable"});
    }
  };
  const options={
    bodyLimit: 16_384,
    onRequest:async(_req:FastifyRequest,reply:FastifyReply)=>{reply.header("cache-control","private, no-store");},
  };
  app.get("/api/staff/v1/me/saved-views",{ ...options, preHandler: requirePlatformPermissionPolicy, exposeHeadRoute: false },handle("views"));
  app.post("/api/staff/v1/me/saved-views", { ...options, preHandler: requirePlatformPermissionPolicy }, handle("save"));
  app.delete("/api/staff/v1/me/saved-views/:viewId", { ...options, preHandler: requirePlatformPermissionPolicy }, handle("remove"));
  app.get("/api/staff/v1/me/workspace",{ ...options, preHandler: requirePlatformPermissionPolicy, exposeHeadRoute: false },handle("workspace"));
  app.post("/api/staff/v1/me/workspace", { ...options, preHandler: requirePlatformPermissionPolicy }, handle("edit"));
}
