@echo off
chcp 65001 >nul
node "%~dp0vntc.js" %*
