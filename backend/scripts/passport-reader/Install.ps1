param(
    [Parameter(Mandatory)][string[]]$Origin,
    [ValidateRange(1024, 65535)][int]$Port = 18765
)
$ErrorActionPreference = 'Stop'
foreach ($file in @('node.exe', 'index.cjs', 'passport_sdk.node', 'StartHidden.vbs')) {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $file) -PathType Leaf)) {
        throw 'Keep Install.ps1 in the packaged passport reader folder.'
    }
}
$origins = foreach ($value in $Origin) {
    $uri = [Uri]$value
    if (-not $uri.IsAbsoluteUri -or $uri.Scheme -notin @('http', 'https') -or $uri.AbsolutePath -ne '/' -or $uri.Query -or $uri.Fragment -or $uri.UserInfo) {
        throw 'Provide a SASCO website origin including scheme and port when applicable.'
    }
    $uri.GetLeftPart([UriPartial]::Authority)
}
$settings = @{ port = $Port; origins = @($origins | Select-Object -Unique) }
$settings | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $PSScriptRoot 'settings.json') -Encoding utf8

$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$launcher = Join-Path $PSScriptRoot 'StartHidden.vbs'
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
New-Item -Path $runKey -Force | Out-Null
New-ItemProperty -LiteralPath $runKey -Name 'SascoPassportReader' `
    -Value ('"{0}" //B "{1}"' -f $wscript, $launcher) -PropertyType String -Force | Out-Null
Write-Host 'SASCO Passport Reader will start in the background at the next Windows sign-in.'
