param(
    [Parameter(Mandatory)][string]$SdkRoot,
    [Parameter(Mandatory)][string]$NodeHeaders,
    [string]$NodeLicense,
    [string]$OutputDirectory,
    [string]$Zig = 'zig'
)
$ErrorActionPreference = 'Stop'
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $PSScriptRoot 'dist' }
if ((node -p 'process.platform + process.arch') -ne 'win32x64') { throw 'Use Node.js x64 on Windows to package the reader.' }
$nodeExecutable = node -p 'process.execPath'
if (-not $NodeLicense) { $NodeLicense = Join-Path (Split-Path $nodeExecutable -Parent) 'LICENSE' }
$sdk = (Resolve-Path -LiteralPath $SdkRoot).Path
$headers = (Resolve-Path -LiteralPath $NodeHeaders).Path
$nodeInclude = Join-Path $headers 'include\node'
$nodeLibrary = Join-Path $headers 'x64\node.lib'
$sdkInclude = Join-Path $sdk 'Includes'
$dataRoot = Join-Path (Split-Path $sdk -Parent) 'Access-IS\DocumentReader'
foreach ($requiredFile in @(
    (Join-Path $sdk 'Bin\VideoOCR.dll'), (Join-Path $sdkInclude 'VideoOCR.h'),
    (Join-Path $nodeInclude 'node_api.h'), $nodeLibrary, $NodeLicense
)) {
    if (-not (Test-Path -LiteralPath $requiredFile -PathType Leaf)) { throw "Missing build input: $requiredFile" }
}
$output = New-Item -ItemType Directory -Path $OutputDirectory -Force
$destination = New-Item -ItemType Directory -Path (Join-Path $output.FullName 'sdk') -Force
$addon = Join-Path $output.FullName 'passport_sdk.node'
& $Zig c++ -shared -target x86_64-windows-gnu -O2 -DNAPI_VERSION=8 -DWIN32_LEAN_AND_MEAN '-DNODE_GYP_MODULE_NAME=passport_sdk' `
    -I $nodeInclude -I $sdkInclude (Join-Path $PSScriptRoot 'native\passport-sdk.cc') $nodeLibrary -lole32 -loleaut32 -luser32 '-o' $addon
if ($LASTEXITCODE -ne 0) { throw 'Passport reader native build failed.' }

foreach ($file in @('index.cjs', 'reader.cjs', 'http.cjs', 'Install.ps1', 'StartHidden.vbs', 'README.md')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $output.FullName -Force
}
Copy-Item -LiteralPath $nodeExecutable -Destination (Join-Path $output.FullName 'node.exe') -Force
Copy-Item -LiteralPath $NodeLicense -Destination (Join-Path $output.FullName 'Node-LICENSE.txt') -Force
Copy-Item -Path (Join-Path $sdk 'Bin\*.dll') -Destination $destination.FullName -Force
$licenses = New-Item -ItemType Directory -Path (Join-Path $output.FullName 'Access-IS-License') -Force
Copy-Item -Path (Join-Path $sdk 'License\*') -Destination $licenses.FullName -Recurse -Force
foreach ($name in @('Data', 'DataHAAR', 'certificates')) {
    $dataDestination = New-Item -ItemType Directory -Path (Join-Path $destination.FullName $name) -Force
    Copy-Item -Path (Join-Path (Join-Path $dataRoot $name) '*') -Destination $dataDestination.FullName -Recurse -Force
}

# Disable SDK diagnostics in the packaged defaults. An existing SDK config is preserved at startup.
$loggerPath = Join-Path $destination.FullName 'Data\AccessISLogger.xml'
if (Test-Path -LiteralPath $loggerPath) {
    [xml]$loggerConfig = Get-Content -LiteralPath $loggerPath -Raw
    foreach ($setting in $loggerConfig.SelectNodes('//LoggerSettings/Parameter')) {
        if ($setting.name -match 'Logging$|LogLevel$|LoggingLevel$|^Log$|^DebugViewOutput$') { $setting.value = '0' }
    }
    $loggerConfig.Save($loggerPath)
}
Write-Host "Built: $($output.FullName)"
