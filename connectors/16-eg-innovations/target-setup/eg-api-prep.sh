#!/usr/bin/env bash
# ==============================================================================
# eg-api-prep.sh
# Target-Device REST Verification for eG Innovations eG Enterprise (7.x)
#
# Verifies eG Manager web login servlet reachability and queries eG REST API
# (/api/eg/*) using the official managerurl / user / pwd (base64) headers:
#   1. Web login servlet reachability (https://<host>:7077/final/servlet/com.egurkha.EgLoginServlet)
#   2. eG REST API authentication & Zone/Alarm query (/api/eg/analytics/getAlarms)
#   3. Monitored component types check (/api/eg/analytics/showComponents or getZoneData)
#
# Usage:
#   EG_HOST="eg-mgr-01.corp.local" EG_USER="admin" ./eg-api-prep.sh
#   EG_HOST="eg-mgr-01.corp.local" EG_SCHEME="http" EG_PORT="7077" EG_USER="CORP/svc-eg-admin" ./eg-api-prep.sh
# ==============================================================================

set -euo pipefail

EG_HOST="${EG_HOST:-eg-mgr-01.corp.local}"
EG_PORT="${EG_PORT:-7077}"
EG_SCHEME="${EG_SCHEME:-https}"
EG_USER="${EG_USER:-admin}"
CURL_INSECURE="${CURL_INSECURE:--k}"
BASE="${EG_SCHEME}://${EG_HOST}:${EG_PORT}"

read -r -s -p "Enter eG Enterprise password for ${EG_USER}: " EG_PASS
echo ""

PWD_B64=$(printf '%s' "${EG_PASS}" | base64 | tr -d '\n')
unset EG_PASS

echo "[1/3] Checking eG Web Login Servlet (${BASE}/final/servlet/com.egurkha.EgLoginServlet)..."
HTTP_CODE=$(curl -sS ${CURL_INSECURE} -o /dev/null -w "%{http_code}" \
  "${BASE}/final/servlet/com.egurkha.EgLoginServlet" || true)
echo "      HTTP status: ${HTTP_CODE} (200/302 expected on TCP ${EG_PORT})"

eg_api() {
  local endpoint="$1"
  local body="${2:-{}}"
  curl -sS ${CURL_INSECURE} -X POST \
    -H "Content-Type: application/json" \
    -H "managerurl: ${BASE}" \
    -H "user: ${EG_USER}" \
    -H "pwd: ${PWD_B64}" \
    -d "${body}" \
    "${BASE}${endpoint}"
}

echo "[2/3] Testing eG REST API auth (/api/eg/analytics/getAlarms)..."
RESP=$(eg_api "/api/eg/analytics/getAlarms" '{"showDetails":"false"}' || true)
echo "      Response preview: ${RESP:0:240}"

echo "[3/3] Querying Zones (/api/eg/analytics/getZoneData)..."
ZRESP=$(eg_api "/api/eg/analytics/getZoneData" '{}' || true)
echo "      Response preview: ${ZRESP:0:240}"

unset PWD_B64
echo "Done. Reminder: NEVER use egQuickLaunch.jsp?user=..&pass=.. (leaks password in URL). Keep quick_launch=false and use PSM WebForm injection."
