import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import test from "node:test";
import { signJWT, verifyJWT } from "../src/index.js";

test("the shared service verifier isolates real RS256 workforce and legacy access tokens",async()=>{
  const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
  const originalPrivate=process.env.JWT_PRIVATE_KEY,originalPublic=process.env.JWT_PUBLIC_KEY;
  process.env.JWT_PRIVATE_KEY=privateKey.export({type:"pkcs8",format:"pem"}).toString();
  process.env.JWT_PUBLIC_KEY=publicKey.export({type:"spki",format:"pem"}).toString();
  try {
    const legacy={role:"PLATFORM_ADMIN",sub:randomUUID(),sid:randomUUID(),token_use:"access"};
    const workforce={...legacy,aud:"aivo:workforce",workforceRealm:"workforce.v1"};
    const signed=await signJWT(workforce);
    await assert.rejects(verifyJWT(signed),/workforce owner/);
    await assert.rejects(verifyJWT(signed,{tokenUse:"exchange",acceptWorkforceAccess:true}),/workforce owner/);
    assert.equal((await verifyJWT<typeof workforce>(signed,{acceptWorkforceAccess:true})).sid,workforce.sid);
    for(const c of [{...workforce,aud:["aivo:workforce","customer"]},{...workforce,workforceRealm:undefined},
        {...workforce,imp:true},{...workforce,token_use:"challenge"},{...workforce,aud:"customer"}])
      await assert.rejects(verifyJWT(await signJWT(c),{acceptWorkforceAccess:true}),/workforce owner/);
    const ordinary=await signJWT(legacy);
    assert.equal((await verifyJWT<typeof legacy>(ordinary)).sub,legacy.sub);
  } finally {
    if(originalPrivate===undefined) delete process.env.JWT_PRIVATE_KEY; else process.env.JWT_PRIVATE_KEY=originalPrivate;
    if(originalPublic===undefined) delete process.env.JWT_PUBLIC_KEY; else process.env.JWT_PUBLIC_KEY=originalPublic;
  }
});
