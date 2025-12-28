param(
    [switch]$RunExperiments
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
Set-Location $repoRoot

function Write-Step {
    param([string]$Message)
    Write-Host "==> $Message"
}

function Invoke-Checked {
    param(
        [string]$Label,
        [string]$FilePath,
        [string[]]$Arguments
    )
    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE"
    }
}

function Get-CandidateTexDirs {
    $dirs = @()
    if ($env:LOCALAPPDATA) {
        $dirs += Join-Path $env:LOCALAPPDATA "Programs\MiKTeX\miktex\bin\x64"
        $dirs += Join-Path $env:LOCALAPPDATA "Programs\MiKTeX\miktex\bin"
        $dirs += Join-Path $env:LOCALAPPDATA "MiKTeX\miktex\bin\x64"
        $dirs += Join-Path $env:LOCALAPPDATA "MiKTeX\miktex\bin"
    }
    if ($env:APPDATA) {
        $dirs += Join-Path $env:APPDATA "MiKTeX\miktex\bin\x64"
        $dirs += Join-Path $env:APPDATA "MiKTeX\miktex\bin"
    }
    if ($env:ProgramFiles) {
        $dirs += Join-Path $env:ProgramFiles "MiKTeX\miktex\bin\x64"
        $dirs += Join-Path $env:ProgramFiles "MiKTeX\miktex\bin"
    }
    if ($env:ProgramData) {
        $dirs += Join-Path $env:ProgramData "MiKTeX\miktex\bin\x64"
        $dirs += Join-Path $env:ProgramData "MiKTeX\miktex\bin"
    }
    $pf86 = ${env:ProgramFiles(x86)}
    if ($pf86) {
        $dirs += Join-Path $pf86 "MiKTeX\miktex\bin"
        $dirs += Join-Path $pf86 "MiKTeX\miktex\bin\x64"
    }
    return $dirs
}

function Find-LatexBinary {
    param([string]$Name)
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) {
        return $cmd.Source
    }
    foreach ($dir in Get-CandidateTexDirs) {
        $candidate = Join-Path $dir "$Name.exe"
        if (Test-Path $candidate) {
            return $candidate
        }
    }
    return $null
}

if ($RunExperiments -and (Get-Command docker -ErrorAction SilentlyContinue)) {
    try {
        Write-Step "Running experiments with Docker Compose"
        Invoke-Checked "docker compose up" "docker" @("compose", "up", "-d")
        Invoke-Checked "docker compose exec app npm run experiment:all" "docker" @("compose", "exec", "app", "npm", "run", "experiment:all")
    } catch {
        Write-Warning "Docker Compose not available or experiments failed; skipping experiments. $($_.Exception.Message)"
    }
} elseif ($RunExperiments) {
    Write-Warning "Docker not found; skipping experiments."
} else {
    Write-Step "Skipping experiments (pass -RunExperiments to enable)"
}

$pythonCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonCmd) {
    $pythonCmd = Get-Command py -ErrorAction SilentlyContinue
}
if (-not $pythonCmd) {
    throw "Python not found. Install Python to generate plots."
}

Write-Step "Generating plots"
Invoke-Checked "Plot generation" $pythonCmd.Source @("tools/make_plots.py")

$latexmkPath = Find-LatexBinary "latexmk"
$pdflatexPath = Find-LatexBinary "pdflatex"
$perlPath = Get-Command perl -ErrorAction SilentlyContinue

if ($latexmkPath -and $perlPath) {
    Write-Step "Building PDF with latexmk"
    try {
        Invoke-Checked "latexmk" $latexmkPath @("-pdf", "-interaction=nonstopmode", "offline_wallet_paper_overleaf_clean.tex")
        return
    } catch {
        Write-Warning "latexmk failed; falling back to pdflatex. $($_.Exception.Message)"
    }
} elseif ($latexmkPath -and -not $perlPath) {
    Write-Warning "Perl not found; skipping latexmk and falling back to pdflatex."
}

if ($pdflatexPath) {
    Write-Step "Building PDF with pdflatex (2 passes)"
    Invoke-Checked "pdflatex pass 1" $pdflatexPath @("-interaction=nonstopmode", "offline_wallet_paper_overleaf_clean.tex")
    Invoke-Checked "pdflatex pass 2" $pdflatexPath @("-interaction=nonstopmode", "offline_wallet_paper_overleaf_clean.tex")
} else {
    throw "Neither latexmk (with perl) nor pdflatex found. Add MiKTeX bin to PATH or install MiKTeX."
}
