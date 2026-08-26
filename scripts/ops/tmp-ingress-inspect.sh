#!/usr/bin/env bash
set -u
echo "=== aivo-web-ingress metadata ==="
kubectl -n aivo-prod get ingress aivo-web-ingress -o json | python3 -c "
import json,sys
d=json.load(sys.stdin)
m=d['metadata']
print('labels:', json.dumps(m.get('labels',{})))
print('annotations:', json.dumps({k:v for k,v in m.get('annotations',{}).items() if 'last-applied' not in k}))
print()
print('=== app.aivolearning.com /api/auth* paths (current order) ===')
for r in d['spec']['rules']:
    if r.get('host')=='app.aivolearning.com':
        for p in r['http']['paths']:
            if p['path'].startswith('/api/auth'):
                print(' ', p['path'], p.get('pathType'), '->', p['backend']['service']['name'])
print()
print('=== apex rules ===')
for r in d['spec']['rules']:
    if r.get('host')=='aivolearning.com':
        for p in r['http']['paths']:
            print(' ', p['path'], p.get('pathType'), '->', p['backend']['service']['name'])
"
