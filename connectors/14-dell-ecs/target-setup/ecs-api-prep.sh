#!/usr/bin/env bash
# ==============================================================================
# ecs-api-prep.sh
# Target-Device Management REST Verification for Dell ECS (3.6 / 3.7 / 3.8)
#
# Pulls Dell ECS Management REST API (TCP 4443) endpoints to verify:
#   1. Token acquisition (GET https://<host>:4443/login -> X-SDS-AUTH-TOKEN)
#   2. Cluster nodes & VDC info (GET /vdc/nodes)
#   3. Management users & roles (GET /vdc/users)
#   4. Authentication providers / AD / LDAP (GET /vdc/admin/authnproviders)
#   5. Namespaces count (GET /object/namespaces) & clean logout (GET /logout)
#
# Usage:
#   ECS_HOST="ecs-mgmt-vip.corp.local" ECS_USER="root" ./ecs-api-prep.sh
# ==============================================================================

set -euo pipefail

ECS_HOST="${ECS_HOST:-ecs-mgmt-vip.corp.local}"
ECS_API_PORT="${ECS_API_PORT:-4443}"
ECS_USER="${ECS_USER:-root}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="https://${ECS_HOST}:${ECS_API_PORT}"

read -r -s -p "Enter Dell ECS management password for ${ECS_USER}: " ECS_PASS
echo ""

echo "[1/5] Authenticating to Dell ECS Management REST API (${BASE}/login)..."
TOKEN=$(curl -sSi ${CURL_INSECURE} -u "${ECS_USER}:${ECS_PASS}" "${BASE}/login" \
  | awk 'BEGIN{IGNORECASE=1} /^X-SDS-AUTH-TOKEN:/ {gsub(/\r/,"",$2); print $2; exit}')
unset ECS_PASS
if [[ -z "${TOKEN}" ]]; then
  echo "      ERROR: Authentication failed (check credentials, management role, or TCP ${ECS_API_PORT})." >&2
  exit 1
fi
echo "      OK - X-SDS-AUTH-TOKEN acquired."

api() { curl -sS ${CURL_INSECURE} -H "X-SDS-AUTH-TOKEN: ${TOKEN}" -H "Accept: application/json" "$@"; }

echo "[2/5] Listing ECS VDC Nodes (/vdc/nodes)..."
api "${BASE}/vdc/nodes" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for n in d.get('node',[]):
    print(f\"      - {n.get('nodename')} ({n.get('ip')}) | version={n.get('version')}\")
"

echo "[3/5] Listing ECS Management Users (/vdc/users)..."
api "${BASE}/vdc/users" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for u in d.get('mgmt_user_info',[]):
    print(f\"      - {u.get('userId')} | sysAdmin={u.get('isSystemAdmin')} | sysMonitor={u.get('isSystemMonitor')} | locked={u.get('isLocked')}\")
"

echo "[4/5] Checking External Auth Providers (/vdc/admin/authnproviders)..."
api "${BASE}/vdc/admin/authnproviders" | python3 -c "
import json,sys
d=json.load(sys.stdin)
provs=d.get('authnprovider',[])
print(f'      {len(provs)} external auth provider(s)')
for p in provs:
    print(f\"      - {p.get('name')} (mode={p.get('mode')})\")
"

echo "[5/5] Counting Namespaces (/object/namespaces) & logging out..."
api "${BASE}/object/namespaces" | python3 -c "
import json,sys
d=json.load(sys.stdin)
print('      Namespaces:', len(d.get('namespace',[])))
"
api "${BASE}/logout" >/dev/null || true

echo "Done. Reminder: Portal uses TCP 443 (REST API uses 4443). Add '>' to CyberArk Platform ForbiddenCharacters."
