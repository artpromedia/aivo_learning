#!/usr/bin/env bash
set -u
SHA=bbfdf49d88d92cbbd12ed1850f740d8e0a0b19f2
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
echo "=== children of sha-$SHA index ==="
curl -s -H "Authorization: Bearer $TOK" \
  -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json" \
  "https://ghcr.io/v2/artpromedia/aivo-web-learner/manifests/sha-$SHA" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for m in d.get('manifests',[]):
    p=m.get('platform',{})
    print(' ', m['digest'], p.get('os',''), p.get('architecture',''))"
echo "staging runs: sha256:00263c37920b03c37da202e7f8fb39c9eb618fce924c7a9396861476e47e2db9"
