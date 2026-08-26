#!/usr/bin/env bash
set -u
SHA=bbfdf49d88d92cbbd12ed1850f740d8e0a0b19f2
# Resolve GHCR digest for the sha-<commit> tag using the cluster's pull secret.
AUTH=$(kubectl -n aivo-prod get secret -o json | python3 -c "
import json,sys,base64
d=json.load(sys.stdin)
for it in d['items']:
    if it.get('type')=='kubernetes.io/dockerconfigjson':
        cfg=json.loads(base64.b64decode(it['data']['.dockerconfigjson']))
        a=cfg.get('auths',{}).get('ghcr.io',{})
        if a.get('auth'): print(a['auth']); break
")
[ -z "$AUTH" ] && { echo "no ghcr pull secret found"; exit 1; }
TOK=$(curl -s -H "Authorization: Basic $AUTH" "https://ghcr.io/token?scope=repository:artpromedia/aivo-web-learner:pull" | python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
for tag in sha-$SHA staging-certified-$SHA; do
  DIG=$(curl -s -o /dev/null -w '%{header_json}' -H "Authorization: Bearer $TOK" \
    -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json" \
    -I "https://ghcr.io/v2/artpromedia/aivo-web-learner/manifests/$tag" 2>/dev/null | python3 -c "
import json,sys
h=json.load(sys.stdin)
print((h.get('docker-content-digest') or ['(absent)'])[0])")
  echo "web-learner $tag -> $DIG"
done
echo "staging runs      -> sha256:00263c37920b03c37da202e7f8fb39c9eb618fce924c7a9396861476e47e2db9"
echo "production runs   -> sha256:c94f004da751764947307a24b5de3390e379ae5f70be005398a457a9de79d573"
