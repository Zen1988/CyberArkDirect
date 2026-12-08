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
  const logonUrl = prod.buildLogonUrl(state);
  const wfLines = prod.buildWebFormFields(state);
  const wfAttr = escapeXmlAttr(wfLines.join("\n"));
  const folderVar = state.arch === "32" ? "{PSMComponentsFolder32}" : "{PSMComponentsFolder}";
  const displayName =
    state.mode === "multi" ? `${prod.displayName.replace(" (HTTPS)", "")} (Select Target)` : prod.displayName;

  const userParams = [];
  if (state.mode === "multi") {
    userParams.push(
      `    <Parameter Name="PSMRemoteMachine" DisplayName="${escapeXmlAttr(prod.remoteMachineLabel)}" Type="CyberArk.TransparentConnection.RemoteMachineUserParameter, CyberArk.PasswordVault.TransparentConnection" Value="" Visible="Yes" Required="Yes" EnforceInDualControlRequest="No" />`
    );
  }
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
  const props = { Port: "443" };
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
  state.ccId = state.mode === "multi" ? `${prod.ccIdBase}-MultiTarget` : prod.ccIdBase;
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
      state.ccId = state.mode === "multi" ? `${prod.ccIdBase}-MultiTarget` : prod.ccIdBase;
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
