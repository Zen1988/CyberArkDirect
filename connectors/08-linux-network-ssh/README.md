# 08 — Linux & Network SSH Direct Launch (`PSM-SSH` & `PSMP`)

Direct, zero-password SSH launch into **Linux Servers (RHEL, Ubuntu, SLES)** and **Network Devices (Cisco IOS-XE, NX-OS, Juniper, Arista)** via CyberArk `PSM-SSH` (HTML5 Gateway / RDP) or **PSM for SSH (PSMP)** native terminal proxy.

- **Zero password exposure** — CyberArk injects the vaulted SSH password or SSH private key directly into the session; operators never view or copy credentials.
- **Target Host selected from CyberArk** — use `CC-PSM-SSH-Direct.xml` for 1:1 accounts (`root` with linked Logon Account, or dedicated local user), or `CC-PSM-SSH-MultiTarget.xml` so AD/LDAP/TACACS+ accounts pick from Vault-approved hostnames (`remoteMachinesAccess`) in PVWA.
- **Automatic `PermitRootLogin no` Elevation** — pre-configured with `LogonAccount` capability and `AutoLogonSequenceWithLogonAccount` so CyberArk logs in as a non-root logon account and transparently elevates via `su - {Username}` without exposing the `root` password!

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `lin-app-01.corp.local` | Primary Linux host or network switch FQDN/IP | CyberArk Account `address` |
| `lin-app-01.corp.local;lin-app-02.corp.local;lin-db-01.corp.local;sw-core-01.corp.local` | Semicolon-separated approved SSH targets | CyberArk Account `remoteMachines` |
| `svc-linux-ops` | Vaulted SSH username (local, SSSD/AD, or TACACS+ user) | CyberArk Account `userName` |
| `INFRA-LINUX-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `UnixSSH` | Your CyberArk Platform (`UnixSSH`, `UnixSSHKeys`, or `CiscoRouterSSH`) | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Linux & Network Devices)

### A. Linux Servers (`/etc/ssh/sshd_config`)
1. Run [target-setup/linux-ssh-prep.sh](target-setup/linux-ssh-prep.sh) on a target host to audit effective `sshd -T` settings.
2. **Root Access Best Practice (`PermitRootLogin no`):**
   - Keep `PermitRootLogin no` on Linux targets.
   - Vault both a non-root **Logon Account** (e.g., `cyberark-logon`) and the target **`root`** account in CyberArk, then link `cyberark-logon` as the **Logon Account** on the `root` account.
   - `CC-PSM-SSH-Direct.xml` automatically executes `exec su - {Username}` and injects `{Password}`!
3. **SSH Keys (Passwordless Targets):**
   - If `PasswordAuthentication no` is enforced, onboard accounts on the **Unix via SSH Keys (`UnixSSHKeys`)** platform and ensure `PubkeyAuthentication yes` is enabled on the target.
4. **Session Keep-Alive & Firewall Isolation:**
   - Set `ClientAliveInterval 300` and `ClientAliveCountMax 2` so idle sessions disconnect predictably without zombie shells.
   - Restrict inbound **TCP 22** via `firewalld` / `ufw` / network ACL strictly to your **CyberArk PSM & PSMP Server subnets**.

### B. Network Devices (Cisco IOS-XE / NX-OS / Arista / Juniper)
- Permit SSHv2 (`ip ssh version 2`) strictly from CyberArk PSM / PSMP IPs via VTY access-class ACL.
- If elevating into `enable` mode on Cisco IOS, link a Logon Account or configure `AutoLogonSequenceWithLogonAccount` (`>enable` -> `Password:>{Password}`).
- Ensure modern KEX / Ciphers (e.g. `diffie-hellman-group14-sha256`, `aes256-ctr`) are enabled so `PSMSSHClient` / OpenSSH negotiates cleanly.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\08-linux-network-ssh\cyberark\CC-PSM-SSH-Direct.xml" `
    -PlatformId "UnixSSH" `
    -AccountJsonPath ".\connectors\08-linux-network-ssh\cyberark\account-sample.json" `
    -TargetAddress "lin-app-01.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/08-linux-network-ssh/cyberark/CC-PSM-SSH-Direct.xml \
    --platform-id UnixSSH \
    --account-json connectors/08-linux-network-ssh/cyberark/account-sample.json \
    --target-address lin-app-01.corp.local
```

### Bonus: Native Terminal Direct Launch via PSM for SSH (`PSMP`)
If you deploy CyberArk **PSM for SSH (PSMP)**, engineers can launch zero-password recorded SSH directly from their own terminal (Windows Terminal, macOS Terminal, VS Code) without opening PVWA:
```bash
# Syntax: ssh <CyberArkVaultUser>@<TargetAccountUser>@<TargetHostFQDN>@<PSMPServerFQDN>
ssh jdoe@svc-linux-ops@lin-app-01.corp.local@psmp.corp.local
```
- The user authenticates **only** with their own CyberArk/MFA credentials.
- PSMP pulls the target password or SSH key from Vault, validates `remoteMachinesAccess`, connects to `lin-app-01.corp.local`, and records full SSH keystroke/text audit logs!

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| `AutoLogonSequenceWithLogonAccount` times out on `su -` | Custom target PS1 shell prompt doesn't match `\[.*\@.* ~\]\$`—update regex in `ClientSpecific` or increase `PromptTimeout` to `20000` |
| SSH disconnects with "No matching key exchange method found" | Enable SHA-2 KEX/ciphers on legacy network devices or upgrade PSM to latest `PSMSSHClient` / OpenSSH |
| Target host denies connection | Verify target `firewalld`/`ufw` or VTY ACL allows TCP 22 from all PSM/PSMP server IPs |
| User prompted for password on `sudo` instead of `su -` | Change `AutoLogonSequenceWithLogonAccount` command from `exec su - {Username}` to `exec sudo -i` if using sudoers elevation |
