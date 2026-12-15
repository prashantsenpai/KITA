import { createZipBuffer } from "./androidZip.ts";

export function buildWindowsAppZip(appUrl: string): Buffer {
  const safeUrl = appUrl.replace(/["\\&|<>^]/g, "");

  return createZipBuffer([
    {
      path: "Kita-Marin-Windows/README_WINDOWS.txt",
      content: `Kita — Marin Kitagawa Companion for Windows
===========================================

Option 1: Instant Desktop App (No Install Needed)
-------------------------------------------------
Double-click "Launch-Kita-Windows.bat" to open Kita in a clean,
borderless Windows desktop app window with full camera & mic support.

Option 2: Pin Desktop Shortcut
------------------------------
Right-click "Create-Kita-Desktop-Shortcut.ps1" -> "Run with PowerShell"
to place a dedicated "Kita — Marin Kitagawa" icon on your Windows Desktop.

Option 3: Build Standalone .exe (Optional, Requires Node.js)
------------------------------------------------------------
Open PowerShell inside the "electron-source" folder and run:
  npm install
  npm run dist
This compiles a standalone Windows .exe inside electron-source\\dist\\.

Live App URL:
${safeUrl}
`,
    },
    {
      path: "Kita-Marin-Windows/Launch-Kita-Windows.bat",
      content: `@echo off
setlocal
set "TARGET_URL=${safeUrl}"

if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%TARGET_URL%"
  exit /b 0
)
if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (
  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%TARGET_URL%"
  exit /b 0
)
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%TARGET_URL%"
  exit /b 0
)
if exist "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" (
  start "" "%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe" --app="%TARGET_URL%"
  exit /b 0
)

start "" "%TARGET_URL%"
`,
    },
    {
      path: "Kita-Marin-Windows/Create-Kita-Desktop-Shortcut.ps1",
      content: `$TargetUrl = "${safeUrl}"
$Candidates = @(
  "$env:ProgramFiles (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",
  "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe"
)
$Browser = $Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Browser) {
  Write-Host "Opening Kita in your default browser..."
  Start-Process $TargetUrl
  exit
}
$Desktop = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $Desktop "Kita - Marin Kitagawa.lnk"
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $Browser
$Shortcut.Arguments = "--app=$TargetUrl"
$Shortcut.Description = "Kita - Marin Kitagawa 3D AI Companion"
$Shortcut.Save()
Write-Host "Shortcut created on Desktop: $ShortcutPath"
`,
    },
    {
      path: "Kita-Marin-Windows/electron-source/package.json",
      content: `{
  "name": "kita-marin-windows",
  "version": "1.0.0",
  "description": "Kita - Marin Kitagawa 3D Companion for Windows",
  "main": "main.js",
  "scripts": {
    "start": "electron .",
    "dist": "electron-builder --win nsis"
  },
  "devDependencies": {
    "electron": "^35.0.0",
    "electron-builder": "^25.1.8"
  },
  "build": {
    "appId": "com.kita.marin.windows",
    "productName": "Kita",
    "win": {
      "target": "nsis"
    }
  }
}
`,
    },
    {
      path: "Kita-Marin-Windows/electron-source/main.js",
      content: `const { app, BrowserWindow, session } = require("electron");

const TARGET_URL = "${safeUrl}";

function createWindow() {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === "media" || permission === "mediaKeySystem") {
      callback(true);
      return;
    }
    callback(false);
  });

  const win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 420,
    minHeight: 680,
    title: "Kita — Marin Kitagawa",
    backgroundColor: "#09090d",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(TARGET_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
`,
    },
  ]);
}
