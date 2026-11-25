import { readFile } from "node:fs/promises";
import { createPublicKey } from "node:crypto";
import { createDb } from "@aivo/db";
import { applySignedMarketingConsent } from "../src/services/signed-marketing-consent.js";

const [input]=process.argv.slice(2);
const url=process.env.MARKETING_CONSENT_WRITER_DATABASE_URL, keyPath=process.env.MARKETING_CONSENT_TRUSTED_PUBLIC_KEY_FILE;
const issuerRef=process.env.MARKETING_CONSENT_ISSUER,scopeKey=process.env.MARKETING_CONSENT_SCOPE;
if(!input || !url || !keyPath || !issuerRef || !scopeKey) throw new Error("Configure the consent-owner database, pinned issuer/key and scope; pass one signed batch file");
const publicKey=createPublicKey(await readFile(keyPath));
const db=createDb(url,{max:1});
try {
  const result=await applySignedMarketingConsent(db,{issuerRef,scopeKey,publicKey},JSON.parse(await readFile(input,"utf8")));
  process.stdout.write(JSON.stringify(result)+"\n");
} finally {await db.$client.end();}
