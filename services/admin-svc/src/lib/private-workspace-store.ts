import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  platformViewsSchema, platformWorkspaceSchema, platformWorkspaceChangeSchema, platformPreferencesSchema,
  type PlatformViewListQuery, type PlatformWorkspaceEdit,
} from "@aivo/admin-contracts";
import { signCursor, verifyCursor } from "./control-plane.js";
import { binding, check, digest, storedView, tenantRefs, type Change, type Owner } from "./private-workspace.js";
import { logAuditEvent } from "../routes/audit.js";

type Tx = Pick<Database, "execute">;

// Use transaction-local RLS settings and repeat each predicate explicitly.
// The latter remains essential for maintenance roles that bypass RLS.
export async function workspaceStore(tx: Tx, owner: Owner, requestId: string) {
  const {env, actor, context} = owner;
  const operator = actor.sub;
  const assignment = context.assignment.id;
  const keys = sql`${env},${operator}::uuid,${assignment}::uuid`;
  const scope = sql`environment=${env} AND operator_id=${operator}::uuid AND assignment_id=${assignment}::uuid`;
  await tx.execute(sql`SELECT set_config('aivo.workspace_env',${env},true),
    set_config('aivo.workspace_actor',${operator},true),
    set_config('aivo.workspace_assignment',${assignment},true),
    set_config('statement_timeout','400ms',true)`);
  const audit = (action:string, id:string, revision?:number, operationId?:string) => logAuditEvent(tx,{
    action, actorId:operator,actorRole:actor.role,actorEmail:"",resourceType:"operator_workspace",resourceId:id,
    details:{assignment,environment:env,requestId,revision,operationId,outcome:"success"},
  });
  function envelope<T>(source:string,data:T,empty=false) {
    const now = new Date().toISOString();
    return {source:"admin-svc.workspace."+source,data,state:empty?"empty":"ok",sourceAsOf:now,readAt:now,
      missingSources:[],reasonCode:null};
  }

  async function views(query:PlatformViewListQuery) {
    const bound = digest([binding(owner),query.surface ?? "",query.limit]);
    let keyset=sql``;
    if(query.cursor) {
      const p = verifyCursor(query.cursor) as Record<string,unknown>|null;
      check(p && p.binding===bound && typeof p.expires==="number" && p.expires>Date.now() &&
        typeof p.updated==="string" && Number.isFinite(Date.parse(p.updated)) &&
        typeof p.id==="string" && /^[0-9a-f-]{36}$/.test(p.id),422,"invalid_cursor");
      keyset=sql`AND (updated_at,id)<(${p.updated}::timestamptz,${p.id}::uuid)`;
    }
    const rows = await tx.execute(sql`SELECT id,label,direction,page_size,revision,updated_at FROM operator_views
      WHERE ${scope} AND surface='tenants' ${keyset} ORDER BY updated_at DESC,id DESC LIMIT ${query.limit+1}`);
    const visible=Array.from(rows).slice(0,query.limit);
    const items=visible.map(storedView);
    const last=visible.at(-1);
    const nextCursor=rows.length>query.limit && last ? signCursor({binding:bound,
      updated:new Date(String(last.updated_at)).toISOString(),id:last.id,expires:Date.now()+300000}) : null;
    return platformViewsSchema.parse(envelope("views",{items,nextCursor},!items.length));
  }

  async function workspace() {
    const [row]=await tx.execute(sql`SELECT density,track_recent,revision FROM operator_preferences WHERE ${scope}`);
    const preferences=platformPreferencesSchema.parse({density:row?row.density:"comfortable",theme:"light",trackRecent:row?row.track_recent:false});
    const ids=tenantRefs(owner);
    const rows=ids.length ? await tx.execute(sql`SELECT list,kind,ref FROM operator_record_refs r
      WHERE ${scope} AND kind='tenant'
        AND (list='pins' OR (${preferences.trackRecent} AND touched_at>now()-interval '30 days'))
        AND ref IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)::uuid)
        AND EXISTS(SELECT 1 FROM tenants t WHERE t.id=r.ref AND t.type='B2B_DISTRICT')
      ORDER BY touched_at DESC,ref DESC LIMIT 40`) : [];
    function list(name:string) {
      const data=rows.filter(row=>row.list===name).map(({kind,ref})=>({kind,ref}));
      return envelope(name,data,!data.length);
    }
    const data=platformWorkspaceSchema.parse({preferences:envelope("preferences",preferences),
      pins:list("pins"), recents:list("recents")});
    await audit("workspace.references.read",operator);
    return {data, revision:Number(row?.revision ?? 0)};
  }

  async function changeView(change:Extract<Change,{viewId:string}|{view:unknown}>, revision:number) {
    let rows;
    if("viewId" in change) {
      rows=await tx.execute(sql`DELETE FROM operator_views WHERE ${scope} AND surface='tenants'
        AND id=${change.viewId}::uuid AND revision=${revision} RETURNING id,revision+1 AS revision`);
    } else {
      const {id,label,query}=change.view;
      const dir=query.sort!.dir;
      // Two approved non-personal labels, each unique per surface, impose a
      // stricter bound than the overall 100-view ceiling.
      rows=id ? await tx.execute(sql`UPDATE operator_views SET label=${label},direction=${dir},page_size=${query.pageSize},
          revision=revision+1,updated_at=date_trunc('milliseconds',clock_timestamp())
        WHERE ${scope} AND surface='tenants' AND id=${id}::uuid AND revision=${revision} RETURNING id,revision`)
        : await tx.execute(sql`INSERT INTO operator_views(environment,operator_id,assignment_id,surface,label,direction,page_size)
          VALUES (${keys},'tenants',${label},${dir},${query.pageSize}) ON CONFLICT DO NOTHING RETURNING id,revision`);
    }
    check(rows.length===1,409,"revision_conflict");
    return {id:String(rows[0].id),revision:Number(rows[0].revision)};
  }

  async function editWorkspace(edit:PlatformWorkspaceEdit,revision:number) {
    const [prior]=await tx.execute(sql`SELECT density,track_recent,revision FROM operator_preferences WHERE ${scope} FOR UPDATE`);
    check(Number(prior?.revision ?? 0)===revision,409,"revision_conflict");
    const density=edit.action==="preferences" ? edit.value.density : prior?.density ?? "comfortable";
    const track=edit.action==="preferences" ? edit.value.trackRecent : prior?.track_recent===true;
    await tx.execute(sql`DELETE FROM operator_record_refs WHERE ${scope} AND list='recents'
      AND (${!track || edit.action==="clear"} OR touched_at<=now()-interval '30 days')`);
    if("target" in edit) {
      const ref=edit.target.ref;
      const list=edit.action==="pin" ? "pins":"recents";
      check(list!=="recents" || track);
      if(edit.action==="pin" && !edit.pinned) {
        await tx.execute(sql`DELETE FROM operator_record_refs WHERE ${scope} AND list='pins' AND ref=${ref}::uuid`);
      } else {
        await tx.execute(sql`INSERT INTO operator_record_refs(environment,operator_id,assignment_id,list,kind,ref)
          VALUES(${keys},${list},'tenant',${ref}::uuid)
          ON CONFLICT(environment,operator_id,assignment_id,list,kind,ref) DO UPDATE SET touched_at=clock_timestamp()`);
        if(list==="pins") {
          const over=await tx.execute(sql`SELECT ref FROM operator_record_refs WHERE ${scope} AND list='pins' OFFSET 20 LIMIT 1`);
          check(!over.length,409,"pin_limit");
        } else {
          await tx.execute(sql`DELETE FROM operator_record_refs WHERE ${scope} AND list='recents'
            AND ref IN (SELECT ref FROM operator_record_refs WHERE ${scope} AND list='recents'
              ORDER BY touched_at DESC,ref DESC OFFSET 20)`);
        }
      }
    }
    await tx.execute(sql`INSERT INTO operator_preferences(environment,operator_id,assignment_id,density,track_recent,revision)
      VALUES(${keys},${density},${track},${revision+1})
      ON CONFLICT(environment,operator_id,assignment_id) DO UPDATE SET density=excluded.density,
        track_recent=excluded.track_recent,revision=excluded.revision`);
    return {id:operator,revision:revision+1};
  }

  async function mutate(command:Change, key:string, revision:number) {
    const keyHash=digest(key), requestHash=digest([binding(owner),command,revision]);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"private-workspace:"+operator}))`);
    if("edit" in command && "target" in command.edit) {
      const exists=await tx.execute(sql`SELECT id FROM tenants WHERE id=${command.edit.target.ref}::uuid
        AND type='B2B_DISTRICT' FOR SHARE`);
      check(exists.length===1);
    }
    const [prior]=await tx.execute(sql`SELECT request_hash,evidence FROM operator_workspace_receipts
      WHERE ${scope} AND key_hash=${keyHash}`);
    if(prior) {
      check(prior.request_hash===requestHash,409,"idempotency_conflict");
      const saved=platformWorkspaceChangeSchema.parse(prior.evidence);
      check(saved.receipt.actor.id===operator && saved.receipt.actionKey===command.action);
      return saved;
    }
    const changed="edit" in command ? await editWorkspace(command.edit,revision) : await changeView(command,revision);
    const operationId=randomUUID();
    const response=platformWorkspaceChangeSchema.parse({...changed,receipt:{
      operationId,actionKey:command.action,actor:{id:operator,displayName:null},impersonator:null,
      at:new Date().toISOString(),result:"ok",auditStatus:"confirmed",deliveryStatus:"none",
    }});
    // This nested append participates in the same transaction as the receipt.
    await audit(command.action,changed.id,changed.revision,operationId);
    await tx.execute(sql`INSERT INTO operator_workspace_receipts(environment,operator_id,assignment_id,
      key_hash,request_hash,operation_id,evidence)
      VALUES(${keys},${keyHash},${requestHash},${operationId}::uuid,${JSON.stringify(response)}::jsonb)`);
    return response;
  }
  return {views,workspace,mutate};
}
