# 09 — Check Point Smart-1 (Web SmartConsole & Gaia Portal) Direct Launch (HTTPS)

Direct, zero-password launch into **Check Point Smart-1 Security Management / Multi-Domain Server (R81.10 / R81.20 / R82+)** via CyberArk PSM WebAppDispatcher.

This folder ships ready-to-import connectors for **both** Smart-1 web management planes:
1. **Web SmartConsole (`https://{Address}/smartconsole`)** — Modern browser-based SmartConsole (Check Point SK170314) for firewall policy, gateways, objects, and log management with **zero thick-client installation on PSM servers**.
   - Single-Target: [`CC-PSM-CheckPointSmart1Web.xml`](cyberark/CC-PSM-CheckPointSmart1Web.xml)
   - Multi-Target Dropdown (Primary / Secondary HA / MDS): [`CC-PSM-CheckPointSmart1Web-MultiTarget.xml`](cyberark/CC-PSM-CheckPointSmart1Web-MultiTarget.xml)
2. **Gaia OS Web Portal (`https://{Address}/`)** — Appliance OS administration (interfaces, routing, CPUSE upgrades, snapshots, backups):
   - [`CC-PSM-CheckPointGaiaWeb.xml`](cyberark/CC-PSM-CheckPointGaiaWeb.xml)

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `smart1-pri.corp.local` | Primary Smart-1 Security Management FQDN/IP | CyberArk Account `address` |
| `smart1-pri.corp.local;smart1-sec.corp.local;mds-01.corp.local` | Approved Smart-1 HA peers & MDS servers | CyberArk Account `remoteMachines` |
| `svc-cp-admin` | Vaulted Smart-1 Administrator (Check Point Password, RADIUS/TACACS+, or LDAP) | CyberArk Account `userName` |
| `INFRA-SECURITY-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `CheckPoint-Smart1-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Check Point Smart-1 R81.x / R82)

Complete these critical prerequisites on your **Check Point Smart-1** appliance before launching via CyberArk PSM:

### A. Whitelist PSM Server IPs in Trusted GUI Clients (Critical!)
Check Point Management Servers reject GUI / Web SmartConsole sessions from unauthorized IPs unless they are listed as **Trusted GUI Clients**:
- **SmartConsole Path:** **Manage & Settings > Permissions & Administrators > Trusted Clients**
- Add your **CyberArk PSM Server IP addresses** (or PSM subnet) to the Trusted GUI Clients list and **Publish**.
- **CLI (`mgmt_cli`) Equivalent:**
  ```bash
  mgmt_cli add trusted-client name "CyberArk-PSM-01" ipv4-address "10.50.10.20"
  mgmt_cli add trusted-client name "CyberArk-PSM-02" ipv4-address "10.50.10.21"
  mgmt_cli publish
  ```

### B. Verify Web SmartConsole Package (SK170314)
Web SmartConsole is auto-installed on R81.10 / R81.20 / R82 when Automatic Updates are enabled. Verify on Smart-1 Expert CLI:
```bash
cpinfo -y all | grep -i WEBCONSOLE
```
If offline/air-gapped, install the Web SmartConsole AutoUpdate bundle via `autoupdatercli install <package>.tar` (see Check Point **sk170314**).

### C. Dedicated Smart-1 Administrator & Permission Profile
- Create a dedicated CyberArk-managed administrator under **Manage & Settings > Permissions & Administrators > Administrators** (e.g., `svc-cp-admin`) with an appropriate Permission Profile (`Super User`, `Read Write All`, or scoped Domain/Layer profile).
- Ensure **Authentication Method** is set to `Check Point Password` (for CyberArk CPM-managed local admin) or `RADIUS` / `TACACS+` / `OS Password` (not SAML-only if using direct PSM form injection).
- Align CyberArk CPM Platform password rules with `/web_api/show-cp-password-requirements` and add `>` to `ForbiddenCharacters`.

### D. Verify via Check Point Management REST API
Run [target-setup/smart1-api-prep.sh](target-setup/smart1-api-prep.sh) to verify `/web_api/login`, list **Trusted GUI Clients**, check `accepted-api-calls-from`, audit administrators, and print password complexity requirements.

### E. Gaia OS Portal Port Check (443 vs 4434)
- On Smart-1 Security Management servers, Gaia Web Portal shares **TCP 443** by default (or **TCP 4434** if customized via `set web ssl-port 4434`). If using a custom port, update `LogonURL` in `CC-PSM-CheckPointGaiaWeb.xml` to `https://{Address}:4434/`.
- **Important:** Check Point Gaia OS users (`admin` on Gaia Portal / SSH) are separate from SmartConsole Management Administrators unless `OS Password` authentication is explicitly linked. Vault them as separate accounts or use CyberArk Account Groups if synced.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Web SmartConsole):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\09-checkpoint-smart1\cyberark\CC-PSM-CheckPointSmart1Web.xml" `
    -PlatformId "CheckPoint-Smart1-Web" `
    -AccountJsonPath ".\connectors\09-checkpoint-smart1\cyberark\account-sample.json" `
    -TargetAddress "smart1-pri.corp.local"
```

**Python 3 (Web SmartConsole Multi-Target Dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/09-checkpoint-smart1/cyberark/CC-PSM-CheckPointSmart1Web-MultiTarget.xml \
    --platform-id CheckPoint-Smart1-Web \
    --account-json connectors/09-checkpoint-smart1/cyberark/account-sample.json \
    --remote-machines "smart1-pri.corp.local;smart1-sec.corp.local;mds-01.corp.local"
```

> To also deploy the **Gaia OS Web Portal** connector, repeat the command with `CC-PSM-CheckPointGaiaWeb.xml`.

---

## 4. WebFormFields Reference

**Web SmartConsole (`https://{Address}/smartconsole`):**
```text
//input^[@id="username" or @name="username" or @name="user" or @placeholder="User Name"^] > {Username} (searchby=xpath)
//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)
//button^[@type="submit" or contains(text(),"Login") or contains(text(),"Log In")^] > (Button) (searchby=xpath)
//div^[contains(@class,"error") or contains(@class,"login-error")^] > (Failure) (searchby=xpath)(message=Check Point Smart-1 authentication failed - verify Vault credentials, Trusted GUI Clients, or Web SmartConsole package)
//div^[contains(@class,"navigation") or contains(@class,"main-layout") or contains(@class,"top-bar")^] > (Validation) (searchby=xpath)
```

---

## 5. Troubleshooting & MDS Notes

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Login rejected with "Client is not authorized" | Add all CyberArk PSM Server IPs to **Trusted GUI Clients** on Smart-1 and Publish (Section 2A) |
| `/smartconsole` returns 404 | Web SmartConsole package not installed on Smart-1—install per Check Point **sk170314** |
| Slow SPA boot on large Smart-1 databases | `ActionTimeout=25` and `PageLoadTimeout=60` are pre-set; increase to `35`/`90` for very large MDS policies |
| Need Global Policy Reassign on MDS | Check Point Web SmartConsole disables MDS Global Assignment—use Windows SmartConsole thick-client via CyberArk Marketplace connector for Global Domain tasks |
