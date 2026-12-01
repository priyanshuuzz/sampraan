#!/usr/bin/env bash
set -u
BASE=http://127.0.0.1:3100/api/trpc
J=/tmp/sampraan-cookies
JU=/tmp/sampraan-cookies.user

curl -s -c $J -o /dev/null -H 'content-type: application/json' \
  -d '{"0":{"json":{"email":"manager@sampraan.dev","password":"SampraanManager#2026"}}}' \
  "$BASE/auth.login?batch=1"
JAR_M=/tmp/sampraan-cookies.manager
cp $J $JAR_M

# too late for user? reuse its jar if present, otherwise login
if [ ! -s "$JU" ]; then
  curl -s -c $JU -o /dev/null -H 'content-type: application/json' \
    -d '{"0":{"json":{"email":"user@sampraan.dev","password":"SampraanUser#2026"}}}' \
    "$BASE/auth.login?batch=1"
fi

ASSETS=$(curl -s -b $JAR_M "$BASE/assets.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D")
KEYMAT=$(printf '%s' "$ASSETS" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s)[0].result.data.json;const x=a.find(v=>v.assetId==="DEV-KEYMAT-004");console.log(x?x.id:"")})')
FIRMWARE=$(printf '%s' "$ASSETS" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s)[0].result.data.json;const x=a.find(v=>v.assetId==="DEV-FIRMWARE-001");console.log(x?x.id:"")})')
echo "   admin-custodied asset row: $KEYMAT"
echo "   manager-custodied asset row: $FIRMWARE"

call() { # label jar assetRowId
  printf '%s -> ' "$1"
  curl -s -b "$2" -o /tmp/p.json -w "http=%{http_code} " \
    -H 'content-type: application/json' \
    -d "{\"0\":{\"json\":{\"assetRowId\":\"$3\",\"action\":\"VIEW\"}}}" \
    "$BASE/content.view?batch=1"
  node -e 'const fs=require("fs");try{const j=JSON.parse(fs.readFileSync("/tmp/p.json","utf8"));const r=j[0];if(r.error)console.log("code="+r.error.json.data.code+" msg="+String(r.error.json.message).slice(0,90));else console.log("ok keys="+Object.keys(r.result.data.json||{}).join(","))}catch(e){console.log("unparsable")}'
}

echo "1) anonymous content.view"
curl -s -o /tmp/anon.json -w "   http=%{http_code}\n" -H 'content-type: application/json' \
  -d "{\"0\":{\"json\":{\"assetRowId\":\"$FIRMWARE\",\"action\":\"VIEW\"}}}" "$BASE/content.view?batch=1"

echo "2) USER views admin-custodied HIGHLY_SENSITIVE asset"
call "   user" "$JU" "$KEYMAT"
echo "3) USER views manager-custodied asset (out of scope)"
call "   user" "$JU" "$FIRMWARE"
echo "4) MANAGER views own-custody asset without step-up"
call "   manager" "$JAR_M" "$FIRMWARE"
echo "5) unknown asset id"
call "   manager" "$JAR_M" "00000000-0000-4000-8000-000000000000"
