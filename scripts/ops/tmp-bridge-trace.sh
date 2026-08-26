#!/usr/bin/env bash
set -u
ns=aivo-prod
echo "=== 1. ALL exchange traffic at identity-svc (48h, any status) ==="
kubectl -n $ns logs deploy/identity-svc --since=48h --all-containers 2>&1 \
  | grep '/api/auth/clerk/exchange' \
  | python3 -c "
import json,sys
for line in sys.stdin:
    try: d=json.loads(line)
    except: continue
    print(' ', d.get('time'), d.get('status_code'), 'dur', d.get('duration_ms'),'ms')"
echo "=== 2. web-learner: clerk-session bridge + 5xx (48h) ==="
kubectl -n $ns logs deploy/web-learner --since=48h --all-containers 2>&1 \
  | grep -Ei "clerk-session|clerk/session|POST /api/auth|error" | tail -25
echo "=== 3. what serves the apex host? ==="
kubectl -n $ns get ingress -o json 2>/dev/null | python3 -c "
import json,sys
d=json.load(sys.stdin)
for ing in d.get('items',[]):
    for r in ing['spec'].get('rules',[]):
        h=r.get('host','')
        if h in ('aivolearning.com','www.aivolearning.com','app.aivolearning.com'):
            for p in r.get('http',{}).get('paths',[]):
                svc=p.get('backend',{}).get('service',{})
                print(' ', h, p.get('path','/'), '->', svc.get('name'), svc.get('port'))"
echo "=== 4. deployed digests vs merged fix ==="
for d in identity-svc web-learner; do
  kubectl -n $ns get deploy $d -o jsonpath="  $d -> {.spec.template.spec.containers[0].image}{'\n'}" | sed 's/@sha256:\(............\).*/@\1.../'
done
kubectl -n $ns get deploy identity-svc -o jsonpath='{.metadata.annotations}' | python3 -c "
import json,sys
try:
    d=json.load(sys.stdin)
    for k,v in d.items():
        if 'revision' in k or 'commit' in k or 'sha' in k: print(' ', k, '=', v)
except: pass"
