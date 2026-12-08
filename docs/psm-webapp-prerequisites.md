# PSM Server Prerequisites for Web Application Connectors

Before importing any connector from `connectors/`, verify your CyberArk Privileged Session Manager (PSM) server(s) meet the prerequisites for **CyberArk Secure Web Application Connectors Framework (`CyberArk.PSM.WebAppDispatcher.exe`)**.

---

## 1. Software & Driver Requirements

| Requirement | Details |
| :--- | :--- |
| **PSM Version** | CyberArk PAM Self-Hosted 12.6+ / 14.x / 15.x or Privilege Cloud Connector |
| **.NET Framework** | .NET Framework 4.8 installed on all PSM servers |
| **WebAppDispatcher** | Latest **Secure Web Application Connectors Framework** from CyberArk Marketplace (64-bit default on PSM 14.6+ in `{PSMComponentsFolder}`; 32-bit in `{PSMComponentsFolder32}`) |
| **Supported Browser** | Google Chrome (100+) or Microsoft Edge (103+, Chromium) installed in system-wide `Program Files` |
| **Matching WebDriver** | `chromedriver.exe` (for Chrome) or `msedgedriver.exe` (for Edge) matching the **exact major version** of the installed browser, placed in `C:\Program Files (x86)\CyberArk\PSM\Components` (or `Components\x64` for 64-bit) |
| **Auto-Update Driver (Recommended)** | Deploy CyberArk **WebDriverUpdater** tool so browser patching does not break PSM web connectors |

> **Important (Chrome/Edge 133+):** Use Secure Web Application Connectors Framework `14.6.0.244` or later for compatibility with Chromium 133+ drivers.

---

## 2. PSM Hardening & AppLocker

1. Ensure Chrome or Edge is permitted in `PSMConfigureAppLocker.xml` under `<Application Name="Chrome" ...>` or `<Application Name="Edge" ...>` and run:
   ```powershell
   cd "C:\Program Files (x86)\CyberArk\PSM\Hardening"
   .\PSMConfigureAppLocker.ps1
   ```
2. Verify browser hardening policies (`PSMChromeHardening.csv` / `PSMEdgeHardening.csv`) are applied so users cannot open DevTools (`F12`), view saved passwords, browse arbitrary URLs, or access local files (`file://`).
3. Confirm `LockAppWindow` uses `MainWindowClass="Chrome_WidgetWin_1"` (applies to both Chrome and Microsoft Edge).

---

## 3. SSL / TLS Certificates

Every target in this repository (vCenter, vRA/vIDM, NSX-T Manager, Cisco APIC) runs over **HTTPS (TCP 443)**.

- **Production (Recommended):**
  1. Import your Enterprise Root & Intermediate CA certificates (or target appliance CA cert) into the PSM server's `Local Computer > Trusted Root Certification Authorities` store.
  2. Ensure target TLS certificates contain the **FQDN** (and VIP/node SANs) matching the CyberArk `Address` / `RemoteMachines` entries.
  3. Set `EnforceCertificateValidation="Yes"` in the Connection Component XML.
- **Lab / Self-Signed Testing:**
  - All sample XMLs default to `EnforceCertificateValidation="No"` so copy-and-replace works immediately in lab or staging environments. Switch to `Yes` for production.

---

## 4. Network Connectivity Matrix (PSM → Targets)

Ensure firewalls between **PSM Server subnet** and **Management VLANs** permit:

| Target System | Protocol / Port | Notes |
| :--- | :--- | :--- |
| **VMware vCenter 8/9** | TCP `443` (HTTPS) | Optional TCP `5480` for VAMI |
| **VMware vRA / Aria Automation** | TCP `443` (HTTPS) | Must allow TCP `443` to **both** vRA FQDN **and** vIDM / Workspace ONE Access FQDN |
| **VMware NSX-T Manager** | TCP `443` (HTTPS) | Allow to Cluster VIP **and** individual Manager nodes if using Multi-Target break-glass |
| **Cisco APIC Controller** | TCP `443` (HTTPS) | Allow to all APIC OOB management IPs/FQDNs in the cluster |
| **Palo Alto Panorama** | TCP `443` (HTTPS) | Must also whitelist PSM Server IPs in Panorama **Permitted IP Addresses** |
| **Nutanix Prism Central / Element** | TCP `9440` (HTTPS) | Default Prism HTTPS console & API port is `9440` (not `443`) |
| **Windows Server (PSM-RDP)** | TCP `3389` (RDP) | Restrict target Windows Firewall TCP `3389` strictly to PSM server IPs |
| **Linux / Network (PSM-SSH / PSMP)** | TCP `22` (SSH) | Restrict target `sshd` / VTY ACL TCP `22` strictly to PSM / PSMP server IPs |
| **Check Point Smart-1** | TCP `443` (or `4434`) | Must whitelist PSM Server IPs in **Trusted GUI Clients** on Smart-1 |
| **F5 BIG-IP** | TCP `443` (or `8443` single-NIC VE) | PSM Server IPs must be in `sys httpd allow` on every unit (and Port Lockdown if using a self-IP) |
| **F5 BIG-IQ CM** | TCP `443` | Allow PSM to Primary, Secondary and floating IP; DCD nodes need no PSM access |
| **Dell NetWorker (NWUI)** | TCP `9090` | Modern NWUI web console (`:9090/nwui`); legacy Java NMC (`:9000`) is not WebForm-compatible |
| **Commvault Command Center** | TCP `443` | Exclude vaulted accounts from Commvault 2FA & SAML auto-redirect |
| **Dell ECS Portal** | TCP `443` (`4443` API) | Management Portal uses `443`; Management REST API & CPM prep use `4443` |
| **Fortinet FortiGate** | TCP `443` (or `admin-sport`) | Add PSM Server IPs to admin `trusthost1..10`; disable 2FA on vaulted admin |
| **eG Innovations Manager** | TCP `7077` (or `443`) | Keep `quick_launch=false` (never pass passwords in `egQuickLaunch.jsp` URL) |
| **DNS** | UDP/TCP `53` | PSM must resolve all target FQDNs accurately |

---

## 5. Troubleshooting & Visual Debugging

If a target web UI changes DOM attributes after a vendor upgrade:

1. Temporarily enable trace logging in the Connection Component under `Target Settings > Client Specific`:
   - `EnableTrace` = `Yes`
   - `EnableAdvancedDebugging` = `Yes` (captures step-by-step screenshots on PSM 14.x+)
2. Inspect dispatcher logs on the PSM server:
   ```text
   C:\Program Files (x86)\CyberArk\PSM\Logs\Components\
   ```
3. Disable `EnableTrace` and `EnableAdvancedDebugging` and **delete captured screenshots** once resolved.
