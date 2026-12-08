#!/usr/bin/env bash
# ==============================================================================
# vra-vidm-api-prep.sh
# Target-Device REST API Verification for VMware vRA 8.x / Aria Automation
#
# Pulls vRA CSP Identity & IaaS REST APIs to verify:
#   1. vRA redirect target (discovers vIDM / Workspace ONE Access FQDN needed by PSM firewall)
#   2. CSP Identity login (/csp/gateway/am/api/login?access_token)
#   3. IaaS API token exchange (/iaas/api/login) & project visibility
#
# Usage:
#   VRA_HOST="vra-prod-01.corp.local" \
#   VRA_USER="svc-vra-admin" \
#   VRA_DOMAIN="corp.local" \
#   ./vra-vidm-api-prep.sh
# ==============================================================================

set -euo pipefail

VRA_HOST="${VRA_HOST:-vra-prod-01.corp.local}"
VRA_USER="${VRA_USER:-svc-vra-admin}"
VRA_DOMAIN="${VRA_DOMAIN:-corp.local}"
CURL_INSECURE="${CURL_INSECURE:--k}"

read -r -s -p "Enter vRA / vIDM password for ${VRA_USER} (${VRA_DOMAIN}): " VRA_PASS
echo ""

echo "[1/3] Inspecting vRA redirect header to identify vIDM / Workspace ONE Access FQDN..."
REDIRECT_LOC=$(curl -sSI ${CURL_INSECURE} "https://${VRA_HOST}/" | awk 'BEGIN{IGNORECASE=1} /^location:/ {print $2}' | tr -d '\r')
echo "      Initial Redirect: ${REDIRECT_LOC:-<none>}"
echo "      IMPORTANT: Ensure PSM servers can reach BOTH https://${VRA_HOST}:443 AND the vIDM host above on TCP 443."

echo "[2/3] Authenticating against vRA CSP Identity API (/csp/gateway/am/api/login?access_token)..."
CSP_RESP=$(curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"${VRA_USER}\",\"password\":\"${VRA_PASS}\",\"domain\":\"${VRA_DOMAIN}\"}" \
  "https://${VRA_HOST}/csp/gateway/am/api/login?access_token")

REFRESH_TOKEN=$(printf '%s' "${CSP_RESP}" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('refresh_token',''))" 2>/dev/null || true)

if [[ -z "${REFRESH_TOKEN}" ]]; then
  echo "[ERROR] CSP login failed. Response: ${CSP_RESP}" >&2
  exit 1
fi
echo "[OK] Obtained vRA CSP refresh_token."

echo "[3/3] Exchanging refresh_token for IaaS Bearer token (/iaas/api/login)..."
IAAS_RESP=$(curl -sS ${CURL_INSECURE} -X POST \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"${REFRESH_TOKEN}\"}" \
  "https://${VRA_HOST}/iaas/api/login")

BEARER=$(printf '%s' "${IAAS_RESP}" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('token',''))" 2>/dev/null || true)
if [[ -z "${BEARER}" ]]; then
  echo "[ERROR] IaaS token exchange failed. Response: ${IAAS_RESP}" >&2
  exit 1
fi

echo "[OK] IaaS API authentication succeeded. Querying Cloud Zones count..."
curl -sS ${CURL_INSECURE} \
  -H "Authorization: Bearer ${BEARER}" \
  "https://${VRA_HOST}/iaas/api/zones" | python3 -c "import json,sys; d=json.load(sys.stdin); print('      Cloud Zones visible:', d.get('totalElements', 'unknown'))"
