#!/usr/bin/env bash
# ==============================================================================
# apic-api-prep.sh
# Target-Device REST API Verification & User Prep for Cisco APIC (ACI 5.x / 6.x)
#
# Pulls Cisco APIC REST API endpoints to verify:
#   1. APIC REST authentication (/api/aaaLogin.json)
#   2. Fabric controller cluster status (/api/node/class/topSystem.json)
#   3. HTTPS Management Access & Web Session settings (/api/node/mo/uni/fabric/comm-default/https.json)
#   4. Optional: Create a dedicated CyberArk-managed local aaaUser from apic-create-user.json
#
# Usage:
#   APIC_HOST="apic-01.corp.local" \
#   APIC_ADMIN="admin" \
#   ./apic-api-prep.sh
#
# To also provision the dedicated CyberArk user on APIC:
#   APIC_HOST="apic-01.corp.local" \
#   CREATE_USER_JSON="./apic-create-user.json" \
#   ./apic-api-prep.sh
# ==============================================================================

set -euo pipefail

APIC_HOST="${APIC_HOST:-apic-01.corp.local}"
APIC_ADMIN="${APIC_ADMIN:-admin}"
CREATE_USER_JSON="${CREATE_USER_JSON:-}"
CURL_INSECURE="${CURL_INSECURE:--k}"
COOKIE_JAR="$(mktemp)"

cleanup() {
  rm -f "${COOKIE_JAR}"
}
trap cleanup EXIT

read -r -s -p "Enter Cisco APIC password for ${APIC_ADMIN}: " APIC_PASS
echo ""

echo "[1/3] Authenticating against Cisco APIC REST API (https://${APIC_HOST}/api/aaaLogin.json)..."
LOGIN_RESP=$(curl -sS ${CURL_INSECURE} -c "${COOKIE_JAR}" -X POST \
  -H "Content-Type: application/json" \
  -d "{\"aaaUser\":{\"attributes\":{\"name\":\"${APIC_ADMIN}\",\"pwd\":\"${APIC_PASS}\"}}}" \
  "https://${APIC_HOST}/api/aaaLogin.json")

if [[ "${LOGIN_RESP}" != *"token"* ]]; then
  echo "[ERROR] APIC login failed: ${LOGIN_RESP}" >&2
  exit 1
fi
echo "[OK] Authenticated to Cisco APIC REST API."

echo "[2/3] Querying APIC Controllers in Fabric (/api/node/class/topSystem.json?query-target-filter=eq(topSystem.role,\"controller\"))..."
curl -sS ${CURL_INSECURE} -b "${COOKIE_JAR}" \
  "https://${APIC_HOST}/api/node/class/topSystem.json?query-target-filter=eq(topSystem.role,%22controller%22)" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); [print(f\"      - {x['topSystem']['attributes']['name']} | OOB={x['topSystem']['attributes']['oobMgmtAddr']} | State={x['topSystem']['attributes']['state']}\") for x in d.get('imdata',[])]"

echo "[3/3] Checking APIC HTTPS Management Access Policy (/api/node/mo/uni/fabric/comm-default/https.json)..."
curl -sS ${CURL_INSECURE} -b "${COOKIE_JAR}" \
  "https://${APIC_HOST}/api/node/mo/uni/fabric/comm-default/https.json" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); attrs=d['imdata'][0]['commHttps']['attributes']; print(f\"      AdminState={attrs.get('adminSt')} | Port={attrs.get('port')} | TLSv1.2={attrs.get('tlsv1_2')} | TLSv1.3={attrs.get('tlsv1_3')}\")"

if [[ -n "${CREATE_USER_JSON}" ]]; then
  echo ""
  echo "[EXTRA] Provisioning CyberArk-managed aaaUser from ${CREATE_USER_JSON}..."
  curl -sS ${CURL_INSECURE} -b "${COOKIE_JAR}" -X POST \
    -H "Content-Type: application/json" \
    -d @"${CREATE_USER_JSON}" \
    "https://${APIC_HOST}/api/node/mo/uni/userext.json" | python3 -m json.tool
fi
