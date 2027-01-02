# Brings this folder up to the latest WordTrail release. Your saved words live in Chrome, not in this
# folder, so they are not touched. Run it by double-clicking update.cmd.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$here = $PSScriptRoot
$repo = 'Mohamed-Ahmed-65/wordtrail'

function Read-Version($folder) {
  $manifest = Get-Content -Raw -Encoding UTF8 (Join-Path $folder 'manifest.json') | ConvertFrom-Json
  if ($manifest.name -ne 'WordTrail') { throw 'This folder is not WordTrail.' }
  [version]$manifest.version
}

$temp = Join-Path ([IO.Path]::GetTempPath()) ('wordtrail-' + [guid]::NewGuid().ToString('N'))
try {
  # A developer's copy is updated with git; copying a release over it would undo their work.
  if (Test-Path (Join-Path (Split-Path $here -Parent) '.git')) { throw 'This is a git copy of the project. Use "git pull" instead.' }
  $mine = Read-Version $here
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'wordtrail-update' }
  $latest = [version]($release.tag_name -replace '^v', '')
  if ($latest -le $mine) { Write-Host "You already have the latest version ($mine)."; return }

  $asset = $release.assets | Where-Object { $_.name -like '*.zip' } | Select-Object -First 1
  if (-not $asset -or $asset.browser_download_url -notlike "https://github.com/$repo/releases/download/*") { throw 'The release has no ZIP file.' }
  New-Item -ItemType Directory -Path $temp | Out-Null
  $zip = Join-Path $temp 'release.zip'
  Write-Host "Downloading version $latest ..."
  Invoke-WebRequest $asset.browser_download_url -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath (Join-Path $temp 'files')
  $new = Join-Path $temp 'files/wordtrail'
  if ((Read-Version $new) -ne $latest) { throw 'The ZIP does not hold the version it says.' }

  Copy-Item -Path (Join-Path $new '*') -Destination $here -Recurse -Force
  Write-Host ''
  Write-Host "Updated from $mine to $latest." -ForegroundColor Green
  Write-Host 'Now open WordTrail: press "Reload the extension" on its page, or the reload arrow on chrome://extensions.'
  Write-Host 'Then reload any open YouTube tab.'
}
catch {
  Write-Host ''
  Write-Host "Not updated: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
  if (Test-Path $temp) { Remove-Item -Recurse -Force $temp }
}
