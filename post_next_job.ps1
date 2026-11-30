# ============================================================
#  Post Next Job Alert to Telegram + Update WhatsApp File
#  Called multiple times per day by Windows Task Scheduler
# ============================================================

$PROJECT_DIR = "d:\ai test jg new local\auto task jobs req"
$LOG_DIR     = Join-Path $PROJECT_DIR "logs"
$LOG_FILE    = Join-Path $LOG_DIR ("telegram_post_" + (Get-Date -Format "yyyy-MM-dd") + ".log")

New-Item -ItemType Directory -Force -Path $LOG_DIR | Out-Null
Set-Location $PROJECT_DIR

$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
Add-Content -Path $LOG_FILE -Value "[$timestamp] Running post_jobs.py --mode next"

python "$PROJECT_DIR\scripts\post_jobs.py" --mode next *>> $LOG_FILE
$exitCode = $LASTEXITCODE

Add-Content -Path $LOG_FILE -Value "[$timestamp] Finished with exit code $exitCode`n"
exit $exitCode
