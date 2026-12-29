<img src="resources/CPStudioLogoSm.png"
     alt="CircuitPython Studio"
     width="128"
     align="right">
     
# CircuitPython Studio

CircuitPython Studio is a Visual Studio Code extension for discovering, managing, and developing with CircuitPython devices over a network.

It provides device discovery, remote filesystem management, an interactive serial console, and workspace synchronization.

## Features

### Device Discovery and Management
- Discover CircuitPython devices on your local network.
- Add devices to your workspace.
- View device information and filesystem details.
- Open a device's web interface.

### Remote File Management
- Browse device files and directories directly in VS Code.
- Create, edit, rename, and delete files and folders directly on the device.
- Upload files and directories recursively.
- Drag files and folders onto devices or directories in the Network Devices tree.

### Workspace Integration
- Download device files into `CPDevices/<device>` in your workspace.
- Click a Workspace Device to reveal its downloaded folder in Explorer.
- Upload workspace files to sync changes with device.

### Interactive Web Serial Console
- Open a web serial console through VS Code's integrated terminal.
- View CircuitPython output.
- Interact with the CircuitPython REPL.
- Send keyboard input and control commands through REPL console.

## Requirements

- Visual Studio Code (v1.146.0 or higher)
- A [CircuitPython device](https://circuitpython.org/) supporting Web Workflow
- [CircuitPython Web Workflow configured](https://learn.adafruit.com/getting-started-with-web-workflow-using-the-code-editor/device-setup) with the appropriate Wi-Fi and API credentials via the settings.toml file
- Network connectivity between VS Code and the device

## Getting Started

1. Install the [CircuitPython Studio VS Code Extension](https://github.com/karlfl/CircuitPython-Studio/releases).
2. Install CircuitPython and configure Web Workflow on your CircuitPython device.
3. Open the CircuitPython Studio device view.
4. If necessary refresh the Network Devices view to rescan for devices.
5. Browse its files, right click to open the serial console
6. To work on files locally, use the Clone Network Device context menu item to download the files to the currently open workspace
7. Use the Workspace or Network devices right click menu to upload workspace files and folders to the device.
8. Open the web serial console using the device menu to see device output and interact with the CircuitPython REPL.

## Workspace Synchronization

- Downloaded device files are stored in the `CPDevices` directory of your workspace.
- **NOTE**:  Workspace uploads can overwrite files on connected devices. Back up important device files before uploading.

## Release Notes

### 0.0.1

Initial development release of CircuitPython Studio.

Includes network discovery, device management, remote file operations, workspace synchronization, and interactive serial console support.