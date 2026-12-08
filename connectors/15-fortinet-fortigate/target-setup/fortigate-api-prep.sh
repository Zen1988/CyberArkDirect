#!/usr/bin/env bash
# ==============================================================================
# fortigate-api-prep.sh
# Target-Device REST Verification for Fortinet FortiGate (FortiOS 7.0–7.6)
#
# Pulls FortiOS REST API v2 (/api/v2/*) using a FortiGate REST API Admin token
# to verify:
#   1. FortiOS version, serial & HA mode (/api/v2/monitor/system/status)
#   2. Admin HTTPS port, banners & idle timeout (/api/v2/cmdb/system/global)
#   3. Admin users, trusthost1..10 (PSM IPs MUST be allowed!), 2FA & profiles (/api/v2/cmdb/system/admin)
#   4. Password complexity policy (/api/v2/cmdb/system/password-policy)
#
# Usage:
#   FGT_HOST="fgt-dc1-pri.corp.local" ./fortigate-api-prep.sh
#   FGT_HOST="fgt-dc1-pri.corp.local" FGT_PORT="8443" ./fortigate-api-prep.sh
#
# Create a read-only REST API Admin on FortiGate under:
#   System > Administrators > Create New > REST API Admin (trusthost = your workstation)
# ==============================================================================

set -euo pipefail

FGT_HOST="${FGT_HOST:-fgt-dc1-pri.corp.local}"
FGT_PORT="${FGT_PORT:-443}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="https://${FGT_HOST}:${FGT_PORT}"

read -r -s -p "Enter FortiGate REST API Admin Bearer Token: " FGT_TOKEN
echo ""

api() {
  curl -sS ${CURL_INSECURE} -H "Authorization: Bearer ${FGT_TOKEN}" \
    -H "Accept: application/json" "$@"
}

echo "[1/4] Checking FortiOS status (/api/v2/monitor/system/status)..."
RESP=$(api -w "\n%{http_code}" "${BASE}/api/v2/monitor/system/status")
CODE="${RESP##*$'\n'}"
BODY="${RESP%$'\n'*}"
if [[ "${CODE}" != "200" ]]; then
  echo "      ERROR: HTTP ${CODE} (verify REST API token, trusthost, and admin-sport ${FGT_PORT})." >&2
  exit 1
fi
python3 -c "
import json,sys
d=json.load(sys.stdin); r=d.get('results',{})
print('      Hostname:', r.get('hostname'), '| Version:', d.get('version'), '| Serial:', d.get('serial'), '| Model:', r.get('model'))
" <<< "${BODY}"

echo "[2/4] Checking Global GUI settings (/api/v2/cmdb/system/global)..."
api "${BASE}/api/v2/cmdb/system/global" | python3 -c "
import json,sys
r=json.load(sys.stdin).get('results',{})
for k in ['admin-sport','admintimeout','pre-login-banner','post-login-banner','admin-lockout-threshold','admin-lockout-duration']:
    print(f'      {k}: {r.get(k)}')
"

echo "[3/4] Listing Administrators & Trusted Hosts (/api/v2/cmdb/system/admin)..."
api "${BASE}/api/v2/cmdb/system/admin" | python3 -c "
import json,sys
for a in json.load(sys.stdin).get('results',[]):
    th=[a.get(f'trusthost{i}') for i in range(1,11) if a.get(f'trusthost{i}') and a.get(f'trusthost{i}')!='0.0.0.0 0.0.0.0']
    print(f\"      - {a.get('name')} | profile={a.get('accprofile')} | 2fa={a.get('two-factor')} | trusthosts={th or ['ANY (0.0.0.0/0)']}\")
"

echo "[4/4] Checking Password Policy (/api/v2/cmdb/system/password-policy)..."
api "${BASE}/api/v2/cmdb/system/password-policy" | python3 -c "
import json,sys
r=json.load(sys.stdin).get('results',{})
for k in ['status','minimum-length','min-upper-case-letter','min-lower-case-letter','min-number','min-non-alphanumeric','expire-status','expire-day']:
    print(f'      {k}: {r.get(k)}')
"

unset FGT_TOKEN
echo "Done. Reminder: ensure PSM Server IPs are in trusthost1..10, disable 2FA on the vaulted admin, and add '>' to CyberArk ForbiddenCharacters."
