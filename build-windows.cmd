@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set PYTHONUTF8=1
where cl.exe >nul 2>&1
if not errorlevel 1 goto ready
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" goto missing
for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSHOME=%%i"
if not defined VSHOME goto missing
call "%VSHOME%\VC\Auxiliary\Build\vcvars64.bat" || exit /b 1
:ready
if not exist build mkdir build
set "FLAGS=/nologo /std:c++17 /utf-8 /MT /EHsc /O2 /fp:strict /Iinclude"
set "CXX=cl"
if /i "%VNT_CLANG%"=="1" set "CXX=clang-cl"
%CXX% %FLAGS% /LD /DVNT_BUILD src\kernel.cpp src\tokens.cpp /link /OUT:build\vnt.dll /IMPLIB:build\vnt.lib Normaliz.lib || exit /b 1
%CXX% %FLAGS% /LD /DVNT_EP_BUILD src\kernel.cpp src\tokens.cpp src\ep.cpp /link /OUT:build\vnt_ep.dll /IMPLIB:build\vnt_ep.lib Normaliz.lib || exit /b 1
%CXX% %FLAGS% tests\abi.cpp build\vnt_ep.lib /Fe:build\abi.exe || exit /b 1
build\abi.exe || exit /b 1
cl /nologo /MT /Iinclude bindings\demo.c build\vnt.lib /Fe:build\demo.exe || exit /b 1
build\demo.exe || exit /b 1
%CXX% %FLAGS% src\bio.cpp /Fe:build\vnt-bio.exe || exit /b 1
node vntc.js ffi-check examples\ffi.vnts bindings\double.h || exit /b 1
node tests\frontend.js || exit /b 1
for %%i in (nhan llm cpu giong tts bio) do (
  node vntc.js build examples\%%i.vnts -o build\%%i.exe || exit /b 1
)
build\nhan.exe || exit /b 1
if defined VNT_TEST_MODEL (
  python tools\sample.py || exit /b 1
  node vntc.js build examples\model.vnts --model build\demo.vnt -o build\model.exe || exit /b 1
  build\model.exe || exit /b 1
)
echo VNT 0.1 / x64 OK
exit /b 0
:missing
echo Can Visual Studio Build Tools voi Desktop development with C++, Windows SDK va Node.js.
exit /b 1
