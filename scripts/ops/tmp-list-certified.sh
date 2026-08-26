#!/usr/bin/env bash
set -u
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
# page through all tags
LAST=""
ALL=""
for i in $(seq 1 30); do
  URL="https://ghcr.io/v2/artpromedia/aivo-web-learner/tags/list?n=100"
  [ -n "$LAST" ] && URL="$URL&last=$LAST"
  PAGE=$(curl -s -H "Authorization: Bearer $TOK" "$URL" | python3 -c "import json,sys;print(' '.join(json.load(sys.stdin).get('tags') or []))")
  [ -z "$PAGE" ] && break
  ALL="$ALL $PAGE"
  LAST=$(echo $PAGE | awk '{print $NF}')
  [ $(echo $PAGE | wc -w) -lt 100 ] && break
done
echo "staging-certified tags (all):"
echo $ALL | tr ' ' '\n' | grep '^staging-certified-' | tail -10
