import { createHmac, timingSafeEqual } from "node:crypto";
import {
  platformEvaluationResponseFor,
  type PlatformEvaluationQuery, type PlatformEvaluationResponse, type PlatformEvaluationSection,
} from "@aivo/admin-contracts";
import type { IntelActor } from "./intel-read.js";

type Principal = Pick<IntelActor,"sub"|"permissions"|"role">;
type Page = { after:string; snapshot:string };
/** The approved owner must provide a redacted page, a stable key order and a
 * versioned code vocabulary. Never use candidate lists or raw model tables. */
export interface RegistryBinding {
  secret: Buffer;
  environment:string;
  allowedStates:Record<PlatformEvaluationSection, ReadonlySet<string>>;
  read: (query: Omit<PlatformEvaluationQuery,"cursor"> & Partial<Page>, actor: Principal, signal:AbortSignal)
    => Promise<{snapshot:string;response:unknown}>;
}

const key = /^[A-Za-z0-9_.-]{1,96}$/;
function cursorCodec(binding:RegistryBinding, user:Principal, query:PlatformEvaluationQuery) {
  const scope = JSON.stringify(["registry.v1",binding.environment,user.sub,user.role,
    user.permissions ? [...user.permissions].sort() : null,query.section,query.limit]);
  const tag = (body:string) => createHmac("sha256",binding.secret).update(scope).update(".").update(body).digest("base64url");
  return {
    encode(page:Page) {
      const body = Buffer.from(JSON.stringify([page.after,page.snapshot])).toString("base64url");
      return body+"."+tag(body);
    },
    decode(value:string) {
      const [body,sig,extra] = value.split(".");
      if (!body || !sig || extra !== undefined || !/^[A-Za-z0-9_-]{43}$/.test(sig)
          || !timingSafeEqual(Buffer.from(tag(body)),Buffer.from(sig))) return null;
      const [after,snapshot] = JSON.parse(Buffer.from(body,"base64url").toString("utf8"));
      return {after,snapshot} as Page;
    },
  };
}

export async function evaluationPage(query:PlatformEvaluationQuery, user:Principal, binding?:RegistryBinding):
Promise<PlatformEvaluationResponse|null> {
  const withheld = (state:"unavailable"|"not_configured",reasonCode:string):PlatformEvaluationResponse => ({
    section:query.section,result:{state,source:"admin-svc.evaluation-registry",reasonCode,
      readAt:new Date().toISOString(),sourceAsOf:null,data:null,missingSources:[]},
  });
  if (!binding?.environment || binding.secret.length < 32)
    return query.cursor ? null : withheld("not_configured","owner_projection_missing");
  const codec = cursorCodec(binding,user,query);
  const position = query.cursor ? codec.decode(query.cursor) : undefined;
  if (position === null) return null;
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(),1200);
  try {
    const {snapshot,response} = await Promise.race([
      binding.read({section:query.section,limit:query.limit,...position},user,controller.signal),
      new Promise<never>((_,reject) => controller.signal.addEventListener("abort",() => reject(Error("deadline")),{once:true})),
    ]);
    if (typeof snapshot !== "string" || !key.test(snapshot) || (position && position.snapshot !== snapshot))
      throw Error("invalid_snapshot");
    const schema = platformEvaluationResponseFor(query);
    const page = schema.parse(response);
    const data = page.result.data;
    if (data) {
      let previous = position?.after ?? "";
      for (const row of data.items) {
        if (!binding.allowedStates[query.section].has(row.state) || row.ref <= previous
            || (row.checkedAt && Date.parse(row.checkedAt)>Date.parse(page.result.readAt))) throw Error("invalid_projection");
        previous = row.ref;
      }
      if (data.nextCursor) {
        if (data.nextCursor !== previous) throw Error("invalid_position");
        data.nextCursor = codec.encode({after:previous,snapshot});
      }
    }
    return schema.parse(page);
  } catch {
    return withheld("unavailable",controller.signal.aborted ? "owner_deadline" : "owner_projection_invalid");
  } finally {
    clearTimeout(deadline);
    controller.abort();
  }
}
