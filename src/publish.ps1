
$ErrorActionPreference = "Stop"

# ==========================================
# TINHGER - BUILD & PUBLISH
# ==========================================

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$frontend = Join-Path $root "frontend"
$backend = Join-Path $root "backend\LoveTogether.Api"

$project = Join-Path $backend "LoveTogether.Api.csproj"
$dist = Join-Path $frontend "dist"
$wwwroot = Join-Path $backend "wwwroot"

# Tao thu muc publish moi theo thoi gian
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss_fff"
$publish = Join-Path $root "publish_$timestamp"

Write-Host ""
Write-Host "==========================================" -ForegroundColor Magenta
Write-Host "       TINHGER BUILD & PUBLISH" -ForegroundColor Magenta
Write-Host "==========================================" -ForegroundColor Magenta
Write-Host ""

# ==========================================
# KIEM TRA SOURCE
# ==========================================

if (-not (Test-Path -LiteralPath $frontend -PathType Container)) {
    throw "Khong tim thay frontend: $frontend"
}

if (-not (Test-Path -LiteralPath $project -PathType Leaf)) {
    throw "Khong tim thay Backend project: $project"
}

# ==========================================
# [1/4] INSTALL FRONTEND
# ==========================================

Write-Host "[1/4] Install frontend packages..." -ForegroundColor Cyan

Push-Location $frontend

try {
    npm install

    if ($LASTEXITCODE -ne 0) {
        throw "npm install failed!"
    }

    # ==========================================
    # [2/4] BUILD VUE
    # ==========================================

    Write-Host ""
    Write-Host "[2/4] Build Vue production..." -ForegroundColor Cyan

    npm run build

    if ($LASTEXITCODE -ne 0) {
        throw "Vue build failed!"
    }
}
finally {
    Pop-Location
}

# Kiem tra frontend/dist
if (-not (Test-Path -LiteralPath $dist -PathType Container)) {
    throw "Khong tim thay dist. Vue build chua thanh cong."
}

if (-not (Test-Path -LiteralPath (Join-Path $dist "index.html") -PathType Leaf)) {
    throw "Khong tim thay dist/index.html."
}

Write-Host "Frontend build successfully!" -ForegroundColor Green

# ==========================================
# [3/4] COPY FE -> BE WWWROOT
# CHI THEM HOAC GHI DE - KHONG XOA FILE CU
# ==========================================

Write-Host ""
Write-Host "[3/4] Sync frontend/dist -> backend/wwwroot..." -ForegroundColor Cyan

# Dam bao thu muc wwwroot ton tai
if (-not (Test-Path -LiteralPath $wwwroot)) {
    New-Item `
        -ItemType Directory `
        -Path $wwwroot `
        -Force | Out-Null
}

# Bao ve thu muc uploads hien tai
$uploadsPath = Join-Path $wwwroot "uploads"

# Kiem tra source FE build
if (-not (Test-Path -LiteralPath $dist -PathType Container)) {
    throw "Khong tim thay frontend/dist"
}

# CHI COPY - KHONG XOA wwwroot
# /E    : Copy ca thu muc con
# /R:2  : Thu lai 2 lan neu loi
# /W:1  : Cho 1 giay giua cac lan thu
# /XD   : Khong copy thu muc uploads tu FE
# KHONG dung /MIR hay /PURGE vi chung co the xoa file

robocopy $dist $wwwroot /E /R:2 /W:1 /XD $uploadsPath (Join-Path $dist "uploads")

$copyExitCode = $LASTEXITCODE

# Robocopy: 0-7 la cac trang thai khong co loi copy nghiem trong
if ($copyExitCode -ge 8) {
    throw "Copy frontend that bai. Robocopy exit code: $copyExitCode"
}

Write-Host ""
Write-Host "Frontend copied successfully!" -ForegroundColor Green
Write-Host "wwwroot: only add or overwrite files." -ForegroundColor Green
Write-Host "uploads: preserved." -ForegroundColor Green

# ==========================================
# [4/4] PUBLISH ASP.NET CORE
# ==========================================

Write-Host ""
Write-Host "[4/4] Publish ASP.NET Core..." -ForegroundColor Cyan

# Tao thu muc publish moi
# Khong can xoa publish cu dang bi khoa DLL

if (Test-Path -LiteralPath $publish) {
    throw "Publish folder already exists: $publish"
}

dotnet publish $project `
    -c Release `
    -o $publish

if ($LASTEXITCODE -ne 0) {
    throw "ASP.NET Core publish failed!"
}

# Kiem tra DLL sau publish
$apiDll = Join-Path $publish "LoveTogether.Api.dll"

if (-not (Test-Path -LiteralPath $apiDll -PathType Leaf)) {
    throw "Publish failed: LoveTogether.Api.dll not found."
}

# ==========================================
# SUCCESS
# ==========================================

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "       PUBLISH SUCCESSFULLY!" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green

Write-Host ""
Write-Host "Publish folder:" -ForegroundColor Yellow
Write-Host $publish -ForegroundColor White

Write-Host ""
Write-Host "Ready for IIS deployment." -ForegroundColor Cyan
Write-Host "IMPORTANT: Preserve uploads on IIS server." -ForegroundColor Yellow
Write-Host ""
