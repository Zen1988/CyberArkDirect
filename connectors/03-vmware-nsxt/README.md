# 03 — VMware NSX-T Manager (NSX 3.x / 4.x) Direct Launch (HTTPS)

Direct, zero-password launch into **VMware NSX-T Data Center / VMware NSX 4.x Manager** via CyberArk PSM WebAppDispatcher.

- Uses `https://{Address}/login.jsp?idp=local` so PSM **always** lands on the native NSX Manager login form—even when vIDM or OIDC federation is enabled on the cluster.
- Supports **both** local appliance accounts (`admin`, `audit`) and **LDAP Identity Source** accounts (`user@domain.local`).
- Supports **CyberArk Target Dropdown Selection** (`CC-PSM-NSXTWeb-MultiTarget.xml`) to choose between the Cluster VIP and individual Manager nodes (`nsx-mgr-01`, `02`, `03`) directly from CyberArk PVWA.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `nsx-mgr-vip.corp.local` | Your NSX Manager Cluster VIP FQDN | CyberArk Account `address` |
| `nsx-mgr-vip.corp.local;nsx-mgr-01.corp.local;nsx-mgr-02.corp.local;nsx-mgr-03.corp.local` | Cluster VIP + individual NSX Manager node FQDNs | CyberArk Account `remoteMachines` |
| `svc-nsx-admin@corp.local` | Vaulted LDAP user (`user@domain`) or local `admin` | CyberArk Account `userName` |
| `INFRA-NETWORK-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `VMware-NSXT-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (VMware NSX-T Manager)

Complete these steps on your **NSX-T Manager** cluster before enabling direct launch:

### A. LDAP Identity Source & Username Format (Important!)
- In NSX-T 3.x / 4.x, if authenticating with an AD/LDAP account configured under **System > Users and Roles > LDAP**, NSX **strictly requires** the `@domain` suffix (e.g., `svc-nsx-admin@corp.local`). Logging in without `@domain` fails because NSX supports multiple LDAP Identity Sources and distinguishes them from local accounts via the domain suffix.
- Either store the full UPN (`svc-nsx-admin@corp.local`) in CyberArk `userName`, **or** store `LogonDomain` separately and change `WebFormFields` line 1 to `username > {Username}@{LogonDomain} (searchby=id)`.

### B. RBAC Role Assignment (UI or NSX REST API)
- Navigate to **System > Users and Roles > User Role Assignment** and assign a least-privilege role to your vaulted account/group:
  - `enterprise_admin` (full read/write)
  - `network_engineer` / `security_engineer` (scoped read/write)
  - `auditor` (read-only)
- Or run [target-setup/nsxt-api-prep.sh](target-setup/nsxt-api-prep.sh) to verify `/api/v1/cluster/status`, inspect lockout thresholds (`/api/v1/node/aaa/auth-policy`), and optionally create the RBAC binding via `POST /api/v1/aaa/role-bindings`.

### C. Local Break-Glass & Password Expiration Policy
- If vaulting the local `admin` account, verify its password expiration and lockout policy via NSX CLI:
  ```text
  get user admin password-expiration
  get auth-policy api lockout-period
  ```
- Align CyberArk CPM rotation schedule with NSX's password-expiration window and add `>` to the CyberArk Platform's `ForbiddenCharacters`.

### D. Network & TLS Certificates
- Allow **TCP 443** from all PSM servers to the NSX Cluster VIP **and** all 3 Manager node IPs (if using Multi-Target break-glass access).
- Ensure the NSX Cluster VIP certificate (`System > Certificates`) includes SAN entries for the VIP FQDN and node FQDNs if you set `EnforceCertificateValidation="Yes"`.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\03-vmware-nsxt\cyberark\CC-PSM-NSXTWeb.xml" `
    -PlatformId "VMware-NSXT-Web" `
    -AccountJsonPath ".\connectors\03-vmware-nsxt\cyberark\account-sample.json" `
    -TargetAddress "nsx-mgr-vip.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/03-vmware-nsxt/cyberark/CC-PSM-NSXTWeb.xml \
    --platform-id VMware-NSXT-Web \
    --account-json connectors/03-vmware-nsxt/cyberark/account-sample.json \
    --target-address nsx-mgr-vip.corp.local
```

> For **Multi-Target Dropdown Selection** (VIP + Nodes 1/2/3), swap the XML to `CC-PSM-NSXTWeb-MultiTarget.xml`.

---

## 4. WebFormFields Reference

```text
username > {Username} (searchby=id)
password > {Password} (searchby=id)
//button^[@id="btn-login" or @type="submit"^] > (Button) (searchby=xpath)
error > (Failure) (searchby=class)(message=NSX-T Manager authentication failed - for LDAP accounts verify user@domain format)
main-container > (Validation) (searchby=class)
header-nav > (Validation) (searchby=class)
```

---

## 5. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Redirected to vIDM / OIDC instead of NSX login form | Verify `LogonURL` ends with `/login.jsp?idp=local` (older NSX 3.x also supports `/login.jsp?local=true`) |
| LDAP account rejected with invalid credentials | Confirm `userName` includes `@domain` (e.g., `svc-nsx-admin@corp.local`) matching the NSX LDAP Identity Source |
| Login button click fails after NSX upgrade | Inspect the submit button in Chrome DevTools (`F12`) and verify `@id="btn-login"` or `@type="submit"` |
| Session drops right after login | Increase `ActionTimeout` to `20` and `PageLoadTimeout` to `60` for busy NSX Manager appliances |
