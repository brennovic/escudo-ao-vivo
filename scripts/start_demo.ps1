<#
.SYNOPSIS
    Sobe o protótipo Veraz Jovem localmente em modo offline (backend do lab em 127.0.0.1:8000 + frontend).
.DESCRIPTION
    Meta (VJ-27): subir em < 15 segundos, mesmo em modo avião.
    Uso:
        .\scripts\start_demo.ps1
        .\scripts\start_demo.ps1 -ModelPath "C:\Users\fs015\Downloads\effb0_deepfake_fp32V2.onnx"
        .\scripts\start_demo.ps1 -Mode dev
#>
param(
    [string]$ModelPath = $env:VERAZ_MODEL_PATH,
    [ValidateSet("auto", "preview", "dev")]
    [string]$Mode = "auto"
)

$ErrorActionPreference = "Stop"
$inicio = Get-Date

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$BackendDir = Join-Path $RepoRoot "backend"
$FrontendDir = Join-Path $RepoRoot "frontend"

# 1. Localiza automaticamente o modelo fp32 V2 se VERAZ_MODEL_PATH não foi informado
if ([string]::IsNullOrWhiteSpace($ModelPath)) {
    $candidatos = @(
        (Join-Path $RepoRoot "effb0_deepfake_fp32V2.onnx"),
        (Join-Path $BackendDir "models\effb0_deepfake_fp32V2.onnx"),
        (Join-Path $BackendDir "models\effb0_deepfake_fp32.onnx"),
        (Join-Path $env:USERPROFILE "Downloads\effb0_deepfake_fp32V2.onnx")
    )
    foreach ($c in $candidatos) {
        if (Test-Path -Path $c -PathType Leaf) {
            $ModelPath = (Resolve-Path $c).Path
            break
        }
    }
}

if (-not [string]::IsNullOrWhiteSpace($ModelPath)) {
    $env:VERAZ_MODEL_PATH = $ModelPath
    Write-Host "[Veraz Jovem] Modelo configurado: $ModelPath" -ForegroundColor Cyan
} else {
    Write-Warning "[Veraz Jovem] Modelo .onnx não encontrado. O laboratório subirá em modo INCONCLUSIVO honesto."
}

# 2. Verifica MediaPipe offline (R-25)
$mpTask = Join-Path $FrontendDir "public\mediapipe\face_landmarker.task"
if (-not (Test-Path $mpTask)) {
    Write-Warning "[Veraz Jovem] MediaPipe offline ausente em frontend\public\mediapipe\. Copie do pendrive ou rode npm ci com rede."
}

# 3. Escolhe modo do frontend (preview se dist/ existir -> mais rápido em modo avião)
$distIndex = Join-Path $FrontendDir "dist\index.html"
if ($Mode -eq "auto") {
    $Mode = if (Test-Path $distIndex) { "preview" } else { "dev" }
}
$FrontPort = if ($Mode -eq "preview") { 4173 } else { 5173 }
$FrontUrl = "http://127.0.0.1:$FrontPort"

# 4. Encerra eventual instância antiga nas portas 8000 / $FrontPort para evitar servidor zumbi sem .env novo
foreach ($porta in @(8000, $FrontPort)) {
    try {
        $conns = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $porta -State Listen -ErrorAction SilentlyContinue
        foreach ($c in $conns) {
            if ($c.OwningProcess -gt 0) {
                Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            }
        }
    } catch {}
}
Start-Sleep -Milliseconds 400

# 5. Sobe o backend FastAPI somente em 127.0.0.1:8000
Write-Host "[Veraz Jovem] Iniciando backend do laboratório em http://127.0.0.1:8000 ..." -ForegroundColor Green
$backendProc = Start-Process -FilePath "python" `
    -ArgumentList "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $BackendDir `
    -PassThru

# 5. Sobe o frontend em paralelo (preview ou dev)
Write-Host "[Veraz Jovem] Iniciando frontend ($Mode) em $FrontUrl ..." -ForegroundColor Green
$npmArgs = if ($Mode -eq "preview") {
    @("run", "preview", "--", "--host", "127.0.0.1", "--port", "$FrontPort", "--strictPort")
} else {
    @("run", "dev", "--", "--host", "127.0.0.1", "--port", "$FrontPort", "--strictPort")
}
$frontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList $npmArgs `
    -WorkingDirectory $FrontendDir `
    -PassThru

# 6. Aguarda /api/v1/health e frontend responderem (limite de 12 s)
$backendOk = $false
$frontOk = $false
$deadline = (Get-Date).AddSeconds(12)

while ((Get-Date) -lt $deadline -and (-not $backendOk -or -not $frontOk)) {
    if (-not $backendOk) {
        try {
            $h = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/health" -TimeoutSec 2
            $backendOk = ($h.status -eq "ok")
        } catch {}
    }
    if (-not $frontOk) {
        try {
            $r = Invoke-WebRequest -Uri $FrontUrl -UseBasicParsing -TimeoutSec 2
            $frontOk = ($r.StatusCode -eq 200)
        } catch {}
    }
    if (-not $backendOk -or -not $frontOk) {
        Start-Sleep -Milliseconds 250
    }
}

$decorrido = [math]::Round(((Get-Date) - $inicio).TotalSeconds, 2)
Write-Host ""
Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " Veraz Jovem pronto em ${decorrido}s (modo offline)" -ForegroundColor Cyan
Write-Host " Frontend : $FrontUrl" -ForegroundColor White
Write-Host " Lab API  : http://127.0.0.1:8000/api/v1/health (ok=$backendOk)" -ForegroundColor White
Write-Host " Pressione Ctrl+C para encerrar os dois servidores." -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Cyan

try {
    Wait-Process -Id $backendProc.Id, $frontendProc.Id
} finally {
    foreach ($p in @($backendProc, $frontendProc)) {
        if ($p -and -not $p.HasExited) {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
    Write-Host "[Veraz Jovem] Servidores encerrados." -ForegroundColor DarkGray
}
