# 10 — F5 BIG-IP (TMUI Configuration Utility) Direct Launch (HTTPS)

Direct, zero-password launch into the **F5 BIG-IP Configuration Utility / TMUI (TMOS 15.1 / 16.1 / 17.x — LTM, GTM/DNS, ASM/AWAF, APM, AFM)** via CyberArk PSM WebAppDispatcher. The user picks the account (and optionally the BIG-IP device) inside CyberArk; PSM injects the Vault credential into `https://{Address}/tmui/login.jsp` and the password is never displayed.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-F5BIGIPWeb.xml`](cyberark/CC-PSM-F5BIGIPWeb.xml) | Single-Target — connects to the account `Address` |
| [`CC-PSM-F5BIGIPWeb-MultiTarget.xml`](cyberark/CC-PSM-F5BIGIPWeb-MultiTarget.xml) | Multi-Target — user picks Active / Standby unit or other cluster from a CyberArk dropdown (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`f5-bigip-api-prep.sh`](target-setup/f5-bigip-api-prep.sh) | iControl REST verification + optional httpd allow-list update |

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `bigip-01a.corp.local` | BIG-IP management IP / FQDN (mgmt port, not a self-IP) | CyberArk Account `address` |
| `bigip-01a.corp.local;bigip-01b.corp.local;bigip-dmz-01.corp.local` | Approved BIG-IP units (HA pair + other clusters) | CyberArk Account `remoteMachines` |
| `svc-f5-admin` | Vaulted BIG-IP user (local or remote LDAP/TACACS+/RADIUS) | CyberArk Account `userName` |
| `INFRA-NETWORK-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `F5-BIGIP-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (F5 BIG-IP)

### A. Allow PSM Servers to Reach the Configuration Utility (Critical!)
BIG-IP `httpd` only accepts management GUI connections from addresses in `sys httpd allow` (default `All`, but hardened builds restrict it):
```bash
tmsh modify sys httpd allow add { 10.50.10.20 10.50.10.21 }   # CyberArk PSM servers
tmsh list sys httpd allow
tmsh save sys config
```
Or run `PSM_IPS="10.50.10.20 10.50.10.21" APPLY=yes ./target-setup/f5-bigip-api-prep.sh`.
Also allow **TCP 443** from PSM → BIG-IP management IP on any upstream firewall. If you manage via a self-IP, its **Port Lockdown** must permit 443.

### B. Dedicated Administrator & Role
```bash
tmsh create auth user svc-f5-admin partition-access add { all-partitions { role admin } } shell none
tmsh modify auth user svc-f5-admin prompt-for-password
```
- Use `role operator` / `manager` / `resource-admin` for least privilege; `shell none` keeps the account GUI/API-only.
- **Remote auth (LDAP/TACACS+/RADIUS):** `tmsh list auth source` — if `type` is remote and `fallback false`, local accounts can't log in; vault the directory account instead or enable `fallback true` for break-glass. Remote users still land in TMUI through the same form.

### C. Password Policy Alignment (CPM Rotation)
```bash
tmsh list auth password-policy
```
Match CyberArk Platform `MinLength`, `MinUpperCase`, `MinSpecial`, etc., and **add `>` to `ForbiddenCharacters`**. If `max-login-failures` is set, configure CyberArk CPM `MaxRetries` below it to avoid lockouts. For CPM rotation use the CyberArk Marketplace **F5 BIG-IP** plugin (SSH/iControl REST).

### D. Session & TLS
- `tmsh modify sys httpd auth-pam-idle-timeout 1200` — match the PSM session limit.
- Replace the self-signed device certificate (System › Certificate Management › Device Certificates) or keep `EnforceCertificateValidation="No"`.
- Disable the login **banner acknowledgement** (`sys global-settings gui-security-banner disabled`) or add a `(Button)` click line for it before the username line.

### E. Verify via iControl REST
`BIGIP_HOST=bigip-01a.corp.local BIGIP_USER=admin ./target-setup/f5-bigip-api-prep.sh` — checks token login, TMOS version, httpd allow list, users/roles, auth source and password policy.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\10-f5-bigip\cyberark\CC-PSM-F5BIGIPWeb.xml" `
    -PlatformId "F5-BIGIP-Web" `
    -AccountJsonPath ".\connectors\10-f5-bigip\cyberark\account-sample.json" `
    -TargetAddress "bigip-01a.corp.local"
```

**Python 3 (Multi-Target dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/10-f5-bigip/cyberark/CC-PSM-F5BIGIPWeb-MultiTarget.xml \
    --platform-id F5-BIGIP-Web \
    --account-json connectors/10-f5-bigip/cyberark/account-sample.json \
    --remote-machines "bigip-01a.corp.local;bigip-01b.corp.local;bigip-dmz-01.corp.local"
```

---

## 4. WebFormFields Reference

```text
//input^[@id="username" or @name="username"^] > {Username} (searchby=xpath)
//input^[@id="passwd" or @name="passwd"^] > {Password} (searchby=xpath)
//*^[@type="submit"^] > (Button) (searchby=xpath)
//div^[@id="message" or contains(@class,"error") or contains(@class,"alert")^] > (Failure) (searchby=xpath)(message=F5 BIG-IP TMUI authentication failed - ...)
//*^[@id="userinfo" or @id="banner" or @id="mainmenu" or @id="contentframe" or @name="contentframe"^] > (Validation) (searchby=xpath)
```
The TMUI form posts to `/tmui/logmein.html` with fields `username` and `passwd`.

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Browser shows connection refused / blank page | PSM IP not in `sys httpd allow` or blocked by firewall (Section 2A) |
| "Authentication failed" with correct password | Remote auth with `fallback false`; account locked by `max-login-failures` (`tmsh show auth login-failures`) |
| Login page loops back after submit | Security banner acknowledgement or forced password change pending — disable banner / log in once manually to clear |
| Validation timeout although logged in | Newer TMUI skin — set `EnableTrace=Yes`, inspect DOM, update the `(Validation)` XPath |
| Want API-only access instead of GUI | Use the iControl REST token flow in the prep script; vault the same account |
