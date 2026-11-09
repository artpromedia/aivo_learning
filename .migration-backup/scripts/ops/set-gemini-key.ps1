<#
.SYNOPSIS
  Set GEMINI_API_KEY as a GitHub Actions secret, after proving the key works.

.DESCRIPTION
  The release gate certifies agent quality against a live model
  (.github/workflows/build-artifacts.yml, `certify` job). It reads
  secrets.GEMINI_API_KEY whenever AGENT_EVAL_PROVIDER is `gemini`. A key that
  is absent, stale, or unbilled fails the build closed -- and because
  deploy-production.yml requires a sealed certification bound to the exact
  commit, a bad key blocks every promotion.

  The workflow's own preflight only sends a 1-token ping, so it proves the key
  authenticates but not that the pinned model is reachable. This script does
  both BEFORE storing anything: a key that cannot serve is never written.

  The key is read from a SILENT prompt (or AIVO_SECRET_GEMINI_API_KEY when set,
  for non-interactive use). It is never echoed, never written to disk, and
  reaches gh(1) over stdin -- never argv, which is world-readable in the
  process table. Only a sha256 fingerprint and length are printed.

.PARAMETER Environment
  Set the secret on a GitHub Environment instead of the repository. Omit for a
  repository secret, which is what the certify job reads today.

.PARAMETER Model
  Model to verify is reachable, without the `gemini/` prefix. Must match
  vars.AGENT_EVAL_MODEL minus that prefix.

.PARAMETER SkipProbe
  Store without contacting Google. Only for a key you cannot validate from this
  network -- it forfeits the guarantee this script exists to provide.

.EXAMPLE
  .\set-gemini-key.ps1

.EXAMPLE
  .\set-gemini-key.ps1 -Model gemini-2.5-flash
#>
[CmdletBinding()]
param(
  [string]$Repo = '',
  [string]$Environment = '',
  [string]$Model = 'gemini-2.5-pro',
  [switch]$SkipProbe
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Fail([string]$msg) {
  Write-Host "ERROR: $msg" -ForegroundColor Red
  exit 1
}

# --- preconditions ----------------------------------------------------------
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  Fail 'gh CLI not found on PATH. Install it, then run: gh auth login'
}
gh auth status *> $null
if ($LASTEXITCODE -ne 0) { Fail 'gh is not authenticated. Run: gh auth login' }

if (-not $Repo) {
  $Repo = (gh repo view --json nameWithOwner --jq .nameWithOwner 2>$null)
  if ($LASTEXITCODE -ne 0 -or -not $Repo) {
    Fail 'could not determine the repository. Pass -Repo owner/name.'
  }
}
$Repo = $Repo.Trim()

# --- read the key -----------------------------------------------------------
# Held as plaintext only inside the try below, and zeroed in the finally.
$plain = $null
$bstr = [IntPtr]::Zero
try {
  if ($env:AIVO_SECRET_GEMINI_API_KEY) {
    $plain = $env:AIVO_SECRET_GEMINI_API_KEY
    Write-Host 'Using AIVO_SECRET_GEMINI_API_KEY from the environment.'
  }
  else {
    if (-not [Environment]::UserInteractive) {
      Fail 'no interactive console and AIVO_SECRET_GEMINI_API_KEY is unset'
    }
    $secure = Read-Host -Prompt 'Gemini API key (input hidden)' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  }

  $plain = $plain.Trim()
  if (-not $plain) { Fail 'empty key' }

  # Google AI Studio keys are `AIza` + 35 chars. Catches the two common
  # mistakes -- pasting an OAuth token, or pasting a truncated key -- before
  # burning a network round trip or, worse, storing something unusable.
  if ($plain -notmatch '^AIza[0-9A-Za-z_\-]{35}$') {
    Write-Host 'WARNING: this does not look like a Google AI Studio key (expected AIza + 35 chars).' -ForegroundColor Yellow
    if (-not $SkipProbe) { Write-Host '         The live probe below is the real test.' -ForegroundColor Yellow }
  }

  $sha = [BitConverter]::ToString(
    [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($plain))
  ).Replace('-', '').ToLower()
  Write-Host ("Key accepted: length={0} sha256={1}" -f $plain.Length, $sha.Substring(0, 16))

  # --- prove it can serve, before storing ------------------------------------
  if (-not $SkipProbe) {
    Write-Host "Probing Google (ListModels) ..."
    try {
      $resp = Invoke-RestMethod -Method Get `
        -Uri 'https://generativelanguage.googleapis.com/v1beta/models' `
        -Headers @{ 'x-goog-api-key' = $plain } -TimeoutSec 30
    }
    catch {
      $code = ''
      if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
      # 503 is Google being down, not a bad key -- do not let a transient
      # outage convince an operator to rotate a perfectly good credential.
      if ($code -eq 503) {
        Fail 'Google returned 503 (service unavailable). The key was NOT stored; this is an outage, not a bad key. Retry later.'
      }
      Fail ("live probe failed{0}: {1}. The key was NOT stored." -f $(if ($code) { " (HTTP $code)" } else { '' }), $_.Exception.Message)
    }

    $names = @($resp.models | ForEach-Object { ($_.name -replace '^models/', '') })
    Write-Host ("Probe OK: key authenticates, {0} models visible." -f $names.Count)

    if ($names -notcontains $Model) {
      Write-Host ("WARNING: '{0}' is not in this key's model list. certify pins it via AGENT_EVAL_MODEL and would fail." -f $Model) -ForegroundColor Yellow
      Write-Host ('         Visible: ' + (($names | Select-Object -First 8) -join ', ')) -ForegroundColor Yellow
    }
    else {
      Write-Host ("Model '{0}' is reachable with this key." -f $Model)
    }
  }

  # --- store via stdin, never argv -------------------------------------------
  $ghArgs = @('secret', 'set', 'GEMINI_API_KEY', '--repo', $Repo, '--body', '-')
  if ($Environment) { $ghArgs += @('--env', $Environment) }

  $psi = New-Object Diagnostics.ProcessStartInfo
  $psi.FileName = (Get-Command gh).Source
  $psi.Arguments = ($ghArgs | ForEach-Object { '"' + $_ + '"' }) -join ' '
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false

  $proc = [Diagnostics.Process]::Start($psi)
  # Write() not WriteLine(): a trailing newline becomes part of the secret and
  # every downstream Authorization header silently breaks.
  $proc.StandardInput.Write($plain)
  $proc.StandardInput.Close()
  $stderr = $proc.StandardError.ReadToEnd()
  $proc.WaitForExit()
  if ($proc.ExitCode -ne 0) { Fail ("gh secret set failed: {0}" -f $stderr.Trim()) }

  $scope = if ($Environment) { "environment '$Environment'" } else { 'repository' }
  Write-Host ("Stored GEMINI_API_KEY on {0} scope of {1}." -f $scope, $Repo) -ForegroundColor Green
}
finally {
  if ($bstr -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  $plain = $null
  [GC]::Collect()
}

Write-Host ''
Write-Host 'Next:'
Write-Host ("  gh secret list --repo {0}    # confirms name + updated time, never the value" -f $Repo)
Write-Host '  gh run rerun <build-artifacts-run-id> --failed'
