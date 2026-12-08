# 14 — Dell ECS / ObjectScale Management Portal Direct Launch (HTTPS)

Direct, zero-password launch into the **Dell ECS (Elastic Cloud Storage 3.6 / 3.7 / 3.8) Management Portal (`https://{Address}/`)** via CyberArk PSM WebAppDispatcher. Users select the ECS management VIP or individual VDC node inside CyberArk; PSM injects the Vault credential without exposing the password.

| File | Purpose |
| :--- | :--- |
| [`CC-PSM-DellECSWeb.xml`](cyberark/CC-PSM-DellECSWeb.xml) | Single-Target — connects to the ECS management VIP or node (`{Address}`) |
| [`CC-PSM-DellECSWeb-MultiTarget.xml`](cyberark/CC-PSM-DellECSWeb-MultiTarget.xml) | Multi-Target — user picks VDC / ECS node from a CyberArk dropdown (`{PSMRemoteMachine}`) |
| [`webform-fields.txt`](cyberark/webform-fields.txt) | Copy-paste WebFormFields |
| [`account-sample.json`](cyberark/account-sample.json) | PVWA REST `POST /PasswordVault/API/Accounts/` payload |
| [`ecs-api-prep.sh`](target-setup/ecs-api-prep.sh) | Dell ECS Management REST API (`:4443`) verification script |

---

## 1. Quick Copy & Replace Map

| Sample Value | Replace With | Where Used |
| :--- | :--- | :--- |
| `ecs-mgmt-vip.corp.local` | ECS Management Load-Balancer VIP or primary node FQDN | CyberArk Account `address` |
| `ecs-mgmt-vip.corp.local;ecs-vdc1-n1.corp.local;ecs-vdc2-n1.corp.local` | Approved ECS management VIPs / VDC nodes | CyberArk Account `remoteMachines` |
| `svc-ecs-admin` | Vaulted ECS **Management User** (Local or AD/LDAP mapped) | CyberArk Account `userName` |
| `INFRA-STORAGE-PROD` | Your CyberArk Safe | CyberArk Account `safeName` |
| `Dell-ECS-Web` | Your CyberArk Target Platform ID | CyberArk Account `platformId` |

---

## 2. Target Device Configuration (Dell ECS 3.6 – 3.8)

### A. Ports & Network Access
- **Web Portal:** allow **TCP `443`** from all CyberArk PSM servers to the ECS management VIP (or management node IPs).
- **Management REST API:** **TCP `4443`** is used by `ecs-api-prep.sh` and CPM REST rotation plugins (separate from the Web UI port `443`, but uses the exact same management credentials).

### B. Dedicated Management User (Not an Object User!)
- In ECS Portal: **Manage > Users > Management Users > New Management User** (create `svc-ecs-admin`).
- Assign the minimum required role: **System Admin**, **System Monitor** (read-only), or **Namespace Admin**.
- **AD / LDAP:** if using an external authentication provider (**Settings > Authentication Providers**), map the AD group to ECS Management roles and store the username in the format required by the provider (`user@domain.com` or `sAMAccountName`).
- Do **not** confuse ECS *Object Users* (S3/Swift/Atmos keys) with *Management Users* — only Management Users can log into the Portal.

### C. Password Policy & Lockout Protection
- ECS locks local management accounts after consecutive failed logins (check `isLocked` in `ecs-api-prep.sh`). Keep CyberArk CPM `MaxRetries` below the ECS lockout limit.
- **Add `>` to `ForbiddenCharacters`** in the CyberArk Platform.
- Replace the default self-signed ECS Portal certificate or keep `EnforceCertificateValidation="No"`.

### D. Verify via ECS Management REST API (`:4443`)
```bash
ECS_HOST="ecs-mgmt-vip.corp.local" ECS_USER="root" ./target-setup/ecs-api-prep.sh
```

---

## 3. CyberArk Configuration & API Deployment

**PowerShell (Single-Target):**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\14-dell-ecs\cyberark\CC-PSM-DellECSWeb.xml" `
    -PlatformId "Dell-ECS-Web" `
    -AccountJsonPath ".\connectors\14-dell-ecs\cyberark\account-sample.json" `
    -TargetAddress "ecs-mgmt-vip.corp.local"
```

**Python 3 (Multi-Target Dropdown):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/14-dell-ecs/cyberark/CC-PSM-DellECSWeb-MultiTarget.xml \
    --platform-id Dell-ECS-Web \
    --account-json connectors/14-dell-ecs/cyberark/account-sample.json \
    --remote-machines "ecs-mgmt-vip.corp.local;ecs-vdc1-n1.corp.local;ecs-vdc2-n1.corp.local"
```

---

## 4. Troubleshooting

| Symptom | Likely Cause & Fix |
| :--- | :--- |
| "Access Denied" despite valid credentials | Account is an Object User, not an ECS Management User, or has no Management role |
| Login fails after repeated CPM retries | Management user locked (`isLocked=true`) — unlock via another System Admin or `PUT /vdc/users/{id}/lock` |
| Portal loads on `:443`, API prep fails on `:4443` | Firewall blocks TCP `4443` from the workstation running `ecs-api-prep.sh` |
| Validation timeout after login | Enable `EnableTrace=Yes` on first test and verify the post-login navigation class on your ECS version |
