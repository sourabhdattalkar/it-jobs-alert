@echo off
cd /d "d:\ai test jg new local\auto task jobs req"
echo Stopping any local telegram_bot.py poller...
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"name='python.exe'\" | Where-Object { $_.CommandLine -like '*telegram_bot.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
python scripts\activate_24x7_cloud.py
pause
