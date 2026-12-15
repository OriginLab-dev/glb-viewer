# GLB Viewer

Open and inspect interactive 3D models on Windows. GLB Viewer reads `.glb` files directly on your computer, including their embedded textures and materials.

## Install

GLB Viewer is available for Windows x64. The installer includes Node.js and installs the app for your Windows user account.

1. Go to the [latest GitHub release](https://github.com/OriginLab-dev/glb-viewer/releases/latest) and download **GLB-Viewer-Setup-x64.exe** from **Assets**.
2. Open the downloaded installer and click **OK** to install GLB Viewer.
3. Fully close and reopen Windows Terminal, PowerShell, or Command Prompt so the new command is available.

The installer is unsigned. To verify your download, run the command below in the folder containing the installer and compare the result with `SHA256SUMS.txt` from the same release.

```powershell
Get-FileHash .\GLB-Viewer-Setup-x64.exe -Algorithm SHA256
```

## Open the viewer

Open a terminal and run this command from any folder.

```powershell
glb-viewer
```

You can also use `glb viewer`. GLB Viewer opens a graphical window with a sample model. Keep the terminal open while you use the viewer.

## Load and inspect a model

1. Click **Choose file** or **Open GLB**, then select a `.glb` file. You can also drag the file from File Explorer and drop it into the viewer.
2. Wait for your model to replace the sample. Its filename appears above the 3D view.
3. Use the controls below to inspect it. To open another model, select or drop a new file.

| To do this | Use this control |
| --- | --- |
| Rotate around the model | Drag with the left mouse button |
| Zoom in or out | Scroll the mouse wheel |
| Pan the view | Drag with the right mouse button |
| Look from a fixed angle | Click **Front**, **Side**, or **Top** |
| Return to the starting angle and zoom | Click **Reset view** |
| Expand the viewer | Click **Fullscreen** |
| Play or pause the model's animation | Use the animation button when it appears |

GLB Viewer can run offline. Models stay on your computer. When you're done, close the viewer and press **Ctrl+C** in the terminal to stop the local server.

## Troubleshooting

- **`glb-viewer` is not recognized.** Fully exit your terminal app and reopen it. If the command still fails, run the installer again and check that it reports a successful installation.
- **The terminal starts but no window opens.** Open the `http://127.0.0.1:…` address printed in the terminal while the command is still running.
- **A model fails to load.** Export it again as a glTF 2.0 binary (`.glb`) with textures and buffers embedded, then open that file in the viewer.

## Build the installer

Run the following from the repository root in PowerShell. Use an official Windows x64 Node.js binary and its matching license file.

```powershell
.\Build-Installer.ps1 -NodeExe 'C:\path\to\node.exe' -NodeLicense 'C:\path\to\LICENSE'
```

The build writes `build/GLB-Viewer-Setup-x64.exe` and its SHA-256 checksum. The front end in `app/site` uses Three.js, and the dependency's license is included with those files.
