# 16 — eG Innovations eG Enterprise Manager Direct Launch (HTTPS)

Direct, zero-password launch into the **eG Innovations eG Enterprise Manager Web Console (`https://{Address}:7077/final/servlet/com.egurkha.EgLoginServlet`)** via CyberArk PSM WebAppDispatcher. Users select the eG account (and optionally Primary / Secondary eG Manager) inside CyberArk; PSM injects the Vault credentials into the web login form without ever exposing the password.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-eGEnterpriseWeb.xml`](cyberark/CC-PSM-eGEnterpriseWeb.xml) | Single-Target — connects to the account `Address` on TCP `7077` |
| [`CC-PSM-eGEnterpriseWeb-MultiTarget.xml`](cyberark/CC-PSM-eGEnterpriseWeb-MultiTarget.xml) | Multi-Target — user picks Primary / Secondary eG Manager (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields (+ optional Domain & Role-selection lines) |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`eg-api-prep.sh`](target-setup/eg-api-prep.sh) | eG Enterprise REST API (`/api/eg/*`) & servlet verification script |

> [!CAUTION]
> **Never use `egQuickLaunch.jsp?user=…&pass=…` for CyberArk launch!**
> eG Enterprise includes an optional `egQuickLaunch.jsp` URL mechanism (`quick_launch=true` in `eg_services.ini`), but it places the **plaintext password in the URL query string** (exposed in the browser address bar, bookmarks, proxy logs, and session recordings). Keep `quick_launch=false` and always use **PSM WebForm credential injection** instead.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `eg-mgr-01.corp.local` | eG Enterprise Manager FQDN/IP | CyberArk Account `address` |
| `eg-mgr-01.corp.local;eg-mgr-02.corp.local` | Primary & Secondary / Redundant eG Managers | CyberArk Account `remoteMachines` |
| `svc-eg-admin` | Vaulted eG Manager user (Local or AD domain account) | CyberArk Account `userName` |
| `INFRA-MONITORING-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `eG-Enterprise-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (eG Enterprise 7.x Manager)

### A. Port & SSL Configuration (TCP 7077)
- eG Manager defaults to **TCP `7077`** (or `443` / `8443` if customized in Tomcat `server.xml` or fronted by a reverse proxy).
- **Enable HTTPS/SSL** on eG Manager (recommended). If your eG Manager is still HTTP-only, change `https://` to `http://` in `LogonURL` (or select HTTP in the CyberArkDirect UI Configurator).
- Allow **TCP `7077`** (or your custom port) from all CyberArk PSM servers to the eG Manager host(s).

### B. Dedicated User, Domain & Role Selection
- In eG Admin Console (**Admin > Users > Add User**): create `svc-eg-admin` with the required role (`Admin`, `Monitor`, `Reporter`, or custom role).
- **AD / LDAP Integration:** if eG Manager uses AD authentication and displays a **Domain** dropdown on the login page, uncomment the optional domain-select line in [`webform-fields.txt`](cyberark/webform-fields.txt) (or store `DOMAIN\username` depending on your eG auth mode).
- **Multi-Role Landing Page:** users assigned multiple eG roles (e.g., `Admin` + `Monitor`) may see an intermediate role-picker screen after login. Either assign a single default role to the vaulted account or uncomment the role-click line in [`webform-fields.txt`](cyberark/webform-fields.txt).

### C. Security Hardening & Password Policy
- Confirm `quick_launch=false` in `<EG_INSTALL_DIR>\manager\config\eg_services.ini`.
- Align CyberArk Platform complexity with eG password rules and **add `>` to `ForbiddenCharacters`**.

### D. Verify via eG Enterprise REST API
```bash
EG_HOST="eg-mgr-01.corp.local" EG_USER="admin" ./target-setup/eg-api-prep.sh
```

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\16-eg-innovations\cyberark\CC-PSM-eGEnterpriseWeb.xml" `
    -PlatformId "eG-Enterprise-Web" `
    -AccountJsonPath ".\connectors\16-eg-innovations\cyberark\account-sample.json" `
    -TargetAddress "eg-mgr-01.corp.local"
```

**Python 3 (Multi-Target Dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/16-eg-innovations/cyberark/CC-PSM-eGEnterpriseWeb-MultiTarget.xml \
    --platform-id eG-Enterprise-Web \
    --account-json connectors/16-eg-innovations/cyberark/account-sample.json \
    --remote-machines "eg-mgr-01.corp.local;eg-mgr-02.corp.local"
```

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| SSL error or connection reset on `:7077` | eG Manager may be running HTTP-only (not SSL-enabled) or on custom port `443`/`8443` — adjust `LogonURL` scheme/port |
| Login fields not detected on first test | eG Manager JSP field names vary across 7.x patches — set `EnableTrace=Yes`, inspect `<input>` names/IDs in Chrome DevTools, and tighten the XPaths |
| Lands on "Select Role / Group" page instead of Monitor | Assign a single role to the vaulted user or add a `(Button)` click for the desired role before `(Validation)` |
| REST API prep returns 401/403 | Ensure eG REST API access is enabled for the user in **Admin > Settings > Manager Settings** |
