#!/usr/bin/env bash
# ==============================================================================
# nsxt-api-prep.sh
# Target-Device REST API Verification & RBAC Prep for VMware NSX-T Manager 3.x/4.x
#
# Pulls NSX-T Manager REST APIs to verify:
#   1. Cluster status (/api/v1/cluster/status)
#   2. Authentication & lockout policy (/api/v1/node/aaa/auth-policy)
#   3. Current RBAC role bindings (/api/v1/aaa/role-bindings)
#   4. Optional: Create an RBAC role binding for your CyberArk vaulted LDAP user
#
# Usage:
#   NSX_HOST="nsx-mgr-vip.corp.local" \
#   NSX_ADMIN="admin" \
#   ./nsxt-api-prep.sh
#
# To also create a role binding for a vaulted LDAP user:
#   NSX_HOST="nsx-mgr-vip.corp.local" \
#   CREATE_BINDING_USER="svc-nsx-admin@corp.local" \
#   CREATE_BINDING_ROLE="enterprise_admin" \
#   ./nsxt-api-prep.sh
# ==============================================================================

set -euo pipefail

NSX_HOST="${NSX_HOST:-nsx-mgr-vip.corp.local}"
NSX_ADMIN="${NSX_ADMIN:-admin}"
CREATE_BINDING_USER="${CREATE_BINDING_USER:-}"
CREATE_BINDING_ROLE="${CREATE_BINDING_ROLE:-enterprise_admin}"
CURL_INSECURE="${CURL_INSECURE:--k}"

read -r -s -p "Enter NSX Manager password for ${NSX_ADMIN}: " NSX_PASS
echo ""

echo "[1/3] Checking NSX-T Cluster Status (/api/v1/cluster/status)..."
curl -sS ${CURL_INSECURE} -u "${NSX_ADMIN}:${NSX_PASS}" \
  "https://${NSX_HOST}/api/v1/cluster/status" | python3 -c "import json,sys; d=json.load(sys.stdin); print('      Control Cluster Status:', d.get('control_cluster_status',{}).get('status')); print('      Mgmt Cluster Status:   ', d.get('mgmt_cluster_status',{}).get('status'))"

echo "[2/3] Checking NSX-T Auth & Lockout Policy (/api/v1/node/aaa/auth-policy)..."
curl -sS ${CURL_INSECURE} -u "${NSX_ADMIN}:${NSX_PASS}" \
  "https://${NSX_HOST}/api/v1/node/aaa/auth-policy" | python3 -m json.tool

echo "[3/3] Listing Existing RBAC Role Bindings (/api/v1/aaa/role-bindings)..."
curl -sS ${CURL_INSECURE} -u "${NSX_ADMIN}:${NSX_PASS}" \
  "https://${NSX_HOST}/api/v1/aaa/role-bindings" | python3 -c "import json,sys; d=json.load(sys.stdin); [print(f\"      - {r.get('name')} ({r.get('type')}) -> {[x.get('role') for x in r.get('roles',[])]}\") for r in d.get('results',[])]"

if [[ -n "${CREATE_BINDING_USER}" ]]; then
  echo ""
  echo "[EXTRA] Creating RBAC Role Binding for '${CREATE_BINDING_USER}' with role '${CREATE_BINDING_ROLE}'..."
  curl -sS ${CURL_INSECURE} -X POST -u "${NSX_ADMIN}:${NSX_PASS}" \
    -H "Content-Type: application/json" \
    -d "{
      \"name\": \"${CREATE_BINDING_USER}\",
      \"type\": \"remote_user\",
      \"roles\": [{\"role\": \"${CREATE_BINDING_ROLE}\"}]
    }" \
    "https://${NSX_HOST}/api/v1/aaa/role-bindings" | python3 -m json.tool
fi
