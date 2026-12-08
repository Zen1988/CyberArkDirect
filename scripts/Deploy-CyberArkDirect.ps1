<#
.SYNOPSIS
    Deploys a CyberArkDirect PSM Web Connection Component via CyberArk PVWA REST API.

.DESCRIPTION
    1. Packages a Connection Component XML (CC-*.xml) into an importable ZIP archive.
    2. Authenticates to CyberArk PVWA REST API (/PasswordVault/API/Auth/<AuthType>/Logon).
    3. Imports the Connection Component via POST /PasswordVault/API/ConnectionComponents/Import/.
    4. Optionally attaches and enables the Connection Component on a Target Platform.
    5. Optionally onboards the sample Vault account (with Address and/or RemoteMachines dropdown).

.EXAMPLE
    .\scripts\Deploy-CyberArkDirect.ps1 `
        -PvwaUrl "https://pvwa.corp.local" `
        -XmlPath ".\connectors\01-vmware-vcenter\cyberark\CC-PSM-vCenterWeb.xml" `
        -PlatformId "VMware-vCenter-Web" `
        -AccountJsonPath ".\connectors\01-vmware-vcenter\cyberark\account-sample.json" `
        -TargetAddress "vcenter-prod-01.corp.local"
#>

[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)]
    [string]$PvwaUrl,

    [Parameter(Mandatory)]
    [ValidateScript({ Test-Path $_ })]
    [string]$XmlPath,

    [ValidateSet("CyberArk", "LDAP", "RADIUS", "Windows")]
    [string]$AuthType = "CyberArk",

    [PSCredential]$Credential,

    [string]$PlatformId,

    [string]$AccountJsonPath,

    [string]$SafeName,

    [string]$TargetAddress,

    [string]$RemoteMachines,

    [string]$AccountUsername,

    [switch]$SkipCertificateCheck
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$BaseUrl = $PvwaUrl.TrimEnd("/")

# Optional TLS bypass for lab environments with self-signed certificates
if ($SkipCertificateCheck) {
    if ($PSVersionTable.PSVersion.Major -lt 6) {
        Add-Type @"
using System.Net;
using System.Security.Cryptography.X509Certificates;
public class TrustAllCertsPolicy : ICertificatePolicy {
    public bool CheckValidationResult(ServicePoint sp, X509Certificate cert, WebRequest req, int problem) { return true; }
}
"@
        [System.Net.ServicePointManager]::CertificatePolicy = New-Object TrustAllCertsPolicy
    }
}

function Invoke-PvwaRest {
    param(
        [string]$Method,
        [string]$Path,
        [object]$Body,
        [hashtable]$Headers
    )
    $params = @{
        Method      = $Method
        Uri         = "$BaseUrl$Path"
        ContentType = "application/json"
        Headers     = $Headers
    }
    if ($null -ne $Body) {
        $params["Body"] = ($Body | ConvertTo-Json -Depth 10)
    }
    if ($SkipCertificateCheck -and $PSVersionTable.PSVersion.Major -ge 6) {
        $params["SkipCertificateCheck"] = $true
    }
    Invoke-RestMethod @params
}

# 1. Validate XML & extract Connection Component ID
[xml]$ccXml = Get-Content -Path $XmlPath -Raw
$ccId = $ccXml.ConnectionComponent.Id
if ([string]::IsNullOrWhiteSpace($ccId)) {
    throw "Unable to read ConnectionComponent/@Id from $XmlPath"
}
Write-Host "[INFO] Validated Connection Component: $ccId" -ForegroundColor Cyan

# 2. Build ZIP archive in temp folder with root entry CC-<Id>.xml
$tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("cyberarkdirect-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tempDir | Out-Null
$stagedXml = Join-Path $tempDir "CC-$ccId.xml"
$zipPath = Join-Path $tempDir "$ccId.zip"
Copy-Item -Path $XmlPath -Destination $stagedXml
Compress-Archive -Path $stagedXml -DestinationPath $zipPath -Force
$zipBytes = [System.IO.File]::ReadAllBytes($zipPath)
$base64Zip = [System.Convert]::ToBase64String($zipBytes)

if (-not $Credential) {
    $Credential = Get-Credential -Message "Enter CyberArk PVWA Admin credentials"
}

$authBody = @{
    username          = $Credential.UserName
    password          = $Credential.GetNetworkCredential().Password
    concurrentSession = $true
}

$token = $null
try {
    if ($PSCmdlet.ShouldProcess($BaseUrl, "Authenticate & import $ccId")) {
        # 3. Logon
        $token = Invoke-PvwaRest -Method POST -Path "/PasswordVault/API/Auth/$AuthType/Logon" -Body $authBody -Headers @{}
        $headers = @{ Authorization = $token }
        Write-Host "[OK] Authenticated to CyberArk PVWA." -ForegroundColor Green

        # 4. Import Connection Component
        $importResp = Invoke-PvwaRest -Method POST -Path "/PasswordVault/API/ConnectionComponents/Import/" -Body @{ ImportFile = $base64Zip } -Headers $headers
        Write-Host "[OK] Imported Connection Component ID: $($importResp.ConnectionComponentID)" -ForegroundColor Green

        # 5. Optional: Attach to Target Platform
        if (-not [string]::IsNullOrWhiteSpace($PlatformId)) {
            $encodedPlatform = [System.Uri]::EscapeDataString($PlatformId)
            $targetPlatforms = Invoke-PvwaRest -Method GET -Path "/PasswordVault/API/Platforms/Targets?search=$encodedPlatform" -Headers $headers
            $platform = $targetPlatforms.Platforms | Where-Object { $_.PlatformID -eq $PlatformId } | Select-Object -First 1
            if (-not $platform) {
                throw "Target Platform '$PlatformId' not found in PVWA."
            }
            $numericId = $platform.ID
            $psmPolicy = Invoke-PvwaRest -Method GET -Path "/PasswordVault/API/Platforms/Targets/$numericId/PrivilegedSessionManagement/" -Headers $headers

            $existing = $psmPolicy.PSMConnectors | Where-Object { $_.PSMConnectorID -eq $ccId }
            if ($existing) {
                $existing.Enabled = $true
            } else {
                $psmPolicy.PSMConnectors += [PSCustomObject]@{
                    PSMConnectorID = $ccId
                    Enabled        = $true
                }
            }
            Invoke-PvwaRest -Method PUT -Path "/PasswordVault/API/Platforms/Targets/$numericId/PrivilegedSessionManagement/" -Body $psmPolicy -Headers $headers | Out-Null
            Write-Host "[OK] Enabled '$ccId' on Platform '$PlatformId' (ID=$numericId)." -ForegroundColor Green
        }

        # 6. Optional: Onboard sample account
        if (-not [string]::IsNullOrWhiteSpace($AccountJsonPath)) {
            $acct = Get-Content -Path $AccountJsonPath -Raw | ConvertFrom-Json
            if ($SafeName)        { $acct.safeName = $SafeName }
            if ($PlatformId)      { $acct.platformId = $PlatformId }
            if ($TargetAddress)   { $acct.address = $TargetAddress }
            if ($AccountUsername) { $acct.userName = $AccountUsername }
            if ($RemoteMachines)  {
                $acct.remoteMachinesAccess.remoteMachines = $RemoteMachines
                $acct.remoteMachinesAccess.accessRestrictedToRemoteMachines = $true
            }
            if ([string]::IsNullOrWhiteSpace($acct.secret) -or $acct.secret -eq "REPLACE_WITH_INITIAL_PASSWORD_THEN_ROTATE_VIA_CPM") {
                $secureSecret = Read-Host -Prompt "Initial target password for vaulted account '$($acct.userName)'" -AsSecureString
                $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureSecret)
                try { $acct.secret = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) } finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
            }
            $created = Invoke-PvwaRest -Method POST -Path "/PasswordVault/API/Accounts/" -Body $acct -Headers $headers
            Write-Host "[OK] Onboarded Account ID=$($created.id) in Safe '$($created.safeName)'." -ForegroundColor Green
        }
    }
}
finally {
    if ($token) {
        try {
            Invoke-PvwaRest -Method POST -Path "/PasswordVault/API/Auth/Logoff" -Body @{} -Headers @{ Authorization = $token } | Out-Null
            Write-Host "[OK] Logged off from CyberArk PVWA." -ForegroundColor Green
        } catch { }
    }
    Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
}
