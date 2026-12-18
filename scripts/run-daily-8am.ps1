$ErrorActionPreference = "Continue"
$ProjectDir = "C:\Users\kyoun\news-reels-studio"
Set-Location $ProjectDir

$LogDir = Join-Path $ProjectDir "data\logs"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$DateStamp = (Get-Date).ToString("yyyy-MM-dd")
$LogFile = Join-Path $LogDir "daily-$DateStamp.log"

$Header = "`n========== News Reels Studio Daily 8AM Job ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) ==========`n"
Add-Content -Path $LogFile -Value $Header -Encoding UTF8

& npm run daily:upload *>> $LogFile
$ExitCode = $LASTEXITCODE

Add-Content -Path $LogFile -Value "`n========== Finished (ExitCode=$ExitCode, $(Get-Date -Format 'HH:mm:ss')) ==========`n" -Encoding UTF8
exit $ExitCode
