#!/usr/bin/env bash
# Adversarial HTTP probes against the seeded dev server (127.0.0.1:3100).
# Read-only: no asset is created, no state is mutated beyond login attempts.
set -u
BASE=http://127.0.0.1:3100/api/trpc
J=/tmp/sampraan-cookies
rm -f $J $J.user

code() { printf '%s' "$1" | tail -1; }

echo "1) anonymous assets.list"
curl -s -o /tmp/a.json -w "   http=%{http_code}\n" "$BASE/assets.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D"
head -c 220 /tmp/a.json; echo

echo "2) admin login"
curl -s -c $J -o /tmp/login.json -w "   http=%{http_code}\n" \
  -H 'content-type: application/json' \
  -d '{"0":{"json":{"email":"admin@sampraan.dev","password":"SampraanAdmin#2026"}}}' \
  "$BASE/auth.login?batch=1"
head -c 220 /tmp/login.json; echo

echo "3) admin assets.list"
curl -s -b $J -o /tmp/b.json -w "   http=%{http_code}\n" "$BASE/assets.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D"
node -e 'const t=require("fs").readFileSync("/tmp/b.json","utf8");const j=JSON.parse(t);const d=j[0]?.result?.data?.json;console.log("   rows="+(Array.isArray(d)?d.length:"n/a"))' 2>/dev/null || head -c 200 /tmp/b.json

echo "4) user login"
curl -s -c $J.user -o /tmp/login2.json -w "   http=%{http_code}\n" \
  -H 'content-type: application/json' \
  -d '{"0":{"json":{"email":"user@sampraan.dev","password":"SampraanUser#2026"}}}' \
  "$BASE/auth.login?batch=1"

echo "5) USER attempts admin-only identities.create"
ASSETID=$(node -e 'const t=require("fs").readFileSync("/tmp/b.json","utf8");const d=JSON.parse(t)[0].result.data.json;console.log(d[0].id)' 2>/dev/null)
DID="did:sampraan:probe-$(date +%s)"
curl -s -b $J.user -o /tmp/c.json -w "   http=%{http_code}\n" \
  -H 'content-type: application/json' \
  -d "{\"0\":{\"json\":{\"displayName\":\"Probe Identity\",\"organization\":\"PROBE\",\"did\":\"$DID\"}}}" \
  "$BASE/identities.create?batch=1"
head -c 220 /tmp/c.json; echo

echo "6) USER attempts governance multisig propose"
curl -s -b $J.user -o /tmp/d.json -w "   http=%{http_code}\n" \
  -H 'content-type: application/json' \
  -d '{"0":{"json":{"kind":"PAUSE_REGISTRY","reason":"probe"}}}' \
  "$BASE/governance.proposals.propose?batch=1"
head -c 220 /tmp/d.json; echo

echo "7) USER requests protected content of an admin-custodied asset ($ASSETID)"
curl -s -b $J.user -o /tmp/e.json -w "   http=%{http_code}\n" \
  -H 'content-type: application/json' \
  -d "{\"0\":{\"json\":{\"assetRowId\":\"$ASSETID\",\"action\":\"VIEW\",\"purpose\":\"probe\"}}}" \
  "$BASE/assetContent.read?batch=1"
head -c 260 /tmp/e.json; echo

echo "8) login throttle: 7 bad passwords"
for i in 1 2 3 4 5 6 7; do
  C=$(curl -s -o /tmp/f.json -w "%{http_code}" -H 'content-type: application/json' \
    -d '{"0":{"json":{"email":"admin@sampraan.dev","password":"wrong-password"}}}' \
    "$BASE/auth.login?batch=1")
  printf "   attempt %s http=%s\n" "$i" "$C"
done
head -c 200 /tmp/f.json; echo
