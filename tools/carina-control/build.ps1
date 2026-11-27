$ErrorActionPreference = 'Stop'
$carinaRoot = $PSScriptRoot
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) { throw '.NET Framework 4.x compiler is required on Windows.' }
$output = Join-Path $carinaRoot 'dist'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$carinaSource = Join-Path $carinaRoot 'CarinaControl.cs'
$carinaExe = Join-Path $output 'CarinaControl.exe'
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Management.dll "/out:$carinaExe" $carinaSource (Join-Path $carinaRoot 'ConnectionDiscovery.cs')
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
$carinaTest = Start-Process -FilePath $carinaExe -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($carinaTest.ExitCode -ne 0) { throw 'Protocol self-test failed.' }
Write-Output "Built and self-test passed: $carinaExe"

# Copy to user's Downloads\Carina-Control
$userTargetDir = "C:\Users\huyna\Downloads\Carina-Control"
if (Test-Path -LiteralPath $userTargetDir) {
    Copy-Item -Path $carinaExe -Destination (Join-Path $userTargetDir "CarinaControl.exe") -Force
    Copy-Item -Path (Join-Path $carinaRoot "README.md") -Destination (Join-Path $userTargetDir "README.md") -Force
    Write-Output "Copied to: $(Join-Path $userTargetDir 'CarinaControl.exe')"
}
