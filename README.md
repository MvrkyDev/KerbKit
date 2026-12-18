# KerbKit – Track Mesh Builder

**[Download KerbKit.exe for Windows x64](https://github.com/MvrkyDev/KerbKit/releases/download/v0.1.0-beta.1/KerbKit.exe)** · [SHA-256](https://github.com/MvrkyDev/KerbKit/releases/download/v0.1.0-beta.1/SHA256SUMS.txt) · [Release notes](https://github.com/MvrkyDev/KerbKit/releases/tag/v0.1.0-beta.1)

**Beta · v0.1.0-beta.1**

Sketch a track section with X and Z coordinates, adjust the width and stripe length, then export rails and red-and-white kerbs as a GLB file.

![Start with the example bend.](docs/start.png)

## Getting started

1. Download **KerbKit.exe** and double-click it. The app opens in your default browser. There’s no installer or separate Node.js download.
2. Keep the terminal window open while you work. If the browser doesn’t open, copy the address from the terminal.
3. Click **Quit KerbKit** when you’re done. Closing the tab alone leaves the app running.

This beta is unsigned. You can compare the download with [SHA256SUMS.txt](https://github.com/MvrkyDev/KerbKit/releases/download/v0.1.0-beta.1/SHA256SUMS.txt) by running `Get-FileHash .\KerbKit.exe` in PowerShell from your download folder.

The interface runs on this computer. There’s no sign-in or telemetry.

## Try it

1. Try **Build GLB** with the example bend. Save the result and open it in your 3D editor.
2. Edit the centre line. Put one pair of X and Z coordinates on each line. Change the road width and the longest stripe length to suit your scene.
3. Check the top view, then build again. The grey road and dashed line are guides. The exported model contains the rails and kerbs.

## Geometry

The builder clips overlapping kerb rectangles, triangulates the exposed surfaces, builds outer walls and groups geometry into spatial tiles. The GLB contains indexed triangles, normals, UVs, metal rails and an embedded two-colour texture.

Use 2–150 points within ±10,000 units. A section can run up to 2,000 units. Kerbs follow a flat plane. The sketch is approximate. Sharp corners may leave gaps between straight rail pieces and overlaps can change the stripe pattern. Check scale and seams in your editor before importing a full course.

## Building the Windows app

Developers need Windows x64, Python 3.11 or newer and the official Node.js 26.15.1 Windows x64 ZIP. Verify the ZIP against the official checksums and extract it. Pass the full path to that copy of node.exe to the build script.

```powershell
python build.py "C:\Tools\node-v26.15.1-win-x64\node.exe"
```

The executable in **build** includes the UI, worker, runtime and licences. No extra files are needed at runtime. To test it, set TEST_EXE to its full path before running the browser test. The test launches the app in an empty folder with only the Windows system directory on PATH.

## Examples

Both examples use the built-in editor.

Change the centre line, road width and stripe length to sketch a different section.

![Change the centre line, road width and stripe length to sketch a different section.](docs/example.png)

Build the mesh and save the GLB. The grey road is a guide.

![Build the mesh and save the GLB. The grey road is a guide.](docs/feature.png)

## Building the Windows app

Developers need Windows x64, Python 3.11 or newer and the official Node.js 26.15.1 Windows x64 ZIP. Verify the ZIP against the official checksums and extract it. Pass the full path to that copy of node.exe to the build script.

```powershell
python build.py "C:\Tools\node-v26.15.1-win-x64\node.exe"
```

The executable in **build** includes the UI, worker, runtime and licences. No extra files are needed at runtime. To test it, set TEST_EXE to its full path before running the browser test. The test launches the app in an empty folder with only the Windows system directory on PATH.

## Run the browser test

For development, use Node.js 24 with Playwright 1.62.1 and its Chromium browser available. Run `node test.cjs` from this folder. The test uses temporary examples and needs no private project files.

## Licence

The app code is available under the [MIT licence](LICENSE). The embedded Node.js runtime and its dependencies have [separate notices](RUNTIME-LICENSE.txt). Both are available inside the app.
