# GeoTrack AI - One-Command Local Launcher (No Docker Required)
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting GeoTrack AI services..." -ForegroundColor Cyan

# 1. Start FastAPI Backend (Port 8000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"

# 2. Start Open Agentic Web Development Test Peer (Port 8002)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\peer_agent_service'; ..\backend\.venv\Scripts\uvicorn.exe main:app --reload --port 8002"

# 3. Start Next.js Frontend (Port 3000)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm run dev"

Write-Host "Launched Backend (http://localhost:8000), Test Peer (http://localhost:8002), and Frontend (http://localhost:3000)." -ForegroundColor Green
