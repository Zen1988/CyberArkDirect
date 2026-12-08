#!/usr/bin/env bash
# ==============================================================================
# panorama-api-prep.sh
# Target-Device XML API Verification & Prep for Palo Alto Panorama (PAN-OS 10/11)
#
# Pulls Palo Alto XML API endpoints to verify:
#   1. API Key generation (/api/?type=keygen)
#   2. Panorama system info & PAN-OS version (show system info)
#   3. Management Interface Permitted IP Addresses (ensure PSM IPs are whitelisted!)
#   4. Existing Administrator accounts (mgt-config/users)
#
# Usage:
#   PANORAMA_HOST="panorama-pri.corp.local" \
#   PANORAMA_USER="admin" \
#   ./panorama-api-prep.sh
# ==============================================================================

set -euo pipefail

PANORAMA_HOST="${PANORAMA_HOST:-panorama-pri.corp.local}"
PANORAMA_USER="${PANORAMA_USER:-admin}"
CURL_INSECURE="${CURL_INSECURE:--k}"

read -r -s -p "Enter Panorama password for ${PANORAMA_USER}: " PANORAMA_PASS
echo ""

echo "[1/4] Generating PAN-OS XML API key (https://${PANORAMA_HOST}/api/?type=keygen)..."
KEY_XML=$(curl -sS ${CURL_INSECURE} -X POST \
  --data-urlencode "type=keygen" \
  --data-urlencode "user=${PANORAMA_USER}" \
  --data-urlencode "password=${PANORAMA_PASS}" \
  "https://${PANORAMA_HOST}/api/")

API_KEY=$(printf '%s' "${KEY_XML}" | python3 -c "import sys,xml.etree.ElementTree as ET; r=ET.fromstring(sys.stdin.read()); k=r.find('.//key'); print(k.text if k is not None else '')" 2>/dev/null || true)

if [[ -z "${API_KEY}" ]]; then
  echo "[ERROR] Failed to obtain Panorama API key. Response: ${KEY_XML}" >&2
  exit 1
fi
echo "[OK] Obtained PAN-OS API key."

echo "[2/4] Querying Panorama System Info & Version..."
curl -sS ${CURL_INSECURE} -G \
  -H "X-PAN-KEY: ${API_KEY}" \
  --data-urlencode "type=op" \
  --data-urlencode "cmd=<show><system><info></info></system></show>" \
  "https://${PANORAMA_HOST}/api/" \
  | python3 -c "import sys,xml.etree.ElementTree as ET; r=ET.fromstring(sys.stdin.read()); [print(f'      {t}: {r.findtext(\".//\"+t)}') for t in ('hostname','model','sw-version','ip-address')]"

echo "[3/4] Checking Management Interface Permitted IPs (PSM servers MUST be included if restricted)..."
curl -sS ${CURL_INSECURE} -G \
  -H "X-PAN-KEY: ${API_KEY}" \
  --data-urlencode "type=config" \
  --data-urlencode "action=get" \
  --data-urlencode "xpath=/config/devices/entry[@name='localhost.localdomain']/deviceconfig/system/permitted-ip" \
  "https://${PANORAMA_HOST}/api/" \
  | python3 -c "import sys,xml.etree.ElementTree as ET; r=ET.fromstring(sys.stdin.read()); ips=[e.attrib.get('name') for e in r.findall('.//entry')]; print('      Permitted IPs:', ', '.join(ips) if ips else '<Unrestricted / Any>')"

echo "[4/4] Listing Configured Panorama Administrators..."
curl -sS ${CURL_INSECURE} -G \
  -H "X-PAN-KEY: ${API_KEY}" \
  --data-urlencode "type=config" \
  --data-urlencode "action=get" \
  --data-urlencode "xpath=/config/mgt-config/users" \
  "https://${PANORAMA_HOST}/api/" \
  | python3 -c "import sys,xml.etree.ElementTree as ET; r=ET.fromstring(sys.stdin.read()); users=[e.attrib.get('name') for e in r.findall('.//users/entry')]; print('      Admins:', ', '.join(users))"
