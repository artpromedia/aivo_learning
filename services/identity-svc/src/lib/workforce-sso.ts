import { createHash, randomUUID } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { and, eq, isNull, sql } from "drizzle-orm";
import { appendStaffAuditEvent, users, sessions } from "@aivo/db";
import { isPlatformRole } from "@aivo/security";
import { validWorkforceClaims, WorkforceRefusal } from "./workforce-claims.js";

const refuse = (): never => { throw new WorkforceRefusal(403,"workforce_sso_refused"); };
const jwksByUrl = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
export async function exchangeWorkforceSso(db: any, input: {idToken:string; nonce:string}, requestId: string,
  mint: (tx:any, user:any, sid:string, time:Date)=>Promise<string>) {
  const issuer = process.env.PLATFORM_SSO_ISSUER, audience=process.env.PLATFORM_SSO_CLIENT_ID;
  const keyUrl=process.env.PLATFORM_SSO_JWKS_URL, acr=process.env.WORKFORCE_PHISHING_RESISTANT_ACR;
  if (!issuer?.startsWith("https://") || !audience || !keyUrl?.startsWith("https://") || !acr) {
    throw new WorkforceRefusal(503,"workforce_oidc_unconfigured");
  }
  let jwks=jwksByUrl.get(keyUrl);
  if (!jwks) { jwks=createRemoteJWKSet(new URL(keyUrl)); jwksByUrl.set(keyUrl,jwks); }
  let claims;
  try { ({payload:claims}=await jwtVerify(input.idToken,jwks,{ issuer, audience, algorithms:["RS256","PS256","ES256"],
    requiredClaims:["iss","sub","aud","exp","iat","auth_time","nonce","acr","email","email_verified"]})); }
  catch { return refuse(); }
  if (!validWorkforceClaims(claims,input.nonce,audience,acr,Math.floor(Date.now()/1000))) return refuse();
  const subject=claims.sub!, email=(claims.email as string).toLowerCase();
  const authTime=new Date((claims.auth_time as number)*1000), expires=new Date(claims.exp!*1000);
  return db.transaction(async (tx:any)=>{
    const hash=createHash("sha256").update(input.idToken).digest("hex");
    const replay=await tx.execute(sql`INSERT INTO workforce_sso_assertions(assertion_hash,expires_at)
      VALUES (${hash},${expires.toISOString()}) ON CONFLICT DO NOTHING RETURNING assertion_hash`);
    if (!(Array.isArray(replay)?replay:replay.rows).length) return refuse();
    if(process.env.WORKFORCE_SCIM_ENABLED==="true"){
      const provisioned=await tx.execute(sql`SELECT id FROM workforce_directory_users WHERE issuer=${issuer} AND external_id=${subject}
        AND lower(user_name)=lower(${email}) AND active FOR SHARE`);
      if(!(Array.isArray(provisioned)?provisioned:provisioned.rows).length)return refuse();
    }
    const found=await tx.execute(sql`SELECT i.staff_id,i.epoch,a.id AS assignment_id FROM workforce_identities i
      JOIN workforce_assignments a ON a.staff_id=i.staff_id WHERE i.issuer=${issuer} AND i.subject=${subject}
      AND i.enabled AND a.revoked_at IS NULL AND a.starts_at<=clock_timestamp()
      AND (a.ends_at IS NULL OR a.ends_at>clock_timestamp()) AND a.kind<>'emergency'
      ORDER BY a.starts_at,a.id LIMIT 1 FOR SHARE OF i,a`);
    const identity=(Array.isArray(found)?found:found.rows)[0]; if(!identity) return refuse();
    const [u]=await tx.select().from(users).where(and(eq(users.id,identity.staff_id),isNull(users.deactivatedAt))).limit(1).for("share");
    if(!u || !isPlatformRole(u.role) || u.email?.toLowerCase()!==email) return refuse();
    const sid=randomUUID(), end=new Date(authTime.getTime()+8*3600000);
    await tx.insert(sessions).values({id:sid,userId:u.id,refreshToken:createHash("sha256").update(randomUUID()).digest("hex"),
      provider:"workforce-sso",expiresAt:end,authenticatedAt:authTime,mfaAt:authTime,acr:"aal2",amr:JSON.stringify(["mfa"])});
    await tx.execute(sql`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at)
      VALUES (${sid},${u.id},${identity.assignment_id},${identity.epoch},${authTime.toISOString()})`);
    await appendStaffAuditEvent(tx,{producerId:"identity-svc",eventId:randomUUID(),occurredAt:new Date().toISOString(),
      requestId,actorRef:u.id,activeRole:"workforce",resourceType:"session",resourceRef:sid,scopeRef:"self",
      action:"sessions.create",outcome:"allowed",reasonCode:"workforce_sso",sourceContext:"identity-svc",policyVersion:"workforce.v1",retentionClass:"workforce"});
    return {user:{id:u.id,email:u.email,name:u.name,role:u.role,tenantId:u.tenantId},
      accessToken:await mint(tx,u,sid,authTime),mfa:true};
  });
}
