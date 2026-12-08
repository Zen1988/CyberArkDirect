# CyberArkDirect

Production-ready **CyberArk PSM Direct Launch** templates, **REST API automation scripts**, **target-device configuration guides**, and an interactive **Web UI Configurator** for launching directly into enterprise infrastructure consoles **without ever exposing passwords**.

- **Zero Password Exposure:** Credentials (`{Username}`, `{Password}`) are pulled directly from the CyberArk Digital Vault into an isolated PSM browser session—operators never view or copy passwords.
- **CyberArk-Driven Target Selection:** Every connector ships in **both** modes:
  1. **Single-Target (`{Address}`)** — Target FQDN comes directly from the CyberArk Vault Account.
  2. **Multi-Target Dropdown (`{PSMRemoteMachine}`)** — Operators choose from Vault-approved target hostnames (`remoteMachinesAccess`) inside PVWA.
- **Copy, Replace Target Name & Deploy:** Ready-to-import CyberArk Connection Component XMLs (`CC-PSM-*.xml`), PVWA REST API onboarding payloads, and target-device REST API verification scripts.

---

## Connector Catalog

| # | Target Product | Protocol / Engine | Single-Target XML | Multi-Target Dropdown XML | Target API Prep | Guide |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **01** | **VMware vCenter Server 8 / 9** | HTTPS (`PSMWebAppDispatcher`) | [`CC-PSM-vCenterWeb.xml`](connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb.xml) | [`CC-PSM-vCenterWeb-MultiTarget.xml`](connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb-MultiTarget.xml) | [`vcenter-api-prep.sh`](connectors/01-vmware-vcenter/target-setup/vcenter-api-prep.sh) | [README](connectors/01-vmware-vcenter/README.md) |
| **02** | **VMware vRA / Aria Automation** | HTTPS + vIDM Redirect | [`CC-PSM-vRAWeb.xml`](connectors/02-vmware-vra/cyberark/CC-PSM-vRAWeb.xml) | [`CC-PSM-vRAWeb-MultiTarget.xml`](connectors/02-vmware-vra/cyberark/CC-PSM-vRAWeb-MultiTarget.xml) | [`vra-vidm-api-prep.sh`](connectors/02-vmware-vra/target-setup/vra-vidm-api-prep.sh) | [README](connectors/02-vmware-vra/README.md) |
| **03** | **VMware NSX-T Manager (3.x / 4.x)** | HTTPS (`/login.jsp?idp=local`) | [`CC-PSM-NSXTWeb.xml`](connectors/03-vmware-nsxt/cyberark/CC-PSM-NSXTWeb.xml) | [`CC-PSM-NSXTWeb-MultiTarget.xml`](connectors/03-vmware-nsxt/cyberark/CC-PSM-NSXTWeb-MultiTarget.xml) | [`nsxt-api-prep.sh`](connectors/03-vmware-nsxt/target-setup/nsxt-api-prep.sh) | [README](connectors/03-vmware-nsxt/README.md) |
| **04** | **Cisco APIC Controller (ACI 5/6)** | HTTPS + AAA Domain Prefix | [`CC-PSM-CiscoAPICWeb.xml`](connectors/04-cisco-apic/cyberark/CC-PSM-CiscoAPICWeb.xml) | [`CC-PSM-CiscoAPICWeb-MultiTarget.xml`](connectors/04-cisco-apic/cyberark/CC-PSM-CiscoAPICWeb-MultiTarget.xml) | [`apic-api-prep.sh`](connectors/04-cisco-apic/target-setup/apic-api-prep.sh) | [README](connectors/04-cisco-apic/README.md) |
| **05** | **Palo Alto Panorama (PAN-OS 10/11)** | HTTPS (`/php/login.php`) | [`CC-PSM-PanoramaWeb.xml`](connectors/05-palo-alto-panorama/cyberark/CC-PSM-PanoramaWeb.xml) | [`CC-PSM-PanoramaWeb-MultiTarget.xml`](connectors/05-palo-alto-panorama/cyberark/CC-PSM-PanoramaWeb-MultiTarget.xml) | [`panorama-api-prep.sh`](connectors/05-palo-alto-panorama/target-setup/panorama-api-prep.sh) | [README](connectors/05-palo-alto-panorama/README.md) |
| **06** | **Nutanix Prism Central / Element** | HTTPS (`:9440`) | [`CC-PSM-NutanixPrismWeb.xml`](connectors/06-nutanix-prism/cyberark/CC-PSM-NutanixPrismWeb.xml) | [`CC-PSM-NutanixPrismWeb-MultiTarget.xml`](connectors/06-nutanix-prism/cyberark/CC-PSM-NutanixPrismWeb-MultiTarget.xml) | [`prism-api-prep.sh`](connectors/06-nutanix-prism/target-setup/prism-api-prep.sh) | [README](connectors/06-nutanix-prism/README.md) |
| **07** | **Windows Server RDP** | Native `PSM-RDP` + HTML5 (`:3389`) | [`CC-PSM-RDP-Direct.xml`](connectors/07-windows-rdp/cyberark/CC-PSM-RDP-Direct.xml) | [`CC-PSM-RDP-MultiTarget.xml`](connectors/07-windows-rdp/cyberark/CC-PSM-RDP-MultiTarget.xml) | [`windows-rdp-prep.ps1`](connectors/07-windows-rdp/target-setup/windows-rdp-prep.ps1) | [README](connectors/07-windows-rdp/README.md) |
| **08** | **Linux & Network SSH** | Native `PSM-SSH` + `PSMP` (`:22`) | [`CC-PSM-SSH-Direct.xml`](connectors/08-linux-network-ssh/cyberark/CC-PSM-SSH-Direct.xml) | [`CC-PSM-SSH-MultiTarget.xml`](connectors/08-linux-network-ssh/cyberark/CC-PSM-SSH-MultiTarget.xml) | [`linux-ssh-prep.sh`](connectors/08-linux-network-ssh/target-setup/linux-ssh-prep.sh) | [README](connectors/08-linux-network-ssh/README.md) |
| **09** | **Check Point Smart-1 (R81/R82)** | Web SmartConsole + Gaia Portal | [`CC-PSM-CheckPointSmart1Web.xml`](connectors/09-checkpoint-smart1/cyberark/CC-PSM-CheckPointSmart1Web.xml) | [`CC-PSM-CheckPointSmart1Web-MultiTarget.xml`](connectors/09-checkpoint-smart1/cyberark/CC-PSM-CheckPointSmart1Web-MultiTarget.xml) | [`smart1-api-prep.sh`](connectors/09-checkpoint-smart1/target-setup/smart1-api-prep.sh) | [README](connectors/09-checkpoint-smart1/README.md) |
| **10** | **F5 BIG-IP (TMOS 15.1–17.x)** | TMUI `/tmui/login.jsp` (LTM, DNS, ASM, APM) | [`CC-PSM-F5BIGIPWeb.xml`](connectors/10-f5-bigip/cyberark/CC-PSM-F5BIGIPWeb.xml) | [`CC-PSM-F5BIGIPWeb-MultiTarget.xml`](connectors/10-f5-bigip/cyberark/CC-PSM-F5BIGIPWeb-MultiTarget.xml) | [`f5-bigip-api-prep.sh`](connectors/10-f5-bigip/target-setup/f5-bigip-api-prep.sh) | [README](connectors/10-f5-bigip/README.md) |
| **11** | **F5 BIG-IQ Centralized Management 8.x** | Web UI `/ui/login/` (Local / LDAP / RADIUS / TACACS+) | [`CC-PSM-F5BIGIQWeb.xml`](connectors/11-f5-bigiq/cyberark/CC-PSM-F5BIGIQWeb.xml) | [`CC-PSM-F5BIGIQWeb-MultiTarget.xml`](connectors/11-f5-bigiq/cyberark/CC-PSM-F5BIGIQWeb-MultiTarget.xml) | [`f5-bigiq-api-prep.sh`](connectors/11-f5-bigiq/target-setup/f5-bigiq-api-prep.sh) | [README](connectors/11-f5-bigiq/README.md) |
| **12** | **Dell NetWorker 19.x (NWUI)** | HTTPS `:9090/nwui` (AUTHC) | [`CC-PSM-DellNetWorkerWeb.xml`](connectors/12-dell-networker/cyberark/CC-PSM-DellNetWorkerWeb.xml) | [`CC-PSM-DellNetWorkerWeb-MultiTarget.xml`](connectors/12-dell-networker/cyberark/CC-PSM-DellNetWorkerWeb-MultiTarget.xml) | [`networker-api-prep.sh`](connectors/12-dell-networker/target-setup/networker-api-prep.sh) | [README](connectors/12-dell-networker/README.md) |
| **13** | **Commvault Command Center (11.2x–11.4x)** | HTTPS `/commandcenter/` (2-step) | [`CC-PSM-CommvaultCommandCenterWeb.xml`](connectors/13-commvault-commandcenter/cyberark/CC-PSM-CommvaultCommandCenterWeb.xml) | [`CC-PSM-CommvaultCommandCenterWeb-MultiTarget.xml`](connectors/13-commvault-commandcenter/cyberark/CC-PSM-CommvaultCommandCenterWeb-MultiTarget.xml) | [`commvault-api-prep.sh`](connectors/13-commvault-commandcenter/target-setup/commvault-api-prep.sh) | [README](connectors/13-commvault-commandcenter/README.md) |
| **14** | **Dell ECS / ObjectScale (3.6–3.8)** | HTTPS `:443` (API `:4443`) | [`CC-PSM-DellECSWeb.xml`](connectors/14-dell-ecs/cyberark/CC-PSM-DellECSWeb.xml) | [`CC-PSM-DellECSWeb-MultiTarget.xml`](connectors/14-dell-ecs/cyberark/CC-PSM-DellECSWeb-MultiTarget.xml) | [`ecs-api-prep.sh`](connectors/14-dell-ecs/target-setup/ecs-api-prep.sh) | [README](connectors/14-dell-ecs/README.md) |
| **15** | **Fortinet FortiGate (FortiOS 7.x)** | HTTPS `/login` (`trusthost`) | [`CC-PSM-FortiGateWeb.xml`](connectors/15-fortinet-fortigate/cyberark/CC-PSM-FortiGateWeb.xml) | [`CC-PSM-FortiGateWeb-MultiTarget.xml`](connectors/15-fortinet-fortigate/cyberark/CC-PSM-FortiGateWeb-MultiTarget.xml) | [`fortigate-api-prep.sh`](connectors/15-fortinet-fortigate/target-setup/fortigate-api-prep.sh) | [README](connectors/15-fortinet-fortigate/README.md) |
| **16** | **eG Innovations eG Enterprise (7.x)** | HTTPS `:7077` (`EgLoginServlet`) | [`CC-PSM-eGEnterpriseWeb.xml`](connectors/16-eg-innovations/cyberark/CC-PSM-eGEnterpriseWeb.xml) | [`CC-PSM-eGEnterpriseWeb-MultiTarget.xml`](connectors/16-eg-innovations/cyberark/CC-PSM-eGEnterpriseWeb-MultiTarget.xml) | [`eg-api-prep.sh`](connectors/16-eg-innovations/target-setup/eg-api-prep.sh) | [README](connectors/16-eg-innovations/README.md) |

> **Roadmap (Next Folders):** Custos, Cisco ISE, CyberArk CPM REST/Web Password Rotation Plugins.

---

## Interactive Web UI Configurator (`ui/`)

Launch the zero-dependency **CyberArkDirect Configurator Studio** to visually customize target FQDNs, Safe/Platform IDs, Single vs Multi-Target dropdown mode, and download an import-ready **CyberArk `.zip` package** right from your browser:

```bash
python3 -m http.server 8080 --directory ui
# Open http://localhost:8080 in your browser (or open ui/index.html directly)
```

---

## Quick Start (3 Steps)

### 1. Review Architecture & PSM Prerequisites
- [Zero-Password Launch & CyberArk Target Selection Architecture](docs/zero-password-architecture.md)
- [PSM Server WebApp Prerequisites (Chrome/Edge, WebDriver, Hardening, TLS)](docs/psm-webapp-prerequisites.md)

### 2. Package All Connectors (or a Single Connector)
```bash
# Build import-ready ZIP packages for all connectors into dist/packages/
python3 scripts/build_cc_package.py --all
```

### 3. Deploy via CyberArk PVWA REST API
**PowerShell:**
```powershell
.\scripts\Deploy-CyberArkDirect.ps1 `
    -PvwaUrl "https://pvwa.corp.local" `
    -XmlPath ".\connectors\01-vmware-vcenter\cyberark\CC-PSM-vCenterWeb.xml" `
    -PlatformId "VMware-vCenter-Web" `
    -AccountJsonPath ".\connectors\01-vmware-vcenter\cyberark\account-sample.json" `
    -TargetAddress "vcenter-prod-01.corp.local"
```

**Python 3 (supports `--dry-run` for validation before touching PVWA):**
```bash
python3 scripts/deploy_cyberark_direct.py \
    --pvwa-url https://pvwa.corp.local \
    --username administrator \
    --xml connectors/01-vmware-vcenter/cyberark/CC-PSM-vCenterWeb.xml \
    --platform-id VMware-vCenter-Web \
    --account-json connectors/01-vmware-vcenter/cyberark/account-sample.json \
    --target-address vcenter-prod-01.corp.local \
    --dry-run
```

---

## Repository Structure

```text
CyberArkDirect/
├── docs/                          # Architecture & PSM hardening prerequisites
├── scripts/                       # CyberArk PVWA REST API deploy & ZIP packager scripts
├── connectors/
│   ├── 01-vmware-vcenter/         # VMware vCenter Server 8 / 9 (HTTPS)
│   ├── 02-vmware-vra/             # VMware vRA / Aria Automation (vIDM)
│   ├── 03-vmware-nsxt/            # VMware NSX-T Manager (3.x / 4.x)
│   ├── 04-cisco-apic/             # Cisco APIC Controller (ACI 5.x / 6.x)
│   ├── 05-palo-alto-panorama/     # Palo Alto Panorama & PAN-OS (HTTPS)
│   ├── 06-nutanix-prism/          # Nutanix Prism Central & Element (HTTPS:9440)
│   ├── 07-windows-rdp/            # Windows Server RDP (PSM-RDP + HTML5)
│   ├── 08-linux-network-ssh/      # Linux & Network SSH (PSM-SSH + PSMP)
│   ├── 09-checkpoint-smart1/      # Check Point Smart-1 (Web SmartConsole & Gaia)
│   ├── 10-f5-bigip/               # F5 BIG-IP TMUI Configuration Utility
│   ├── 11-f5-bigiq/               # F5 BIG-IQ Centralized Management
│   ├── 12-dell-networker/         # Dell NetWorker 19.x Management Web UI (NWUI)
│   ├── 13-commvault-commandcenter/# Commvault Command Center (11.2x–11.4x)
│   ├── 14-dell-ecs/               # Dell ECS / ObjectScale Management Portal
│   ├── 15-fortinet-fortigate/     # Fortinet FortiGate Web GUI (FortiOS 7.x)
│   └── 16-eg-innovations/         # eG Innovations eG Enterprise Manager (7.x)
└── ui/                            # CyberArkDirect Configurator Studio (HTML/CSS/JS)
```
