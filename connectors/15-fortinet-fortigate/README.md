# 15 — Fortinet FortiGate Web GUI Direct Launch (HTTPS)

Direct, zero-password launch into **Fortinet FortiGate (FortiOS 7.0 / 7.2 / 7.4 / 7.6)** Web GUI (`https://{Address}/login`) via CyberArk PSM WebAppDispatcher. Users pick the FortiGate account (and optionally the firewall from a Multi-Target dropdown) inside CyberArk; PSM injects the Vault credentials into `username` / `secretkey` / `login_button` without ever showing the password.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-FortiGateWeb.xml`](cyberark/CC-PSM-FortiGateWeb.xml) | Single-Target — connects to the account `Address` |
| [`CC-PSM-FortiGateWeb-MultiTarget.xml`](cyberark/CC-PSM-FortiGateWeb-MultiTarget.xml) | Multi-Target — user picks firewall from a CyberArk dropdown (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields (`username`, `secretkey`, `login_button`) |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`fortigate-api-prep.sh`](target-setup/fortigate-api-prep.sh) | FortiOS REST API v2 (`/api/v2/*`) verification script |

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `fgt-dc1-pri.corp.local` | FortiGate management IP / FQDN | CyberArk Account `address` |
| `fgt-dc1-pri.corp.local;fgt-dc2-pri.corp.local;fgt-dmz-01.corp.local` | Approved FortiGate firewalls | CyberArk Account `remoteMachines` |
| `svc-fgt-admin` | Vaulted FortiGate administrator (Local, RADIUS, TACACS+, or LDAP) | CyberArk Account `userName` |
| `INFRA-SECURITY-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `Fortinet-FortiGate-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (FortiGate FortiOS 7.x)

### A. Add CyberArk PSM Server IPs to Admin `trusthost` (Critical!)
FortiGate drops GUI logins from unlisted source IPs whenever `trusthost1..10` is configured on an administrator account. Add every CyberArk PSM server IP:
```text
config system admin
    edit "svc-fgt-admin"
        set accprofile "super_admin"
        set vdom "root"
        set trusthost1 10.50.10.20 255.255.255.255
        set trusthost2 10.50.10.21 255.255.255.255
        set two-factor disable
        set password <INITIAL_TEMP_PASSWORD>
    next
end
```
Also verify HTTPS (`allowaccess https`) is enabled on the management interface facing PSM.

### B. Custom Admin HTTPS Port (`admin-sport`)
If `config system global > set admin-sport` is changed from `443` (commonly `8443` or `4443`), append the port to `LogonURL` in the XML (`https://{Address}:8443/login`) or select the port in the **CyberArkDirect UI Configurator**.

### C. Post-Login Banner & FortiToken 2FA
- **Post-Login Disclaimer Banner:** if `post-login-banner` is enabled (`config system global > set post-login-banner enable`), FortiOS shows an **Accept** prompt after login. Either disable it for automated launches or uncomment the optional Accept `(Button)` line in [`webform-fields.txt`](cyberark/webform-fields.txt).
- **2FA:** disable FortiToken / email 2FA on the CyberArk vaulted admin (enforce MFA at CyberArk PVWA instead).

### D. Password Policy & Lockout Alignment
- Check `config system password-policy` and `admin-lockout-threshold` (`config system global`).
- Match complexity in the CyberArk Platform, **add `>` to `ForbiddenCharacters`**, and set CPM `MaxRetries` below `admin-lockout-threshold`.
- For SSH CLI access alongside the Web GUI, pair with `08-linux-network-ssh`.

### E. Verify via FortiOS REST API v2
```bash
FGT_HOST="fgt-dc1-pri.corp.local" ./target-setup/fortigate-api-prep.sh
```

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\15-fortinet-fortigate\cyberark\CC-PSM-FortiGateWeb.xml" `
    -PlatformId "Fortinet-FortiGate-Web" `
    -AccountJsonPath ".\connectors\15-fortinet-fortigate\cyberark\account-sample.json" `
    -TargetAddress "fgt-dc1-pri.corp.local"
```

**Python 3 (Multi-Target Dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/15-fortinet-fortigate/cyberark/CC-PSM-FortiGateWeb-MultiTarget.xml \
    --platform-id Fortinet-FortiGate-Web \
    --account-json connectors/15-fortinet-fortigate/cyberark/account-sample.json \
    --remote-machines "fgt-dc1-pri.corp.local;fgt-dc2-pri.corp.local;fgt-dmz-01.corp.local"
```

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| "Authentication failure" with correct password | PSM server IP missing from `trusthost1..10` on the FortiGate admin account |
| Stalls on disclaimer page after login | `post-login-banner` enabled — add the optional Accept `(Button)` line before `(Validation)` |
| Prompts for Token Code | `two-factor` enabled on the vaulted admin — disable on FortiGate and enforce MFA in CyberArk PVWA |
| Connection refused on `:443` | Custom `admin-sport` configured (e.g., `8443`) or `https` missing from management interface `allowaccess` |
