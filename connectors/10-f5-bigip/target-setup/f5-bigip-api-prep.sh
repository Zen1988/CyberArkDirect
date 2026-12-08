#!/usr/bin/env bash
# ==============================================================================
# f5-bigip-api-prep.sh
# Target-Device iControl REST Verification for F5 BIG-IP (TMOS 15.1 / 16.1 / 17.x)
#
# Pulls iControl REST endpoints to verify:
#   1. Token auth (/mgmt/shared/authn/login, loginProviderName=tmos)
#   2. TMOS version (/mgmt/tm/sys/version)
#   3. httpd allow list (/mgmt/tm/sys/httpd) — PSM IPs MUST be allowed!
#   4. Local users & partition roles (/mgmt/tm/auth/user)
#   5. Remote auth source & password policy (/mgmt/tm/auth/source, /mgmt/tm/auth/password-policy)
#   6. Optional: add PSM IPs to httpd allow list (PSM_IPS="10.50.10.20 10.50.10.21" APPLY=yes)
#
# Usage:
#   BIGIP_HOST="bigip-01a.corp.local" BIGIP_USER="admin" ./f5-bigip-api-prep.sh
#   BIGIP_HOST="bigip-01a.corp.local" PSM_IPS="10.50.10.20 10.50.10.21" APPLY=yes ./f5-bigip-api-prep.sh
#
# For remote-auth (LDAP/TACACS+/RADIUS) admins set LOGIN_PROVIDER="tmos" (default) —
# BIG-IP maps remote users through the "tmos" provider.
# ==============================================================================

set -euo pipefail

BIGIP_HOST="${BIGIP_HOST:-bigip-01a.corp.local}"
BIGIP_PORT="${BIGIP_PORT:-443}"
BIGIP_USER="${BIGIP_USER:-admin}"
LOGIN_PROVIDER="${LOGIN_PROVIDER:-tmos}"
PSM_IPS="${PSM_IPS:-}"
APPLY="${APPLY:-no}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="https://${BIGIP_HOST}:${BIGIP_PORT}"

read -r -s -p "Enter F5 BIG-IP password for ${BIGIP_USER}: " BIGIP_PASS
echo ""

echo "[1/6] Authenticating to iControl REST (${BASE}/mgmt/shared/authn/login)..."
TOKEN=$(python3 - "$BIGIP_USER" "$BIGIP_PASS" "$LOGIN_PROVIDER" <<'PY' | curl -sS ${CURL_INSECURE} -X POST -H "Content-Type: application/json" -d @- "${BASE}/mgmt/shared/authn/login" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('token',{}).get('token',''))"
import json,sys
print(json.dumps({"username":sys.argv[1],"password":sys.argv[2],"loginProviderName":sys.argv[3]}))
PY
)
unset BIGIP_PASS
if [[ -z "${TOKEN}" ]]; then
  echo "      ERROR: authentication failed (check credentials / role / remote auth)." >&2
  exit 1
fi
echo "      OK - X-F5-Auth-Token acquired."

api() { curl -sS ${CURL_INSECURE} -H "X-F5-Auth-Token: ${TOKEN}" -H "Content-Type: application/json" "$@"; }

echo "[2/6] TMOS version (/mgmt/tm/sys/version)..."
api "${BASE}/mgmt/tm/sys/version" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for e in d.get('entries',{}).values():
    s=e.get('nestedStats',{}).get('entries',{})
    print('      Product:',s.get('Product',{}).get('description'),'| Version:',s.get('Version',{}).get('description'),'| Build:',s.get('Build',{}).get('description'))
"

echo "[3/6] httpd allow list (/mgmt/tm/sys/httpd)..."
CURRENT_ALLOW=$(api "${BASE}/mgmt/tm/sys/httpd" | python3 -c "import json,sys; d=json.load(sys.stdin); print(' '.join(d.get('allow',[])))")
echo "      allow: ${CURRENT_ALLOW:-<empty>}"
echo "      authPamIdleTimeout / maxClients:"
api "${BASE}/mgmt/tm/sys/httpd" | python3 -c "import json,sys; d=json.load(sys.stdin); print('       ', d.get('authPamIdleTimeout'), '/', d.get('maxClients'))"

echo "[4/6] Local users & partition roles (/mgmt/tm/auth/user)..."
api "${BASE}/mgmt/tm/auth/user" | python3 -c "
import json,sys
d=json.load(sys.stdin)
for u in d.get('items',[]):
    roles=', '.join(f\"{p.get('name')}={p.get('role')}\" for p in u.get('partitionAccess',[]))
    print(f\"      - {u.get('name')} | shell={u.get('shell','none')} | {roles}\")
"

echo "[5/6] Auth source & password policy..."
api "${BASE}/mgmt/tm/auth/source" | python3 -c "import json,sys; d=json.load(sys.stdin); print('      auth source type:', d.get('type'), '| fallback:', d.get('fallback'))"
api "${BASE}/mgmt/tm/auth/password-policy" | python3 -c "
import json,sys
d=json.load(sys.stdin)
keys=['policyEnforcement','minimumLength','requiredUppercase','requiredLowercase','requiredNumeric','requiredSpecial','maxDuration','passwordMemory','maxLoginFailures']
for k in keys: print(f'      {k}: {d.get(k)}')
"

echo "[6/6] PSM httpd allow list update..."
if [[ -n "${PSM_IPS}" ]]; then
  NEW_ALLOW=$(python3 -c "
import json,sys
cur=sys.argv[1].split(); add=sys.argv[2].split()
print(json.dumps({'allow': cur + [ip for ip in add if ip not in cur]}))" "${CURRENT_ALLOW}" "${PSM_IPS}")
  if [[ "${APPLY}" == "yes" ]]; then
    api -X PATCH -d "${NEW_ALLOW}" "${BASE}/mgmt/tm/sys/httpd" >/dev/null
    api -X POST -d '{"command":"save"}' "${BASE}/mgmt/tm/sys/config" >/dev/null
    echo "      APPLIED + saved: ${NEW_ALLOW}"
  else
    echo "      DRY-RUN (set APPLY=yes to PATCH /mgmt/tm/sys/httpd): ${NEW_ALLOW}"
  fi
else
  echo "      Skipped (set PSM_IPS=\"<ip1> <ip2>\" to add CyberArk PSM servers)."
fi

echo "Done. Reminder: add '>' to the CyberArk Platform ForbiddenCharacters and align CPM rules with the policy above."
