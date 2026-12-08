# 06 — Nutanix Prism Central & Prism Element Direct Launch (HTTPS:9440)

Direct, zero-password launch into **Nutanix Prism Central** and **Nutanix Prism Element** web consoles over **HTTPS port `9440`** via CyberArk PSM WebAppDispatcher.

- Injects `{Username}` and `{Password}` straight from CyberArk Digital Vault into the isolated PSM browser—operators never view or copy credentials.
- Supports **Multi-Cluster Dropdown Selection** (`CC-PSM-NutanixPrismWeb-MultiTarget.xml`) so infrastructure admins can select Prism Central or individual Prism Element cluster VIPs directly from CyberArk PVWA.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `prism-central.corp.local` | Your Prism Central (or Prism Element) VIP FQDN | CyberArk Account `address` |
| `prism-central.corp.local;prism-pe-dc1.corp.local;prism-pe-dc2.corp.local` | Approved Prism Central + Prism Element VIP FQDNs | CyberArk Account `remoteMachines` |
| `svc-nutanix-admin@corp.local` | Vaulted AD/LDAP user (`user@domain`) or local Prism account | CyberArk Account `userName` |
| `INFRA-HCI-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `Nutanix-Prism-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Nutanix Prism Central / Element)

Complete these checks on your **Nutanix Prism** environment before enabling direct launch:

### A. AD / LDAP Username Format (`user@domain` ONLY)
- Nutanix Prism Central (UPN) and Prism Element (`sAMAccountName@domain`) **require** `user@domain` format for directory accounts. The legacy `DOMAIN\user` format is **not supported**.
- Store the full `user@domain` in CyberArk `userName` (or set `LogonDomain` separately and update line 1 of `WebFormFields` to `{Username}@{LogonDomain}`).

### B. Dedicated Privileged Service Account & 60-Day Local Expiration
- Nutanix strongly recommends creating a dedicated AD/LDAP account mapped to **Prism Admin / Super Admin** (under **Admin Center > IAM > Roles / Authorization Policies**) rather than sharing built-in local `admin`.
- Note: The built-in local `admin` account expires every **60 days** by default (configurable on PCVM/CVM via `sudo chage -M <days> admin`), and password changes synchronize across Prism, nCLI, and CVM SSH. Align your CyberArk CPM rotation period accordingly and add `>` to `ForbiddenCharacters`.

### C. Login Banner & First-Time EULA Prompts
- Complete initial EULA acceptance and default password change (`Nutanix/4u`) **before** vaulting an account.
- If a custom **Welcome / Banner Page** ("Accept terms and conditions") is configured under **Settings > Welcome Banner**, either disable it for PSM sessions or add a conditional `if/end-if` click before the username field.

### D. Firewall TCP `9440` & SSL Certificates
- Allow **TCP 9440** (not 443!) from all CyberArk PSM servers to Prism Central VIP and every Prism Element Cluster VIP.
- Run [target-setup/prism-api-prep.sh](target-setup/prism-api-prep.sh) to verify Prism Central v3 (`/api/nutanix/v3/clusters/list`) or Prism Element v2 (`/PrismGateway/services/rest/v2.0/cluster/`) API connectivity and LDAP directories.
- Replace Prism's default self-signed SSL certificate (**Settings > SSL Certificate**) with an enterprise CA-signed cert (with FQDN SAN) and trust the CA on PSM before switching `EnforceCertificateValidation="Yes"`.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\06-nutanix-prism\cyberark\CC-PSM-NutanixPrismWeb.xml" `
    -PlatformId "Nutanix-Prism-Web" `
    -AccountJsonPath ".\connectors\06-nutanix-prism\cyberark\account-sample.json" `
    -TargetAddress "prism-central.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/06-nutanix-prism/cyberark/CC-PSM-NutanixPrismWeb.xml \
    --platform-id Nutanix-Prism-Web \
    --account-json connectors/06-nutanix-prism/cyberark/account-sample.json \
    --target-address prism-central.corp.local
```

> For **Prism Central + Prism Element Cluster Dropdown Selection**, swap to `CC-PSM-NutanixPrismWeb-MultiTarget.xml`.

---

## 4. WebFormFields Reference

```text
//input^[@id="inputUsername" or @name="username" or @placeholder="Username"^] > {Username} (searchby=xpath)
//input^[@id="inputPassword" or @name="password" or @type="password"^] > {Password} (searchby=xpath)
//button^[@type="submit" or @id="login-btn" or contains(@class,"login")^] > (Button) (searchby=xpath)
//div^[contains(@class,"error") or contains(@class,"alert")^] > (Failure) (searchby=xpath)(message=Nutanix Prism authentication failed - for AD/LDAP accounts verify user@domain format)
//header^[contains(@class,"header") or contains(@class,"n-header")^] > (Validation) (searchby=xpath)
//div^[contains(@class,"main-nav") or contains(@class,"prism")^] > (Validation) (searchby=xpath)
```

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Browser cannot connect / times out | Firewall is blocking **TCP 9440** between PSM servers and the Prism VIP |
| AD login fails even though password is valid | Confirm CyberArk `userName` uses `user@domain` (never `DOMAIN\user`) |
| Prism Central has SAML SSO enabled | Keep local/LDAP login toggle accessible for PSM break-glass or verify SAML fallback URL |
| Background WebGL animation slows down PSM RDP | Disable login animation in Prism Central UI Settings to reduce PSM CPU usage |
