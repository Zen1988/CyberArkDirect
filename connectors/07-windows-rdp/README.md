# 07 — Windows Server RDP Direct Launch (`PSM-RDP`)

Direct, zero-password RDP launch into **Windows Server (2016 / 2019 / 2022 / 2025)** via CyberArk Privileged Session Manager (`PSM-RDP`), supporting both **HTML5 Gateway** (in-browser) and **RDP File / Direct `mstsc`**.

- **Zero password exposure** — CyberArk Vault injects the Windows local or AD domain password directly into the PSM RDP session (`mstsc`), and Safe permissions remove **Retrieve / Show / Copy**.
- **Target Windows Server selected from CyberArk** — use `CC-PSM-RDP-Direct.xml` for 1:1 local admin accounts (`WinServerLocal`), or `CC-PSM-RDP-MultiTarget.xml` so AD domain admin accounts (`WinDomain`) select from a Vault-approved dropdown list (`remoteMachinesAccess`).

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `corp.local` | Your AD Domain FQDN (for `WinDomain`) or single server FQDN (for `WinServerLocal`) | CyberArk Account `address` |
| `win-app-01.corp.local;win-app-02.corp.local;win-sql-01.corp.local` | Semicolon-separated approved Windows server FQDNs | CyberArk Account `remoteMachines` |
| `svc-win-serveradmin` | Vaulted Windows AD or local admin username | CyberArk Account `userName` |
| `CORP` | AD NetBIOS domain name | CyberArk Account `LogonDomain` |
| `INFRA-WINDOWS-PROD` | Your CyberArk Safe name | CyberArk Account `safeName` |
| `WinDomain` | Your CyberArk Platform (`WinDomain` or `WinServerLocal`) | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Windows Server & Active Directory GPO)

Complete these checks on your target **Windows Servers** (or apply via Domain GPO to your Server OUs):

### A. Disable "Always Prompt for Password Upon Connection" (Critical!)
If this GPO is enabled on a target server, Windows **ignores** CyberArk's injected credentials and pops up a manual password prompt!
- **GPO Path:** `Computer Configuration > Policies > Administrative Templates > Windows Components > Remote Desktop Services > Remote Desktop Session Host > Security`
- **Setting:** `Always prompt for password upon connection` = **Disabled** (`fPromptForPassword = 0`)
- **Setting:** `Require user authentication for remote connections by using Network Level Authentication` = **Enabled** (`UserAuthentication = 1`)

### B. Firewall Isolation (Enforce CyberArk as Only Path)
- Allow inbound **TCP 3389** strictly from your **CyberArk PSM Server IP addresses**.
- Block direct workstation-to-server TCP 3389 via Windows Firewall / network ACL so administrators cannot bypass CyberArk session isolation and recording.

### C. Logon Rights & Group Membership
- Ensure the vaulted account/group is a member of **Administrators** or **Remote Desktop Users** and granted `Allow log on through Remote Desktop Services` (`SeRemoteInteractiveLogonRight`).
- Confirm the vaulted account is **not** blocked by `Deny log on through Remote Desktop Services` (e.g., Protected Users or Tiering GPO exclusions if misconfigured).

### D. Automated Target Prep Script
Run [target-setup/windows-rdp-prep.ps1](target-setup/windows-rdp-prep.ps1) as Administrator on a target Windows Server to configure NLA, disable `fPromptForPassword`, scope Firewall TCP `3389` to PSM IPs, and verify group membership.

---

## 3. CyberArk Configuration & API Deployment

**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\07-windows-rdp\cyberark\CC-PSM-RDP-MultiTarget.xml" `
    -PlatformId "WinDomain" `
    -AccountJsonPath ".\connectors\07-windows-rdp\cyberark\account-sample.json" `
    -RemoteMachines "win-app-01.corp.local;win-app-02.corp.local;win-sql-01.corp.local"
```

**Python 3:**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/07-windows-rdp/cyberark/CC-PSM-RDP-MultiTarget.xml \
    --platform-id WinDomain \
    --account-json connectors/07-windows-rdp/cyberark/account-sample.json \
    --remote-machines "win-app-01.corp.local;win-app-02.corp.local;win-sql-01.corp.local"
```

### Bonus: Direct Native RDP Client (`mstsc`) Without Opening PVWA
If PSM Direct RDP is enabled, operators can also launch directly from `mstsc.exe` using their CyberArk login without seeing the target password:
- **Computer:** `<PSM_Server_FQDN>`
- **Start Program (Alternate Shell):** `psm /u <VaultedTargetUser> /a <TargetServerFQDN> /c PSM-RDP-Direct`

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| Windows login screen prompts operator for password | Target GPO **Always prompt for password upon connection** (`fPromptForPassword`) is Enabled—set to **Disabled** (Section 2A) |
| CredSSP / NLA certificate error on connect | Set `AuthenticationLevel="2"` (or `"0"` in isolated lab) in `ClientSpecific`, or trust domain Kerberos/TLS certs on PSM |
| User can type arbitrary server name in Connect prompt | Set `accessRestrictedToRemoteMachines: true` on the account and `AllowManualChange = No` on the Platform |
| Drive redirection allowed by mistake | Both sample XMLs enforce `AllowMappingLocalDrives Value="No" Visible="No"` to prevent uncontrolled file exfiltration |
