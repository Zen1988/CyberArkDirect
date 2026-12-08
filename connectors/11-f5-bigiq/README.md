# 11 — F5 BIG-IQ Centralized Management Direct Launch (HTTPS)

Direct, zero-password launch into the **F5 BIG-IQ Centralized Management web UI (8.x)** via CyberArk PSM WebAppDispatcher. The user selects the account (and optionally the BIG-IQ node) inside CyberArk; PSM injects the Vault credential into `https://{Address}/ui/login/` without ever revealing it.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-F5BIGIQWeb.xml`](cyberark/CC-PSM-F5BIGIQWeb.xml) | Single-Target — connects to the account `Address` (HA Primary or floating IP) |
| [`CC-PSM-F5BIGIQWeb-MultiTarget.xml`](cyberark/CC-PSM-F5BIGIQWeb-MultiTarget.xml) | Multi-Target — user picks Primary / Secondary CM node (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields (+ optional Auth Provider line) |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`f5-bigiq-api-prep.sh`](target-setup/f5-bigiq-api-prep.sh) | BIG-IQ REST verification (read-only) |

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `bigiq-cm-01.corp.local` | BIG-IQ CM HA Primary / floating management address | CyberArk Account `address` |
| `bigiq-cm-01.corp.local;bigiq-cm-02.corp.local` | BIG-IQ CM Primary + Secondary | CyberArk Account `remoteMachines` |
| `svc-bigiq-admin` | Vaulted BIG-IQ user (Local or LDAP/RADIUS/TACACS+) | CyberArk Account `userName` |
| `INFRA-NETWORK-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `F5-BIGIQ-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (F5 BIG-IQ CM)

### A. Network Access
- Allow **TCP 443** from every CyberArk PSM server to the BIG-IQ CM management IPs (Primary, Secondary and floating IP). Data Collection Devices (DCDs) do **not** need PSM access.
- BIG-IQ UI is only served by the **active/primary** node in HA — point Single-Target accounts at the floating IP or the Primary, or use the Multi-Target connector.

### B. Dedicated User & Role
- **System › User Management › Users › Add**: create `svc-bigiq-admin` with **Auth Provider = local**, assign a role (`Administrator`, `Device Manager`, `Security Manager`, or a custom RBAC role).
- **Remote directory account:** if vaulting an LDAP/RADIUS/TACACS+ account, the login page shows an **Auth Provider** dropdown. Either:
  1. make the remote provider the default, **or**
  2. add the optional provider-select line from [`webform-fields.txt`](cyberark/webform-fields.txt) as the first WebFormFields entry (replace `CORP-LDAP` with your provider name).
- Map directory groups to BIG-IQ roles under **System › User Management › User Groups**.

### C. Password Policy Alignment (CPM Rotation)
- **System › User Management › Password Policy** (local users): match CyberArk Platform complexity, **add `>` to `ForbiddenCharacters`**, and keep CPM `MaxRetries` below the lockout threshold.
- For local accounts CPM can rotate via the BIG-IQ REST API (`PATCH /mgmt/shared/authz/users/<name>`); for directory accounts rotate in AD/LDAP.

### D. Session, Banner & TLS
- If a custom login banner requiring acknowledgement is enabled (K95921851), add a `(Button)` click line for it before the username line or disable acknowledgement.
- Replace the self-signed certificate (**System › BIG-IQ HA / Certificates**) or keep `EnforceCertificateValidation="No"`.
- Align **System › Settings › Session timeout** with the PSM session limit.

### E. Verify via BIG-IQ REST
`BIGIQ_HOST=bigiq-cm-01.corp.local BIGIQ_USER=admin ./target-setup/f5-bigiq-api-prep.sh` (add `LOGIN_PROVIDER=CORP-LDAP` for directory accounts) — checks token login, login providers, version/HA state, users & roles, and managed BIG-IP device count.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\11-f5-bigiq\cyberark\CC-PSM-F5BIGIQWeb.xml" `
    -PlatformId "F5-BIGIQ-Web" `
    -AccountJsonPath ".\connectors\11-f5-bigiq\cyberark\account-sample.json" `
    -TargetAddress "bigiq-cm-01.corp.local"
```

**Python 3 (Multi-Target dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/11-f5-bigiq/cyberark/CC-PSM-F5BIGIQWeb-MultiTarget.xml \
    --platform-id F5-BIGIQ-Web \
    --account-json connectors/11-f5-bigiq/cyberark/account-sample.json \
    --remote-machines "bigiq-cm-01.corp.local;bigiq-cm-02.corp.local"
```

---

## 4. WebFormFields Reference

```text
//input^[@name="username" or @id="username" or @formcontrolname="username"^] > {Username} (searchby=xpath)
//input^[@name="password" or @id="password" or @type="password"^] > {Password} (searchby=xpath)
//button^[@type="submit" or contains(normalize-space(.),"Log In") or contains(normalize-space(.),"Login")^] > (Button) (searchby=xpath)
//*^[contains(@class,"error") or contains(@class,"alert-danger") or contains(@class,"login-error")^] > (Failure) (searchby=xpath)(message=F5 BIG-IQ authentication failed - ...)
//*^[contains(@class,"navbar") or contains(@class,"main-nav") or contains(@class,"top-nav") or contains(@class,"header-user")^] > (Validation) (searchby=xpath)
```

> [!NOTE]
> BIG-IQ's UI is a single-page app whose markup varies slightly between 8.0–8.3. The XPaths use multiple fallbacks; on first test set `EnableTrace=Yes` in the XML and tighten selectors if needed.

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| "Authentication failed" for a directory user | Wrong Auth Provider selected — add the provider-select line or make it default |
| UI shows "This BIG-IQ is in standby" | Connected to Secondary node — use floating IP / Primary, or pick the other node in the Multi-Target dropdown |
| Page loads slowly then validation fails | Large BIG-IQ inventories — raise `PageLoadTimeout` to `90` and `ActionTimeout` to `35` |
| Account locked after CPM rotation | CPM `MaxRetries` exceeded BIG-IQ lockout threshold — lower retries and unlock via **System › Users** |
