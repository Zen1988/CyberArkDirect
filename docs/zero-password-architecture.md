# Zero-Password Direct Launch Architecture & CyberArk Target Selection

This guide explains how **CyberArkDirect** achieves two core security objectives across every connector in this repository:

1. **Zero Password Exposure** — End users click **Connect** in CyberArk PVWA and land directly inside an authenticated target web console without ever viewing, copying, or knowing the password.
2. **CyberArk-Driven Target Selection** — Target hostnames/FQDNs and credentials are controlled inside CyberArk Vault (never hardcoded in scripts or typed freely by users).

---

## 1. End-to-End Connection Flow

```mermaid
sequenceDiagram
    participant User as Admin / Operator
    participant PVWA as CyberArk PVWA
    participant Vault as CyberArk Digital Vault
    participant PSM as PSM Server (WebAppDispatcher)
    participant Target as Target Product Web UI

    User->>PVWA: 1. Log in to PVWA & select Account
    alt Multi-Target Mode (RemoteMachines)
        PVWA-->>User: 2a. Prompt dropdown of Vault-approved target FQDNs
        User->>PVWA: Select target (e.g. vcenter-prod-01.corp.local)
    else Single-Target Mode (Address)
        Note over PVWA: 2b. Uses account's Address property automatically
    end
    User->>PVWA: 3. Click "Connect" (RDP or HTML5 Gateway)
    PVWA->>Vault: 4. Request PSM session token (no password sent to User)
    Vault->>PSM: 5. Inject {Username}, {Password}, {Address}/{PSMRemoteMachine}
    PSM->>Target: 6. Launch isolated Chrome/Edge & auto-fill WebFormFields
    Target-->>PSM: 7. Authenticated Web Console
    PSM-->>User: 8. Stream recorded video/HTML5 session to User
```

> **Security Boundary:** The password travels **only** from the Digital Vault to the hardened PSM server in memory. The user's workstation receives only pixels (RDP or HTML5 Gateway stream).

---

## 2. Enforcing "No Show / No Copy Password" in CyberArk Safes

To guarantee operators can launch sessions directly without viewing credentials, configure Safe member permissions in PVWA (`Policies > Access Control (Safes) > <SafeName> > Members`) as follows:

| Safe Permission | Operators / End Users | PSM / CPM System Users | Vault Admins |
| :--- | :---: | :---: | :---: |
| **List accounts** | **Allow** | Allow | Allow |
| **Use accounts** (Connect via PSM) | **Allow** | Allow | Allow |
| **Retrieve accounts** (Show / Copy Password) | **DENY** | Allow | Allow (Break-Glass) |
| **Initiate CPM account management** | Deny | Allow | Allow |
| **View Safe Members** | Optional | Allow | Allow |
| **Access Safe without confirmation** | Per Dual-Control Policy | Allow | Allow |

### Required Platform Settings (`UI & Workflows`)
Ensure the Target Account Platform enforces PSM-only workflows:
- `Require privileged session monitoring and isolation` = **Yes** (or Master Policy enforced)
- `Allow manual change` = **No** (for Multi-Target RemoteMachines dropdown enforcement)
- `ForbiddenCharacters` = Include `>` (right angle bracket) so CPM-rotated passwords never conflict with `WebFormFields` delimiter syntax (`Identifier > Value`).

---

## 3. Target Name Selection Modes in CyberArk

Every connector folder in `connectors/` ships with **both** Connection Component XML variants so you can pick the model that matches your identity architecture:

### Mode A: Single-Target (`{Address}` — 1 Account = 1 Target)
- **File:** `cyberark/CC-PSM-<Product>Web.xml`
- **How it works:** `LogonURL` uses `https://{Address}/...`. Each target system (e.g., `vcenter-prod-01.corp.local`) has its own account in CyberArk.
- **Best for:** Local appliance admin accounts (`administrator@vsphere.local`, NSX local `admin`, Cisco APIC local `admin`) where each appliance has its own unique rotated password.

### Mode B: Multi-Target Dropdown (`{PSMRemoteMachine}` — 1 Account = Many Targets)
- **File:** `cyberark/CC-PSM-<Product>Web-MultiTarget.xml`
- **How it works:**
  1. `LogonURL` uses `https://{PSMRemoteMachine}/...`.
  2. The vaulted account defines `remoteMachinesAccess`:
     ```json
     "remoteMachinesAccess": {
       "remoteMachines": "vcenter-prod-01.corp.local;vcenter-dr-01.corp.local;vcenter-lab-01.corp.local",
       "accessRestrictedToRemoteMachines": true
     }
     ```
  3. On the Platform (`Privileged Session Management`), set **AllowSelectHTML5** (optional) and enable **Remote Machine** selection (`LimitDomainAccess` / `RemoteMachines`).
  4. When the user clicks **Connect** in PVWA, CyberArk displays a **dropdown** containing only the Vault-approved target hostnames. The user picks the target, and PSM injects the credentials automatically.
- **Best for:** Shared Active Directory / LDAP / TACACS+ / Cluster accounts that authenticate across multiple vCenters, NSX-T Manager nodes, or Cisco APIC cluster controllers.

---

## 4. CyberArk REST API Automation Endpoints Used

All deployment scripts in `scripts/` use official CyberArk PAM Self-Hosted / Privilege Cloud REST APIs:

| Operation | HTTP Method & Endpoint | Purpose |
| :--- | :--- | :--- |
| **Authenticate** | `POST /PasswordVault/API/Auth/CyberArk/Logon` (or `/LDAP/Logon`) | Obtain session token |
| **Import Connection Component** | `POST /PasswordVault/API/ConnectionComponents/Import/` | Upload base64-encoded ZIP containing `CC-*.xml` |
| **List Target Platforms** | `GET /PasswordVault/API/Platforms/Targets?search=<PlatformId>` | Look up numeric `ID` of the target platform |
| **Get/Update Platform PSM Policy** | `GET / PUT /PasswordVault/API/Platforms/Targets/{PlatformNumericId}/PrivilegedSessionManagement/` | Attach & enable the Connection Component on the platform |
| **Onboard Account** | `POST /PasswordVault/API/Accounts/` | Create sample account with `address` and `remoteMachinesAccess` |
| **Logoff** | `POST /PasswordVault/API/Auth/Logoff` | Close API session cleanly |
