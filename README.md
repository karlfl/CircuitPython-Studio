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

### Interactive Serial Console
- Open a serial console through VS Code's integrated terminal.
- View CircuitPython output.
- Interact with the CircuitPython REPL.
- Send keyboard input and control commands through REPL console.

## Requirements

- Visual Studio Code
- A CircuitPython device supporting Web Workflow
- Network connectivity between VS Code and the device
- CircuitPython Web Workflow configured with the appropriate Wi-Fi and API credentials via the settings.toml file

## Getting Started

1. Install the CircuitPython Studio VS Code Extension.
2. Install CircuitPython and configure Web Workflow on your CircuitPython device.
3. Open the CircuitPython Studio device view.
4. If necessary refresh the Network Devices view.
5. Browse its files, open the serial console
6. To work on files locally, use the Clone Network Device context menu item to download the files to the currently open workspace

## Workspace Synchronization

Downloaded device files are stored in the `CPDevices` directory of your workspace.

## Release Notes

### 0.0.1

Initial development release of CircuitPython Studio.

Includes network discovery, device management, remote file operations, workspace synchronization, and interactive serial console support.