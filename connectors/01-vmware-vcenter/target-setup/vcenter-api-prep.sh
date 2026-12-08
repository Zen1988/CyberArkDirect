#!/usr/bin/env bash
# ==============================================================================
# vcenter-api-prep.sh
# Target-Device Verification & API Prep for VMware vCenter Server 8.x / 9.x
#
# Pulls vCenter REST API endpoints to verify:
#   1. Connectivity & vSphere Automation API authentication (/api/session)
#   2. Appliance system health (/api/appliance/health/system)
#   3. Downloadable vCenter Root CA bundle (/certs/download.zip) for PSM trust store
#   4. SSO / VAMI readiness notes
#
# Usage:
#   VCENTER_HOST="vcenter-prod-01.corp.local" \
#   VCENTER_USER="administrator@vsphere.local" \
#   ./vcenter-api-prep.sh
# ==============================================================================

set -euo pipefail

VCENTER_HOST="${VCENTER_HOST:-vcenter-prod-01.corp.local}"
VCENTER_USER="${VCENTER_USER:-administrator@vsphere.local}"
CURL_INSECURE="${CURL_INSECURE:--k}" # Remove -k once enterprise CA cert is trusted

read -r -s -p "Enter vCenter SSO password for ${VCENTER_USER}: " VCENTER_PASS
echo ""

echo "[1/4] Authenticating against vCenter REST API (https://${VCENTER_HOST}/api/session)..."
SESSION_TOKEN=$(curl -sS ${CURL_INSECURE} -X POST \
  -u "${VCENTER_USER}:${VCENTER_PASS}" \
  "https://${VCENTER_HOST}/api/session" | tr -d '"')

if [[ -z "${SESSION_TOKEN}" || "${SESSION_TOKEN}" == *"error"* ]]; then
  echo "[ERROR] Failed to obtain vCenter API session token: ${SESSION_TOKEN}" >&2
  exit 1
fi
echo "[OK] Authenticated to vCenter REST API."

cleanup() {
  curl -sS ${CURL_INSECURE} -X DELETE \
    -H "vmware-api-session-id: ${SESSION_TOKEN}" \
    "https://${VCENTER_HOST}/api/session" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[2/4] Checking vCenter Appliance health (/api/appliance/health/system)..."
HEALTH=$(curl -sS ${CURL_INSECURE} \
  -H "vmware-api-session-id: ${SESSION_TOKEN}" \
  "https://${VCENTER_HOST}/api/appliance/health/system")
echo "      System Health: ${HEALTH}"

echo "[3/4] Checking vCenter Appliance version (/api/appliance/system/version)..."
curl -sS ${CURL_INSECURE} \
  -H "vmware-api-session-id: ${SESSION_TOKEN}" \
  "https://${VCENTER_HOST}/api/appliance/system/version"
echo ""

echo "[4/4] Downloading vCenter Trusted Root CA bundle (for PSM trust store)..."
OUT_ZIP="./vcenter-${VCENTER_HOST}-certs.zip"
curl -sS ${CURL_INSECURE} -o "${OUT_ZIP}" "https://${VCENTER_HOST}/certs/download.zip"
echo "[OK] Saved Root CA bundle to ${OUT_ZIP}."
echo "     Import certs/win/*.crt into PSM Local Computer -> Trusted Root Certification Authorities,"
echo "     then set EnforceCertificateValidation=\"Yes\" in CC-PSM-vCenterWeb.xml."
