#!/usr/bin/env bash
# ==============================================================================
# prism-api-prep.sh
# Target-Device REST API Verification for Nutanix Prism Central & Prism Element
#
# Pulls Nutanix REST API endpoints on port 9440 to verify:
#   1. Prism Central v3 Cluster inventory (/api/nutanix/v3/clusters/list)
#   2. Prism Central v3 Directory Services / IAM check (/api/nutanix/v3/directory_services/list)
#   3. Fallback check for Prism Element v2 (/PrismGateway/services/rest/v2.0/cluster/)
#
# Usage:
#   PRISM_HOST="prism-central.corp.local" \
#   PRISM_USER="svc-nutanix-admin@corp.local" \
#   ./prism-api-prep.sh
# ==============================================================================

set -euo pipefail

PRISM_HOST="${PRISM_HOST:-prism-central.corp.local}"
PRISM_PORT="${PRISM_PORT:-9440}"
PRISM_USER="${PRISM_USER:-svc-nutanix-admin@corp.local}"
CURL_INSECURE="${CURL_INSECURE:--k}"

read -r -s -p "Enter Nutanix Prism password for ${PRISM_USER}: " PRISM_PASS
echo ""

echo "[1/3] Checking Prism Central v3 Clusters (/api/nutanix/v3/clusters/list)..."
V3_RESP=$(curl -sS ${CURL_INSECURE} -w "\n%{http_code}" -X POST \
  -u "${PRISM_USER}:${PRISM_PASS}" \
  -H "Content-Type: application/json" \
  -d '{"kind":"cluster"}' \
  "https://${PRISM_HOST}:${PRISM_PORT}/api/nutanix/v3/clusters/list")

HTTP_CODE=$(printf '%s' "${V3_RESP}" | tail -n1)
BODY=$(printf '%s' "${V3_RESP}" | sed '$d')

if [[ "${HTTP_CODE}" == "200" ]]; then
  printf '%s' "${BODY}" | python3 -c "import json,sys; d=json.load(sys.stdin); [print(f\"      - Cluster: {e['spec']['name']} | Version: {e['status']['resources']['config'].get('software_map',{}).get('NOS',{}).get('version','n/a')}\") for e in d.get('entities',[])]"
  echo "[2/3] Checking Configured Directory Services (LDAP/AD)..."
  curl -sS ${CURL_INSECURE} -X POST \
    -u "${PRISM_USER}:${PRISM_PASS}" \
    -H "Content-Type: application/json" \
    -d '{"kind":"directory_service"}' \
    "https://${PRISM_HOST}:${PRISM_PORT}/api/nutanix/v3/directory_services/list" \
    | python3 -c "import json,sys; d=json.load(sys.stdin); [print(f\"      - Directory: {e['spec']['name']} | Domain: {e['spec']['resources'].get('domain_name')}\") for e in d.get('entities',[])]"
else
  echo "      Prism Central v3 returned HTTP ${HTTP_CODE}; trying Prism Element v2 (/PrismGateway/services/rest/v2.0/cluster/)..."
  curl -sS ${CURL_INSECURE} -u "${PRISM_USER}:${PRISM_PASS}" \
    "https://${PRISM_HOST}:${PRISM_PORT}/PrismGateway/services/rest/v2.0/cluster/" \
    | python3 -c "import json,sys; d=json.load(sys.stdin); print(f\"      Prism Element Cluster: {d.get('name')} | AOS: {d.get('version')} | VIP: {d.get('cluster_external_ipaddress')}\")"
fi

echo "[3/3] Reminder: Ensure TCP ${PRISM_PORT} is open from all CyberArk PSM servers to ${PRISM_HOST}."
