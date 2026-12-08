# 04 — Cisco APIC Controller (Cisco ACI 5.x / 6.x) Direct Launch (HTTPS)

Direct, zero-password launch into the **Cisco Application Policy Infrastructure Controller (APIC) Web GUI** via CyberArk PSM WebAppDispatcher.

- **Zero password exposure** — operators select an APIC controller in CyberArk PVWA and land authenticated inside the ACI Fabric GUI.
- **Multi-Controller HA Selection** (`CC-PSM-CiscoAPICWeb-MultiTarget.xml`) — populate `apic-01`, `apic-02`, and `apic-03` in CyberArk's `RemoteMachines` list so engineers pick any healthy APIC node from a CyberArk dropdown.
- **Native AAA Login Domain Prefix Support** — handles both local users and external TACACS+/RADIUS/LDAP AAA domains cleanly using Cisco's `apic#<DomainName>\{Username}` syntax.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `apic-01.corp.local` | Primary Cisco APIC OOB Management FQDN or IP | CyberArk Account `address` |
| `apic-01.corp.local;apic-02.corp.local;apic-03.corp.local` | All APIC cluster OOB FQDNs/IPs | CyberArk Account `remoteMachines` |
| `svc-aci-admin` | Vaulted APIC local user or AAA username (max 64 chars combined with domain) | CyberArk Account `userName` |
| `fallback` | APIC AAA Login Domain (e.g., `TACACS-PROD`, `AD-LDAP`, or `fallback` for local DB) | CyberArk Account `LogonDomain` |
| `INFRA-NETWORK-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `Cisco-APIC-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Cisco APIC / ACI)

Complete these checks on your **Cisco APIC** cluster before launching via CyberArk:

### A. Dedicated AAA User & Security Domain (UI or APIC REST API)
1. **Option 1 — Dedicated Local APIC User (via APIC REST API):**
   - Edit [target-setup/apic-create-user.json](target-setup/apic-create-user.json) (set role `admin` or least-privilege role like `network-admin` / `read-all`, and security domain `all` or specific tenant domain).
   - Run [target-setup/apic-api-prep.sh](target-setup/apic-api-prep.sh) with `CREATE_USER_JSON="./apic-create-user.json"` to provision the `aaaUser` via `POST /api/node/mo/uni/userext.json`.
2. **Option 2 — External AAA Domain (TACACS+ / RADIUS / LDAP):**
   - Ensure your Cisco AV-Pair returns the required `shell:domains=all/admin/` (or tenant-scoped role) for the vaulted account.
   - Because Cisco APIC accepts **`apic#<DomainName>\{Username}`** directly in the Username input field (and `apic#fallback\{Username}` to bypass external AAA to the local database), you do **not** need fragile dropdown clicks in `WebFormFields`! Simply change line 1 of `WebFormFields` to:
     ```text
     //input^[@id="username" or @name="username" or @placeholder="Username"^] > apic#{LogonDomain}\{Username} (searchby=xpath)
     ```
   - Note: Cisco APIC enforces a maximum of **64 characters** for the combined login domain + username length.

### B. HTTPS Management Access & TLS Policy
- Navigate to **Fabric > Fabric Policies > Policies > Pod > Management Access > default**.
- Ensure **HTTPS** is **Enabled**, TLS `1.2` (and/or `1.3`) is enabled, and **HTTP-to-HTTPS redirect** is enabled.
- Verify **Web Session Idle Timeout** and **Maximum Concurrent Web Sessions** under **Admin > AAA > Security** so concurrent PSM sessions do not hit session caps.

### C. Password Policy & Strong Password Check
- Verify APIC **Strong Password Check** rules (`Admin > AAA > Security > Password Strength Check`) match your CyberArk CPM Platform password policy.
- Add `>` to `ForbiddenCharacters` in CyberArk Platform settings.

### D. Network & Out-of-Band (OOB) Management Firewall
- Allow **TCP 443** from all CyberArk PSM servers to **every** APIC controller's OOB management IP/FQDN (`apic-01`, `apic-02`, `apic-03`).
- Trust your APIC HTTPS keyring certificate CA on the PSM servers before setting `EnforceCertificateValidation="Yes"`.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\04-cisco-apic\cyberark\CC-PSM-CiscoAPICWeb.xml" `
    -PlatformId "Cisco-APIC-Web" `
    -AccountJsonPath ".\connectors\04-cisco-apic\cyberark\account-sample.json" `
    -TargetAddress "apic-01.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/04-cisco-apic/cyberark/CC-PSM-CiscoAPICWeb.xml \
    --platform-id Cisco-APIC-Web \
    --account-json connectors/04-cisco-apic/cyberark/account-sample.json \
    --target-address apic-01.corp.local
```

> For **APIC Cluster Node Dropdown Selection** (`apic-01;apic-02;apic-03`), swap the XML to `CC-PSM-CiscoAPICWeb-MultiTarget.xml`.

---

## 4. WebFormFields Reference

```text
//input^[@id="username" or @name="username" or @placeholder="Username"^] > {Username} (searchby=xpath)
//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)
//button^[@type="submit" or contains(text(),"Login") or contains(text(),"Sign In")^] > (Button) (searchby=xpath)
//div^[contains(@class,"error") or contains(@class,"alert-danger")^] > (Failure) (searchby=xpath)(message=Cisco APIC authentication failed - check credentials, AAA login domain prefix, or max sessions)
//nav^[contains(@class,"nav") or contains(@class,"header")^] > (Validation) (searchby=xpath)
//div^[contains(@class,"main-header") or contains(@id,"app-header")^] > (Validation) (searchby=xpath)
```

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| APIC rejects local user when external AAA is default | Prefix username with `apic#fallback\{Username}` in `WebFormFields` (or set `LogonDomain=fallback`) |
| SPA login page hasn't rendered inputs yet | Increase `WaitForElementActionableTimeout` to `25` and `PageLoadTimeout` to `60` |
| XPath selector fails on older APIC 4.x ExtJS GUI | Enable `EnableAdvancedDebugging=Yes` temporarily on PSM, inspect the login input `id`/`name`, and update `WebFormFields` |
| Validation times out after login succeeds | Verify top header class in your APIC minor version (5.2 vs 6.0 vs 6.1) via Chrome DevTools and update the `(Validation)` line |
