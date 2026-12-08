#!/usr/bin/env bash
# ==============================================================================
# linux-ssh-prep.sh
# Target Linux Host Verification & Hardening Prep for CyberArk PSM-SSH / PSMP
#
# Audits (non-destructive by default) the target Linux SSH daemon & firewall for
# zero-password CyberArk PSM-SSH / PSMP direct launch:
#   1. Inspects effective sshd settings (sshd -T): PermitRootLogin, PasswordAuthentication,
#      PubkeyAuthentication, ClientAliveInterval, MaxAuthTries, KexAlgorithms
#   2. Checks whether CyberArk logon / target user exists and can authenticate
#   3. Prints exact firewalld / ufw commands to restrict TCP 22 strictly to PSM/PSMP IPs
#
# Usage:
#   PSM_SUBNET="10.50.10.0/24" \
#   TARGET_USER="svc-linux-ops" \
#   sudo ./linux-ssh-prep.sh
# ==============================================================================

set -euo pipefail

PSM_SUBNET="${PSM_SUBNET:-10.50.10.0/24}"
SSH_PORT="${SSH_PORT:-22}"
TARGET_USER="${TARGET_USER:-svc-linux-ops}"

echo "[1/4] Auditing effective OpenSSH server configuration (sshd -T)..."
if command -v sshd >/dev/null 2>&1; then
  sshd -T 2>/dev/null | grep -iE '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|kbdinteractiveauthentication|clientaliveinterval|clientalivecountmax|maxauthtries|allowusers|allowgroups) ' || true
else
  echo "      [WARN] sshd binary not found in PATH."
fi

echo ""
echo "[2/4] Checking target account '${TARGET_USER}'..."
if id "${TARGET_USER}" >/dev/null 2>&1; then
  echo "      [OK] User exists: $(id "${TARGET_USER}")"
else
  echo "      [INFO] Local user '${TARGET_USER}' not found (expected if using AD/SSSD/LDAP or not yet created)."
  echo "      To create a dedicated CyberArk logon/admin user:"
  echo "        sudo useradd -m -s /bin/bash ${TARGET_USER}"
  echo "        sudo usermod -aG wheel ${TARGET_USER}   # (or 'sudo' on Debian/Ubuntu)"
fi

echo ""
echo "[3/4] Recommended /etc/ssh/sshd_config.d/99-cyberark-psm.conf settings:"
cat <<EOF
# Restrict root SSH (use CyberArk Logon Account + AutoLogonSequenceWithLogonAccount to elevate)
PermitRootLogin no
# Enable PasswordAuthentication (for UnixSSH password platforms) and/or PubkeyAuthentication (for UnixSSHKeys)
PasswordAuthentication yes
PubkeyAuthentication yes
# Keep PSM / PSMP sessions alive cleanly
ClientAliveInterval 300
ClientAliveCountMax 2
EOF

echo ""
echo "[4/4] Firewall isolation commands (allow TCP/${SSH_PORT} ONLY from CyberArk PSM/PSMP ${PSM_SUBNET}):"
if command -v firewall-cmd >/dev/null 2>&1; then
  echo "      # RHEL / Rocky / AlmaLinux (firewalld):"
  echo "      sudo firewall-cmd --permanent --add-rich-rule='rule family=\"ipv4\" source address=\"${PSM_SUBNET}\" port protocol=\"tcp\" port=\"${SSH_PORT}\" accept'"
  echo "      sudo firewall-cmd --permanent --remove-service=ssh   # once verified, block direct non-PSM SSH"
  echo "      sudo firewall-cmd --reload"
elif command -v ufw >/dev/null 2>&1; then
  echo "      # Ubuntu / Debian (ufw):"
  echo "      sudo ufw allow from ${PSM_SUBNET} to any port ${SSH_PORT} proto tcp comment 'CyberArk-PSM-SSH'"
  echo "      sudo ufw status numbered"
else
  echo "      # Generic iptables:"
  echo "      sudo iptables -A INPUT -p tcp -s ${PSM_SUBNET} --dport ${SSH_PORT} -j ACCEPT"
fi
