#!/usr/bin/env bash
# ==============================================================================
# smart1-api-prep.sh
# Target-Device Management REST API Verification for Check Point Smart-1 (R81/R82)
#
# Pulls Check Point Management API (/web_api/*) endpoints to verify:
#   1. Management API login (/web_api/login) & session ID (X-chkp-sid)
#   2. Trusted GUI Clients (/web_api/show-trusted-clients) — PSM IPs MUST be allowed!
#   3. Management API access settings (/web_api/show-api-settings)
#   4. Smart-1 Administrators & Permission Profiles (/web_api/show-administrators)
#   5. Password complexity requirements (/web_api/show-cp-password-requirements)
#
# Usage:
#   SMART1_HOST="smart1-pri.corp.local" \
#   SMART1_USER="admin" \
#   ./smart1-api-prep.sh
#
# For Multi-Domain Server (MDS), optionally specify SMART1_DOMAIN="Domain_Name".
# ==============================================================================

set -euo pipefail

SMART1_HOST="${SMART1_HOST:-smart1-pri.corp.local}"
SMART1_PORT="${SMART1_PORT:-443}"
SMART1_USER="${SMART1_USER:-admin}"
SMART1_DOMAIN="${SMART1_DOMAIN:-}"
CURL_INSECURE="${CURL_INSECURE:--k}"

read -r -s -p "Enter Check Point Smart-1 password for ${SMART1_USER}: " SMART1_PASS
echo ""

LOGIN_PAYLOAD="{\"user\":\"${SMART1_USER}\",\"password\":\"${SMART1_PASS}\"}"
if [[ -n "${SMART1_DOMAIN}" ]]; then
  LOGIN_PAYLOAD="{\"user\":\"${SMART1_USER}\",\"password\":\"${SMART1_PASS}\",\"domain\":\"${SMART1_DOMAIN}\"}"
fi

echo "[1/5] Authenticating to Check Point Management REST API (https://${SMART1_HOST}:${SMART1_PORT}/web_api/login)..."
LOGIN_RESP=$(curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -d "${LOGIN_PAYLOAD}" \
  "https://${SMART1_HOST}:${SMART1_PORT}/web_api/login")

SID=$(printf '%s' "${LOGIN_RESP}" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('sid',''))" 2>/dev/null || true)

if [[ -z "${SID}" ]]; then
  echo "[ERROR] Smart-1 Management API login failed: ${LOGIN_RESP}" >&2
  exit 1
fi
echo "[OK] Obtained Check Point Management API SID."

cleanup() {
  curl -sS ${CURL_INSECURE} -X POST \
    -H "Content-Type: application/json" \
    -H "X-chkp-sid: ${SID}" \
    -d '{}' \
    "https://${SMART1_HOST}:${SMART1_PORT}/web_api/logout" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[2/5] Checking Trusted GUI Clients (CyberArk PSM Server IPs MUST be included!)..."
curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -H "X-chkp-sid: ${SID}" \
  -d '{"details-level":"standard"}' \
  "https://${SMART1_HOST}:${SMART1_PORT}/web_api/show-trusted-clients" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); [print(f\"      - {o.get('name')} ({o.get('type')})\") for o in d.get('objects',[])]"

echo "[3/5] Checking Management API Access Settings (/web_api/show-api-settings)..."
curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -H "X-chkp-sid: ${SID}" \
  -d '{}' \
  "https://${SMART1_HOST}:${SMART1_PORT}/web_api/show-api-settings" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print('      accepted-api-calls-from:', d.get('accepted-api-calls-from'))"

echo "[4/5] Listing Smart-1 Administrators (/web_api/show-administrators)..."
curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -H "X-chkp-sid: ${SID}" \
  -d '{"details-level":"full"}' \
  "https://${SMART1_HOST}:${SMART1_PORT}/web_api/show-administrators" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); [print(f\"      - {o.get('name')} | Auth={o.get('authentication-method')} | Profile={o.get('permissions-profile',[{}])[0].get('name','n/a') if isinstance(o.get('permissions-profile'),list) else o.get('permissions-profile','n/a')}\") for o in d.get('objects',[])]"

echo "[5/5] Checking Smart-1 Password Complexity Requirements..."
curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -H "X-chkp-sid: ${SID}" \
  -d '{}' \
  "https://${SMART1_HOST}:${SMART1_PORT}/web_api/show-cp-password-requirements" | python3 -m json.tool
