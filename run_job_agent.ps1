# ============================================================
#  IT Jobs Ahmedabad – Daily Job Alert Runner
#  Runs via Windows Task Scheduler at your chosen time
# ============================================================

# --- CONFIG: Edit these values ---
$AGY_PROMPT   = "Search IT fresher and internship jobs in Ahmedabad today. For each job found: verify the apply link on LinkedIn or the company website. Only include jobs posted in the last 7 days. Format each job alert using the standard template with emoji (company, location, type, duration, open positions, benefits, apply link). Save the output as a markdown file named jobs_$(Get-Date -Format 'yyyy-MM-dd').md in 'd:\ai test jg new local\auto task jobs req\daily_jobs\'. Publish 3 to 7 verified alerts only."
$OUTPUT_DIR   = "d:\ai test jg new local\auto task jobs req\daily_jobs"
$LOG_FILE     = "d:\ai test jg new local\auto task jobs req\logs\run_log_$(Get-Date -Format 'yyyy-MM-dd').txt"
# ---------------------------------

# Create output & log directories if they don't exist
New-Item -ItemType Directory -Force -Path $OUTPUT_DIR | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path $LOG_FILE) | Out-Null

# Start logging
Start-Transcript -Path $LOG_FILE -Append

Write-Host "=============================================="
Write-Host " IT Jobs Ahmedabad Agent – $(Get-Date)"
Write-Host "=============================================="
Write-Host ""

# Check if agy CLI is available
if (-not (Get-Command agy -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] 'agy' command not found. Please install Antigravity CLI and try again."
    Stop-Transcript
    exit 1
}

Write-Host "[INFO] Starting job search agent..."
Write-Host "[PROMPT] $AGY_PROMPT"
Write-Host ""

# Run the Antigravity agent with the job search prompt
agy chat --message $AGY_PROMPT

Write-Host ""
Write-Host "[INFO] Agent run complete at $(Get-Date)"
Write-Host "[INFO] Check output in: $OUTPUT_DIR"
Write-Host "=============================================="

Stop-Transcript
