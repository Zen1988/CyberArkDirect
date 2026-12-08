#!/usr/bin/env bash
# ==============================================================================
# f5-bigiq-api-prep.sh
# Target-Device REST Verification for F5 BIG-IQ Centralized Management (8.x)
#
# Pulls BIG-IQ REST endpoints to verify:
#   1. Token auth (/mgmt/shared/authn/login with loginProviderName)
#   2. Available login providers (/mgmt/cm/system/authn/providers/*)
#   3. BIG-IQ version & HA role (/mgmt/shared/identified-devices/config/device-info, /mgmt/shared/ha/state)
#   4. Users (/mgmt/shared/authz/users) and role assignments (/mgmt/shared/authz/roles)
#   5. Managed BIG-IP devices count (/mgmt/shared/resolver/device-groups/cm-bigip-allBigIpDevices/devices)
#
# Usage:
#   BIGIQ_HOST="bigiq-cm-01.corp.local" BIGIQ_USER="admin" ./f5-bigiq-api-prep.sh
#   BIGIQ_HOST="bigiq-cm-01.corp.local" BIGIQ_USER="svc-bigiq-admin" LOGIN_PROVIDER="CORP-LDAP" ./f5-bigiq-api-prep.sh
#
# LOGIN_PROVIDER defaults to "local". Set it to the remote provider name
# (LDAP / RADIUS / TACACS+) if the vaulted account is a directory account.
# ==============================================================================

set -euo pipefail

BIGIQ_HOST="${BIGIQ_HOST:-bigiq-cm-01.corp.local}"
BIGIQ_PORT="${BIGIQ_PORT:-443}"
BIGIQ_USER="${BIGIQ_USER:-admin}"
LOGIN_PROVIDER="${LOGIN_PROVIDER:-local}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="https://${BIGIQ_HOST}:${BIGIQ_PORT}"

read -r -s -p "Enter F5 BIG-IQ password for ${BIGIQ_USER}: " BIGIQ_PASS
echo ""

echo "[1/5] Authenticating to BIG-IQ REST (${BASE}/mgmt/shared/authn/login, provider=${LOGIN_PROVIDER})..."
TOKEN=$(python3 - "$BIGIQ_USER" "$BIGIQ_PASS" "$LOGIN_PROVIDER" <<'PY' | curl -sS ${CURL_INSECURE} -X POST -H "Content-Type: application/json" -d @- "${BASE}/mgmt/shared/authn/login" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('token',{}).get('token',''))"
import json,sys
print(json.dumps({"username":sys.argv[1],"password":sys.argv[2],"loginProviderName":sys.argv[3]}))
PY
)
unset BIGIQ_PASS
if [[ -z "${TOKEN}" ]]; then
  echo "      ERROR: authentication failed (check credentials, LOGIN_PROVIDER, or that this node is the HA Primary)." >&2
  exit 1
fi
echo "      OK - X-F5-Auth-Token acquired."

api() { curl -sS ${CURL_INSECURE} -H "X-F5-Auth-Token: ${TOKEN}" -H "Content-Type: application/json" "$@"; }

echo "[2/5] Configured login providers..."
for p in local ldap radius tacacs; do
  api "${BASE}/mgmt/cm/system/authn/providers/${p}" 2>/dev/null | python3 -c "
import json,sys
try:
    d=json.load(sys.stdin)
except Exception:
    sys.exit(0)
for i in d.get('items',[]):
    print(f\"      - [{sys.argv[1]}] {i.get('name')}\")
" "${p}" || true
done

echo "[3/5] BIG-IQ version & HA state..."
api "${BASE}/mgmt/shared/identified-devices/config/device-info" | python3 -c "
import json,sys
d=json.load(sys.stdin)
print('      Hostname:',d.get('hostname'),'| Product:',d.get('product'),'| Version:',d.get('version'),'| Build:',d.get('build'))
"
api "${BASE}/mgmt/shared/ha/state" 2>/dev/null | python3 -c "
import json,sys
try:
    d=json.load(sys.stdin); print('      HA state:', json.dumps(d)[:300])
except Exception:
    print('      HA state endpoint not available (standalone or older release).')
" || true

echo "[4/5] Users & roles..."
api "${BASE}/mgmt/shared/authz/users" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for u in d.get('items',[]):
    print(f\"      - {u.get('name')} | displayName={u.get('displayName','')}\")
"
api "${BASE}/mgmt/shared/authz/roles" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for r in d.get('items',[]):
    members=[ref.get('link','').rsplit('/',1)[-1] for ref in r.get('userReferences',[])]
    if members:
        print(f\"      - Role '{r.get('displayName', r.get('name'))}': {', '.join(members)}\")
"

echo "[5/5] Managed BIG-IP devices..."
api "${BASE}/mgmt/shared/resolver/device-groups/cm-bigip-allBigIpDevices/devices" | python3 -c "
import json,sys
d=json.load(sys.stdin)
items=d.get('items',[])
print(f'      {len(items)} managed BIG-IP device(s)')
for i in items[:20]:
    print(f\"      - {i.get('hostname')} ({i.get('address')}) v{i.get('version')}\")
"

echo "Done. Reminder: add '>' to the CyberArk Platform ForbiddenCharacters and point Single-Target accounts at the HA Primary (or use the Multi-Target connector)."
