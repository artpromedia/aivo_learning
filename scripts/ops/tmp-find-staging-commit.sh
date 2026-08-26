#!/usr/bin/env bash
set -u
TARGET=sha256:00263c37920b03c37da202e7f8fb39c9eb618fce924c7a9396861476e47e2db9
AUTH=$(kubectl -n aivo-prod get secret -o json | python3 -c "
import json,sys,base64
d=json.load(sys.stdin)
for it in d['items']:
    if it.get('type')=='kubernetes.io/dockerconfigjson':
        cfg=json.loads(base64.b64decode(it['data']['.dockerconfigjson']))
        a=cfg.get('auths',{}).get('ghcr.io',{})
        if a.get('auth'): print(a['auth']); break
")
TOK=$(curl -s -H "Authorization: Basic $AUTH" "https://ghcr.io/token?scope=repository:artpromedia/aivo-web-learner:pull" | python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
for SHA in "$@"; do
  RES=$(curl -s -H "Authorization: Bearer $TOK" \
    -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json" \
    "https://ghcr.io/v2/artpromedia/aivo-web-learner/manifests/sha-$SHA" | python3 -c "
import json,sys
try: d=json.load(sys.stdin)
except: print('absent'); raise SystemExit
kids=[m['digest'] for m in d.get('manifests',[])]
print('MATCH' if '$TARGET' in kids else 'no')")
  echo "sha-${SHA:0:12} -> $RES"
done
