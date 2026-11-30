# ============================================================
#  Windows Task Scheduler Setup for Telegram Hourly/Slot Posts
#  Run ONCE as Administrator to auto-post jobs all day long
#  from today's daily_jobs/jobs_YYYY-MM-DD.md file.
# ============================================================

$TASK_NAME   = "IT_Jobs_Ahmedabad_Telegram_Poster"
$SCRIPT_PATH = "d:\ai test jg new local\auto task jobs req\post_next_job.ps1"
$POST_TIMES  = @("10:00", "12:00", "14:00", "16:00", "18:00")

Write-Host "================================================"
Write-Host " IT Jobs Telegram Poster – Task Scheduler Setup"
Write-Host "================================================"

if (Get-ScheduledTask -TaskName $TASK_NAME -ErrorAction SilentlyContinue) {
    Write-Host "[INFO] Removing existing task '$TASK_NAME'..."
    Unregister-ScheduledTask -TaskName $TASK_NAME -Confirm:$false
}

$triggers = @()
foreach ($t in $POST_TIMES) {
    $triggers += New-ScheduledTaskTrigger -Daily -At $t
}

$action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File `"$SCRIPT_PATH`""

$settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10) `
    -StartWhenAvailable `
    -RunOnlyIfNetworkAvailable `
    -MultipleInstances IgnoreNew

$principal = New-ScheduledTaskPrincipal `
    -UserId $env:USERNAME `
    -LogonType InteractiveToken `
    -RunLevel Highest

$task = Register-ScheduledTask `
    -TaskName $TASK_NAME `
    -Trigger $triggers `
    -Action $action `
    -Settings $settings `
    -Principal $principal `
    -Description "Posts the next unposted IT job from today's daily_jobs markdown file to Telegram."

if ($task) {
    Write-Host "[SUCCESS] Task '$TASK_NAME' registered!"
    Write-Host "  Schedule : Daily at $($POST_TIMES -join ', ')"
    Write-Host "  Script   : $SCRIPT_PATH"
} else {
    Write-Host "[ERROR] Registration failed. Run PowerShell as Administrator."
}
