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

> **Roadmap (Next Folders):** Windows RDP (`PSM-RDP`), Linux/Network SSH (`PSM-SSH`), Nutanix Prism, Palo Alto Panorama, Custos.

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
│   ├── 01-vmware-vcenter/         # VMware vCenter Server 8 / 9
│   ├── 02-vmware-vra/             # VMware vRA / Aria Automation (vIDM)
│   ├── 03-vmware-nsxt/            # VMware NSX-T Manager (3.x / 4.x)
│   └── 04-cisco-apic/             # Cisco APIC Controller (ACI 5.x / 6.x)
└── ui/                            # CyberArkDirect Configurator Studio (HTML/CSS/JS)
```
