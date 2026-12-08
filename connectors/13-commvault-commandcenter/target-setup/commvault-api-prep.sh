#!/usr/bin/env bash
# ==============================================================================
# commvault-api-prep.sh
# Target-Device REST Verification for Commvault Command Center (11.2x–11.4x)
#
# Pulls Commvault REST API (/commandcenter/api/*) endpoints to verify:
#   1. Token login (POST /commandcenter/api/Login with base64 password)
#   2. CommServe details (GET /commandcenter/api/CommServ)
#   3. Users & authentication type (GET /commandcenter/api/User)
#   4. Configured Identity Servers / SAML / AD (GET /commandcenter/api/IdentityServer)
#
# Usage:
#   CV_HOST="cv-commserve-01.corp.local" CV_USER="admin" ./commvault-api-prep.sh
#   CV_HOST="cv-commserve-01.corp.local" CV_USER="CORP\\svc-cv-admin" ./commvault-api-prep.sh
# ==============================================================================

set -euo pipefail

CV_HOST="${CV_HOST:-cv-commserve-01.corp.local}"
CV_PORT="${CV_PORT:-443}"
CV_USER="${CV_USER:-admin}"
API_PATH="${API_PATH:-/commandcenter/api}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="https://${CV_HOST}:${CV_PORT}${API_PATH}"

read -r -s -p "Enter Commvault password for ${CV_USER}: " CV_PASS
echo ""

echo "[1/4] Authenticating to Commvault REST API (${BASE}/Login)..."
TOKEN=$(python3 - "$CV_USER" "$CV_PASS" <<'PY' | curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d @- "${BASE}/Login" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('token',''))"
import base64,json,sys
print(json.dumps({"username":sys.argv[1],"password":base64.b64encode(sys.argv[2].encode()).decode()}))
PY
)
unset CV_PASS
if [[ -z "${TOKEN}" ]]; then
  echo "      ERROR: Login failed (check credentials, DOMAIN\\user format, or 2FA/SAML enforcement)." >&2
  exit 1
fi
echo "      OK - QSDK Authtoken acquired."

api() { curl -sS ${CURL_INSECURE} -H "Authtoken: ${TOKEN}" -H "Accept: application/json" "$@"; }

echo "[2/4] Querying CommServe info (/CommServ)..."
api "${BASE}/CommServ" | python3 -c "
import json,sys
d=json.load(sys.stdin)
cs=d.get('commserv', d)
print('      CommServe:', cs.get('commservName', cs.get('hostName')), '| Version:', cs.get('version', 'n/a'))
"

echo "[3/4] Listing CommCell Users (first 15 from /User)..."
api "${BASE}/User" | python3 -c "
import json,sys
d=json.load(sys.stdin)
users=d.get('users',[])
print(f'      Total users: {len(users)}')
for u in users[:15]:
    ue=u.get('userEntity',{})
    print(f\"      - {ue.get('userName')} | enabled={u.get('enableUser')} | email={u.get('email','')}\")
"

echo "[4/4] Checking Identity Servers / SAML / AD (/IdentityServer)..."
api "${BASE}/IdentityServer" | python3 -c "
import json,sys
d=json.load(sys.stdin)
idps=d.get('identityServers', d.get('providers', []))
print(f'      Configured identity providers: {len(idps)}')
for i in idps:
    print(f\"      - {i.get('IdentityServerName', i.get('name'))} (type={i.get('type', i.get('serviceType','n/a'))})\")
"

api -X POST "${BASE}/Logout" >/dev/null || true
echo "Done. Reminder: exclude the vaulted account from Commvault 2FA/SAML redirect and add '>' to CyberArk ForbiddenCharacters."
