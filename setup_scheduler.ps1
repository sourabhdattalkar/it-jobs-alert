# ============================================================
#  Windows Task Scheduler Setup for IT Jobs Alert Agent
#  Run this script ONCE as Administrator to register the task
# ============================================================
#
#  HOW TO USE:
#  1. Right-click PowerShell → "Run as Administrator"
#  2. Run: .\setup_scheduler.ps1
#  3. Done! The task will auto-run daily at the time you set.
# ============================================================

# ---- EDIT THESE TO YOUR PREFERENCE ----
$TASK_NAME    = "IT_Jobs_Ahmedabad_Daily_Alert"
$TASK_TIME    = "09:00"   # 24-hour format, e.g. "09:00" = 9 AM, "18:00" = 6 PM
$SCRIPT_PATH  = "d:\ai test jg new local\auto task jobs req\run_job_agent.ps1"
# ----------------------------------------

Write-Host "================================================"
Write-Host " IT Jobs Alert – Task Scheduler Setup"
Write-Host "================================================"
Write-Host ""

# Remove existing task if it exists
if (Get-ScheduledTask -TaskName $TASK_NAME -ErrorAction SilentlyContinue) {
    Write-Host "[INFO] Removing existing task '$TASK_NAME'..."
    Unregister-ScheduledTask -TaskName $TASK_NAME -Confirm:$false
}

# Define trigger: daily at $TASK_TIME
$trigger = New-ScheduledTaskTrigger -Daily -At $TASK_TIME

# Define action: run PowerShell with the agent script
$action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-ExecutionPolicy Bypass -NonInteractive -WindowStyle Hidden -File `"$SCRIPT_PATH`""

# Settings: run only if computer is idle for 1 min, start if missed within 1 hour
$settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
    -StartWhenAvailable `
    -RunOnlyIfNetworkAvailable `
    -WakeToRun:$false `
    -MultipleInstances IgnoreNew

# Principal: run as current user
$principal = New-ScheduledTaskPrincipal `
    -UserId $env:USERNAME `
    -LogonType InteractiveToken `
    -RunLevel Highest

# Register the task
$task = Register-ScheduledTask `
    -TaskName $TASK_NAME `
    -Trigger $trigger `
    -Action $action `
    -Settings $settings `
    -Principal $principal `
    -Description "Daily IT fresher jobs alert for Ahmedabad – searches portals, verifies links, formats messages."

if ($task) {
    Write-Host ""
    Write-Host "[SUCCESS] Task registered successfully!"
    Write-Host ""
    Write-Host "  Task Name : $TASK_NAME"
    Write-Host "  Runs At   : $TASK_TIME daily (when computer is ON)"
    Write-Host "  Script    : $SCRIPT_PATH"
    Write-Host ""
    Write-Host "[NOTE] If computer is OFF at $TASK_TIME, the task will"
    Write-Host "       run automatically the next time you turn it ON"
    Write-Host "       (StartWhenAvailable = true)."
    Write-Host ""
    Write-Host "To view the task: Open Task Scheduler → Task Scheduler Library"
    Write-Host "To delete task  : Run 'Unregister-ScheduledTask -TaskName $TASK_NAME -Confirm:`$false'"
} else {
    Write-Host "[ERROR] Task registration failed. Please run as Administrator."
}

Write-Host ""
Write-Host "================================================"
