# 01 — VMware vCenter Server 8.x / 9.x Direct Launch (HTTPS)

Direct, zero-password launch into **VMware vCenter Server 8.0 / 9.0 (VCF 9 / vSphere Client HTML5)** via CyberArk PSM WebAppDispatcher.

- **Passwords are never revealed** to operators (Vault injects `{Username}` and `{Password}` directly into the isolated PSM browser).
- **Target vCenter is selected from CyberArk** — either via the Account's `Address` (`CC-PSM-vCenterWeb.xml`) or via a Vault-approved **Remote Machines dropdown** (`CC-PSM-vCenterWeb-MultiTarget.xml`).

---

## 1. Quick Copy & Replace Map

Replace these sample placeholders in [account-sample.json](cyberark/account-sample.json) or pass them as flags to the deploy script:

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `vcenter-prod-01.corp.local` | Your vCenter FQDN (must match TLS SAN) | CyberArk Account `address` |
| `vcenter-prod-01.corp.local;vcenter-dr-01.corp.local;vcenter-mgmt-01.corp.local` | Semicolon-separated approved vCenter FQDNs | CyberArk Account `remoteMachines` (Multi-Target dropdown) |
| `svc-vsphere-admin@vsphere.local` | Vaulted vCenter SSO or AD-over-LDAPS UPN (`user@corp.local`) | CyberArk Account `userName` |
| `INFRA-VMWARE-PROD` | Your target CyberArk Safe name | CyberArk Account `safeName` |
| `VMware-vCenter-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (VMware vCenter 8 / 9)

Complete these checks on your **vCenter Server** before launching via CyberArk:

### A. Dedicated Privileged Account & RBAC
1. **Option 1 — vCenter SSO Local Account (`vsphere.local`):**
   - Navigate to **Administration > Single Sign-On > Users and Groups > Users** (Domain: `vsphere.local`).
   - Create a dedicated CyberArk-managed account (e.g., `svc-vsphere-admin@vsphere.local`) or vault `administrator@vsphere.local` as break-glass.
   - Assign role under **Administration > Access Control > Global Permissions** (e.g., `Administrator` or a least-privilege custom role).
2. **Option 2 — Active Directory over LDAPS (Recommended for Multi-Target):**
   - Join/add your AD Identity Source under **Administration > Single Sign-On > Configuration > Identity Provider > Identity Sources** using **Active Directory over LDAP (LDAPS)**.
   - Map your CyberArk-vaulted AD privileged account/group to vSphere Global Permissions.
   - Use UPN format (`user@corp.local`) in CyberArk `userName` (or set `username > {Username}@{LogonDomain} (searchby=id)` in `WebFormFields`).

### B. vCenter 8 / 9 External Identity Provider (Federated SSO) Note
- If **vCenter Identity Provider Federation** (Okta, Microsoft Entra ID, PingFederate — common in VCF 9) is enabled on vCenter, `/ui` may display a **"Sign in with SSO"** redirect instead of the native vCenter SSO form.
- For break-glass or local/LDAPS direct login via PSM, ensure local vCenter SSO authentication remains accessible or update `WebFormFields` to click the local sign-in link first.

### C. Password & Lockout Policy Alignment
- Under **Administration > Single Sign-On > Configuration > Local Accounts > Password Policy**, verify complexity and expiration rules match your CyberArk CPM Platform policy.
- Add `>` to `ForbiddenCharacters` in the CyberArk Platform so CPM never generates passwords containing the `WebFormFields` delimiter.

### D. Network & TLS Certificates
- Allow **TCP 443** from all PSM servers to the vCenter FQDN/IP.
- Run [target-setup/vcenter-api-prep.sh](target-setup/vcenter-api-prep.sh) to verify vCenter REST API (`/api/session`), appliance health (`/api/appliance/health/system`), and download `/certs/download.zip` to install the vCenter Root CA into the PSM server's Trusted Root store.
- Once trusted, change `EnforceCertificateValidation="No"` to `"Yes"` in the Connection Component XML.

---

## 3. CyberArk Configuration & API Deployment

### Option A: Automated Import via CyberArk PVWA REST API (Recommended)

**PowerShell (Windows / Jump Host):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\01-vmware-vcenter\cyberark\CC-PSM-vCenterWeb.xml" `
    -PlatformId "VMware-vCenter-Web" `
    -AccountJsonPath ".\connectors\01-vmware-vcenter\cyberark\account-sample.json" `
    -TargetAddress "vcenter-prod-01.corp.local"
```

**Python 3 (Linux / macOS / CI-CD):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb.xml \
    --platform-id VMware-vCenter-Web \
    --account-json connectors/01-vmware-vcenter/cyberark/account-sample.json \
    --target-address vcenter-prod-01.corp.local
```

> To enable **Target Dropdown Selection from CyberArk**, swap the XML path to `CC-PSM-vCenterWeb-MultiTarget.xml` and pass `--remote-machines "vcenter-prod-01.corp.local;vcenter-dr-01.corp.local"`.

### Option B: Manual PVWA UI Import
1. Package the XML into a ZIP:
   ```bash
   python3 scripts/build_cc_package.py connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb.xml
   ```
2. In PVWA, go to **Administration > Configuration Options > Connection Components** (or **Platform Management > Import** depending on version) or clone `PSM-WebAppSample` and paste [cyberark/webform-fields.txt](cyberark/webform-fields.txt) into **Target Settings > Web Form Settings > WebFormFields**.
3. Attach `PSM-vCenterWeb` under **Platform Management > `VMware-vCenter-Web` > Edit > UI & Workflows > Connection Components**.
4. Confirm Safe member permissions grant **Use accounts** + **List accounts** and **DENY Retrieve accounts** (see [docs/zero-password-architecture.md](../../docs/zero-password-architecture.md)).

---

## 4. WebFormFields Reference

```text
username > {Username} (searchby=id)
password > {Password} (searchby=id)
submit > (Button) (searchby=id)
response > (Failure) (searchby=id)(message=vCenter SSO authentication failed - verify Vault credentials or account lockout)
main-container > (Validation) (searchby=class)
branding > (Validation) (searchby=class)
```

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Browser stops on SSL Privacy Warning | Set `EnforceCertificateValidation="No"` for lab, or import `/certs/download.zip` root CA into PSM Trusted Root store |
| `submit` button not clicked | Increase `WaitForElementActionableTimeout` to `25` or verify no custom login banner overlay is blocking `#submit` |
| Validation fails after login | vCenter 8/9 Clarity UI can take 10–20s to hydrate; increase `ActionTimeout` to `25` and `PageLoadTimeout` to `60` |
| Password rejected even though Vault is correct | Ensure `>` is in Platform `ForbiddenCharacters` and username includes `@vsphere.local` or `@corp.local` |
