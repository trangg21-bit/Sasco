param(
    [string]$SdkRoot = (Join-Path $PSScriptRoot '..\..\.local\accessis-sdk\test'),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'dist')
)
$ErrorActionPreference = 'Stop'
$sdk = (Resolve-Path -LiteralPath $SdkRoot).Path
if (-not (Test-Path -LiteralPath (Join-Path $sdk 'Bin\VideoOCR.dll'))) { throw 'SdkRoot must contain Bin\VideoOCR.dll from the Access-IS x64 SDK.' }
dotnet publish (Join-Path $PSScriptRoot 'PassportReader.csproj') -c Release -r win-x64 --self-contained true -o $OutputDirectory
if ($LASTEXITCODE -ne 0) { throw 'Passport Reader publish failed.' }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Install.ps1') -Destination $OutputDirectory -Force
$destination = Join-Path $OutputDirectory 'sdk'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
Copy-Item -Path (Join-Path $sdk 'Bin\*.dll') -Destination $destination -Force
Copy-Item -LiteralPath (Join-Path $sdk 'License') -Destination (Join-Path $OutputDirectory 'Access-IS-License') -Recurse -Force
$dataRoot = Join-Path (Split-Path $sdk -Parent) 'Access-IS\DocumentReader'
if (Test-Path -LiteralPath $dataRoot) {
    foreach ($name in @('Data', 'DataHAAR', 'certificates')) {
        Copy-Item -LiteralPath (Join-Path $dataRoot $name) -Destination $destination -Recurse -Force
    }
}
# Disable diagnostic payload logging in the bundled defaults.
$loggerPath = Join-Path $destination 'Data\AccessISLogger.xml'
if (Test-Path -LiteralPath $loggerPath) {
    [xml]$loggerConfig = Get-Content -LiteralPath $loggerPath -Raw
    foreach ($setting in $loggerConfig.SelectNodes('//LoggerSettings/Parameter')) {
        if ($setting.name -match 'Logging$|LogLevel$|LoggingLevel$|^Log$|^DebugViewOutput$') { $setting.value = '0' }
    }
    $loggerConfig.Save($loggerPath)
}
Write-Host "Built: $OutputDirectory\PassportReader.exe"
