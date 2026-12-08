#!/usr/bin/env bash
# ==============================================================================
# networker-api-prep.sh
# Target-Device REST Verification for Dell NetWorker 19.x & NWUI (TCP 9090)
#
# Pulls NetWorker REST API (/nwrestapi/v3/global/*) & NWUI reachability to verify:
#   1. NWUI endpoint reachability (https://<host>:9090/nwui)
#   2. AUTHC / REST API authentication & NetWorker Server info (/nwrestapi/v3/global/server)
#   3. NetWorker User Groups & Roles (/nwrestapi/v3/global/usergroups)
#   4. Backup Policies count (/nwrestapi/v3/global/protectionpolicies)
#
# Usage:
#   NW_HOST="nw-server-01.corp.local" NW_USER="administrator" ./networker-api-prep.sh
#   NW_HOST="nw-server-01.corp.local" NW_USER="CORP\\svc-nw-admin" ./networker-api-prep.sh
# ==============================================================================

set -euo pipefail

NW_HOST="${NW_HOST:-nw-server-01.corp.local}"
NW_PORT="${NW_PORT:-9090}"
NW_USER="${NW_USER:-administrator}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="https://${NW_HOST}:${NW_PORT}"

read -r -s -p "Enter Dell NetWorker password for ${NW_USER}: " NW_PASS
echo ""

echo "[1/4] Checking NWUI reachability (${BASE}/nwui)..."
HTTP_CODE=$(curl -sS ${CURL_INSECURE} -o /dev/null -w "%{http_code}" "${BASE}/nwui" || true)
echo "      HTTP status: ${HTTP_CODE} (200/302 expected; 000 = firewall/service down on TCP ${NW_PORT})"

api() {
  curl -sS ${CURL_INSECURE} -u "${NW_USER}:${NW_PASS}" \
    -H "Accept: application/json" "$@"
}

echo "[2/4] Querying NetWorker Server info (/nwrestapi/v3/global/server)..."
RESP=$(api -w "\n%{http_code}" "${BASE}/nwrestapi/v3/global/server")
CODE="${RESP##*$'\n'}"
BODY="${RESP%$'\n'*}"
if [[ "${CODE}" != "200" ]]; then
  echo "      ERROR: HTTP ${CODE} from /nwrestapi/v3/global/server (verify AUTHC user/password and REST API role)." >&2
  exit 1
fi
python3 -c "
import json,sys
d=json.load(sys.stdin)
for s in d.get('servers', [d]):
    print('      Name:', s.get('name'), '| Version:', s.get('version'), '| Platform:', s.get('platform'))
" <<< "${BODY}"

echo "[3/4] Listing NetWorker User Groups (/nwrestapi/v3/global/usergroups)..."
api "${BASE}/nwrestapi/v3/global/usergroups" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for g in d.get('userGroups',[]):
    users=', '.join(g.get('users',[])[:5])
    print(f\"      - {g.get('name')} | users=[{users}]\")
"

echo "[4/4] Checking Protection Policies (/nwrestapi/v3/global/protectionpolicies)..."
api "${BASE}/nwrestapi/v3/global/protectionpolicies" | python3 -c "
import json,sys
d=json.load(sys.stdin)
pols=d.get('protectionPolicies',[])
print(f'      {len(pols)} protection policy/policies visible to {sys.argv[1]}')
" "${NW_USER}"

unset NW_PASS
echo "Done. Reminder: add '>' to CyberArk Platform ForbiddenCharacters and allow TCP ${NW_PORT} from PSM -> ${NW_HOST}."
