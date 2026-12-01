#!/usr/bin/env bash
set -u
BASE=http://127.0.0.1:3100/api/trpc
JM=/tmp/sampraan-cookies.manager
JU=/tmp/sampraan-cookies.user
JSON='{"0":{"json":{"assetId":"ASSET"}}}'

head -c 0 /dev/null
ASSETS=$(curl -s -b $JM "$BASE/assets.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D")
KEYMAT=$(printf '%s' "$ASSETS" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s)[0].result.data.json;console.log((a.find(v=>v.assetId==="DEV-KEYMAT-004")||{}).id||"")})')
FIRMWARE=$(printf '%s' "$ASSETS" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s)[0].result.data.json;console.log((a.find(v=>v.assetId==="DEV-FIRMWARE-001")||{}).id||"")})')

body() { printf '{"0":{"json":{"assetId":"%s"}}}' "$1"; }
show() { node -e 'const fs=require("fs");try{const r=JSON.parse(fs.readFileSync("/tmp/q.json","utf8"))[0];if(r.error)console.log("code="+r.error.json.data.code+" | "+String(r.error.json.message).slice(0,80));else console.log("ok "+JSON.stringify(r.result.data.json).slice(0,120))}catch(e){console.log("unparsable")}'; }

echo "1) MANAGER content.list on own-custody asset"
curl -s -b $JM -o /tmp/q.json -w "   http=%{http_code} " -H 'content-type: application/json' -d "$(body "$FIRMWARE")" "$BASE/content.list?batch=1"; show
VID=$(node -e 'const fs=require("fs");try{const r=JSON.parse(fs.readFileSync("/tmp/q.json","utf8"))[0];console.log(r.result?.data?.json?.versions?.[0]?.id||"")}catch(e){console.log("")}')

echo "2) USER content.list on admin-custodied HIGHLY_SENSITIVE asset"
curl -s -b $JU -o /tmp/q.json -w "   http=%{http_code} " -H 'content-type: application/json' -d "$(body "$KEYMAT")" "$BASE/content.list?batch=1"; show

echo "3) USER content.list on manager-custodied asset"
curl -s -b $JU -o /tmp/q.json -w "   http=%{http_code} " -H 'content-type: application/json' -d "$(body "$FIRMWARE")" "$BASE/content.list?batch=1"; show

echo "4) USER content.view of version $VID (if any)"
if [ -n "${VID:-}" ]; then
  curl -s -b $JU -o /tmp/q.json -w "   http=%{http_code} " -H 'content-type: application/json' -d "{\"0\":{\"json\":{\"versionId\":\"$VID\"}}}" "$BASE/content.view?batch=1"; show
else
  echo "   no version stored for this asset (seed has metadata only)"
fi

echo "5) MANAGER content.view own version without a step-up proof"
if [ -n "${VID:-}" ]; then
  curl -s -b $JM -o /tmp/q.json -w "   http=%{http_code} " -H 'content-type: application/json' -d "{\"0\":{\"json\":{\"versionId\":\"$VID\"}}}" "$BASE/content.view?batch=1"; show
fi

echo "6) USER verifyIntegrity on admin asset"
curl -s -b $JU -o /tmp/q.json -w "   http=%{http_code} " -H 'content-type: application/json' -d "{\"0\":{\"json\":{\"assetId\":\"$KEYMAT\"}}}" "$BASE/content.verifyIntegrity?batch=1"; show
