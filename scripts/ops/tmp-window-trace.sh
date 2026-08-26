#!/usr/bin/env bash
set -u
# Full request stream 11:36:40-11:38:30 on the app host, no filters.
kubectl -n ingress-nginx logs ingress-nginx-controller-97757b58c-495jx --since=30m 2>/dev/null \
  | grep -E '19/Aug/2026:11:3[678]' \
  | grep -vE '\.(js|css|png|jpg|svg|woff2?|ico|webp|mp4)' \
  | awk '{match($0,/"[A-Z]+ [^"]+"/); req=substr($0,RSTART,RLENGTH); match($0,/" [0-9]{3} /); st=substr($0,RSTART+2,3); match($0,/\[aivo-[a-z-]+-[0-9]+\]/); up=substr($0,RSTART,RLENGTH); match($0,/:11:3[678]:[0-9]+/); t=substr($0,RSTART+1,8); print t, st, up, req}' \
  | head -50
