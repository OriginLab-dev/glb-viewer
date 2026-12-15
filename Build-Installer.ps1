param(
  [Parameter(Mandatory = $true)][string]$NodeExe,
  [Parameter(Mandatory = $true)][string]$NodeLicense
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = $PSScriptRoot
$app = Join-Path $root 'app'
$output = Join-Path $root 'build'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$runtime = (Resolve-Path -LiteralPath $NodeExe).Path
$license = (Resolve-Path -LiteralPath $NodeLicense).Path
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
  throw 'The 64-bit .NET Framework C# compiler was not found.'
}

New-Item -Path $output -ItemType Directory -Force | Out-Null
$archive = Join-Path $output ("payload-" + [Guid]::NewGuid().ToString('N') + '.zip')
$installer = Join-Path $output 'GLB-Viewer-Setup-x64.exe'

try {
  $zip = [IO.Compression.ZipFile]::Open($archive, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($file in Get-ChildItem -LiteralPath $app -File -Recurse) {
      $entry = $file.FullName.Substring($app.Length + 1).Replace('\','/')
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $entry) | Out-Null
    }
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $runtime, 'node.exe') | Out-Null
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $license, 'NODE-LICENSE.txt') | Out-Null
  } finally {
    $zip.Dispose()
  }

  $compile = @('/nologo', '/target:winexe', '/platform:x64', "/out:$installer",
    '/reference:System.Windows.Forms.dll', '/reference:System.IO.Compression.dll',
    '/reference:System.IO.Compression.FileSystem.dll', "/resource:$archive,viewer-package.zip",
    (Join-Path $root 'installer\Setup.cs'))
  & $compiler @compile
  if ($LASTEXITCODE -ne 0) { throw 'The installer did not compile.' }

  $digest = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
  Set-Content -Encoding ascii -LiteralPath (Join-Path $output 'SHA256SUMS.txt') -Value "$digest  GLB-Viewer-Setup-x64.exe"
  Write-Output $installer
} finally {
  if (Test-Path -LiteralPath $archive -PathType Leaf) { Remove-Item -LiteralPath $archive }
}
