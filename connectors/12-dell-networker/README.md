# 12 — Dell NetWorker Management Web UI (NWUI) Direct Launch (HTTPS)

Direct, zero-password launch into **Dell NetWorker 19.x Management Web User Interface (`https://{Address}:9090/nwui`)** via CyberArk PSM WebAppDispatcher. Users select the account (and optionally the NetWorker / NWUI server) inside CyberArk; PSM injects the Vault credentials without ever revealing the password.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-DellNetWorkerWeb.xml`](cyberark/CC-PSM-DellNetWorkerWeb.xml) | Single-Target — connects to the account `Address` on TCP `9090` |
| [`CC-PSM-DellNetWorkerWeb-MultiTarget.xml`](cyberark/CC-PSM-DellNetWorkerWeb-MultiTarget.xml) | Multi-Target — user picks Prod / Secondary / DR NetWorker server (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`networker-api-prep.sh`](target-setup/networker-api-prep.sh) | NetWorker REST API v3 & NWUI reachability verification |

> [!IMPORTANT]
> **NWUI vs Legacy NMC (NetWorker Management Console):**
> This connector targets the modern browser-based **NWUI (`:9090/nwui`)**. Legacy **NMC** (`:9000` Java Web Start / NetWorker Runtime Environment thick client) cannot be driven by `PSMWebAppDispatcher` — if you still require NMC for legacy workflows, either publish NMC via a CyberArk AutoIt/PSM Windows thick-client connector or use `07-windows-rdp` into a hardened jump/NMC server.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `nw-server-01.corp.local` | NWUI server FQDN/IP (either co-located on NetWorker server or standalone NWUI host) | CyberArk Account `address` |
| `nw-server-01.corp.local;nw-server-02.corp.local;nw-dr-01.corp.local` | Approved NetWorker / NWUI servers | CyberArk Account `remoteMachines` |
| `svc-nw-admin` | Vaulted AUTHC local user or AD/LDAP account (`CORP\svc-nw-admin`) | CyberArk Account `userName` |
| `INFRA-BACKUP-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `Dell-NetWorker-NWUI` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Dell NetWorker 19.x + NWUI)

### A. Install / Verify NWUI Service (TCP 9090)
- Confirm the `nwui` service is installed and running (`systemctl status nwui` on Linux or **EMC NetWorker Web UI** service on Windows).
- Open **TCP `9090`** from all CyberArk PSM servers to the NWUI host (and ensure the NWUI host can reach the NetWorker AUTHC server on TCP `9090` if deployed separately).

### B. Dedicated AUTHC User or AD/LDAP Role Mapping
- **Local AUTHC user:** create a dedicated account using `authc_mgmt` on the AUTHC server and add it to the appropriate NetWorker User Group (`Application Administrators` or `Security Administrators` / `Operators`):
  ```bash
  authc_mgmt -u administrator -e add-user -D user-name=svc-nw-admin -D user-password=<initial-pass>
  ```
- **Active Directory / LDAP:** configure external authority in AUTHC, then map the AD group to NetWorker User Groups (`nsradmin` / NWUI **Server > User Groups**). Store the Vault `userName` in `DOMAIN\username` format (or `user@domain.com` per your AUTHC tenant config).

### C. Password Policy & TLS
- Align CyberArk Platform password complexity with NetWorker AUTHC password rules (`authc_config -u administrator -e find-all-configs`) and **add `>` to `ForbiddenCharacters`**.
- Replace the default self-signed Tomcat keystore on NWUI or keep `EnforceCertificateValidation="No"`.

### D. Verify via NetWorker REST API
```bash
NW_HOST="nw-server-01.corp.local" NW_USER="administrator" ./target-setup/networker-api-prep.sh
```

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\12-dell-networker\cyberark\CC-PSM-DellNetWorkerWeb.xml" `
    -PlatformId "Dell-NetWorker-NWUI" `
    -AccountJsonPath ".\connectors\12-dell-networker\cyberark\account-sample.json" `
    -TargetAddress "nw-server-01.corp.local"
```

**Python 3 (Multi-Target Dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/12-dell-networker/cyberark/CC-PSM-DellNetWorkerWeb-MultiTarget.xml \
    --platform-id Dell-NetWorker-NWUI \
    --account-json connectors/12-dell-networker/cyberark/account-sample.json \
    --remote-machines "nw-server-01.corp.local;nw-server-02.corp.local;nw-dr-01.corp.local"
```

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Browser cannot connect to `:9090/nwui` | `nwui` service stopped or firewall blocks TCP `9090` from PSM servers |
| "Invalid username or password" for AD user | Verify `DOMAIN\username` format matches AUTHC external authority configuration |
| Login succeeds, then prompts to select a NetWorker Server | Uncomment the optional server dropdown line in [`webform-fields.txt`](cyberark/webform-fields.txt) |
| Element not found on newer NWUI Angular build | Enable `EnableTrace=Yes` on first test, inspect input/button attributes, and tighten XPath |
