# 02 — VMware vRA / Aria Automation (VCF Automation) Direct Launch (HTTPS)

Direct, zero-password launch into **VMware vRealize Automation 8.x / VMware Aria Automation / VCF Automation** via CyberArk PSM WebAppDispatcher.

- **Handles vIDM / Workspace ONE Access redirects automatically** using CyberArk's conditional `if/end-if` `WebFormFields` syntax (supports both 2-step Domain + Credentials and 1-step Hidden-Domain login screens).
- **Passwords stay in CyberArk Vault** — operators never see or copy credentials.
- **Target vRA instance is chosen inside CyberArk** via Account `Address` or the `RemoteMachines` dropdown.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `vra-prod-01.corp.local` | Your vRA / Aria Automation Load Balancer or Appliance FQDN | CyberArk Account `address` |
| `vra-prod-01.corp.local;vra-dr-01.corp.local;vra-stage-01.corp.local` | Approved vRA FQDNs for dropdown selection | CyberArk Account `remoteMachines` |
| `svc-vra-admin` | Vaulted AD / Local vIDM username (use simple `sAMAccountName` — **not** `user@domain` when domain is passed separately) | CyberArk Account `userName` |
| `corp.local` | vIDM Directory Domain name (or `System Domain` for local vIDM admin) | CyberArk Account `LogonDomain` |
| `INFRA-VMWARE-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `VMware-vRA-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (vRA + vIDM / Workspace ONE Access)

vRA 8.x / Aria Automation delegates web authentication to **VMware Identity Manager (vIDM / Workspace ONE Access)**. Configure these critical settings on the target appliances:

### A. vIDM Access Policy for PSM Servers (Critical!)
If your vIDM Default Access Policy uses **Kerberos / IWA** first for internal subnets, Chrome/Edge on the PSM server will try to authenticate as the PSM shadow user (`PSM-xxxxxxxx`) and fail or show a browser auth popup!
1. In **Workspace ONE Access (vIDM)**, navigate to **Resources > Policies > Network Ranges** (older vIDM: **Identity & Access Management > Manage > Policies**).
2. Create a dedicated Network Range containing your **CyberArk PSM Server IP addresses** (e.g., `CyberArk-PSM-Servers`).
3. Edit the **Default Policy** (or the vRA App Access Policy) and add a rule **at the top** matching:
   - Network Range: `CyberArk-PSM-Servers`
   - Device Type: `Web Browser`
   - Authentication Method: **Password (cloud/directory deployment)** (NOT Kerberos/IWA).

### B. vIDM Login Preferences (1-Step vs 2-Step)
- **Recommended:** Under **Settings > Login Preferences** (or **IAM > Setup > Preferences**), check your **Hide Domain Drop-Down** setting:
  - If **unchecked** (2-step): `CC-PSM-vRAWeb.xml` detects `nextBtn`, selects `{LogonDomain}` in `#domain`, clicks `#nextBtn`, then injects `{Username}` + `{Password}`.
  - If **checked** (1-step): `CC-PSM-vRAWeb.xml` skips the `if` block and directly injects `{Username}` + `{Password}` and clicks `#signIn`.

### C. vRA Organization & Service Roles
1. In **VMware Aria Automation**, open **Identity & Access Management > Active Users** (or **Enterprise Groups**).
2. Add the vaulted account (synced from vIDM) and assign least-privilege Organization Roles (`Organization Owner` or `Organization Member`) and Service Roles (`Cloud Assembly Administrator`, `Service Broker Administrator`, etc.).

### D. Dual-Host Firewall & Certificates
- PSM servers must reach **TCP 443** on **BOTH**:
  1. The **vRA / Aria Automation FQDN** (`vra-prod-01.corp.local`), AND
  2. The **vIDM / Workspace ONE Access FQDN** (the redirect destination).
- Run [target-setup/vra-vidm-api-prep.sh](target-setup/vra-vidm-api-prep.sh) to automatically detect the vIDM redirect URL and verify CSP + IaaS REST API authentication.
- Trust both vRA and vIDM certificates on PSM servers before enabling `EnforceCertificateValidation="Yes"`.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\02-vmware-vra\cyberark\CC-PSM-vRAWeb.xml" `
    -PlatformId "VMware-vRA-Web" `
    -AccountJsonPath ".\connectors\02-vmware-vra\cyberark\account-sample.json" `
    -TargetAddress "vra-prod-01.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/02-vmware-vra/cyberark/CC-PSM-vRAWeb.xml \
    --platform-id VMware-vRA-Web \
    --account-json connectors/02-vmware-vra/cyberark/account-sample.json \
    --target-address vra-prod-01.corp.local
```

> For **Multi-Target Dropdown Selection** from CyberArk, use `CC-PSM-vRAWeb-MultiTarget.xml` and provide `--remote-machines "vra-prod-01.corp.local;vra-dr-01.corp.local"`.

---

## 4. WebFormFields Reference

```text
if ((nextBtn > (Condition) (searchby=id) (Exists eq True)))
domain > {LogonDomain} (searchby=id)
nextBtn > (Button) (searchby=id)
end-if
username > {Username} (searchby=id)
password > {Password} (searchby=id)
signIn > (Button) (searchby=id)
error > (Failure) (searchby=id)(message=vRA / Workspace ONE Access authentication failed - verify Vault credentials or vIDM access policy)
main-container > (Validation) (searchby=class)
csp-header > (Validation) (searchby=class)
```

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Browser prompts for Windows NTLM / Kerberos popup | Add PSM server IPs to a Password-only Access Policy rule in vIDM (Section 2A) |
| Redirect times out after launching `https://{Address}/` | Firewall is blocking PSM -> vIDM FQDN on TCP 443, or DNS cannot resolve vIDM FQDN from PSM |
| Login fails with `user@domain` | Workspace ONE Access expects simple `username` (`svc-vra-admin`) when `domain` is selected separately |
| Slow redirect between vRA -> vIDM -> vRA | Increase `PageLoadTimeout` to `60` and `ActionTimeout` to `25` in Client Specific settings |
