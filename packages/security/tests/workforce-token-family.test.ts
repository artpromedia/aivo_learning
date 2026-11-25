import { test } from "node:test";
import assert from "node:assert/strict";
import { assertWorkforceTokenFamily } from "../src/workforce-token-family.js";

test("a workforce access token requires its owner even when its wire role is PLATFORM_ADMIN",()=>{
  const access = {aud:"aivo:workforce", workforceRealm:"workforce.v1", token_use:"access", role:"PLATFORM_ADMIN"};
  assert.throws(()=>assertWorkforceTokenFamily(access,false));
  assert.doesNotThrow(()=>assertWorkforceTokenFamily(access,true));
  for (const change of [{aud:"legacy"},{workforceRealm:"legacy"},{aud:["aivo:workforce","customer"]},
    {token_use:"challenge"},{act:"staff"},{imp:true},{impersonatedBy:"other"}])
    assert.throws(()=>assertWorkforceTokenFamily({...access,...change},true));
  assert.doesNotThrow(()=>assertWorkforceTokenFamily({token_use:"access",role:"TEACHER"},false));
  assert.doesNotThrow(()=>assertWorkforceTokenFamily({token_use:"access",role:"PLATFORM_ADMIN"},false));
});
