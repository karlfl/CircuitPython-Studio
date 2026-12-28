import * as vscode from 'vscode';

import { showBusy } from '../utils/status';

import { CircuitPythonDeviceManager } from '../managers/DeviceManager';
import { CircuitPythonTreeProvider } from '../providers/CircuitPythonTreeProvider';
import { CircuitPythonDevice } from '../models/CircuitPythonDevice';
import { FileNode } from '../models/nodes/FileNode';
import { DirectoryContainerNode } from '../models/nodes/DirectoryContainerNode';
import { DirectoryNode } from '../models/nodes/DirectoryNode';
import { ICircuitPythonNode } from '../models/nodes/ICircuitPythonNode';
import { CircuitPythonWorkspaceSyncService } from '../services/CircuitPythonWorkspaceSyncService';

export class ItemCommands {
    private readonly workspaceSyncService =
        new CircuitPythonWorkspaceSyncService();

    constructor(
        context: vscode.ExtensionContext,
        private readonly deviceManager: CircuitPythonDeviceManager,
        private readonly treeProviders: CircuitPythonTreeProvider[],
    ) {

        context.subscriptions.push(
            vscode.commands.registerCommand('circuitpython-studio.newFile', this.newFile),
            vscode.commands.registerCommand('circuitpython-studio.newDirectory', this.newDirectory),
            vscode.commands.registerCommand('circuitpython-studio.deleteItem', this.deleteItem),
            vscode.commands.registerCommand('circuitpython-studio.renameItem', this.renameItem),
            vscode.commands.registerCommand('circuitpython-studio.openItem', this.openFile),

            vscode.commands.registerCommand('circuitpython-studio.downloadDevice', this.downloadDevice),
            vscode.commands.registerCommand(
                'circuitpython-studio.openWorkspaceDeviceFolder',
                this.openWorkspaceDeviceFolder
            ),
            vscode.commands.registerCommand(
                'circuitpython-studio.uploadWorkspaceItems',
                this.uploadWorkspaceItems
            )
        );
    }

    private newFile = async (item?: DirectoryContainerNode) => {

        var device: CircuitPythonDevice | undefined = undefined;
        var path: string;

        if (item && item.device) {

            device = item.device;
            path = item.uri.fsPath;

        } else {


            const devices = await this.retrieveAllDevices();

            if (devices.length === 0) {

                vscode.window.showInformationMessage(
                    'No devices configured.'
                );

                return;
            }

            const selectedPick =
                await vscode.window.showQuickPick(
                    devices.map(
                        device => ({
                            label: device.name,
                            description: device.url,
                            device
                        })
                    ),
                    {
                        placeHolder:
                            'Select a CircuitPython device'
                    }
                );

            if (!selectedPick) {
                return;
            }

            device = selectedPick.device;
            path = '/';

        }

        if (!path.endsWith('/')) {
            path = path + '/';
        }

        const fileName =
            await vscode.window.showInputBox({
                prompt: 'New file name',
                placeHolder: 'test.py',
                value: path,
                valueSelection: [path.length, path.length]
            });

        if (!fileName) {
            return;
        }

        const client =
            await this.deviceManager.getClientByDevice(device);

        await showBusy(
            `Creating ${fileName}...`,
            async () => {
                await client.writeFile(
                    `${fileName}`,
                    new Uint8Array()
                );
            }
        );

        this.treeProviders.forEach(provider => provider.refresh());
    };

    private newDirectory = async (item?: DirectoryContainerNode) => {

        var device: CircuitPythonDevice | undefined = undefined;
        var path: string;

        if (item && item.device) {

            device = item.device;
            path = item.uri.fsPath;

        } else {

            const devices = await this.retrieveAllDevices();

            if (devices.length === 0) {

                vscode.window.showInformationMessage(
                    'No devices configured.'
                );

                return;
            }

            const selectedPick =
                await vscode.window.showQuickPick(
                    devices.map(
                        device => ({
                            label: device.name,
                            description: device.url,
                            device
                        })
                    ),
                    {
                        placeHolder:
                            'Select a CircuitPython device'
                    }
                );

            if (!selectedPick) {
                return;
            }

            device = selectedPick.device;
            path = "/";
        }

        if (!path.endsWith('/')) {
            path = path + '/';
        }

        const folderName =
            await vscode.window.showInputBox({
                prompt: 'New folder name',
                placeHolder: 'folder',
                value: path,
                valueSelection: [path.length, path.length]
            });

        if (!folderName) {
            return;
        }

        const client =
            await this.deviceManager.getClientByDevice(device);

        await showBusy(
            `Creating ${folderName}...`,
            async () => {
                await client.newDirectory(
                    `/${folderName}`
                );
            }
        );

        this.treeProviders.forEach(provider => provider.refresh());
    };

    private deleteItem = async (item: ICircuitPythonNode) => {

        // can only work if this is a file and a device present
        if ((item! instanceof FileNode && item! instanceof DirectoryNode) || !item.device) {
            return;
        }
        const path = item.uri?.fsPath;
        if (!path) {
            return;
        }

        const client = await this.deviceManager.getClientByDevice(item.device);

        var message = (
            (item instanceof DirectoryNode) ?
                `Delete ${path} and all of it's contents` :
                `Delete ${path}`) +
            ` from ${item.device.name}?`;

        const confirmed =
            await vscode.window.showWarningMessage(
                message,
                {
                    modal: true,
                    detail: "This is permanent and cannot be undone."
                },
                'Delete'
            );

        if (confirmed !== 'Delete') {
            return;
        }

        await showBusy(
            `Deleting ${path}...`,
            async () => {
                await client.deleteItem(path);
            }
        );

        this.treeProviders.forEach(provider => provider.refresh());
    };

    private renameItem = async (item: ICircuitPythonNode) => {

        // can only work if this is a file or folder and a device present
        if ((item! instanceof FileNode && item! instanceof DirectoryNode) || !item.device) {
            return;
        }
        const path = item.uri?.fsPath;
        if (!path) {
            return;
        }

        const client = await this.deviceManager.getClientByDevice(item.device);

        await showBusy(
            `Renaming ${path}...`,
            async () => {
                const newName = await vscode.window.showInputBox({
                    prompt: `New name for ${path}`,
                    value: path,
                    valueSelection: [path.lastIndexOf('/') + 1, path.length]
                });

                if (!newName) {
                    return;
                }

                await client.renameItem(path, newName);
            }
        );

        this.treeProviders.forEach(provider => provider.refresh());
    };

    private openFile = async (uri: vscode.Uri): Promise<void> => {

        if (uri.path.toLowerCase() === "/settings.toml") {

            const choice = await vscode.window.showWarningMessage(
                "Be careful, settings.toml contains sensitive credentials.\n\n" +
                "Changes to the WIFI or Web Workflow settings within this file " +
                "may cause you to lose connection to your device.",
                { modal: true },
                "Open Anyway"
            );

            if (choice !== "Open Anyway") {
                return;
            }
        }

        await vscode.commands.executeCommand(
            "vscode.open",
            uri
        );
    };

    private retrieveAllDevices = async (): Promise<CircuitPythonDevice[]> => {
        var allDevices: CircuitPythonDevice[] = [];

        await showBusy(
            `Retrieving devices...`,
            async () => {
                allDevices = await this.deviceManager.retrieveAllUniqueDevices();
            }
        );

        return allDevices;
    };

    private openWorkspaceDeviceFolder = async (
        device: CircuitPythonDevice
    ): Promise<void> => {
        if (!await this.deviceManager.hasLocalDeviceFiles(device)) {
            vscode.window.showInformationMessage(
                `No workspace folder is available for ${device.name}.`
            );
            return;
        }

        const folderPath = await this.deviceManager.getLocalFolderPath(device);
        if (!folderPath) {
            vscode.window.showInformationMessage(
                `No workspace folder is available for ${device.name}.`
            );
            return;
        }

        await vscode.commands.executeCommand(
            "revealInExplorer",
            vscode.Uri.file(folderPath)
        );
    };

    private uploadWorkspaceItems = async (
        item?: ICircuitPythonNode,
        droppedUris?: vscode.Uri[]
    ): Promise<void> => {
        try {
            let device = item?.device;
            let remoteDirectory = item?.uri?.path ?? "/";

            if (!device) {
                const devices = await this.deviceManager.retrieveStoreDevices();
                if (devices.length === 0) {
                    vscode.window.showInformationMessage("No devices configured.");
                    return;
                }

                const selected = await vscode.window.showQuickPick(
                    devices.map(candidate => ({
                        label: candidate.name,
                        description: candidate.url,
                        device: candidate
                    })),
                    { placeHolder: "Select a CircuitPython device" }
                );
                if (!selected) {
                    return;
                }
                device = selected.device;
            }

            const sourceUris = droppedUris ?? await vscode.window.showOpenDialog({
                title: "Select workspace files and folders to upload",
                openLabel: "Upload",
                canSelectFiles: true,
                canSelectFolders: true,
                canSelectMany: true,
                defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri
            });
            if (!sourceUris?.length) {
                return;
            }

            const confirmed = await vscode.window.showWarningMessage(
                `Upload ${sourceUris.length} selected item(s) to ${device.name}? Existing files with the same names will be overwritten.`,
                { modal: true },
                "Upload"
            );
            if (confirmed !== "Upload") {
                return;
            }

            const storedDevices = await this.deviceManager.retrieveStoreDevices();
            const isStored = storedDevices.some(
                storedDevice => storedDevice.id === device.id
            );
            let password: string | undefined;
            if (await this.deviceManager.deviceHasNoStoredCredentials(device)) {
                password = await vscode.window.showInputBox({
                    title: device.name,
                    prompt: "Enter device password",
                    password: true
                });
                if (password === undefined) {
                    return;
                }
            }

            if (isStored) {
                if (password !== undefined) {
                    await this.deviceManager.setDevicePassword(device, password);
                }
            } else {
                await this.deviceManager.addDevice(device, password);
            }

            const client = await this.deviceManager.getClientByDevice(device);
            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: `Uploading to ${device.name}...`
                },
                () => this.workspaceSyncService.uploadWorkspaceItems(
                    client,
                    sourceUris,
                    remoteDirectory
                )
            );

            this.treeProviders.forEach(provider => provider.refresh());
            vscode.window.showInformationMessage(
                `Selected items uploaded to ${device.name}.`
            );
        } catch (error) {
            vscode.window.showErrorMessage(
                error instanceof Error ? error.message : String(error)
            );
        }
    };

    private downloadDevice = async (item: ICircuitPythonNode): Promise<void> => {

        if (! await this.deviceManager.supportsLocalDeviceFiles()) {
            vscode.window.showInformationMessage(
                "Device store doesn't support local file storage."
            );
            return;
        }

        var device: CircuitPythonDevice;

        // Pick device if not supplied
        if (!item || !item.device) {

            const devices = await this.deviceManager.retrieveNetworkDevices();

            if (devices.length === 0) {

                vscode.window.showInformationMessage(
                    'No devices found.'
                );

                return;
            }

            const selectedPick =
                await vscode.window.showQuickPick(
                    devices.map(
                        device => ({
                            label: device.name,
                            description: device.url,
                            device
                        })
                    ),
                    {
                        placeHolder:
                            'Select a CircuitPython device'
                    }
                );

            if (!selectedPick) {
                return;
            }

            device = selectedPick.device;

        } else {
            device = item.device;
        }

        // Ensure device is added to store
        try {
            await this.deviceManager.addDevice(device);
        } catch (error) {
            vscode.window.showErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
            return;
        }


        // Ensure password available if not prompt for it
        if (await this.deviceManager.deviceHasNoStoredCredentials(device)) {

            const password =
                await vscode.window.showInputBox({
                    title: `${device.name}`,
                    prompt: 'Enter device password',
                    password: true
                });

            if (!password) {
                return;
            }

            try {

                await this.deviceManager.setDevicePassword(
                    device,
                    password
                );

            } catch (error) {

                vscode.window.showErrorMessage(
                    error instanceof Error
                        ? error.message
                        : String(error)
                );
                return;
            }
        }

        // Check for device folder
        let overwriteFolder = true;
        if (await this.deviceManager.hasLocalDeviceFiles(device)) {
            const deviceFolder = await this.deviceManager.getLocalFolderPath(device);
            const response = await vscode.window.showWarningMessage(
                `Local folder already exists, overwrite it?\n\n${deviceFolder}`,
                { modal: true },
                "Overwrite Folder",
                "Dont Overwrite"
            );

            if (response === undefined) {
                return;
            }

            overwriteFolder = response === "Overwrite Folder";
        }


        if (overwriteFolder) {
            // Device ready, download files
            await vscode.window.withProgress(
                {
                    location:
                        vscode.ProgressLocation.Notification,
                    title:
                        `Downloading ${device.name}...`
                },
                async () => {

                    try {
                        await this.deviceManager
                            .downloadDeviceFiles(
                                device
                            );
                    } catch (error) {

                        vscode.window.showErrorMessage(
                            error instanceof Error
                                ? error.message
                                : String(error)
                        );
                        return;
                    }
                    this.treeProviders.forEach(provider => provider.refresh());

                    vscode.window.showInformationMessage(
                        `${device.name} downloaded successfully.`
                    );
                }
            );
        } else {
            this.treeProviders.forEach(provider => provider.refresh());

            vscode.window.showInformationMessage(
                `${device.name} added successfully.`
            );

        }
    };

}