/* ============================================================================
 * CyberArkDirect Configurator Studio — Pure Vanilla JS
 * Real-time generator for:
 *   - CyberArk PSM Connection Component XML (CC-PSM-*.xml)
 *   - Import-ready .zip package (pure-JS Store ZIP with valid CRC32)
 *   - Copy-paste WebFormFields
 *   - CyberArk PVWA REST API Account JSON & Deployment Commands
 *   - Target-Device Setup Checklist & REST API Verification Script
 * ========================================================================== */

const PRODUCTS = {
  vcenter: {
    id: "vcenter",
    folder: "01-vmware-vcenter",
    name: "VMware vCenter 8 / 9",
    shortTag: "vSphere",
    subtitle: "vSphere Client HTML5 & vCenter SSO direct web launch",
    ccIdBase: "PSM-vCenterWeb",
    displayName: "VMware vCenter 8/9 Web (HTTPS)",
    platformId: "VMware-vCenter-Web",
    safeName: "INFRA-VMWARE-PROD",
    primaryAddress: "vcenter-prod-01.corp.local",
    remoteHosts: [
      "vcenter-prod-01.corp.local",
      "vcenter-dr-01.corp.local",
      "vcenter-mgmt-01.corp.local",
    ],
    accountName: "vCenter-Prod-Admin-Sample",
    username: "svc-vsphere-admin@vsphere.local",
    logonDomain: "vsphere.local",
    actionTimeout: 15,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target vCenter Server",
    options: [
      {
        key: "usernameMode",
        label: "Username Injection Format",
        type: "select",
        default: "full",
        choices: [
          { value: "full", label: "{Username} (UPN stored directly in CyberArk Username)" },
          { value: "split", label: "{Username}@{LogonDomain} (Combine Username + LogonDomain)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/ui`;
    },
    buildWebFormFields(state) {
      const userExpr =
        state.productOpts.usernameMode === "split" ? "{Username}@{LogonDomain}" : "{Username}";
      return [
        `username > ${userExpr} (searchby=id)`,
        `password > {Password} (searchby=id)`,
        `submit > (Button) (searchby=id)`,
        `response > (Failure) (searchby=id)(message=vCenter SSO authentication failed - verify Vault credentials or account lockout)`,
        `main-container > (Validation) (searchby=class)`,
        `branding > (Validation) (searchby=class)`,
      ];
    },
    alert: {
      title: "VCF 9 / External IdP Federation Note",
      text: "If vCenter Identity Provider Federation (Okta / Entra ID / Ping) is enabled, /ui may display a federated 'Sign in with SSO' redirect instead of native vCenter SSO. Keep local/LDAPS SSO enabled for direct PSM break-glass launch.",
    },
    checklist(state) {
      return [
        {
          title: "Provision Dedicated vSphere SSO or AD-over-LDAPS Account",
          body: `Ensure "${state.username}" exists in vCenter SSO (vsphere.local) or LDAPS Identity Source and has Global Permissions assigned under Administration > Access Control.`,
        },
        {
          title: "Open Firewall TCP 443 from PSM to vCenter",
          body: `Allow HTTPS (443) from every PSM server to ${state.primaryAddress}${state.mode === "multi" ? " and all approved RemoteMachines" : ""}.`,
        },
        {
          title: "Import vCenter Root CA into PSM (for EnforceCertificateValidation=Yes)",
          body: `Download https://${state.primaryAddress}/certs/download.zip and import certs/win/*.crt into Local Computer > Trusted Root Certification Authorities on each PSM server.`,
        },
        {
          title: "Match Password Policy & Forbid '>' Character",
          body: `Align CyberArk CPM policy on platform ${state.platformId} with vCenter SSO password rules and include '>' in ForbiddenCharacters.`,
        },
      ];
    },
    targetScriptName: "vcenter-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via VMware vCenter 8/9 REST API
VCENTER_HOST="${state.primaryAddress}"
VCENTER_USER="${state.username}"
read -r -s -p "vCenter SSO Password for \${VCENTER_USER}: " VCENTER_PASS && echo ""

# 1. Authenticate to vSphere Automation REST API
TOKEN=$(curl -sSk -X POST -u "\${VCENTER_USER}:\${VCENTER_PASS}" "https://\${VCENTER_HOST}/api/session" | tr -d '"')
echo "Session Token acquired."

# 2. Check Appliance Health & Version
curl -sSk -H "vmware-api-session-id: \${TOKEN}" "https://\${VCENTER_HOST}/api/appliance/health/system" && echo ""
curl -sSk -H "vmware-api-session-id: \${TOKEN}" "https://\${VCENTER_HOST}/api/appliance/system/version" && echo ""

# 3. Download vCenter Root CA bundle for PSM Trust Store
curl -sSk -o "vcenter-\${VCENTER_HOST}-certs.zip" "https://\${VCENTER_HOST}/certs/download.zip"
echo "Saved Root CA bundle -> vcenter-\${VCENTER_HOST}-certs.zip"

# 4. Close API session
curl -sSk -X DELETE -H "vmware-api-session-id: \${TOKEN}" "https://\${VCENTER_HOST}/api/session"`;
    },
  },

  vra: {
    id: "vra",
    folder: "02-vmware-vra",
    name: "VMware vRA / Aria Automation",
    shortTag: "vRA 8 / VCF",
    subtitle: "Aria Automation & Workspace ONE Access (vIDM) redirect flow",
    ccIdBase: "PSM-vRAWeb",
    displayName: "VMware vRA / Aria Automation (HTTPS)",
    platformId: "VMware-vRA-Web",
    safeName: "INFRA-VMWARE-PROD",
    primaryAddress: "vra-prod-01.corp.local",
    remoteHosts: [
      "vra-prod-01.corp.local",
      "vra-dr-01.corp.local",
      "vra-stage-01.corp.local",
    ],
    accountName: "vRA-Prod-OrgAdmin-Sample",
    username: "svc-vra-admin",
    logonDomain: "corp.local",
    actionTimeout: 20,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target vRA / Aria Automation FQDN",
    options: [
      {
        key: "vidmFlow",
        label: "vIDM / Workspace ONE Access Login Flow",
        type: "select",
        default: "conditional",
        choices: [
          { value: "conditional", label: "Auto-detect 1-step or 2-step Domain screen (Recommended)" },
          { value: "singleStep", label: "1-step only (Hide Domain Drop-Down enabled in vIDM)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/`;
    },
    buildWebFormFields(state) {
      const lines = [];
      if (state.productOpts.vidmFlow !== "singleStep") {
        lines.push(`if ((nextBtn > (Condition) (searchby=id) (Exists eq True)))`);
        lines.push(`domain > {LogonDomain} (searchby=id)`);
        lines.push(`nextBtn > (Button) (searchby=id)`);
        lines.push(`end-if`);
      }
      lines.push(`username > {Username} (searchby=id)`);
      lines.push(`password > {Password} (searchby=id)`);
      lines.push(`signIn > (Button) (searchby=id)`);
      lines.push(
        `error > (Failure) (searchby=id)(message=vRA / Workspace ONE Access authentication failed - verify Vault credentials or vIDM access policy)`
      );
      lines.push(`main-container > (Validation) (searchby=class)`);
      lines.push(`csp-header > (Validation) (searchby=class)`);
      return lines;
    },
    alert: {
      title: "Critical vIDM Access Policy Requirement (Kerberos/IWA)",
      text: "Add your CyberArk PSM Server IP range to a top-priority Access Policy rule in Workspace ONE Access (vIDM) set to Password authentication—otherwise Kerberos/IWA will trigger a browser auth popup for the PSM shadow user.",
    },
    checklist(state) {
      return [
        {
          title: "Create PSM Network Range Rule in Workspace ONE Access (vIDM)",
          body: "In vIDM > Resources > Policies, add a rule at the top matching PSM Server IPs + Web Browser -> Authentication Method: Password (do not use Kerberos first).",
        },
        {
          title: "Permit Dual-Host Firewall Access (TCP 443)",
          body: `Allow PSM servers to reach BOTH https://${state.primaryAddress} AND the redirected vIDM / Workspace ONE Access FQDN over TCP 443.`,
        },
        {
          title: "Use Simple Username + LogonDomain",
          body: `Store simple username ("${state.username}") in CyberArk userName and directory domain ("${state.logonDomain}") in LogonDomain.`,
        },
        {
          title: "Assign vRA Organization & Service Roles",
          body: `In Aria Automation > IAM > Active Users, assign least-privilege Organization and Service roles (e.g., Assembler / Service Broker Admin) to ${state.username}.`,
        },
      ];
    },
    targetScriptName: "vra-vidm-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via VMware vRA / Aria Automation REST API
VRA_HOST="${state.primaryAddress}"
VRA_USER="${state.username}"
VRA_DOMAIN="${state.logonDomain}"
read -r -s -p "vRA / vIDM Password for \${VRA_USER}: " VRA_PASS && echo ""

# 1. Discover vIDM redirect FQDN (PSM firewall must allow both vRA and vIDM!)
curl -sSIk "https://\${VRA_HOST}/" | grep -i "^location:"

# 2. Authenticate via CSP Identity API
REFRESH=$(curl -sSk -X POST -H "Content-Type: application/json" \\
  -d "{\\"username\\":\\"\${VRA_USER}\\",\\"password\\":\\"\${VRA_PASS}\\",\\"domain\\":\\"\${VRA_DOMAIN}\\"}" \\
  "https://\${VRA_HOST}/csp/gateway/am/api/login?access_token" | jq -r '.refresh_token')

# 3. Exchange for IaaS Bearer token & verify Cloud Zones
BEARER=$(curl -sSk -X POST -H "Content-Type: application/json" \\
  -d "{\\"refreshToken\\":\\"\${REFRESH}\\"}" \\
  "https://\${VRA_HOST}/iaas/api/login" | jq -r '.token')
curl -sSk -H "Authorization: Bearer \${BEARER}" "https://\${VRA_HOST}/iaas/api/zones" | jq '.totalElements'`;
    },
  },

  nsxt: {
    id: "nsxt",
    folder: "03-vmware-nsxt",
    name: "VMware NSX-T Manager",
    shortTag: "NSX 3 / 4",
    subtitle: "NSX Manager Cluster VIP & node direct login (local + LDAP)",
    ccIdBase: "PSM-NSXTWeb",
    displayName: "VMware NSX-T Manager (HTTPS)",
    platformId: "VMware-NSXT-Web",
    safeName: "INFRA-NETWORK-PROD",
    primaryAddress: "nsx-mgr-vip.corp.local",
    remoteHosts: [
      "nsx-mgr-vip.corp.local",
      "nsx-mgr-01.corp.local",
      "nsx-mgr-02.corp.local",
      "nsx-mgr-03.corp.local",
    ],
    accountName: "NSXT-Prod-EnterpriseAdmin-Sample",
    username: "svc-nsx-admin@corp.local",
    logonDomain: "corp.local",
    actionTimeout: 15,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target NSX-T Manager VIP / Node",
    options: [
      {
        key: "bypassIdp",
        label: "Login URL Endpoint",
        type: "select",
        default: "local",
        choices: [
          { value: "local", label: "/login.jsp?idp=local (Bypasses vIDM/OIDC — works for Local & LDAP)" },
          { value: "default", label: "/login.jsp (Standard standalone NSX Manager)" },
        ],
      },
      {
        key: "usernameMode",
        label: "Username Injection Format",
        type: "select",
        default: "full",
        choices: [
          { value: "full", label: "{Username} (Local 'admin' or full 'user@domain')" },
          { value: "split", label: "{Username}@{LogonDomain} (Append LDAP domain automatically)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      const suffix = state.productOpts.bypassIdp === "default" ? "/login.jsp" : "/login.jsp?idp=local";
      return `https://${host}${suffix}`;
    },
    buildWebFormFields(state) {
      const userExpr =
        state.productOpts.usernameMode === "split" ? "{Username}@{LogonDomain}" : "{Username}";
      return [
        `username > ${userExpr} (searchby=id)`,
        `password > {Password} (searchby=id)`,
        `//button^[@id="btn-login" or @type="submit"^] > (Button) (searchby=xpath)`,
        `error > (Failure) (searchby=class)(message=NSX-T Manager authentication failed - for LDAP accounts verify user@domain format)`,
        `main-container > (Validation) (searchby=class)`,
        `header-nav > (Validation) (searchby=class)`,
      ];
    },
    alert: {
      title: "NSX-T LDAP Username Format Requirement",
      text: "NSX-T Manager strictly requires '@domain' (e.g., svc-nsx-admin@corp.local) for LDAP accounts to identify the configured LDAP Identity Source. Using /login.jsp?idp=local bypasses vIDM/OIDC redirects for both Local and LDAP accounts.",
    },
    checklist(state) {
      return [
        {
          title: "Verify LDAP Identity Source or Local Account",
          body: `For LDAP accounts on ${state.primaryAddress}, ensure System > Users and Roles > LDAP is active and userName includes @domain.`,
        },
        {
          title: "Assign Least-Privilege NSX RBAC Role",
          body: `Bind "${state.username}" to enterprise_admin, network_engineer, security_engineer, or auditor under System > Users and Roles > User Role Assignment.`,
        },
        {
          title: "Permit TCP 443 to Cluster VIP & Manager Nodes",
          body: "Allow HTTPS (443) from PSM servers to the Cluster VIP and all 3 NSX Manager node FQDNs if using Multi-Target break-glass selection.",
        },
        {
          title: "Review Lockout & Password Expiration Policy",
          body: "Check /api/v1/node/aaa/auth-policy and align CPM rotation frequency; exclude '>' in CyberArk ForbiddenCharacters.",
        },
      ];
    },
    targetScriptName: "nsxt-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification & RBAC check via VMware NSX-T Manager REST API
NSX_HOST="${state.primaryAddress}"
NSX_ADMIN="admin"
read -r -s -p "NSX Manager Password for \${NSX_ADMIN}: " NSX_PASS && echo ""

# 1. Verify Cluster Status
curl -sSk -u "\${NSX_ADMIN}:\${NSX_PASS}" "https://\${NSX_HOST}/api/v1/cluster/status" | jq '{control: .control_cluster_status.status, mgmt: .mgmt_cluster_status.status}'

# 2. Check Auth & Lockout Policy
curl -sSk -u "\${NSX_ADMIN}:\${NSX_PASS}" "https://\${NSX_HOST}/api/v1/node/aaa/auth-policy" | jq .

# 3. Create RBAC Role Binding for Vaulted Account (optional)
# curl -sSk -X POST -u "\${NSX_ADMIN}:\${NSX_PASS}" -H "Content-Type: application/json" \\
#   -d '{"name":"${state.username}","type":"remote_user","roles":[{"role":"enterprise_admin"}]}' \\
#   "https://\${NSX_HOST}/api/v1/aaa/role-bindings"`;
    },
  },

  apic: {
    id: "apic",
    folder: "04-cisco-apic",
    name: "Cisco APIC Controller",
    shortTag: "ACI 5 / 6",
    subtitle: "Cisco ACI APIC Web GUI with AAA Login Domain & cluster selection",
    ccIdBase: "PSM-CiscoAPICWeb",
    displayName: "Cisco APIC Controller (HTTPS)",
    platformId: "Cisco-APIC-Web",
    safeName: "INFRA-NETWORK-PROD",
    primaryAddress: "apic-01.corp.local",
    remoteHosts: [
      "apic-01.corp.local",
      "apic-02.corp.local",
      "apic-03.corp.local",
    ],
    accountName: "CiscoAPIC-Fabric1-Admin-Sample",
    username: "svc-aci-admin",
    logonDomain: "fallback",
    actionTimeout: 20,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target Cisco APIC Controller",
    options: [
      {
        key: "aaaMode",
        label: "Cisco APIC AAA Login Domain Handling",
        type: "select",
        default: "direct",
        choices: [
          { value: "direct", label: "Default Login Domain ({Username})" },
          { value: "domainPrefix", label: "External AAA Prefix (apic#{LogonDomain}\\{Username})" },
          { value: "fallbackPrefix", label: "Break-Glass Local Fallback (apic#fallback\\{Username})" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/`;
    },
    buildWebFormFields(state) {
      let userExpr = "{Username}";
      if (state.productOpts.aaaMode === "domainPrefix") {
        userExpr = "apic#{LogonDomain}\\{Username}";
      } else if (state.productOpts.aaaMode === "fallbackPrefix") {
        userExpr = "apic#fallback\\{Username}";
      }
      return [
        `//input^[@id="username" or @name="username" or @placeholder="Username"^] > ${userExpr} (searchby=xpath)`,
        `//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//button^[@type="submit" or contains(text(),"Login") or contains(text(),"Sign In")^] > (Button) (searchby=xpath)`,
        `//div^[contains(@class,"error") or contains(@class,"alert-danger")^] > (Failure) (searchby=xpath)(message=Cisco APIC authentication failed - check credentials, AAA login domain prefix, or max sessions)`,
        `//nav^[contains(@class,"nav") or contains(@class,"header")^] > (Validation) (searchby=xpath)`,
        `//div^[contains(@class,"main-header") or contains(@id,"app-header")^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Cisco APIC AAA Domain Prefix Advantage",
      text: "Using apic#<Domain>\\{Username} or apic#fallback\\{Username} directly in the Username input avoids fragile UI dropdown automation and guarantees the intended AAA domain is selected. Combined domain + username must be <= 64 characters.",
    },
    checklist(state) {
      return [
        {
          title: "Provision Dedicated aaaUser or External AAA Role",
          body: `Create "${state.username}" on APIC (via Admin > AAA > Users or POST /api/node/mo/uni/userext.json) with Security Domain and least-privilege role, or return Cisco AV-Pair shell:domains=all/admin/ from TACACS+/RADIUS.`,
        },
        {
          title: "Verify HTTPS Management Policy & TLS 1.2+",
          body: "Under Fabric > Fabric Policies > Policies > Pod > Management Access > default, ensure HTTPS is enabled with TLS 1.2/1.3.",
        },
        {
          title: "Check Web Session Idle Timeout & Max Concurrent Sessions",
          body: "Review Admin > AAA > Security so concurrent PSM sessions do not hit APIC's per-user session limit.",
        },
        {
          title: "Permit OOB Management TCP 443 to All APIC Nodes",
          body: `Allow HTTPS (443) from PSM servers to ${state.remoteHosts.join(", ")} so engineers can select any healthy controller from CyberArk.`,
        },
      ];
    },
    targetScriptName: "apic-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification & aaaUser provisioning via Cisco APIC REST API
APIC_HOST="${state.primaryAddress}"
APIC_ADMIN="admin"
COOKIE_JAR=$(mktemp)
trap 'rm -f "\${COOKIE_JAR}"' EXIT
read -r -s -p "Cisco APIC Password for \${APIC_ADMIN}: " APIC_PASS && echo ""

# 1. Authenticate to APIC REST API
curl -sSk -c "\${COOKIE_JAR}" -X POST -H "Content-Type: application/json" \\
  -d "{\\"aaaUser\\":{\\"attributes\\":{\\"name\\":\\"\${APIC_ADMIN}\\",\\"pwd\\":\\"\${APIC_PASS}\\"}}}" \\
  "https://\${APIC_HOST}/api/aaaLogin.json" | jq '.imdata[0].aaaLogin.attributes.userName'

# 2. Verify All APIC Controllers & OOB Management IPs
curl -sSk -b "\${COOKIE_JAR}" \\
  "https://\${APIC_HOST}/api/node/class/topSystem.json?query-target-filter=eq(topSystem.role,%22controller%22)" \\
  | jq '.imdata[].topSystem.attributes | {name, oobMgmtAddr, state}'

# 3. Verify HTTPS Management Policy
curl -sSk -b "\${COOKIE_JAR}" \\
  "https://\${APIC_HOST}/api/node/mo/uni/fabric/comm-default/https.json" \\
  | jq '.imdata[0].commHttps.attributes | {adminSt, port, tlsv1_2, tlsv1_3}'`;
    },
  },

  panorama: {
    id: "panorama",
    folder: "05-palo-alto-panorama",
    name: "Palo Alto Panorama",
    shortTag: "PAN-OS",
    subtitle: "Panorama & PAN-OS NGFW management console (/php/login.php)",
    ccIdBase: "PSM-PanoramaWeb",
    displayName: "Palo Alto Panorama (HTTPS)",
    platformId: "PaloAlto-Panorama-Web",
    safeName: "INFRA-SECURITY-PROD",
    primaryAddress: "panorama-pri.corp.local",
    remoteHosts: ["panorama-pri.corp.local", "panorama-sec.corp.local", "fw-edge-01.corp.local"],
    accountName: "Panorama-Prod-Superuser-Sample",
    username: "svc-panorama-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 15,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target Panorama / PAN-OS Firewall",
    options: [
      {
        key: "authScope",
        label: "Target Scope",
        type: "select",
        default: "panorama",
        choices: [
          { value: "panorama", label: "Panorama HA Pair & Managed Firewalls (/php/login.php)" },
          { value: "ngfw", label: "Standalone PAN-OS NGFW Management UI (/php/login.php)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/php/login.php`;
    },
    buildWebFormFields() {
      return [
        `user > {Username} (searchby=id)`,
        `passwd > {Password} (searchby=id)`,
        `submit > (Button) (searchby=id)`,
        `dError > (Failure) (searchby=id)(message=Panorama authentication failed - verify Vault credentials, Permitted IP list, or admin profile)`,
        `nav_dashboard > (Validation) (searchby=id)`,
        `//div^[contains(@class,"x-panel") or contains(@id,"header")^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Whitelist PSM Server IPs in Panorama Permitted IPs",
      text: "Under Panorama > Setup > Management > Management Interface Settings > Permitted IP Addresses, you MUST add every CyberArk PSM server IP or Panorama will drop TCP 443 silently.",
    },
    checklist(state) {
      return [
        {
          title: "Whitelist CyberArk PSM IPs in Permitted IP Addresses",
          body: `Add all PSM Server IPs under Management Interface Settings > Permitted IP Addresses on ${state.primaryAddress} and commit.`,
        },
        {
          title: "Create Dedicated Admin with Local/LDAP/TACACS+ Auth Profile",
          body: `Ensure "${state.username}" is not assigned a SAML-only Authentication Profile so /php/login.php accepts direct PSM credential injection.`,
        },
        {
          title: "Align Password Complexity & Forbid '>' Character",
          body: `Match Minimum Password Complexity on ${state.platformId} and include '>' in CyberArk ForbiddenCharacters.`,
        },
        {
          title: "Trust Panorama Management TLS CA on PSM",
          body: "Import the Panorama management certificate CA into PSM Trusted Root before setting EnforceCertificateValidation=Yes.",
        },
      ];
    },
    targetScriptName: "panorama-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via Palo Alto Panorama XML API
PANORAMA_HOST="${state.primaryAddress}"
PANORAMA_USER="admin"
read -r -s -p "Panorama Password for \${PANORAMA_USER}: " PANORAMA_PASS && echo ""

# 1. Generate XML API Key
API_KEY=$(curl -sSk -X POST --data-urlencode "type=keygen" --data-urlencode "user=\${PANORAMA_USER}" --data-urlencode "password=\${PANORAMA_PASS}" "https://\${PANORAMA_HOST}/api/" | sed -n 's:.*<key>\\(.*\\)</key>.*:\\1:p')

# 2. Check Panorama System Info & Permitted IP List
curl -sSk -G -H "X-PAN-KEY: \${API_KEY}" --data-urlencode "type=op" --data-urlencode "cmd=<show><system><info></info></system></show>" "https://\${PANORAMA_HOST}/api/"
curl -sSk -G -H "X-PAN-KEY: \${API_KEY}" --data-urlencode "type=config" --data-urlencode "action=get" --data-urlencode "xpath=/config/devices/entry[@name='localhost.localdomain']/deviceconfig/system/permitted-ip" "https://\${PANORAMA_HOST}/api/"`;
    },
  },

  prism: {
    id: "prism",
    folder: "06-nutanix-prism",
    name: "Nutanix Prism Central / Element",
    shortTag: "Port 9440",
    subtitle: "Nutanix Prism Central & Element clusters over HTTPS :9440",
    ccIdBase: "PSM-NutanixPrismWeb",
    displayName: "Nutanix Prism Central / Element (HTTPS:9440)",
    platformId: "Nutanix-Prism-Web",
    safeName: "INFRA-HCI-PROD",
    primaryAddress: "prism-central.corp.local",
    remoteHosts: ["prism-central.corp.local", "prism-pe-dc1.corp.local", "prism-pe-dc2.corp.local"],
    accountName: "Nutanix-PrismCentral-Admin-Sample",
    username: "svc-nutanix-admin@corp.local",
    logonDomain: "corp.local",
    defaultPort: "9440",
    actionTimeout: 20,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target Prism Central / Element VIP",
    options: [
      {
        key: "usernameMode",
        label: "LDAP / AD Username Format (domain\\user NOT supported)",
        type: "select",
        default: "full",
        choices: [
          { value: "full", label: "{Username} (Full user@domain or local admin)" },
          { value: "split", label: "{Username}@{LogonDomain} (Append directory domain)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}:9440/`;
    },
    buildWebFormFields(state) {
      const userExpr =
        state.productOpts.usernameMode === "split" ? "{Username}@{LogonDomain}" : "{Username}";
      return [
        `//input^[@id="inputUsername" or @name="username" or @placeholder="Username"^] > ${userExpr} (searchby=xpath)`,
        `//input^[@id="inputPassword" or @name="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//button^[@type="submit" or @id="login-btn" or contains(@class,"login")^] > (Button) (searchby=xpath)`,
        `//div^[contains(@class,"error") or contains(@class,"alert")^] > (Failure) (searchby=xpath)(message=Nutanix Prism authentication failed - for AD/LDAP accounts verify user@domain format)`,
        `//header^[contains(@class,"header") or contains(@class,"n-header")^] > (Validation) (searchby=xpath)`,
        `//div^[contains(@class,"main-nav") or contains(@class,"prism")^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Nutanix Port 9440 & user@domain Requirements",
      text: "Ensure firewalls allow TCP 9440 (not 443) from PSM servers to Prism VIPs. AD/LDAP users must authenticate as user@domain — DOMAIN\\user is rejected by Prism.",
    },
    checklist(state) {
      return [
        {
          title: "Open Firewall TCP 9440 from PSM to Prism VIPs",
          body: `Allow HTTPS on TCP 9440 from all PSM servers to ${state.primaryAddress}${state.mode === "multi" ? " and all Prism Element cluster VIPs" : ""}.`,
        },
        {
          title: "Use user@domain Format & Dedicated Prism Admin Role",
          body: `Assign "${state.username}" under Admin Center > IAM > Roles rather than sharing local admin (which expires every 60 days by default).`,
        },
        {
          title: "Complete First-Time EULA & Disable Heavy Login Animation",
          body: "Accept EULA once on new clusters and optionally disable Prism login background animation to reduce PSM CPU load.",
        },
        {
          title: "Install CA-Signed Prism SSL Certificate",
          body: "Replace Prism's self-signed cert (Settings > SSL Certificate) and trust the CA on PSM before enabling EnforceCertificateValidation=Yes.",
        },
      ];
    },
    targetScriptName: "prism-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via Nutanix Prism v3 / v2 REST API (Port 9440)
PRISM_HOST="${state.primaryAddress}"
PRISM_USER="${state.username}"
read -r -s -p "Nutanix Prism Password for \${PRISM_USER}: " PRISM_PASS && echo ""

# 1. Verify Prism Central v3 Clusters
curl -sSk -X POST -u "\${PRISM_USER}:\${PRISM_PASS}" -H "Content-Type: application/json" \\
  -d '{"kind":"cluster"}' "https://\${PRISM_HOST}:9440/api/nutanix/v3/clusters/list" | jq '.entities[].spec.name'

# 2. Verify Configured LDAP/AD Directories
curl -sSk -X POST -u "\${PRISM_USER}:\${PRISM_PASS}" -H "Content-Type: application/json" \\
  -d '{"kind":"directory_service"}' "https://\${PRISM_HOST}:9440/api/nutanix/v3/directory_services/list" | jq '.entities[].spec.resources.domain_name'`;
    },
  },

  rdp: {
    id: "rdp",
    folder: "07-windows-rdp",
    protocol: "RDP",
    name: "Windows Server RDP",
    shortTag: "PSM-RDP",
    subtitle: "Zero-password Windows RDP via HTML5 Gateway or RDP file (:3389)",
    ccIdBase: "PSM-RDP-Direct",
    ccIdMulti: "PSM-RDP-MultiTarget",
    displayName: "Windows RDP (Zero-Password Direct)",
    platformId: "WinDomain",
    safeName: "INFRA-WINDOWS-PROD",
    primaryAddress: "corp.local",
    remoteHosts: [
      "win-app-01.corp.local",
      "win-app-02.corp.local",
      "win-sql-01.corp.local",
      "win-dc-01.corp.local",
    ],
    accountName: "WinDomain-Tier1-ServerAdmin-Sample",
    username: "svc-win-serveradmin",
    logonDomain: "CORP",
    defaultPort: "3389",
    remoteMachineLabel: "Target Windows Server",
    options: [
      {
        key: "authLevel",
        label: "RDP Server Authentication Level",
        type: "select",
        default: "2",
        choices: [
          { value: "2", label: "2 — Authenticate target; warn on mismatch (Recommended)" },
          { value: "1", label: "1 — Strict target authentication required" },
          { value: "0", label: "0 — Do not verify target certificate (Lab only)" },
        ],
      },
      {
        key: "driveMap",
        label: "Local Drive Redirection",
        type: "select",
        default: "No",
        choices: [
          { value: "No", label: "Disabled (No) — Recommended to prevent data exfiltration" },
          { value: "Yes", label: "Allowed (Yes) — Prompt operator for drive mapping" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `rdp://${host}:3389 (Native PSM-RDP / HTML5 Gateway)`;
    },
    buildWebFormFields() {
      return [
        "# Native Protocol Connector (Protocol=RDP, ClientInvokeType=Internal)",
        "# WebFormFields is NOT used by PSM-RDP.",
        "# Credentials ({Username}, {Password}, {LogonDomain}) are injected natively via mstsc / NLA.",
      ];
    },
    alert: {
      title: "Critical Windows GPO: Disable 'Always Prompt for Password'",
      text: "On target Windows Servers, Computer Configuration > Admin Templates > Windows Components > RDS > RD Session Host > Security > 'Always prompt for password upon connection' (fPromptForPassword) MUST be Disabled (0), or Windows will ignore CyberArk's injected credentials.",
    },
    checklist(state) {
      return [
        {
          title: "Disable fPromptForPassword via GPO / Registry",
          body: "Set HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\Terminal Services\\fPromptForPassword = 0 so Windows accepts CyberArk credential injection.",
        },
        {
          title: "Enable RDP + Network Level Authentication (NLA)",
          body: "Verify fDenyTSConnections = 0 and UserAuthentication = 1 on all target servers.",
        },
        {
          title: "Restrict Target Firewall TCP 3389 Strictly to PSM IPs",
          body: "Allow inbound TCP 3389 only from CyberArk PSM server IP addresses and block direct workstation RDP.",
        },
        {
          title: "Grant Remote Desktop Logon Rights",
          body: `Ensure "${state.logonDomain ? state.logonDomain + "\\" : ""}${state.username}" is in Administrators or Remote Desktop Users with SeRemoteInteractiveLogonRight.`,
        },
      ];
    },
    targetScriptName: "windows-rdp-prep.ps1",
    buildTargetScript(state) {
      const principal = state.logonDomain ? `${state.logonDomain}\\${state.username}` : state.username;
      return `# Run as Administrator on target Windows Server (or apply via Domain GPO)
# 1. Enable RDP + NLA
Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server" -Name "fDenyTSConnections" -Value 0 -Type DWord
Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name "UserAuthentication" -Value 1 -Type DWord

# 2. CRITICAL: Disable 'Always prompt for password upon connection'
New-Item -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\Terminal Services" -Force | Out-Null
Set-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows NT\\Terminal Services" -Name "fPromptForPassword" -Value 0 -Type DWord

# 3. Restrict Windows Firewall TCP/3389 strictly to CyberArk PSM Server IPs
New-NetFirewallRule -DisplayName "CyberArk-PSM-RDP-Inbound" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3389 -RemoteAddress @("10.50.10.20","10.50.10.21")

# 4. Ensure vaulted principal has RDP rights
Add-LocalGroupMember -Group "Remote Desktop Users" -Member "${principal}"`;
    },
  },

  ssh: {
    id: "ssh",
    folder: "08-linux-network-ssh",
    protocol: "SSH",
    name: "Linux & Network SSH",
    shortTag: "PSM-SSH",
    subtitle: "Zero-password Linux & switch SSH via PSM-SSH, LogonAccount & PSMP (:22)",
    ccIdBase: "PSM-SSH-Direct",
    ccIdMulti: "PSM-SSH-MultiTarget",
    displayName: "Linux / Network SSH (Zero-Password Direct)",
    platformId: "UnixSSH",
    safeName: "INFRA-LINUX-PROD",
    primaryAddress: "lin-app-01.corp.local",
    remoteHosts: [
      "lin-app-01.corp.local",
      "lin-app-02.corp.local",
      "lin-db-01.corp.local",
      "sw-core-01.corp.local",
    ],
    accountName: "Linux-Prod-OpsAdmin-Sample",
    username: "svc-linux-ops",
    logonDomain: "",
    defaultPort: "22",
    remoteMachineLabel: "Target SSH Host / Switch",
    options: [
      {
        key: "elevation",
        label: "Logon Account Auto-Elevation Sequence",
        type: "select",
        default: "su",
        choices: [
          { value: "su", label: "Linux root elevation (exec su - {Username})" },
          { value: "sudo", label: "Linux sudo elevation (exec sudo -i)" },
          { value: "ciscoEnable", label: "Cisco IOS/NX-OS enable mode (enable -> Password)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `ssh://${state.username}@${host}:22 (Native PSM-SSH / PSMP)`;
    },
    buildWebFormFields(state) {
      const seq =
        state.productOpts.elevation === "sudo"
          ? "\\[.*\\@.* ~\\]\\$ >exec sudo -i\n\\[sudo\\] password.*:>{logonaccount\\password}"
          : state.productOpts.elevation === "ciscoEnable"
          ? ".*> >enable\nPassword:>{Password}"
          : "\\[.*\\@.* ~\\]\\$ >exec su - {Username}\nPassword:>{Password}";
      return [
        "# Native Protocol Connector (Protocol=SSH, ClientInvokeType=Internal)",
        "# AutoLogonSequenceWithLogonAccount configured in ClientSpecific:",
        seq,
        "",
        "# Bonus — Direct Native Terminal via PSMP (PSM for SSH):",
        `# ssh <CyberArkUser>@${state.username}@${state.primaryAddress}@psmp.corp.local`,
      ];
    },
    alert: {
      title: "Support PermitRootLogin no via CyberArk Logon Account",
      text: "Keep PermitRootLogin no on Linux targets. Link a non-root CyberArk Logon Account to your vaulted root account so PSM-SSH logs in cleanly and elevates automatically via AutoLogonSequenceWithLogonAccount.",
    },
    checklist(state) {
      return [
        {
          title: "Keep PermitRootLogin no & Link CyberArk Logon Account",
          body: "Use a non-root Logon Account in CyberArk for root sessions; PSM automatically runs su/sudo without showing passwords.",
        },
        {
          title: "Configure sshd Keep-Alive & Auth Methods",
          body: "Verify PasswordAuthentication yes (UnixSSH) or PubkeyAuthentication yes (UnixSSHKeys) plus ClientAliveInterval 300 in /etc/ssh/sshd_config.",
        },
        {
          title: "Isolate Target TCP 22 to CyberArk PSM / PSMP Subnets",
          body: `Restrict firewalld/ufw/VTY ACL inbound TCP 22 on ${state.primaryAddress} strictly to CyberArk PSM and PSMP server IPs.`,
        },
        {
          title: "Optional: Enable Native Terminal PSMP Direct SSH",
          body: `With PSMP deployed, engineers run: ssh <vaultUser>@${state.username}@${state.primaryAddress}@psmp.corp.local`,
        },
      ];
    },
    targetScriptName: "linux-ssh-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target Linux SSH audit & firewall isolation for CyberArk PSM-SSH / PSMP
PSM_SUBNET="10.50.10.0/24"
TARGET_USER="${state.username}"

# 1. Inspect effective sshd configuration
sudo sshd -T | grep -iE '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|clientaliveinterval|allowusers|allowgroups) '

# 2. Verify target account exists
id "\${TARGET_USER}" || echo "Create local user or verify SSSD/AD/LDAP membership for \${TARGET_USER}"

# 3. Restrict TCP 22 strictly to CyberArk PSM/PSMP subnet (firewalld example)
# sudo firewall-cmd --permanent --add-rich-rule="rule family='ipv4' source address='\${PSM_SUBNET}' port protocol='tcp' port='22' accept"
# sudo firewall-cmd --permanent --remove-service=ssh
# sudo firewall-cmd --reload`;
    },
  },

  smart1: {
    id: "smart1",
    folder: "09-checkpoint-smart1",
    name: "Check Point Smart-1",
    shortTag: "R81 / R82",
    subtitle: "Web SmartConsole (/smartconsole) & Gaia OS Portal direct web launch",
    ccIdBase: "PSM-CheckPointSmart1Web",
    displayName: "Check Point Smart-1 Web SmartConsole (HTTPS)",
    platformId: "CheckPoint-Smart1-Web",
    safeName: "INFRA-SECURITY-PROD",
    primaryAddress: "smart1-pri.corp.local",
    remoteHosts: ["smart1-pri.corp.local", "smart1-sec.corp.local", "mds-01.corp.local"],
    accountName: "CheckPoint-Smart1-SecAdmin-Sample",
    username: "svc-cp-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 25,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target Smart-1 Management / MDS Server",
    options: [
      {
        key: "consoleType",
        label: "Smart-1 Web Interface",
        type: "select",
        default: "smartconsole",
        choices: [
          { value: "smartconsole", label: "Web SmartConsole (/smartconsole — Policy, Gateways, Logs)" },
          { value: "gaia443", label: "Gaia OS Web Portal (https://{host}/ — Appliance OS)" },
          { value: "gaia4434", label: "Gaia OS Web Portal Custom Port (https://{host}:4434/)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      if (state.productOpts.consoleType === "gaia443") return `https://${host}/`;
      if (state.productOpts.consoleType === "gaia4434") return `https://${host}:4434/`;
      return `https://${host}/smartconsole`;
    },
    buildWebFormFields(state) {
      if (state.productOpts.consoleType !== "smartconsole") {
        return [
          `userName > {Username} (searchby=id)`,
          `password > {Password} (searchby=id)`,
          `loginButton > (Button) (searchby=id)`,
          `errorMsg > (Failure) (searchby=id)(message=Check Point Gaia Portal authentication failed - verify Gaia user credentials or allowed HTTPS port 443/4434)`,
          `//div^[contains(@class,"x-panel") or contains(@id,"header") or contains(@class,"nav")^] > (Validation) (searchby=xpath)`,
        ];
      }
      return [
        `//input^[@id="username" or @name="username" or @name="user" or @placeholder="User Name"^] > {Username} (searchby=xpath)`,
        `//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//button^[@type="submit" or contains(text(),"Login") or contains(text(),"Log In")^] > (Button) (searchby=xpath)`,
        `//div^[contains(@class,"error") or contains(@class,"login-error")^] > (Failure) (searchby=xpath)(message=Check Point Smart-1 authentication failed - verify Vault credentials, Trusted GUI Clients, or Web SmartConsole package)`,
        `//div^[contains(@class,"navigation") or contains(@class,"main-layout") or contains(@class,"top-bar")^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Whitelist PSM Server IPs in Smart-1 Trusted GUI Clients",
      text: "Check Point Management Servers reject GUI / Web SmartConsole sessions from unlisted IPs. Add every CyberArk PSM server IP under Manage & Settings > Permissions & Administrators > Trusted Clients and Publish.",
    },
    checklist(state) {
      return [
        {
          title: "Add PSM Server IPs to Trusted GUI Clients & Publish",
          body: `On ${state.primaryAddress}, add CyberArk PSM IPs via Manage & Settings > Permissions & Administrators > Trusted Clients (or mgmt_cli add trusted-client).`,
        },
        {
          title: "Verify Web SmartConsole Package (Check Point sk170314)",
          body: "Run 'cpinfo -y all | grep -i WEBCONSOLE' on Smart-1 Expert CLI to confirm Web SmartConsole is installed (R81.10 / R81.20 / R82+).",
        },
        {
          title: "Create Dedicated Smart-1 Admin & Match Password Policy",
          body: `Ensure "${state.username}" uses Check Point Password or RADIUS/TACACS+ (not SAML-only) and add '>' to CyberArk ForbiddenCharacters.`,
        },
        {
          title: "Separate Gaia OS Accounts vs Management Admins",
          body: "Gaia Portal OS users (port 443/4434) are separate from SmartConsole Management Administrators unless OS Password auth is linked.",
        },
      ];
    },
    targetScriptName: "smart1-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via Check Point Smart-1 Management REST API (/web_api/*)
SMART1_HOST="${state.primaryAddress}"
SMART1_USER="admin"
read -r -s -p "Check Point Smart-1 Password for \${SMART1_USER}: " SMART1_PASS && echo ""

# 1. Login to Management REST API
SID=$(curl -sSk -X POST -H "Content-Type: application/json" \\
  -d "{\\"user\\":\\"\${SMART1_USER}\\",\\"password\\":\\"\${SMART1_PASS}\\"}" \\
  "https://\${SMART1_HOST}/web_api/login" | jq -r '.sid')

# 2. Verify Trusted GUI Clients (PSM IPs MUST appear here!) & Administrators
curl -sSk -X POST -H "Content-Type: application/json" -H "X-chkp-sid: \${SID}" -d '{}' "https://\${SMART1_HOST}/web_api/show-trusted-clients" | jq '.objects[].name'
curl -sSk -X POST -H "Content-Type: application/json" -H "X-chkp-sid: \${SID}" -d '{}' "https://\${SMART1_HOST}/web_api/show-administrators" | jq '.objects[].name'
curl -sSk -X POST -H "Content-Type: application/json" -H "X-chkp-sid: \${SID}" -d '{}' "https://\${SMART1_HOST}/web_api/show-cp-password-requirements" | jq .

# 3. Logout cleanly
curl -sSk -X POST -H "Content-Type: application/json" -H "X-chkp-sid: \${SID}" -d '{}' "https://\${SMART1_HOST}/web_api/logout"`;
    },
  },
  f5bigip: {
    id: "f5bigip",
    folder: "10-f5-bigip",
    name: "F5 BIG-IP",
    shortTag: "TMOS 15–17",
    subtitle: "TMUI Configuration Utility (/tmui/login.jsp) — LTM, DNS, ASM/AWAF, APM",
    ccIdBase: "PSM-F5BIGIPWeb",
    displayName: "F5 BIG-IP Configuration Utility (TMUI)",
    platformId: "F5-BIGIP-Web",
    safeName: "INFRA-NETWORK-PROD",
    primaryAddress: "bigip-01a.corp.local",
    remoteHosts: ["bigip-01a.corp.local", "bigip-01b.corp.local", "bigip-dmz-01.corp.local"],
    accountName: "F5-BIGIP-Admin-Sample",
    username: "svc-f5-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 20,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target BIG-IP Device (Active / Standby)",
    options: [
      {
        key: "mgmtPort",
        label: "Management GUI Port",
        type: "select",
        default: "443",
        choices: [
          { value: "443", label: "443 — Dedicated management interface (default)" },
          { value: "8443", label: "8443 — Single-NIC BIG-IP VE (cloud / self-IP GUI)" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      const port = state.productOpts.mgmtPort === "8443" ? ":8443" : "";
      return `https://${host}${port}/tmui/login.jsp`;
    },
    buildWebFormFields() {
      return [
        `//input^[@id="username" or @name="username"^] > {Username} (searchby=xpath)`,
        `//input^[@id="passwd" or @name="passwd"^] > {Password} (searchby=xpath)`,
        `//*^[@type="submit"^] > (Button) (searchby=xpath)`,
        `//div^[@id="message" or contains(@class,"error") or contains(@class,"alert")^] > (Failure) (searchby=xpath)(message=F5 BIG-IP TMUI authentication failed - verify Vault credentials, httpd allow list (PSM IPs), or remote auth (LDAP/TACACS+/RADIUS) fallback)`,
        `//*^[@id="userinfo" or @id="banner" or @id="mainmenu" or @id="contentframe" or @name="contentframe"^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Add PSM Server IPs to the BIG-IP httpd allow list",
      text: "BIG-IP only serves the Configuration Utility to addresses in 'sys httpd allow'. Run 'tmsh modify sys httpd allow add { <PSM IPs> }' and 'tmsh save sys config' on every unit.",
    },
    checklist(state) {
      return [
        {
          title: "Allow PSM IPs in sys httpd allow",
          body: `On ${state.primaryAddress} (and its HA peer): tmsh modify sys httpd allow add { <PSM-IP-1> <PSM-IP-2> } ; tmsh save sys config. Open TCP ${state.productOpts.mgmtPort || "443"} from PSM.`,
        },
        {
          title: "Create Dedicated GUI/API-only Admin",
          body: `tmsh create auth user ${state.username} partition-access add { all-partitions { role admin } } shell none (use operator/manager for least privilege).`,
        },
        {
          title: "Check Remote Auth Fallback",
          body: "tmsh list auth source — if type is LDAP/TACACS+/RADIUS with fallback false, vault the directory account instead of a local user.",
        },
        {
          title: "Align Password Policy & ForbiddenCharacters",
          body: "Match 'tmsh list auth password-policy' in the CyberArk Platform, add '>' to ForbiddenCharacters, keep CPM retries below max-login-failures.",
        },
      ];
    },
    targetScriptName: "f5-bigip-api-prep.sh",
    buildTargetScript(state) {
      const port = state.productOpts.mgmtPort || "443";
      return `#!/usr/bin/env bash
# Target verification via F5 BIG-IP iControl REST
BIGIP="https://${state.primaryAddress}:${port}"
read -r -p "BIG-IP admin user: " U && read -r -s -p "Password: " P && echo ""

# 1. Token login (loginProviderName=tmos also covers remote LDAP/TACACS+ users)
TOKEN=$(jq -n --arg u "\${U}" --arg p "\${P}" '{username:$u,password:$p,loginProviderName:"tmos"}' \\
  | curl -sSk -X POST -H "Content-Type: application/json" -d @- "\${BIGIP}/mgmt/shared/authn/login" | jq -r '.token.token')
unset P

# 2. Version, httpd allow list (PSM IPs MUST appear!), users, password policy
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIP}/mgmt/tm/sys/version" | jq '.entries[].nestedStats.entries.Version.description'
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIP}/mgmt/tm/sys/httpd" | jq '.allow'
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIP}/mgmt/tm/auth/user" | jq '.items[] | {name, partitionAccess}'
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIP}/mgmt/tm/auth/password-policy" | jq .

# 3. (Optional) Add PSM IPs to httpd allow list — merge with the existing list first!
# curl -sSk -X PATCH -H "X-F5-Auth-Token: \${TOKEN}" -H "Content-Type: application/json" \\
#   -d '{"allow":["10.50.10.20","10.50.10.21"]}' "\${BIGIP}/mgmt/tm/sys/httpd"`;
    },
  },

  f5bigiq: {
    id: "f5bigiq",
    folder: "11-f5-bigiq",
    name: "F5 BIG-IQ",
    shortTag: "CM 8.x",
    subtitle: "BIG-IQ Centralized Management web UI (/ui/login/) with HA node selection",
    ccIdBase: "PSM-F5BIGIQWeb",
    displayName: "F5 BIG-IQ Centralized Management (Web UI)",
    platformId: "F5-BIGIQ-Web",
    safeName: "INFRA-NETWORK-PROD",
    primaryAddress: "bigiq-cm-01.corp.local",
    remoteHosts: ["bigiq-cm-01.corp.local", "bigiq-cm-02.corp.local"],
    accountName: "F5-BIGIQ-Admin-Sample",
    username: "svc-bigiq-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 25,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target BIG-IQ CM Node (Primary / Secondary)",
    options: [
      {
        key: "authProvider",
        label: "BIG-IQ Auth Provider",
        type: "select",
        default: "local",
        choices: [
          { value: "local", label: "Local (default provider — no dropdown selection)" },
          { value: "remote", label: "Remote LDAP / RADIUS / TACACS+ (select provider 'CORP-LDAP')" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/ui/login/`;
    },
    buildWebFormFields(state) {
      const fields = [];
      if (state.productOpts.authProvider === "remote") {
        fields.push(`//select^[@name="provider" or @id="provider" or contains(@class,"provider")^] > CORP-LDAP (searchby=xpath)`);
      }
      fields.push(
        `//input^[@name="username" or @id="username" or @formcontrolname="username"^] > {Username} (searchby=xpath)`,
        `//input^[@name="password" or @id="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//button^[@type="submit" or contains(normalize-space(.),"Log In") or contains(normalize-space(.),"Login")^] > (Button) (searchby=xpath)`,
        `//*^[contains(@class,"error") or contains(@class,"alert-danger") or contains(@class,"login-error")^] > (Failure) (searchby=xpath)(message=F5 BIG-IQ authentication failed - verify Vault credentials, Auth Provider (Local vs LDAP/RADIUS/TACACS+), or BIG-IQ HA Primary status)`,
        `//*^[contains(@class,"navbar") or contains(@class,"main-nav") or contains(@class,"top-nav") or contains(@class,"header-user")^] > (Validation) (searchby=xpath)`
      );
      return fields;
    },
    alert: {
      title: "Target the BIG-IQ HA Primary (or use Multi-Target)",
      text: "Only the active BIG-IQ CM node serves the full UI. Point Single-Target accounts at the floating IP / Primary, or let users pick the node with the Multi-Target connector. DCD nodes need no PSM access.",
    },
    checklist(state) {
      return [
        {
          title: "Allow TCP 443 from PSM to BIG-IQ CM nodes",
          body: `Open HTTPS from all PSM servers to ${state.primaryAddress}, the Secondary and the floating IP.`,
        },
        {
          title: "Create Dedicated BIG-IQ User & Role",
          body: `System › User Management › Users: create "${state.username}" (Auth Provider local or directory) with Administrator / Device Manager / custom RBAC role.`,
        },
        {
          title: "Handle the Auth Provider Dropdown",
          body: "For directory accounts either make the remote provider default or keep the provider-select WebFormFields line (replace CORP-LDAP with your provider name).",
        },
        {
          title: "Align Password Policy & ForbiddenCharacters",
          body: "Match BIG-IQ local password policy in the CyberArk Platform, add '>' to ForbiddenCharacters, and keep CPM retries under the lockout threshold.",
        },
      ];
    },
    targetScriptName: "f5-bigiq-api-prep.sh",
    buildTargetScript(state) {
      const provider = state.productOpts.authProvider === "remote" ? "CORP-LDAP" : "local";
      return `#!/usr/bin/env bash
# Target verification via F5 BIG-IQ REST API
BIGIQ="https://${state.primaryAddress}"
read -r -p "BIG-IQ admin user: " U && read -r -s -p "Password: " P && echo ""

# 1. Token login (loginProviderName required for remote auth providers)
TOKEN=$(jq -n --arg u "\${U}" --arg p "\${P}" '{username:$u,password:$p,loginProviderName:"${provider}"}' \\
  | curl -sSk -X POST -H "Content-Type: application/json" -d @- "\${BIGIQ}/mgmt/shared/authn/login" | jq -r '.token.token')
unset P

# 2. Version / users / roles / managed BIG-IP devices
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIQ}/mgmt/shared/identified-devices/config/device-info" | jq '{hostname,version,build}'
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIQ}/mgmt/shared/authz/users" | jq '.items[].name'
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIQ}/mgmt/shared/authz/roles" | jq '.items[] | select(.userReferences|length>0) | .displayName'
curl -sSk -H "X-F5-Auth-Token: \${TOKEN}" "\${BIGIQ}/mgmt/shared/resolver/device-groups/cm-bigip-allBigIpDevices/devices" | jq '.items | length'`;
    },
  },
  networker: {
    id: "networker",
    folder: "12-dell-networker",
    name: "Dell NetWorker",
    shortTag: "NWUI 19.x",
    subtitle: "NetWorker Management Web UI (:9090/nwui) via AUTHC",
    ccIdBase: "PSM-DellNetWorkerWeb",
    displayName: "Dell NetWorker Management Web UI (NWUI)",
    platformId: "Dell-NetWorker-NWUI",
    safeName: "INFRA-BACKUP-PROD",
    primaryAddress: "nw-server-01.corp.local",
    remoteHosts: ["nw-server-01.corp.local", "nw-server-02.corp.local", "nw-dr-01.corp.local"],
    accountName: "Dell-NetWorker-BackupAdmin-Sample",
    username: "svc-nw-admin",
    logonDomain: "",
    defaultPort: "9090",
    actionTimeout: 25,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target NetWorker / NWUI Server",
    options: [
      {
        key: "nwPort",
        label: "NWUI HTTPS Port",
        type: "select",
        default: "9090",
        choices: [
          { value: "9090", label: "9090 — Default NWUI / AUTHC Tomcat port" },
          { value: "443", label: "443 — Reverse-proxied NWUI" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      const port = state.productOpts.nwPort === "443" ? "" : ":9090";
      return `https://${host}${port}/nwui`;
    },
    buildWebFormFields() {
      return [
        `//input^[@id="username" or @name="username" or @formcontrolname="username" or @type="text"^] > {Username} (searchby=xpath)`,
        `//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//button^[@type="submit" or contains(translate(normalize-space(.),"login","LOGIN"),"LOG IN") or contains(translate(normalize-space(.),"login","LOGIN"),"LOGIN")^] > (Button) (searchby=xpath)`,
        `//*^[contains(@class,"alert-danger") or contains(@class,"error") or contains(@class,"alert-text")^] > (Failure) (searchby=xpath)(message=NetWorker NWUI authentication failed - verify Vault credentials, AUTHC user/AD mapping, or NWUI service on TCP 9090)`,
        `//*^[contains(@class,"header") or contains(@class,"main-container") or contains(@class,"nav") or self::clr-main-container^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Targets Modern NWUI (:9090/nwui) — Not Legacy Java NMC",
      text: "PSM WebAppDispatcher drives the browser-based NetWorker Web UI (NWUI). Legacy NMC (:9000 Java thick client) requires a Windows/AutoIt PSM connector or RDP to a jump host.",
    },
    checklist(state) {
      return [
        {
          title: "Verify NWUI Service & Firewall (TCP 9090)",
          body: `Allow TCP ${state.productOpts.nwPort || "9090"} from all PSM servers to ${state.primaryAddress} and confirm the 'nwui' service is running.`,
        },
        {
          title: "Create AUTHC User or Map AD Group",
          body: `Add "${state.username}" via authc_mgmt (or AD/LDAP external authority) and assign it to NetWorker User Groups (Application Administrators / Operators).`,
        },
        {
          title: "Format AD Usernames Correctly",
          body: "For AD accounts store DOMAIN\\username (or UPN per AUTHC config) in the CyberArk Vault userName.",
        },
        {
          title: "Align Password Policy & ForbiddenCharacters",
          body: "Match AUTHC password complexity in the CyberArk Platform and add '>' to ForbiddenCharacters.",
        },
      ];
    },
    targetScriptName: "networker-api-prep.sh",
    buildTargetScript(state) {
      const port = state.productOpts.nwPort || "9090";
      return `#!/usr/bin/env bash
# Target verification via Dell NetWorker REST API v3
NW="https://${state.primaryAddress}:${port}"
read -r -p "NetWorker AUTHC user: " U && read -r -s -p "Password: " P && echo ""
curl -sSk -o /dev/null -w "NWUI HTTP: %{http_code}\\n" "\${NW}/nwui"
curl -sSk -u "\${U}:\${P}" "\${NW}/nwrestapi/v3/global/server" | jq '.servers[]? | {name,version,platform}'
curl -sSk -u "\${U}:\${P}" "\${NW}/nwrestapi/v3/global/usergroups" | jq '.userGroups[].name'
unset P`;
    },
  },

  commvault: {
    id: "commvault",
    folder: "13-commvault-commandcenter",
    name: "Commvault",
    shortTag: "11.2x–11.4x",
    subtitle: "Command Center (/commandcenter/) with two-step Continue login",
    ccIdBase: "PSM-CommvaultCommandCenterWeb",
    displayName: "Commvault Command Center (HTTPS)",
    platformId: "Commvault-CommandCenter-Web",
    safeName: "INFRA-BACKUP-PROD",
    primaryAddress: "cv-commserve-01.corp.local",
    remoteHosts: ["cv-commserve-01.corp.local", "cv-webserver-02.corp.local", "cv-dr-01.corp.local"],
    accountName: "Commvault-CommandCenter-Admin-Sample",
    username: "svc-cv-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 25,
    pageLoadTimeout: 60,
    remoteMachineLabel: "Target Commvault Web Server / CommServe",
    options: [],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/commandcenter/`;
    },
    buildWebFormFields() {
      return [
        `//input^[@id="username" or @name="username" or @type="email"^] > {Username} (searchby=xpath)`,
        `if ((//button^[@id="continuebtn" or normalize-space(.)="Continue" or normalize-space(.)="Next"^] > (Condition) (searchby=xpath) (Exists eq True)))`,
        `//button^[@id="continuebtn" or normalize-space(.)="Continue" or normalize-space(.)="Next"^] > (Button) (searchby=xpath)`,
        `end-if`,
        `//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//button^[@id="loginbtn" or @type="submit" or normalize-space(.)="Login" or normalize-space(.)="Log in" or normalize-space(.)="Sign in"^] > (Button) (searchby=xpath)`,
        `//*^[contains(@class,"error") or contains(@class,"alert-danger") or @role="alert"^] > (Failure) (searchby=xpath)(message=Commvault Command Center authentication failed - verify Vault credentials, DOMAIN\\username format, or that 2FA/SAML is not enforced for this account)`,
        `//*^[contains(@class,"navbar") or contains(@class,"nav-container") or contains(@class,"header") or @id="main-nav"^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Exclude Vaulted Accounts from Commvault 2FA & SAML Redirect",
      text: "Enforce MFA at CyberArk PVWA instead. Exclude the vaulted user group from Commvault PIN/TOTP 2FA and SAML auto-redirect so PSM completes the two-step login cleanly.",
    },
    checklist(state) {
      return [
        {
          title: "Exclude Vaulted Account from Commvault 2FA & SAML",
          body: `Under Manage > Security on ${state.primaryAddress}, keep "${state.username}" outside SAML email-suffix redirects and 2FA PIN enforcement.`,
        },
        {
          title: "Assign Least-Privilege CommCell Role",
          body: `Create "${state.username}" (or AD-backed user) under Manage > Security > Users with Master / Tenant Admin / Backup Operator role.`,
        },
        {
          title: "Allow TCP 443 from PSM to Command Center Web Server",
          body: `Permit HTTPS from all PSM servers to ${state.primaryAddress} and any load-balanced Command Center web servers.`,
        },
        {
          title: "Password Policy & Optional Marketplace CPM Plugin",
          body: "Add '>' to ForbiddenCharacters; optionally pair with Commvault's official CyberArk Marketplace REST API CPM platform for password rotation.",
        },
      ];
    },
    targetScriptName: "commvault-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via Commvault Command Center REST API
CV="https://${state.primaryAddress}/commandcenter/api"
read -r -p "Commvault user: " U && read -r -s -p "Password: " P && echo ""
B64=$(printf '%s' "\${P}" | base64 | tr -d '\\n'); unset P
TOKEN=$(jq -n --arg u "\${U}" --arg p "\${B64}" '{username:$u,password:$p}' \\
  | curl -sSk -X POST -H "Content-Type: application/json" -H "Accept: application/json" -d @- "\${CV}/Login" | jq -r '.token')
curl -sSk -H "Authtoken: \${TOKEN}" -H "Accept: application/json" "\${CV}/CommServ" | jq .
curl -sSk -H "Authtoken: \${TOKEN}" -H "Accept: application/json" "\${CV}/IdentityServer" | jq .
curl -sSk -X POST -H "Authtoken: \${TOKEN}" "\${CV}/Logout" >/dev/null`;
    },
  },

  dellecs: {
    id: "dellecs",
    folder: "14-dell-ecs",
    name: "Dell ECS",
    shortTag: "ECS 3.6–3.8",
    subtitle: "ECS / ObjectScale Management Portal (HTTPS :443, REST API :4443)",
    ccIdBase: "PSM-DellECSWeb",
    displayName: "Dell ECS / ObjectScale Management Portal (HTTPS)",
    platformId: "Dell-ECS-Web",
    safeName: "INFRA-STORAGE-PROD",
    primaryAddress: "ecs-mgmt-vip.corp.local",
    remoteHosts: ["ecs-mgmt-vip.corp.local", "ecs-vdc1-n1.corp.local", "ecs-vdc2-n1.corp.local"],
    accountName: "Dell-ECS-SysAdmin-Sample",
    username: "svc-ecs-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 20,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target ECS Node / VDC",
    options: [],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      return `https://${host}/`;
    },
    buildWebFormFields() {
      return [
        `//input^[@id="username" or @name="username" or @type="text"^] > {Username} (searchby=xpath)`,
        `//input^[@id="password" or @name="password" or @type="password"^] > {Password} (searchby=xpath)`,
        `//*^[@type="submit" or @id="loginButton" or normalize-space(.)="Sign In" or normalize-space(.)="Login"^] > (Button) (searchby=xpath)`,
        `//*^[contains(@class,"error") or contains(@class,"alert-danger") or contains(@class,"login-error")^] > (Failure) (searchby=xpath)(message=Dell ECS Portal authentication failed - verify Vault credentials, management user role, or account lockout)`,
        `//*^[contains(@class,"navbar") or contains(@class,"sidebar") or contains(@class,"left-nav") or contains(@class,"app-header")^] > (Validation) (searchby=xpath)`,
      ];
    },
    alert: {
      title: "Use an ECS Management User (Not an Object User)",
      text: "Only ECS Management Users (System Admin / System Monitor / Namespace Admin) can sign in to the Portal (:443) and Management API (:4443). S3/Object users cannot log in.",
    },
    checklist(state) {
      return [
        {
          title: "Open TCP 443 (Portal) from PSM Servers",
          body: `Allow HTTPS :443 from PSM to ${state.primaryAddress} (and :4443 from CPM/prep host if using Management REST API).`,
        },
        {
          title: "Create Dedicated ECS Management User",
          body: `Under Manage > Users > Management Users, create "${state.username}" with System Admin / System Monitor / Namespace Admin role.`,
        },
        {
          title: "Watch Lockout Thresholds",
          body: "ECS locks management users after repeated failed logins (isLocked=true). Keep CPM MaxRetries below ECS lockout limits.",
        },
        {
          title: "Exclude '>' in Platform ForbiddenCharacters",
          body: "Add '>' to CyberArk ForbiddenCharacters so CPM rotation never conflicts with WebFormFields syntax.",
        },
      ];
    },
    targetScriptName: "ecs-api-prep.sh",
    buildTargetScript(state) {
      return `#!/usr/bin/env bash
# Target verification via Dell ECS Management REST API (TCP 4443)
ECS="https://${state.primaryAddress}:4443"
read -r -p "ECS management user: " U && read -r -s -p "Password: " P && echo ""
TOKEN=$(curl -sSki -u "\${U}:\${P}" "\${ECS}/login" | awk 'BEGIN{IGNORECASE=1} /^X-SDS-AUTH-TOKEN:/ {gsub(/\\r/,"",$2); print $2; exit}'); unset P
curl -sSk -H "X-SDS-AUTH-TOKEN: \${TOKEN}" -H "Accept: application/json" "\${ECS}/vdc/nodes" | jq '.node[] | {nodename,ip,version}'
curl -sSk -H "X-SDS-AUTH-TOKEN: \${TOKEN}" -H "Accept: application/json" "\${ECS}/vdc/users" | jq '.mgmt_user_info[] | {userId,isSystemAdmin,isLocked}'
curl -sSk -H "X-SDS-AUTH-TOKEN: \${TOKEN}" "\${ECS}/logout" >/dev/null`;
    },
  },

  fortigate: {
    id: "fortigate",
    folder: "15-fortinet-fortigate",
    name: "Fortinet FortiGate",
    shortTag: "FortiOS 7.x",
    subtitle: "FortiGate Web GUI (/login — username / secretkey / login_button)",
    ccIdBase: "PSM-FortiGateWeb",
    displayName: "Fortinet FortiGate Web GUI (HTTPS)",
    platformId: "Fortinet-FortiGate-Web",
    safeName: "INFRA-SECURITY-PROD",
    primaryAddress: "fgt-dc1-pri.corp.local",
    remoteHosts: ["fgt-dc1-pri.corp.local", "fgt-dc2-pri.corp.local", "fgt-dmz-01.corp.local"],
    accountName: "FortiGate-SecAdmin-Sample",
    username: "svc-fgt-admin",
    logonDomain: "",
    defaultPort: "443",
    actionTimeout: 20,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target FortiGate Firewall",
    options: [
      {
        key: "adminPort",
        label: "FortiGate Admin HTTPS Port (admin-sport)",
        type: "select",
        default: "443",
        choices: [
          { value: "443", label: "443 — Default HTTPS admin-sport" },
          { value: "8443", label: "8443 — Custom admin-sport (common with SSL-VPN on 443)" },
          { value: "4443", label: "4443 — Custom admin-sport" },
        ],
      },
      {
        key: "postBanner",
        label: "Post-Login Disclaimer Banner",
        type: "select",
        default: "disabled",
        choices: [
          { value: "disabled", label: "Disabled (go straight to Dashboard)" },
          { value: "accept", label: "Enabled — Auto-click Accept button after login" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      const p = state.productOpts.adminPort;
      const port = p && p !== "443" ? `:${p}` : "";
      return `https://${host}${port}/login`;
    },
    buildWebFormFields(state) {
      const fields = [
        `username > {Username} (searchby=id)`,
        `secretkey > {Password} (searchby=id)`,
        `login_button > (Button) (searchby=id)`,
        `//*^[@id="err_msg" or contains(@class,"error-message") or contains(@class,"error-msg")^] > (Failure) (searchby=xpath)(message=FortiGate authentication failed - verify Vault credentials, admin trusthost includes PSM IPs, or FortiToken 2FA is not required for this admin)`,
      ];
      if (state.productOpts.postBanner === "accept") {
        fields.push(`//button^[contains(normalize-space(.),"Accept")^] > (Button) (searchby=xpath)`);
      }
      fields.push(`//*^[contains(@class,"navbar") or contains(@class,"sidebar") or contains(@class,"nav-tree") or @id="navbar-view"^] > (Validation) (searchby=xpath)`);
      return fields;
    },
    alert: {
      title: "Whitelist CyberArk PSM IPs in FortiGate Admin trusthost1..10",
      text: "FortiGate silently rejects GUI logins from unlisted source IPs whenever trusthost is set on the admin account. Add every PSM server IP to trusthost1..10 and disable FortiToken 2FA on the vaulted admin.",
    },
    checklist(state) {
      return [
        {
          title: "Add PSM IPs to Admin trusthost1..10",
          body: `On ${state.primaryAddress}: config system admin > edit "${state.username}" > set trusthost1 <PSM-IP> 255.255.255.255.`,
        },
        {
          title: "Verify admin-sport & Interface allowaccess https",
          body: `Ensure TCP ${state.productOpts.adminPort || "443"} is open from PSM and 'allowaccess https' is enabled on the management interface.`,
        },
        {
          title: "Disable 2FA & Handle Post-Login Banner",
          body: "Set 'set two-factor disable' on the vaulted admin (MFA is enforced at CyberArk PVWA) and enable the Accept click if post-login-banner is active.",
        },
        {
          title: "Match Password Policy & Lockout Threshold",
          body: "Align CyberArk Platform with 'config system password-policy', add '>' to ForbiddenCharacters, and keep CPM retries below admin-lockout-threshold.",
        },
      ];
    },
    targetScriptName: "fortigate-api-prep.sh",
    buildTargetScript(state) {
      const port = state.productOpts.adminPort || "443";
      return `#!/usr/bin/env bash
# Target verification via Fortinet FortiOS REST API v2
FGT="https://${state.primaryAddress}:${port}"
read -r -s -p "FortiGate REST API Bearer Token: " TOK && echo ""
curl -sSk -H "Authorization: Bearer \${TOK}" "\${FGT}/api/v2/monitor/system/status" | jq '{version,serial,hostname:.results.hostname}'
curl -sSk -H "Authorization: Bearer \${TOK}" "\${FGT}/api/v2/cmdb/system/global" | jq '.results | {"admin-sport","post-login-banner","admin-lockout-threshold"}'
curl -sSk -H "Authorization: Bearer \${TOK}" "\${FGT}/api/v2/cmdb/system/admin" | jq '.results[] | {name,accprofile,"two-factor",trusthost1,trusthost2}'
unset TOK`;
    },
  },

  eginnovations: {
    id: "eginnovations",
    folder: "16-eg-innovations",
    name: "eG Innovations",
    shortTag: "eG 7.x",
    subtitle: "eG Enterprise Manager Web Console (:7077 EgLoginServlet)",
    ccIdBase: "PSM-eGEnterpriseWeb",
    displayName: "eG Enterprise Manager Console (HTTPS)",
    platformId: "eG-Enterprise-Web",
    safeName: "INFRA-MONITORING-PROD",
    primaryAddress: "eg-mgr-01.corp.local",
    remoteHosts: ["eg-mgr-01.corp.local", "eg-mgr-02.corp.local"],
    accountName: "eG-Enterprise-Admin-Sample",
    username: "svc-eg-admin",
    logonDomain: "",
    defaultPort: "7077",
    actionTimeout: 20,
    pageLoadTimeout: 45,
    remoteMachineLabel: "Target eG Manager (Primary / Secondary)",
    options: [
      {
        key: "egSchemePort",
        label: "eG Manager Protocol & Port",
        type: "select",
        default: "https7077",
        choices: [
          { value: "https7077", label: "HTTPS :7077 (SSL-enabled default — recommended)" },
          { value: "https443", label: "HTTPS :443 (reverse proxy / standard SSL port)" },
          { value: "http7077", label: "HTTP :7077 (non-SSL lab / legacy install)" },
        ],
      },
      {
        key: "egDomain",
        label: "User Authentication Mode",
        type: "select",
        default: "local",
        choices: [
          { value: "local", label: "Local eG User (default)" },
          { value: "domain", label: "AD Domain User (select Domain dropdown 'CORP')" },
        ],
      },
    ],
    buildLogonUrl(state) {
      const host = state.mode === "multi" ? "{PSMRemoteMachine}" : "{Address}";
      const sp = state.productOpts.egSchemePort || "https7077";
      if (sp === "https443") return `https://${host}/final/servlet/com.egurkha.EgLoginServlet`;
      if (sp === "http7077") return `http://${host}:7077/final/servlet/com.egurkha.EgLoginServlet`;
      return `https://${host}:7077/final/servlet/com.egurkha.EgLoginServlet`;
    },
    buildWebFormFields(state) {
      const fields = [];
      if (state.productOpts.egDomain === "domain") {
        fields.push(`//select^[contains(@name,"domain") or contains(@id,"domain")^] > CORP (searchby=xpath)`);
      }
      fields.push(
        `//input^[(@type="text" or not(@type)) and (contains(@name,"user") or contains(@id,"user") or contains(@name,"uname") or contains(@name,"login"))^] > {Username} (searchby=xpath)`,
        `//input^[@type="password"^] > {Password} (searchby=xpath)`,
        `//*^[@type="submit" or @type="image" or @id="loginButton" or contains(@class,"login-btn") or normalize-space(.)="Login" or normalize-space(.)="LOGIN" or normalize-space(.)="Sign In"^] > (Button) (searchby=xpath)`,
        `//*^[contains(@class,"error") or contains(@class,"errormsg") or contains(@id,"error") or contains(@class,"alert")^] > (Failure) (searchby=xpath)(message=eG Manager authentication failed - verify Vault credentials, user domain, or that the user is not locked/expired)`,
        `//*^[contains(@class,"header") or contains(@class,"menu") or contains(@id,"menu") or contains(@class,"navbar")^] > (Validation) (searchby=xpath)`
      );
      return fields;
    },
    alert: {
      title: "Do NOT Use egQuickLaunch.jsp (Leaks Password in URL)",
      text: "Keep quick_launch=false in eg_services.ini. egQuickLaunch.jsp passes the password in plaintext query parameters; always inject credentials via PSM WebForm into EgLoginServlet instead.",
    },
    checklist(state) {
      return [
        {
          title: "Keep quick_launch=false in eg_services.ini",
          body: "Never pass passwords via egQuickLaunch.jsp?user=..&pass=.. — use PSM WebForm injection on EgLoginServlet.",
        },
        {
          title: "Allow TCP 7077 (or 443) from PSM to eG Manager",
          body: `Permit traffic from all PSM servers to ${state.primaryAddress} and enable SSL on eG Manager Tomcat.`,
        },
        {
          title: "Assign a Dedicated Single-Role User",
          body: `Create "${state.username}" under Admin > Users. Assigning a single role avoids an intermediate role-picker screen after login.`,
        },
        {
          title: "Verify Selectors with EnableTrace=Yes on First Launch",
          body: "eG Manager JSP input names vary slightly across 7.x builds — verify and tighten XPaths on initial test, and exclude '>' in ForbiddenCharacters.",
        },
      ];
    },
    targetScriptName: "eg-api-prep.sh",
    buildTargetScript(state) {
      const sp = state.productOpts.egSchemePort || "https7077";
      const base = sp === "https443" ? `https://${state.primaryAddress}` : sp === "http7077" ? `http://${state.primaryAddress}:7077` : `https://${state.primaryAddress}:7077`;
      return `#!/usr/bin/env bash
# Target verification via eG Enterprise REST API (/api/eg/*)
EG="${base}"
read -r -p "eG user: " U && read -r -s -p "Password: " P && echo ""
PWD_B64=$(printf '%s' "\${P}" | base64 | tr -d '\\n'); unset P
curl -sSk -o /dev/null -w "Login Servlet HTTP: %{http_code}\\n" "\${EG}/final/servlet/com.egurkha.EgLoginServlet"
curl -sSk -X POST -H "Content-Type: application/json" -H "managerurl: \${EG}" -H "user: \${U}" -H "pwd: \${PWD_B64}" \\
  -d '{"showDetails":"false"}' "\${EG}/api/eg/analytics/getAlarms" | head -c 300; echo ""`;
    },
  },
};

/* ============================================================================
 * Application State
 * ========================================================================== */
const state = {
  productId: "vcenter",
  mode: "single", // "single" | "multi"
  primaryAddress: "",
  remoteHosts: [],
  ccId: "",
  platformId: "",
  safeName: "",
  username: "",
  logonDomain: "",
  pvwaUrl: "https://pvwa.corp.local",
  browser: "Chrome",
  arch: "64",
  allowHtml5: true,
  enforceCert: false,
  productOpts: {},
};

/* ============================================================================
 * Pure-JS ZIP Generator (Store / Method 0 with IEEE 802.3 CRC-32)
 * Produces a standard ZIP archive accepted by CyberArk ConnectionComponents/Import
 * ========================================================================== */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createSingleFileZip(filename, contentStr) {
  const encoder = new TextEncoder();
  const nameBytes = encoder.encode(filename);
  const dataBytes = encoder.encode(contentStr);
  const checksum = crc32(dataBytes);
  const size = dataBytes.length;

  const localHeaderSize = 30 + nameBytes.length;
  const centralHeaderSize = 46 + nameBytes.length;
  const endRecordSize = 22;
  const totalSize = localHeaderSize + size + centralHeaderSize + endRecordSize;

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  let offset = 0;
  // Local File Header
  view.setUint32(offset, 0x04034b50, true); offset += 4;
  view.setUint16(offset, 20, true); offset += 2; // version needed
  view.setUint16(offset, 0, true); offset += 2;  // flags
  view.setUint16(offset, 0, true); offset += 2;  // method: store
  view.setUint16(offset, 0, true); offset += 2;  // mod time
  view.setUint16(offset, 0x5421, true); offset += 2; // mod date
  view.setUint32(offset, checksum, true); offset += 4;
  view.setUint32(offset, size, true); offset += 4;
  view.setUint32(offset, size, true); offset += 4;
  view.setUint16(offset, nameBytes.length, true); offset += 2;
  view.setUint16(offset, 0, true); offset += 2; // extra len
  u8.set(nameBytes, offset); offset += nameBytes.length;
  u8.set(dataBytes, offset); offset += size;

  const centralDirOffset = offset;
  // Central Directory Header
  view.setUint32(offset, 0x02014b50, true); offset += 4;
  view.setUint16(offset, 20, true); offset += 2; // version made by
  view.setUint16(offset, 20, true); offset += 2; // version needed
  view.setUint16(offset, 0, true); offset += 2;  // flags
  view.setUint16(offset, 0, true); offset += 2;  // method: store
  view.setUint16(offset, 0, true); offset += 2;  // mod time
  view.setUint16(offset, 0x5421, true); offset += 2; // mod date
  view.setUint32(offset, checksum, true); offset += 4;
  view.setUint32(offset, size, true); offset += 4;
  view.setUint32(offset, size, true); offset += 4;
  view.setUint16(offset, nameBytes.length, true); offset += 2;
  view.setUint16(offset, 0, true); offset += 2; // extra len
  view.setUint16(offset, 0, true); offset += 2; // comment len
  view.setUint16(offset, 0, true); offset += 2; // disk start
  view.setUint16(offset, 0, true); offset += 2; // internal attrs
  view.setUint32(offset, 0, true); offset += 4; // external attrs
  view.setUint32(offset, 0, true); offset += 4; // local header offset
  u8.set(nameBytes, offset); offset += nameBytes.length;

  // End of Central Directory Record
  view.setUint32(offset, 0x06054b50, true); offset += 4;
  view.setUint16(offset, 0, true); offset += 2; // disk number
  view.setUint16(offset, 0, true); offset += 2; // central dir disk
  view.setUint16(offset, 1, true); offset += 2; // entries on disk
  view.setUint16(offset, 1, true); offset += 2; // total entries
  view.setUint32(offset, centralHeaderSize, true); offset += 4;
  view.setUint32(offset, centralDirOffset, true); offset += 4;
  view.setUint16(offset, 0, true);

  return new Blob([buf], { type: "application/zip" });
}

/* ============================================================================
 * Generators
 * ========================================================================== */
function escapeXmlAttr(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "&#xA;");
}

function generateXml() {
  const prod = PRODUCTS[state.productId];
  const protocol = prod.protocol || "HTTP";
  const displayName =
    state.mode === "multi"
      ? `${prod.displayName.replace(" (HTTPS)", "").replace(" (HTTPS:9440)", "").replace(" (Zero-Password Direct)", "")} (Select Target)`
      : prod.displayName;

  const userParams = [];
  if (state.mode === "multi") {
    userParams.push(
      `    <Parameter Name="PSMRemoteMachine" DisplayName="${escapeXmlAttr(prod.remoteMachineLabel)}" Type="CyberArk.TransparentConnection.RemoteMachineUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="" Visible="Yes" Required="Yes" EnforceInDualControlRequest="No" />`
    );
  }

  if (protocol === "RDP") {
    const driveMap = state.productOpts.driveMap || "No";
    const authLevel = state.productOpts.authLevel || "2";
    userParams.push(
      `    <Parameter Name="AllowMappingLocalDrives" DisplayName="Allow Mapping Local Drives" Type="CyberArk.TransparentConnection.BooleanUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="${driveMap}" Visible="${driveMap}" Required="No" EnforceInDualControlRequest="No" />`
    );
    if (state.allowHtml5) {
      userParams.push(
        `    <Parameter Name="AllowSelectHTML5" DisplayName="Connect using HTML5 Gateway" Type="CyberArk.TransparentConnection.BooleanUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="Yes" Visible="Yes" Required="No" EnforceInDualControlRequest="No" />`
      );
    }
    userParams.push(
      `    <Parameter Name="ConnectToAdminSession" DisplayName="Connect to Administrative Console (/admin)" Type="CyberArk.TransparentConnection.BooleanUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="No" Visible="Yes" Required="No" EnforceInDualControlRequest="No" />`
    );
    return `<?xml version="1.0" encoding="utf-8"?>
<ConnectionComponent Id="${escapeXmlAttr(state.ccId)}" FullScreen="Yes" Height="1080" Width="1920" EnableWindowScrollbar="No" EnableToolbars="No" DisplayName="${escapeXmlAttr(displayName)}" Type="CyberArk.PasswordVault.TransparentConnection.PSM.PSMConnectionComponent, CyberArk.PasswordVault.TransparentConnection.PSM">
  <ComponentParameters />
  <UserParameters>
${userParams.join("\n")}
  </UserParameters>
  <TargetSettings Protocol="RDP" ClientApp="mstsc" ClientDispatcher="" ClientInvokeType="Internal" ConnectionComponentInitTimeout="20000">
    <ClientSpecific>
      <Parameter Name="Port" Value="3389" />
      <Parameter Name="AuthenticationLevel" Value="${authLevel}" />
      <Parameter Name="TerminateOnWinAuditFailure" Value="No" />
      <Parameter Name="TerminateOnWinAuditTimeout" Value="Yes" />
      <Parameter Name="WindowsEventsAuditPollingInterval" Value="0.05" />
      <Parameter Name="WindowsEventsKeepAlive" Value="1" />
      <Parameter Name="EnableTargetLogging" Value="No" />
    </ClientSpecific>
    <Capabilities>
      <Capability Id="WindowsEventsAudit" />
      <Capability Id="UniversalKeystrokesAudit" />
      <Capability Id="UniversalKeystrokesTextRecorder" />
    </Capabilities>
  </TargetSettings>
</ConnectionComponent>`;
  }

  if (protocol === "SSH") {
    const seq =
      state.productOpts.elevation === "sudo"
        ? "\\[.*\\@.* ~\\]\\$ >exec sudo -i\n\\[sudo\\] password.*:>{logonaccount\\password}"
        : state.productOpts.elevation === "ciscoEnable"
        ? ".*> >enable\nPassword:>{Password}"
        : "\\[.*\\@.* ~\\]\\$ >exec su - {Username}\nPassword:>{Password}";
    if (state.allowHtml5) {
      userParams.push(
        `    <Parameter Name="AllowSelectHTML5" DisplayName="Connect using HTML5 Gateway" Type="CyberArk.TransparentConnection.BooleanUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="Yes" Visible="Yes" Required="No" EnforceInDualControlRequest="No" />`
      );
    }
    return `<?xml version="1.0" encoding="utf-8"?>
<ConnectionComponent Id="${escapeXmlAttr(state.ccId)}" FullScreen="No" Height="768" Width="1024" EnableWindowScrollbar="No" EnableToolbars="No" DisplayName="${escapeXmlAttr(displayName)}" Type="CyberArk.PasswordVault.TransparentConnection.PSM.PSMConnectionComponent, CyberArk.PasswordVault.TransparentConnection.PSM">
  <ComponentParameters />
  <UserParameters>
${userParams.join("\n")}
  </UserParameters>
  <TargetSettings Protocol="SSH" ClientApp="PuTTY" ClientDispatcher="" ClientInvokeType="Internal" ConnectionComponentInitTimeout="20000">
    <ClientSpecific>
      <Parameter Name="Port" Value="22" />
      <Parameter Name="PromptTimeout" Value="15000" />
      <Parameter Name="SendRateValue" Value="10" />
      <Parameter Name="AutoLogonSequenceWithLogonAccount" Value="${escapeXmlAttr(seq)}" />
      <Parameter Name="ShellPromptForAudit" Value="(.*)[>#\\$]" />
      <Parameter Name="TerminateOnPromptTimeout" Value="No" />
    </ClientSpecific>
    <Capabilities>
      <Capability Id="LogonAccount" />
      <Capability Id="SSHKeyStrokesAudit" />
      <Capability Id="SSHTextRecorder" />
    </Capabilities>
  </TargetSettings>
</ConnectionComponent>`;
  }

  // Standard WebAppDispatcher (HTTPS) XML
  const logonUrl = prod.buildLogonUrl(state);
  const wfLines = prod.buildWebFormFields(state);
  const wfAttr = escapeXmlAttr(wfLines.join("\n"));
  const folderVar = state.arch === "32" ? "{PSMComponentsFolder32}" : "{PSMComponentsFolder}";

  userParams.push(
    `    <Parameter Name="AllowMappingLocalDrives" Type="CyberArk.TransparentConnection.BooleanUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="No" Visible="No" Required="No" EnforceInDualControlRequest="No" />`
  );
  if (state.allowHtml5) {
    userParams.push(
      `    <Parameter Name="AllowSelectHTML5" DisplayName="Connect using HTML5 Gateway" Type="CyberArk.TransparentConnection.BooleanUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="Yes" Visible="Yes" Required="No" EnforceInDualControlRequest="No" />`
    );
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<ConnectionComponent Id="${escapeXmlAttr(state.ccId)}" FullScreen="Yes" Height="1080" Width="1920" EnableWindowScrollbar="No" EnableToolbars="No" DisplayName="${escapeXmlAttr(displayName)}" Type="CyberArk.PasswordVault.TransparentConnection.PSM.PSMConnectionComponent, CyberArk.PasswordVault.TransparentConnection.PSM">
  <ComponentParameters />
  <UserParameters>
${userParams.join("\n")}
  </UserParameters>
  <TargetSettings Protocol="HTTP" ClientApp="${state.browser}" ClientDispatcher="&quot;${folderVar}\\CyberArk.PSM.WebAppDispatcher.exe&quot; &quot;${folderVar}&quot;" ClientInvokeType="WebForm" ConnectionComponentInitTimeout="20000">
    <ClientSpecific>
      <Parameter Name="ActionTimeout" Value="${prod.actionTimeout}" />
      <Parameter Name="PageLoadTimeout" Value="${prod.pageLoadTimeout}" />
      <Parameter Name="WaitForElementActionableTimeout" Value="${prod.actionTimeout}" />
      <Parameter Name="BrowserDriverCommandTimeout" Value="60" />
      <Parameter Name="MinimizeBrowserWhenLoading" Value="Yes" />
      <Parameter Name="EnableTrace" Value="No" />
    </ClientSpecific>
    <LockAppWindow Enable="Yes" MainWindowClass="Chrome_WidgetWin_1" Timeout="20000" SearchWindowWaitTimeout="30" />
    <WebFormSettings LogonURL="${escapeXmlAttr(logonUrl)}" FormName="" SubmitButton="" WebFormFields="${wfAttr}" EnforceCertificateValidation="${state.enforceCert ? "Yes" : "No"}" />
    <Capabilities>
      <Capability Id="KeystrokesAudit" />
      <Capability Id="KeystrokesTextRecorder" />
    </Capabilities>
  </TargetSettings>
</ConnectionComponent>`;
}

function generateAccountJson() {
  const prod = PRODUCTS[state.productId];
  const props = {};
  if (prod.protocol !== "RDP") {
    props.Port = prod.defaultPort || "443";
  }
  if (state.logonDomain.trim()) {
    props.LogonDomain = state.logonDomain.trim();
  }
  const payload = {
    name: prod.accountName,
    address: state.primaryAddress,
    userName: state.username,
    platformId: state.platformId,
    safeName: state.safeName,
    secretType: "password",
    secret: "REPLACE_WITH_INITIAL_PASSWORD_THEN_ROTATE_VIA_CPM",
    platformAccountProperties: props,
    secretManagement: {
      automaticManagementEnabled: true,
    },
    remoteMachinesAccess: {
      remoteMachines: state.remoteHosts.join(";"),
      accessRestrictedToRemoteMachines: true,
    },
  };
  return JSON.stringify(payload, null, 2);
}

function generateApiCommands() {
  const prod = PRODUCTS[state.productId];
  const xmlName = `CC-${state.ccId}.xml`;
  const remoteStr = state.remoteHosts.join(";");
  const multiFlagPs = state.mode === "multi" ? ` \`\n    -RemoteMachines "${remoteStr}"` : "";
  const multiFlagPy = state.mode === "multi" ? ` \\\n    --remote-machines "${remoteStr}"` : "";

  return `# 1) PowerShell — Package XML, Import Connection Component, Link Platform & Onboard Account
.\\scripts\\Deploy-CyberArkDirect.ps1 \`
    -PvwaUrl "${state.pvwaUrl}" \`
    -XmlPath ".\\connectors\\${prod.folder}\\cyberark\\${xmlName}" \`
    -PlatformId "${state.platformId}" \`
    -SafeName "${state.safeName}" \`
    -AccountJsonPath ".\\connectors\\${prod.folder}\\cyberark\\account-sample.json" \`
    -TargetAddress "${state.primaryAddress}" \`
    -AccountUsername "${state.username}"${multiFlagPs}

# 2) Python 3 — Cross-platform CyberArk PVWA REST API Deployment
python3 scripts/deploy_cyberark_direct.py \\
    --pvwa-url "${state.pvwaUrl}" \\
    --username administrator \\
    --xml "connectors/${prod.folder}/cyberark/${xmlName}" \\
    --platform-id "${state.platformId}" \\
    --safe-name "${state.safeName}" \\
    --account-json "connectors/${prod.folder}/cyberark/account-sample.json" \\
    --target-address "${state.primaryAddress}" \\
    --account-username "${state.username}"${multiFlagPy}

# 3) Raw REST API Endpoint Reference (PVWA)
# POST ${state.pvwaUrl.replace(/\/$/, "")}/PasswordVault/API/Auth/CyberArk/Logon
# POST ${state.pvwaUrl.replace(/\/$/, "")}/PasswordVault/API/ConnectionComponents/Import/
# GET  ${state.pvwaUrl.replace(/\/$/, "")}/PasswordVault/API/Platforms/Targets?search=${encodeURIComponent(state.platformId)}
# PUT  ${state.pvwaUrl.replace(/\/$/, "")}/PasswordVault/API/Platforms/Targets/{NumericPlatformID}/PrivilegedSessionManagement/
# POST ${state.pvwaUrl.replace(/\/$/, "")}/PasswordVault/API/Accounts/`;
}

/* ============================================================================
 * UI Rendering & Event Wiring
 * ========================================================================== */
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove("show"), 2200);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label}`);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(`Copied ${label}`);
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadProduct(productId) {
  const prod = PRODUCTS[productId];
  state.productId = productId;
  state.primaryAddress = prod.primaryAddress;
  state.remoteHosts = [...prod.remoteHosts];
  state.ccId = state.mode === "multi" ? (prod.ccIdMulti || `${prod.ccIdBase}-MultiTarget`) : prod.ccIdBase;
  state.platformId = prod.platformId;
  state.safeName = prod.safeName;
  state.username = prod.username;
  state.logonDomain = prod.logonDomain;
  state.productOpts = {};
  for (const opt of prod.options) {
    state.productOpts[opt.key] = opt.default;
  }

  renderCatalog();
  syncFormFromState();
  renderProductOptions();
  renderOutputs();
}

function renderCatalog() {
  const container = document.getElementById("productList");
  container.innerHTML = "";
  Object.values(PRODUCTS).forEach((prod) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `product-btn${prod.id === state.productId ? " active" : ""}`;
    btn.innerHTML = `
      <div class="product-btn-head">
        <span class="product-name">${prod.name}</span>
        <span class="product-tag">${prod.shortTag}</span>
      </div>
      <span class="product-sub">${prod.subtitle}</span>
    `;
    btn.addEventListener("click", () => loadProduct(prod.id));
    container.appendChild(btn);
  });
}

function renderChips() {
  const container = document.getElementById("remoteHostsChips");
  container.innerHTML = "";
  state.remoteHosts.forEach((host, idx) => {
    const chip = document.createElement("span");
    chip.className = "host-chip";
    chip.innerHTML = `<span>${host}</span><button type="button" aria-label="Remove ${host}">&times;</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      state.remoteHosts.splice(idx, 1);
      renderChips();
      renderOutputs();
    });
    container.appendChild(chip);
  });
}

function renderProductOptions() {
  const prod = PRODUCTS[state.productId];
  const body = document.getElementById("productOptionsBody");
  body.innerHTML = "";
  prod.options.forEach((opt) => {
    const field = document.createElement("div");
    field.className = "field";
    const selectId = `prodOpt_${opt.key}`;
    field.innerHTML = `
      <label for="${selectId}">${opt.label}</label>
      <select id="${selectId}">
        ${opt.choices
          .map(
            (c) =>
              `<option value="${c.value}"${state.productOpts[opt.key] === c.value ? " selected" : ""}>${c.label}</option>`
          )
          .join("")}
      </select>
    `;
    field.querySelector("select").addEventListener("change", (e) => {
      state.productOpts[opt.key] = e.target.value;
      renderOutputs();
    });
    body.appendChild(field);
  });
}

function syncFormFromState() {
  const prod = PRODUCTS[state.productId];
  document.getElementById("selectedProductTitle").textContent = prod.name;
  document.getElementById("selectedProductDesc").textContent = prod.subtitle;

  document.getElementById("modeSingle").classList.toggle("active", state.mode === "single");
  document.getElementById("modeMulti").classList.toggle("active", state.mode === "multi");

  document.getElementById("inputPrimaryAddress").value = state.primaryAddress;
  document.getElementById("inputCcId").value = state.ccId;
  document.getElementById("inputPlatformId").value = state.platformId;
  document.getElementById("inputSafeName").value = state.safeName;
  document.getElementById("inputAccountUser").value = state.username;
  document.getElementById("inputLogonDomain").value = state.logonDomain;
  document.getElementById("inputPvwaUrl").value = state.pvwaUrl;
  document.getElementById("selectBrowser").value = state.browser;
  document.getElementById("selectArch").value = state.arch;
  document.getElementById("toggleHtml5").checked = state.allowHtml5;
  document.getElementById("toggleCertValidation").checked = state.enforceCert;

  renderChips();
}

function renderOutputs() {
  const prod = PRODUCTS[state.productId];
  const xml = generateXml();
  const wf = prod.buildWebFormFields(state).join("\n");
  const logonUrl = prod.buildLogonUrl(state);

  document.getElementById("previewLogonUrl").textContent = logonUrl;
  document.getElementById("xmlFilename").textContent = `CC-${state.ccId}.xml`;
  document.getElementById("wfCcPath").textContent = state.ccId;
  document.getElementById("policyPlatformName").textContent = state.platformId;

  document.getElementById("outputXml").textContent = xml;
  document.getElementById("outputWebform").textContent = wf;
  document.getElementById("outputAccountJson").textContent = generateAccountJson();
  document.getElementById("outputApiCmds").textContent = generateApiCommands();

  // Target device tab
  const alertBox = document.getElementById("targetAlertBox");
  alertBox.innerHTML = prod.alert
    ? `<div class="callout callout-warn"><strong>${prod.alert.title}</strong>${prod.alert.text}</div>`
    : "";

  const list = document.getElementById("targetChecklist");
  list.innerHTML = "";
  prod.checklist(state).forEach((item, idx) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="step-num">${idx + 1}</span>
      <div class="step-body">
        <strong>${item.title}</strong>
        <p>${item.body}</p>
      </div>
    `;
    list.appendChild(li);
  });

  document.getElementById("targetScriptName").textContent = prod.targetScriptName;
  document.getElementById("outputTargetScript").textContent = prod.buildTargetScript(state);
}

function bindEvents() {
  // Mode toggle
  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = PRODUCTS[state.productId];
      state.mode = btn.dataset.mode;
      state.ccId = state.mode === "multi" ? (prod.ccIdMulti || `${prod.ccIdBase}-MultiTarget`) : prod.ccIdBase;
      syncFormFromState();
      renderOutputs();
    });
  });

  // Add remote host chip
  const addHost = () => {
    const input = document.getElementById("inputAddHost");
    const val = input.value.trim();
    if (!val) return;
    if (!state.remoteHosts.includes(val)) {
      state.remoteHosts.push(val);
      renderChips();
      renderOutputs();
    }
    input.value = "";
  };
  document.getElementById("btnAddHost").addEventListener("click", addHost);
  document.getElementById("inputAddHost").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addHost();
    }
  });

  // Form bindings
  const bindInput = (id, key) => {
    document.getElementById(id).addEventListener("input", (e) => {
      state[key] = e.target.value;
      renderOutputs();
    });
  };
  bindInput("inputPrimaryAddress", "primaryAddress");
  bindInput("inputCcId", "ccId");
  bindInput("inputPlatformId", "platformId");
  bindInput("inputSafeName", "safeName");
  bindInput("inputAccountUser", "username");
  bindInput("inputLogonDomain", "logonDomain");
  bindInput("inputPvwaUrl", "pvwaUrl");

  document.getElementById("selectBrowser").addEventListener("change", (e) => {
    state.browser = e.target.value;
    renderOutputs();
  });
  document.getElementById("selectArch").addEventListener("change", (e) => {
    state.arch = e.target.value;
    renderOutputs();
  });
  document.getElementById("toggleHtml5").addEventListener("change", (e) => {
    state.allowHtml5 = e.target.checked;
    renderOutputs();
  });
  document.getElementById("toggleCertValidation").addEventListener("change", (e) => {
    state.enforceCert = e.target.checked;
    renderOutputs();
  });

  // Output tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  // Copy & Download actions
  document.getElementById("btnCopyXml").addEventListener("click", () => {
    copyText(document.getElementById("outputXml").textContent, `CC-${state.ccId}.xml`);
  });
  document.getElementById("btnDownloadXml").addEventListener("click", () => {
    const xml = document.getElementById("outputXml").textContent;
    downloadBlob(new Blob([xml], { type: "application/xml" }), `CC-${state.ccId}.xml`);
    showToast(`Downloaded CC-${state.ccId}.xml`);
  });
  document.getElementById("btnDownloadZip").addEventListener("click", () => {
    const xml = document.getElementById("outputXml").textContent;
    const zipBlob = createSingleFileZip(`CC-${state.ccId}.xml`, xml);
    downloadBlob(zipBlob, `${state.ccId}.zip`);
    showToast(`Downloaded ${state.ccId}.zip (ready for CyberArk Import API)`);
  });
  document.getElementById("btnCopyWebform").addEventListener("click", () => {
    copyText(document.getElementById("outputWebform").textContent, "WebFormFields");
  });
  document.getElementById("btnCopyAccountJson").addEventListener("click", () => {
    copyText(document.getElementById("outputAccountJson").textContent, "Account JSON");
  });
  document.getElementById("btnCopyApiCmds").addEventListener("click", () => {
    copyText(document.getElementById("outputApiCmds").textContent, "REST API Commands");
  });
  document.getElementById("btnCopyTargetScript").addEventListener("click", () => {
    copyText(document.getElementById("outputTargetScript").textContent, "Target API Prep Script");
  });
  document.getElementById("btnResetDefaults").addEventListener("click", () => {
    state.mode = "single";
    state.browser = "Chrome";
    state.arch = "64";
    state.allowHtml5 = true;
    state.enforceCert = false;
    state.pvwaUrl = "https://pvwa.corp.local";
    loadProduct(state.productId);
    showToast("Reset to product sample defaults");
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  loadProduct("vcenter");
});
