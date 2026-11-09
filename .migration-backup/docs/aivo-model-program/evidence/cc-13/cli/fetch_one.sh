#!/usr/bin/env bash
# fetch_one.sh <key> <url>
# Single-page evidence fetch for CC-13 discovery. Records metadata JSON next to the body.
# Never more than 5 MB; 30 s timeout; follows redirects; records final URL, status, headers digest.
set -u
key="$1"; url="$2"
dir="/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/e09446ff-d20f-53af-ac94-7c2ce97cd1d4/scratchpad/cc13/fetch"
mkdir -p "$dir"
hf="$dir/$key.headers"; bf="$dir/$key.body"; mf="$dir/$key.meta.json"
ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
out="$(curl -sSL --max-time 30 --max-filesize 5000000 -A "${CC13_UA:-aivo-cc13-rights-discovery/1 (single-page terms fetch; contact: platform operator)}" -D "$hf" -o "$bf" -w '%{http_code}\t%{url_effective}\t%{content_type}\t%{size_download}' "$url" 2>"$dir/$key.err")"
rc=$?
status="$(printf '%s' "$out" | cut -f1)"
final="$(printf '%s' "$out" | cut -f2)"
ctype="$(printf '%s' "$out" | cut -f3)"
size="$(printf '%s' "$out" | cut -f4)"
if [ -f "$bf" ]; then sha="$(sha256sum "$bf" | cut -d' ' -f1)"; bytes="$(stat -c %s "$bf")"; else sha=""; bytes=0; fi
etag="$(grep -i '^etag:' "$hf" 2>/dev/null | tail -1 | sed 's/^[Ee][Tt][Aa][Gg]: *//' | tr -d '\r')"
lm="$(grep -i '^last-modified:' "$hf" 2>/dev/null | tail -1 | sed 's/^[Ll][Aa][Ss][Tt]-[Mm][Oo][Dd][Ii][Ff][Ii][Ee][Dd]: *//' | tr -d '\r')"
err="$(head -c 300 "$dir/$key.err" 2>/dev/null | tr -d '\n' | sed 's/"/\\"/g')"
python3 - "$key" "$url" "$ts" "$rc" "$status" "$final" "$ctype" "$sha" "$bytes" "$etag" "$lm" "$err" "$mf" <<'EOF'
import json,sys
k,u,ts,rc,st,fin,ct,sha,b,etag,lm,err,mf=sys.argv[1:]
rec={"key":k,"requestedUrl":u,"retrievedAtUtc":ts,"curlExit":int(rc),"httpStatus":int(st) if st.isdigit() else None,
     "finalUrl":fin or None,"mediaType":ct or None,"contentSha256":sha or None,"contentLength":int(b),
     "etag":etag or None,"lastModified":lm or None,"error":err or None}
json.dump(rec,open(mf,"w"),indent=1)
print(f"{k}\t{st}\t{b}\t{fin}")
EOF
