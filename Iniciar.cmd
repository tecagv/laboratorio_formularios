@echo off
rem Abre a pasta do projeto mesmo quando este arquivo recebe um duplo clique.
cd /d "%~dp0"
rem O projeto usa somente recursos nativos do Node; nao existe npm install.
where node >nul 2>nul
if errorlevel 1 (
  echo Instale Node.js 22 ou superior e execute este arquivo novamente.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
