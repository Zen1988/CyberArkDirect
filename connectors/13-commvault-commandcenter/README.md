# 13 — Commvault Command Center Direct Launch (HTTPS)

Direct, zero-password launch into **Commvault Command Center (`https://{Address}/commandcenter/`)** via CyberArk PSM WebAppDispatcher. Supports both the modern **two-step login** (`Username -> Continue -> Password`) and legacy single-page login via a conditional `if / end-if` block.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-CommvaultCommandCenterWeb.xml`](cyberark/CC-PSM-CommvaultCommandCenterWeb.xml) | Single-Target — connects to the account `Address` |
| [`CC-PSM-CommvaultCommandCenterWeb-MultiTarget.xml`](cyberark/CC-PSM-CommvaultCommandCenterWeb-MultiTarget.xml) | Multi-Target — user picks CommServe / Web Server (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields (conditional two-step login) |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`commvault-api-prep.sh`](target-setup/commvault-api-prep.sh) | Commvault REST API verification (`/commandcenter/api/*`) |

> [!TIP]
> Commvault also publishes an official **Commvault CommCell PSM & CPM REST API** package on the CyberArk Marketplace (for automated CPM password rotation via Commvault REST API). You can combine that CPM platform with the copy-and-replace PSM connectors here.

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `cv-commserve-01.corp.local` | Command Center Web Server / CommServe FQDN | CyberArk Account `address` |
| `cv-commserve-01.corp.local;cv-webserver-02.corp.local;cv-dr-01.corp.local` | Approved Commvault Command Center web hosts | CyberArk Account `remoteMachines` |
| `svc-cv-admin` | Vaulted CommCell local admin or AD account (`CORP\svc-cv-admin`) | CyberArk Account `userName` |
| `INFRA-BACKUP-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `Commvault-CommandCenter-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Commvault 11.2x – 11.4x)

### A. Exclude Vaulted PSM Accounts from SAML Redirect & Commvault 2FA (Critical!)
- CyberArk PVWA already enforces MFA + approval workflows before launching PSM.
- If **SAML SSO** is configured (**Manage > Security > Identity servers**), ensure the vaulted account's email suffix / domain does **not** force a SAML IdP redirect when entering username + clicking **Continue** (use a local CommCell user or an AD account outside the SAML auto-redirect rule).
- If **Commvault Two-Factor Authentication (PIN / TOTP)** is enabled globally (**Manage > Security > Two-factor authentication**), exclude the CyberArk vaulted user group from Commvault 2FA so WebForm injection completes without prompting for an interactive OTP.

### B. Dedicated User & RBAC Role
- Create a dedicated CommCell user (or AD-backed user) under **Manage > Security > Users** and assign a least-privilege Role (`Master` / `Tenant Admin` / `Backup Operator` / custom role).
- Avoid enabling **Multi-Person Authorization (MPA)** on login itself (MPA applies to destructive delete/security operations, which works fine inside the PSM session).

### C. Network, TLS & Password Policy
- Allow **TCP `443`** from all CyberArk PSM servers to the Command Center Web Server(s).
- Match Commvault password complexity (**Manage > Security > Password policies**) in your CyberArk Platform and **add `>` to `ForbiddenCharacters`**.

### D. Verify via Commvault REST API
```bash
CV_HOST="cv-commserve-01.corp.local" CV_USER="admin" ./target-setup/commvault-api-prep.sh
```

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\13-commvault-commandcenter\cyberark\CC-PSM-CommvaultCommandCenterWeb.xml" `
    -PlatformId "Commvault-CommandCenter-Web" `
    -AccountJsonPath ".\connectors\13-commvault-commandcenter\cyberark\account-sample.json" `
    -TargetAddress "cv-commserve-01.corp.local"
```

**Python 3 (Multi-Target Dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/13-commvault-commandcenter/cyberark/CC-PSM-CommvaultCommandCenterWeb-MultiTarget.xml \
    --platform-id Commvault-CommandCenter-Web \
    --account-json connectors/13-commvault-commandcenter/cyberark/account-sample.json \
    --remote-machines "cv-commserve-01.corp.local;cv-webserver-02.corp.local;cv-dr-01.corp.local"
```

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Redirects to Okta/Entra/ADFS after clicking Continue | Account matches a SAML Identity Server email suffix — use a local CommCell account or non-SAML domain user |
| Prompts for PIN / Authenticator after password | Exclude the vaulted user group from Commvault 2FA (MFA is enforced at CyberArk PVWA) |
| Legacy CommCell Java Console required | Use `07-windows-rdp` to a hardened jump host or a Windows thick-client PSM connector; Command Center replaces the Java console in 11.36+ |
| Continue button not clicked on custom branding | Enable `EnableTrace=Yes` on first test and verify the button text/ID |
