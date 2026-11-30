@echo off
cd /d "d:\ai test jg new local\auto task jobs req"
echo Generating WhatsApp-ready files on your laptop...
python scripts\post_jobs.py --whatsapp-only
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set TODAY=%%i
if exist "daily_jobs\gujarat_jobs_%TODAY%.md" (
    python scripts\post_jobs.py --file "daily_jobs\gujarat_jobs_%TODAY%.md" --whatsapp-only
)
echo Done! Check the daily_jobs folder.
pause
