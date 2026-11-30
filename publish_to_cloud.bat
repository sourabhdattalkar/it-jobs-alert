@echo off
cd /d "d:\ai test jg new local\auto task jobs req"
echo Pushing updated daily_jobs files to GitHub for 24/7 Cloudflare Worker...
git add daily_jobs\jobs_*.md daily_jobs\gujarat_jobs_*.md
git commit -m "Update daily IT jobs files" 2>nul
git push origin main
echo Done! Cloudflare Worker will pick up the new jobs within 60 seconds.
pause
