#!/usr/bin/env bash
set -u
JS=$(cat <<'EOF'
const crypto=require("crypto");
const fp=(nB64url)=>crypto.createHash("sha256").update(Buffer.from(nB64url,"base64url")).digest("hex").slice(0,16);
(async()=>{
  // 1. seeded PEM -> modulus fingerprint
  const pem=process.env.CLERK_JWT_KEY||"";
  let pemFp="(no key)";
  try{
    const key=crypto.createPublicKey(pem);
    const jwk=key.export({format:"jwk"});
    pemFp=fp(jwk.n);
  }catch(e){ pemFp="(unparseable: "+e.message+")"; }
  console.log("  seeded CLERK_JWT_KEY modulus fp :", pemFp);
  // 2. frontend api jwks (what actually signs production session tokens)
  const f=await fetch("https://clerk.aivolearning.com/.well-known/jwks.json").then(r=>r.json());
  for(const k of f.keys) console.log("  frontend JWKS key", k.kid, "fp        :", fp(k.n));
  // 3. backend api jwks via secret key (proves which instance sk belongs to)
  const b=await fetch("https://api.clerk.com/v1/jwks",{headers:{Authorization:"Bearer "+process.env.CLERK_SECRET_KEY}}).then(r=>r.ok?r.json():{keys:[],err:r.status});
  if(b.err) console.log("  backend JWKS: HTTP", b.err);
  else for(const k of b.keys) console.log("  backend  JWKS key", k.kid, "fp        :", fp(k.n));
  // verdicts
  const ffp=f.keys.map(k=>fp(k.n));
  console.log("  VERDICT seeded-key-matches-frontend :", ffp.includes(pemFp) ? "YES" : "NO  <-- token_invalid root cause");
  if(!b.err){
    const bfp=b.keys.map(k=>fp(k.n));
    console.log("  VERDICT sk-same-instance-as-frontend:", ffp.some(x=>bfp.includes(x)) ? "YES" : "NO  <-- split-instance keys");
  }
})().catch(e=>{console.error("ERR",e.message);process.exit(1)});
EOF
)
B64=$(printf '%s' "$JS" | base64 -w0)
kubectl -n aivo-prod exec deploy/identity-svc -- node -e "eval(Buffer.from('$B64','base64').toString())"
