#!/usr/bin/env bash
set -u
echo "=== staging web-learner: full metadata annotations/labels ==="
kubectl -n aivo-staging get deploy web-learner -o json | python3 -c "
import json,sys
d=json.load(sys.stdin)
m=d['metadata']
print('labels:', json.dumps(m.get('labels',{}), indent=1))
print('annotations:', json.dumps({k:v for k,v in m.get('annotations',{}).items() if 'last-applied' not in k}, indent=1))
pt=d['spec']['template']['metadata']
print('pod labels:', json.dumps(pt.get('labels',{}), indent=1))
print('pod annotations:', json.dumps(pt.get('annotations',{}), indent=1))
"
echo "=== helm release history (staging web-learner) ==="
kubectl -n aivo-staging get secret -o name | grep 'sh.helm.release.v1.web-learner' | tail -2
