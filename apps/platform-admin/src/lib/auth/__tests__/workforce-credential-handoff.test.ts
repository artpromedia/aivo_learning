import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as jose from "jose";
import { SESSION } from "@/lib/env";
import { NextRequest } from "next/server";
import { GET as legacyGateway } from "@/app/api/bff/[svc]/[...path]/route";
import type { PlatformSession } from "../claims";
import { sealPlatformSession } from "../cookie-crypto";
import { readPlatformSession, readWorkforceSession } from "../session";
import { mintHumanDelegation, mintPlatformServiceToken } from "../mint";

const jar = vi.hoisted(() => new Map<string,string>());
vi.mock("next/headers", () => ({ cookies: async () => ({get:(k:string)=>jar.has(k)?{value:jar.get(k)}:undefined}) }));
const pair = generateKeyPairSync("rsa",{modulusLength:2048});
const key = pair.privateKey.export({format:"pem",type:"pkcs8"}).toString();
const publicKey = pair.publicKey.export({format:"pem",type:"spki"}).toString();
const staffId = "d2e1e2cb-79d2-41e0-ba39-138929325a67";
const sid = "ab1af13b-caae-439b-8efd-24c257269001";
const now = () => Math.floor(Date.now()/1000);
const base: PlatformSession = {userId:staffId,role:"PLATFORM_ADMIN",audience:SESSION.audience,issuer:SESSION.issuer,
  mfa:true,assuranceLevel:"aal2",issuedAt:now()};
const delegation = (session:PlatformSession) => mintHumanDelegation({session,operationId:"review",method:"POST",path:"/fixture",bodyDigest:"sha256:aa"});
async function signBearer(exp:number) {
  const signer = await jose.importPKCS8(key,"RS256");
  return new jose.SignJWT({sub:staffId,sid,role:base.role,token_use:"access",workforceRealm:"workforce.v1"})
    .setProtectedHeader({alg:"RS256"}).setIssuer("aivo:identity-svc").setAudience("aivo:workforce").setExpirationTime(exp).sign(signer);
}
describe("shared staff cookie and credential handoff",()=>{
  beforeEach(()=>{
    vi.stubEnv("JWT_PRIVATE_KEY",key);
    vi.stubEnv("COOKIE_SECRET","test-only-strong-secret-0123456789abcdef-0123456789abcdef");
    vi.stubEnv("IDENTITY_SVC_URL","https://configured.example.test");
  });
  afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();jar.clear();});
  it("never mints generic or delegated authority from a current, missing or expired workforce credential",async()=>{
    const access=await signBearer(now()+600),expired=await signBearer(now()-600);
    for (const signedIn of [{...base,accessToken:access},{...base,accessToken:expired},{...base,credentialFamily:"workforce.v1" as const}]) {
      jar.set(SESSION.cookieName,await sealPlatformSession(signedIn));
      expect(await readPlatformSession()).toBeNull();
      expect(await mintPlatformServiceToken(signedIn)).toBeNull();
      expect(await delegation(signedIn)).toBeNull();
    }
  });
  it("accepts the original current bearer for proven owners and rejects it immediately when identity revokes",async()=>{
    const access = await signBearer(now()+600);
    jar.set(SESSION.cookieName,await sealPlatformSession({...base,accessToken:access}));
    const ctx={principal:{staffId,sessionId:sid,epoch:2,assignmentId:"grant",active:true,realm:"workforce",
      phishingResistant:true,expiresAtMs:(now()+600)*1000},assignment:{staffId,currentEpoch:2,id:"grant",active:true}};
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json(ctx)).mockResolvedValueOnce(Response.json(ctx))
      .mockResolvedValueOnce(new Response(null,{status:403}));
    vi.stubGlobal("fetch",fetcher);
    expect((await readWorkforceSession())?.accessToken).toBe(access);
    expect((await readPlatformSession("reviewed-owner"))?.permissions).toEqual([]);
    expect(await readWorkforceSession()).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("only forwards the unchanged bearer to a reviewed older owner and refuses the old model workload channel",async()=>{
    const bearer=await signBearer(now()+600);
    jar.set(SESSION.cookieName,await sealPlatformSession({...base,accessToken:bearer}));
    vi.stubEnv("ADMIN_SVC_URL","https://settings-owner.test");
    let revoked=false;
    const ownerRequests: string[]=[];
    vi.stubGlobal("fetch",vi.fn(async (input:URL|string,init:RequestInit)=>{
      if(String(input)==="https://configured.example.test/api/staff/v1/me"){
        if(revoked) return new Response(null,{status:403});
        return Response.json({principal:{realm:"workforce",staffId,sessionId:sid,assignmentId:"a",epoch:1,
          active:true,phishingResistant:true,expiresAtMs:(now()+600)*1000},assignment:{id:"a",staffId,currentEpoch:1,active:true}});
      }
      const h=new Headers(init.headers);
      expect(h.get("authorization")).toBe("Bearer "+bearer);
      expect(h.has("x-aivo-active-role")).toBe(false);
      ownerRequests.push(String(input));return Response.json({domains:[]});
    }));
    const call=(svc:string,path:string)=>legacyGateway(new NextRequest("https://admin.example.test/api/bff/"+svc+"/"+path),
      {params:Promise.resolve({svc,path:path.split("/")})});
    expect((await call("admin","api/admin-svc/platform-config")).status).toBe(200);
    expect((await call("admin","api/admin-svc/settings/emails")).status).toBe(401);
    expect((await call("model-serving","api/platform/programs")).status).toBe(401);
    revoked=true;
    expect((await call("admin","api/admin-svc/platform-config")).status).toBe(401);
    expect(ownerRequests).toEqual(["https://settings-owner.test/api/admin-svc/platform-config"]);
  });
  it("requires legacy staff sessions to re-enter through SSO while the rollout is enabled", async () => {
    vi.stubEnv("PLATFORM_STAFF_SSO_REQUIRED", "true");
    jar.set(SESSION.cookieName, await sealPlatformSession(base));
    expect(await readPlatformSession()).toBeNull();
    expect(await readWorkforceSession()).toBeNull();
    vi.stubEnv("PLATFORM_STAFF_SSO_REQUIRED", "false");
    expect((await readPlatformSession())?.userId).toBe(staffId);
  });
  it("preserves ordinary legacy login and its RS256 refresh without admitting it to workforce owners",async()=>{
    jar.set(SESSION.cookieName,await sealPlatformSession(base));
    expect((await readPlatformSession())?.userId).toBe(staffId);
    expect(await readWorkforceSession()).toBeNull();
    const minted=await mintPlatformServiceToken(base);expect(minted).toBeTruthy();
    const verified=await jose.jwtVerify(minted!,await jose.importSPKI(publicKey,"RS256"),{issuer:"aivo:identity-svc"});
    expect(verified.payload.sub).toBe(staffId);
    expect(verified.payload.workforceRealm).toBeUndefined();
  });
});
