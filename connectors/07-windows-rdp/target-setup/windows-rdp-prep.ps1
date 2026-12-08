<#
.SYNOPSIS
    Prepares a target Windows Server for zero-password CyberArk PSM-RDP direct launch.

.DESCRIPTION
    Run as Administrator on target Windows Server (or apply the equivalent GPO across an OU):
      1. Enables Remote Desktop (fDenyTSConnections = 0) and Network Level Authentication (NLA = 1).
      2. Disables "Always prompt for password upon connection" (fPromptForPassword = 0) so
         CyberArk PSM credential injection lands directly on the desktop without re-prompting.
      3. Restricts Windows Firewall inbound TCP 3389 strictly to CyberArk PSM Server IP(s).
      4. Optionally adds the vaulted admin user/group to "Remote Desktop Users" or "Administrators".

.EXAMPLE
    .\windows-rdp-prep.ps1 -PsmServerIps @("10.50.10.20", "10.50.10.21") -GrantRdpPrincipal "CORP\svc-win-serveradmin"
#>

[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)]
    [string[]]$PsmServerIps,

    [int]$RdpPort = 3389,

    [string]$GrantRdpPrincipal
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Write-Host "[1/4] Enabling Remote Desktop & Network Level Authentication (NLA)..." -ForegroundColor Cyan
if ($PSCmdlet.ShouldProcess("Target Windows Server", "Enable RDP + NLA")) {
    Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server" -Name "fDenyTSConnections" -Value 0 -Type DWord
    Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp" -Name "UserAuthentication" -Value 1 -Type DWord
}

Write-Host "[2/4] Ensuring 'Always prompt for password upon connection' is DISABLED (critical for zero-password PSM-RDP)..." -ForegroundColor Cyan
$tsPolicyPath = "HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\Terminal Services"
if (-not (Test-Path $tsPolicyPath)) {
    New-Item -Path $tsPolicyPath -Force | Out-Null
}
if ($PSCmdlet.ShouldProcess($tsPolicyPath, "Set fPromptForPassword = 0")) {
    Set-ItemProperty -Path $tsPolicyPath -Name "fPromptForPassword" -Value 0 -Type DWord
    Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp" -Name "fPromptForPassword" -Value 0 -Type DWord
}

Write-Host "[3/4] Scoping Windows Firewall inbound TCP/$RdpPort strictly to CyberArk PSM Server IPs: $($PsmServerIps -join ', ')..." -ForegroundColor Cyan
$ruleName = "CyberArk-PSM-RDP-Inbound"
if ($PSCmdlet.ShouldProcess("Windows Defender Firewall", "Create/Update $ruleName")) {
    $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    if ($existing) { Remove-NetFirewallRule -DisplayName $ruleName }
    New-NetFirewallRule `
        -DisplayName $ruleName `
        -Direction Inbound `
        -Action Allow `
        -Protocol TCP `
        -LocalPort $RdpPort `
        -RemoteAddress $PsmServerIps `
        -Profile Domain,Private | Out-Null

    Write-Host "      [TIP] Once PSM-RDP is verified, disable generic 'Remote Desktop - User Mode (TCP-In)' rules so users cannot bypass CyberArk!" -ForegroundColor Yellow
}

if (-not [string]::IsNullOrWhiteSpace($GrantRdpPrincipal)) {
    Write-Host "[4/4] Ensuring '$GrantRdpPrincipal' is a member of 'Remote Desktop Users'..." -ForegroundColor Cyan
    if ($PSCmdlet.ShouldProcess("Remote Desktop Users", "Add $GrantRdpPrincipal")) {
        $members = Get-LocalGroupMember -Group "Remote Desktop Users" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name
        if ($members -notcontains $GrantRdpPrincipal) {
            Add-LocalGroupMember -Group "Remote Desktop Users" -Member $GrantRdpPrincipal
        }
    }
} else {
    Write-Host "[4/4] Skipped local group membership (pass -GrantRdpPrincipal 'DOMAIN\UserOrGroup' if needed)." -ForegroundColor Gray
}

Write-Host "[OK] Target Windows Server is ready for zero-password CyberArk PSM-RDP." -ForegroundColor Green
