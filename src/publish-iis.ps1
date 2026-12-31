$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontend = Join-Path $root "frontend"
$backend = Join-Path $root "backend\LoveTogether.Api"
$backendProject = Join-Path $backend "LoveTogether.Api.csproj"
$wwwroot = Join-Path $backend "wwwroot"
$publish = Join-Path $root "publish"

function Assert-Exists([string]$path, [string]$label) {
    if (-not (Test-Path $path)) {
        throw "$label không tồn tại: $path"
    }
}

function Assert-LastExitCode([string]$commandName) {
    if ($LASTEXITCODE -ne 0) {
        throw "$commandName thất bại. Exit code: $LASTEXITCODE"
    }
}

Assert-Exists $frontend "Frontend folder"
Assert-Exists $backendProject "Backend project"

Write-Host "[1/5] Cài package frontend..." -ForegroundColor Cyan
Push-Location $frontend
try {
    $packageLock = Join-Path $frontend "package-lock.json"
    if (Test-Path $packageLock) {
        npm ci
        Assert-LastExitCode "npm ci"
    }
    else {
        npm install
        Assert-LastExitCode "npm install"
    }

    Write-Host "[2/5] Build Vue production..." -ForegroundColor Cyan
    npm run build
    Assert-LastExitCode "npm run build"
}
finally {
    Pop-Location
}

$dist = Join-Path $frontend "dist"
Assert-Exists $dist "Frontend dist"

# Web Push/PWA bắt buộc các file này phải xuất hiện ở root của dist.
$requiredFrontendFiles = @(
    "index.html",
    "sw.js",
    "manifest.webmanifest",
    "icons\apple-touch-icon.png",
    "icons\icon-192.png",
    "icons\icon-512.png"
)

foreach ($relativePath in $requiredFrontendFiles) {
    Assert-Exists (Join-Path $dist $relativePath) "Frontend build file '$relativePath'"
}

Write-Host "[3/5] Copy frontend/dist -> backend/wwwroot..." -ForegroundColor Cyan
if (Test-Path $wwwroot) {
    Remove-Item $wwwroot -Recurse -Force
}
New-Item -ItemType Directory -Path $wwwroot -Force | Out-Null
Copy-Item (Join-Path $dist "*") $wwwroot -Recurse -Force

Write-Host "[4/5] Restore + publish ASP.NET Core..." -ForegroundColor Cyan
if (Test-Path $publish) {
    Remove-Item $publish -Recurse -Force
}

dotnet restore $backendProject
Assert-LastExitCode "dotnet restore"

dotnet publish $backendProject -c Release -o $publish --no-restore
Assert-LastExitCode "dotnet publish"

Write-Host "[5/5] Kiểm tra package IIS/PWA..." -ForegroundColor Cyan
$requiredPublishFiles = @(
    "web.config",
    "LoveTogether.Api.dll",
    "wwwroot\index.html",
    "wwwroot\sw.js",
    "wwwroot\manifest.webmanifest",
    "wwwroot\icons\apple-touch-icon.png",
    "wwwroot\icons\icon-192.png",
    "wwwroot\icons\icon-512.png"
)

foreach ($relativePath in $requiredPublishFiles) {
    Assert-Exists (Join-Path $publish $relativePath) "Publish file '$relativePath'"
}

Write-Host ""
Write-Host "Hoàn thành: $publish" -ForegroundColor Green
Write-Host "IIS phải trỏ Physical Path vào chính thư mục publish này (hoặc bản copy của nó)." -ForegroundColor Green
Write-Host "Lưu ý: không xoá wwwroot/uploads trên server khi deploy nếu muốn giữ avatar/background/nhạc đã upload." -ForegroundColor Yellow
