param([string]$Origin = 'http://localhost:5173')
$ErrorActionPreference = 'Stop'
$executable = Join-Path $PSScriptRoot 'PassportReader.exe'
if (-not (Test-Path -LiteralPath $executable)) { throw 'Keep Install.ps1 in the packaged Passport Reader folder.' }
$originUri = [Uri]$Origin
if (-not $originUri.IsAbsoluteUri -or $originUri.Scheme -notin @('http','https') -or $originUri.AbsolutePath -ne '/' -or $originUri.Query -or $originUri.Fragment -or $originUri.UserInfo) { throw 'Origin must be a site origin, for example https://sasco.example.com.' }
$originValue = $originUri.GetLeftPart([UriPartial]::Authority)
$settingsFile = Join-Path $PSScriptRoot 'appsettings.json'
$origins = @('http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:8080', 'http://127.0.0.1:8080', $originValue)
if (Test-Path -LiteralPath $settingsFile) {
    $settings = Get-Content -LiteralPath $settingsFile -Raw | ConvertFrom-Json
    if ($settings.origins) { $origins += $settings.origins.Split(';') }
}
@{ origins = ($origins | Select-Object -Unique) -join ';' } | ConvertTo-Json | Set-Content -LiteralPath $settingsFile -Encoding utf8
# Register for this Windows user only; no admin, driver installation or startup service.
$protocolKey = 'HKCU:\Software\Classes\sasco-passport'
New-Item -Path $protocolKey -Force | Out-Null
Set-Item -LiteralPath $protocolKey -Value 'URL:SASCO Passport Reader'
New-ItemProperty -LiteralPath $protocolKey -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
$commandKey = Join-Path $protocolKey 'shell\open\command'
New-Item -Path $commandKey -Force | Out-Null
Set-Item -LiteralPath $commandKey -Value ('"{0}" --launch "%1"' -f $executable)
Write-Host 'SASCO Passport Reader installed. Click Quet ho chieu in SASCO to open it automatically.'
