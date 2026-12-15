# GLB Viewer

Inspect GLB models locally on Windows. The viewer runs in a graphical window and keeps the model files on your computer.

## Install on Windows x64

1. Download `GLB-Viewer-Setup-x64.exe` from the [latest release](https://github.com/OriginLab-dev/glb-viewer/releases/latest).
2. Run setup, then fully close and reopen your terminal.
3. Run `glb-viewer` or `glb viewer`. Drop a `.glb` file into the viewer or choose it from disk.

Drag to orbit, right-drag to pan, and scroll to zoom. Front, side, top, and reset views are available. The installer includes Node.js, so no separate runtime is required. The local server runs only while the terminal command is running. Press Ctrl+C to stop it.

## Build the installer

Run the following from the repository root in PowerShell. Use an official Windows x64 Node.js binary and its matching license file.

```powershell
.\Build-Installer.ps1 -NodeExe 'C:\path\to\node.exe' -NodeLicense 'C:\path\to\LICENSE'
```

The build writes `build/GLB-Viewer-Setup-x64.exe` and its SHA-256 checksum. The front end in `app/site` uses Three.js, and the dependency's license is included with those files.
