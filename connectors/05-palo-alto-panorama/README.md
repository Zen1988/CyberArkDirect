# 05 — Palo Alto Networks Panorama (PAN-OS 10.x / 11.x) Direct Launch (HTTPS)

Direct, zero-password launch into **Palo Alto Networks Panorama** (and standalone **PAN-OS NGFW** management web consoles) via CyberArk PSM WebAppDispatcher.

- Targets `https://{Address}/php/login.php` directly and injects `{Username}` + `{Password}` from CyberArk Digital Vault without ever revealing credentials.
- Supports **Multi-Target Dropdown Selection** (`CC-PSM-PanoramaWeb-MultiTarget.xml`) so security engineers can choose between Primary Panorama, Secondary HA Panorama, or standalone Firewalls directly from CyberArk PVWA.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `panorama-pri.corp.local` | Primary Panorama Management FQDN/IP | CyberArk Account `address` |
| `panorama-pri.corp.local;panorama-sec.corp.local;fw-edge-01.corp.local` | Approved Panorama HA peers & managed firewalls | CyberArk Account `remoteMachines` |
| `svc-panorama-admin` | Vaulted Panorama Admin username (Local, LDAP, or TACACS+) | CyberArk Account `userName` |
| `INFRA-SECURITY-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `PaloAlto-Panorama-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Palo Alto Panorama / PAN-OS)

Complete these checks on **Panorama** before launching via CyberArk PSM:

### A. Whitelist PSM Servers in Permitted IP Addresses (Critical!)
Most hardened Panorama deployments restrict Management Interface access by IP. If PSM servers are not listed, Panorama silently drops TCP 443.
- **UI Path:** **Panorama > Setup > Management > Management Interface Settings > Permitted IP Addresses**
- **CLI Equivalent:**
  ```text
  configure
  set deviceconfig system permitted-ip 10.50.10.20/32 description "CyberArk-PSM-01"
  set deviceconfig system permitted-ip 10.50.10.21/32 description "CyberArk-PSM-02"
  commit
  ```

### B. Dedicated Administrator & Authentication Profile
- **UI Path:** **Panorama > Administrators**
- Create a dedicated CyberArk-managed administrator (e.g., `svc-panorama-admin`) assigned to an **Admin Role Profile** (`Superuser` or scoped Device Group / Template role).
- **SAML SSO Note:** If SAML SSO is enabled on Panorama, ensure your vaulted account uses a **Local**, **LDAP**, or **TACACS+** Authentication Profile (not SAML-only) so `/php/login.php` authenticates directly via PSM without redirecting to an external IdP.

### C. Password Complexity & Lockout Policy
- Under **Panorama > Setup > Management > Minimum Password Complexity**, align complexity requirements with your CyberArk CPM Platform policy and add `>` to CyberArk `ForbiddenCharacters`.
- Check **Authentication Settings > Failed Attempts / Lockout Time** so CPM verification does not accidentally lock out break-glass accounts.

### D. Verify via Panorama XML API
Run [target-setup/panorama-api-prep.sh](target-setup/panorama-api-prep.sh) to test `/api/?type=keygen`, print PAN-OS version, and inspect `permitted-ip` and `mgt-config/users`.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\05-palo-alto-panorama\cyberark\CC-PSM-PanoramaWeb.xml" `
    -PlatformId "PaloAlto-Panorama-Web" `
    -AccountJsonPath ".\connectors\05-palo-alto-panorama\cyberark\account-sample.json" `
    -TargetAddress "panorama-pri.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/05-palo-alto-panorama/cyberark/CC-PSM-PanoramaWeb.xml \
    --platform-id PaloAlto-Panorama-Web \
    --account-json connectors/05-palo-alto-panorama/cyberark/account-sample.json \
    --target-address panorama-pri.corp.local
```

> For **Primary / Secondary Panorama + Firewall Dropdown Selection**, swap to `CC-PSM-PanoramaWeb-MultiTarget.xml`.

---

## 4. WebFormFields Reference

```text
user > {Username} (searchby=id)
passwd > {Password} (searchby=id)
submit > (Button) (searchby=id)
dError > (Failure) (searchby=id)(message=Panorama authentication failed - verify Vault credentials, Permitted IP list, or admin profile)
nav_dashboard > (Validation) (searchby=id)
//div^[contains(@class,"x-panel") or contains(@id,"header")^] > (Validation) (searchby=xpath)
```

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Connection times out before login page loads | Add CyberArk PSM Server IPs to Panorama **Permitted IP Addresses** (Section 2A) |
| Post-login welcome / EULA / banner popup blocks dashboard | Dismiss first-time prompts once or increase `PageLoadTimeout` to `60` |
| Redirected to SAML IdP instead of username/password form | Assign a Local or LDAP/TACACS+ Authentication Profile to the vaulted admin |
| SSL certificate error in PSM browser | Import Panorama Management TLS Root CA into PSM Trusted Root, or keep `EnforceCertificateValidation="No"` in lab |
