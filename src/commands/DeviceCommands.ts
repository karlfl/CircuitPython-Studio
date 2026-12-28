import * as vscode from 'vscode';

import { showBusy } from '../utils/status';

import { CircuitPythonDeviceManager } from '../managers/DeviceManager';
import { CircuitPythonTreeProvider } from '../providers/CircuitPythonTreeProvider';
import { CircuitPythonDiscoveryService } from '../services/CircuitPythonDiscoveryService';
import { InfoPanelManager } from '../managers/InfoPanelManager';

import { CircuitPythonDevice } from '../models/CircuitPythonDevice';
import { ICircuitPythonClientDeviceInfo } from '../models/client/ICircuitPythonClientDeviceInfo';
import { ICircuitPythonNode } from '../models/nodes/ICircuitPythonNode';
import { ICircuitPythonClientDiskInfo } from '../models/client/ICircuitPythonClientDiskInfo';

import { CircuitPythonSerialPanel } from '../terminals/CircuitPythonSerialPanel';
import { CircuitPythonSerialTerminal } from '../terminals/CircuitPythonSerialTerminal';

import { generateDeviceFolderName } from '../utils/DeviceFolderName';

export class DeviceCommands {

    constructor(
        context: vscode.ExtensionContext,
        private readonly deviceManager: CircuitPythonDeviceManager,
        private readonly treeProviders: CircuitPythonTreeProvider[],
        private readonly infoPanelManager: InfoPanelManager,
        private readonly discoveryService: CircuitPythonDiscoveryService
    ) {

        context.subscriptions.push(
            vscode.commands.registerCommand('circuitpython-studio.AddManualDevice', this.addDevice),
            vscode.commands.registerCommand('circuitpython-studio.addNetworkDevice', this.addNetworkDeviceToStore),
            vscode.commands.registerCommand('circuitpython-studio.removeDevice', this.removeDevice),
            vscode.commands.registerCommand('circuitpython-studio.viewDeviceInfo', this.viewDeviceinfo),
            vscode.commands.registerCommand(
                'circuitpython-studio.openDeviceWebPage',
                this.openDeviceWebPage
            ),

            vscode.commands.registerCommand('circuitpython-studio.setDevicePassword', this.setDevicePassword),
            vscode.commands.registerCommand('circuitpython-studio.removeDevicePassword', this.removeDevicePassword),

            vscode.commands.registerCommand('circuitpython-studio.refreshWorkspaceDevices', this.refreshDevices),
            vscode.commands.registerCommand('circuitpython-studio.refreshNetworkDevices', this.refreshDevices),

            // vscode.commands.registerCommand('circuitpython-studio.showNetworkDevices', this.selectDeviceFromNetwork),
            vscode.commands.registerCommand('circuitpython-studio.mountDevice', this.mountDevice),

            vscode.commands.registerCommand("circuitpython-studio.openSerial", this.openSerialTerminal)
        );
    }

    private addDevice = async () => {

        const name =
            await vscode.window.showInputBox({
                prompt: 'Device name',
                placeHolder: 'Circuit Python Device'
            });

        if (!name) {
            return;
        }

        const url =
            await vscode.window.showInputBox({
                prompt: 'Device URL',
                placeHolder: 'http://192.168.1.xx:80'
            });

        if (!url) {
            return;
        }

        const deviceInfo = await this.deviceManager.getDeviceInfo(url);
        if (deviceInfo === undefined) {
            vscode.window.showErrorMessage(
                `Could not retrieve device info for '${name}' at ${url}.`
            );
            return;
        }

        const password =
            await vscode.window.showInputBox({
                prompt: 'Password',
                password: true
            });

        if (!password) {
            return;
        }

        try {

            await this.deviceManager.addDevice(
                CircuitPythonDevice.fromDeviceInfo(deviceInfo),
                password
            );

            this.treeProviders.forEach(provider => provider.refresh());

        } catch (error) {

            vscode.window.showErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        vscode.window.showInformationMessage(
            `Successfully added: '${name}'`
        );

    };

    private removeDevice = async (item?: ICircuitPythonNode) => {

        var device: CircuitPythonDevice | undefined;

        if (!item || !item.device) {
            device =
                await this.selectDeviceFromStore(false, "Select a Circuit Python device to remove from workspace");
        } else {

            device = item.device;
        }

        if (!device) { return; }


        const confirmed =
            await vscode.window.showWarningMessage(
                `Remove ${device.name} (${device.url}) from workspace?`,
                { modal: true },
                'Remove'
            );

        if (confirmed !== 'Remove') {
            return;
        }

        // Check for device folder
        let deleteFolder = false;
        if (await this.deviceManager.hasLocalDeviceFiles(device)) {
            const deviceFolder = await this.deviceManager.getLocalFolderPath(device);
            const response = await vscode.window.showWarningMessage(
                `Also delete the local workspace folder?\n\n${deviceFolder}`,
                { modal: true },
                "Delete Folder",
                "Keep Folder"
            );

            if (response === undefined) {
                return;
            }

            deleteFolder = response === "Delete Folder";
        }


        try {
            await this.deviceManager.removeDevice(
                device,
                deleteFolder
            );

            this.treeProviders.forEach(provider => provider.refresh());

        } catch (error) {

            vscode.window.showErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        this.refreshDevices();

        vscode.window.showInformationMessage(
            `Device '${device.name}' removed.`
        );
    };

    private refreshDevices = async () => {


        this.treeProviders.forEach(provider => provider.refresh());

    };

    private setDevicePassword = async (item?: ICircuitPythonNode) => {
        var device: CircuitPythonDevice;

        if (!item || !item.device) {
            const devices = await this.retrieveAllDevices();

            if (devices.length === 0) {

                vscode.window.showInformationMessage(
                    'No devices configured.'
                );

                return;
            }

            const selected =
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
                            'Select a Circuit Python device to store credentials'
                    }
                );

            if (!selected) {
                return;
            }

            device = selected.device;
        }
        else {
            device = item.device;
        }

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

            this.treeProviders.forEach(provider => provider.refresh());

        } catch (error) {

            vscode.window.showErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        vscode.window.showInformationMessage(
            `Successfully stored credentials for '${device.name}'`
        );

    };

    private removeDevicePassword = async (item?: ICircuitPythonNode) => {
        var device: CircuitPythonDevice;

        if (!item || !item.device) {
            const devices = await this.retrieveAllDevices();

            if (devices.length === 0) {

                vscode.window.showInformationMessage(
                    'No devices found in project or network.'
                );

                return;
            }

            const selected =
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
                            'Select a CircuitPython device to remove credentials'
                    }
                );

            if (!selected) {
                return;
            }

            device = selected.device;
        }
        else {
            device = item.device;
        }

        if (!device) { return; }

        const confirmed =
            await vscode.window.showWarningMessage(
                `Remove stored credentials for\n${device.name} (${device.url})?`,
                { modal: true },
                'Remove'
            );

        if (confirmed !== 'Remove') {
            return;
        }


        try {

            await this.deviceManager.removeDevicePassword(
                device
            );

            this.treeProviders.forEach(provider => provider.refresh());

        } catch (error) {

            vscode.window.showErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        vscode.window.showInformationMessage(
            `Successfully removed credentials for '${device.name}'`
        );

    };

    private viewDeviceinfo = async (item?: ICircuitPythonNode) => {

        var device: CircuitPythonDevice;

        if (!item || !item.device) {
            var devices = await this.retrieveAllDevices();

            if (devices.length === 0) {

                vscode.window.showWarningMessage(
                    'No devices found in project or network.'
                );

                return;
            }

            const selected =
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
                            'Select a Circuit Python device'
                    }
                );

            if (!selected) {
                return;
            }

            device = selected.device;
        }
        else {
            device = item.device;
        }

        const client = await this.deviceManager.getClientByDevice(device);

        var deviceInfo: ICircuitPythonClientDeviceInfo | undefined;
        var diskInfo: ICircuitPythonClientDiskInfo[];
        await showBusy(
            `Retrieving device info...`,
            async () => {
                deviceInfo = await client.getDeviceInfo();
                diskInfo = await client.getDiskInfo();
                if (deviceInfo) {
                    this.infoPanelManager.showDeviceInfoPanel(
                        device.name,
                        deviceInfo,
                        diskInfo
                    );
                }
            }
        );

        vscode.window.showInformationMessage(
            `Successfully retrieved device info for '${device.name}'`
        );

    };

    private addNetworkDeviceToStore = async (item?: ICircuitPythonNode) => {

        var device: CircuitPythonDevice;

        if (!item || !item.device) {
            const selected = await this.selectDeviceFromNetwork();

            if (!selected) { return; }

            device = selected;
        }
        else {
            device = item.device;
        }

        const name =
            await vscode.window.showInputBox({
                prompt: 'Device name',
                value: device.name,
                placeHolder: 'Circuit Python Device'
            });

        if (!name) {
            return;
        }

        // Prompt for password if it's not already stored
        var password = undefined;
        if (await this.deviceManager.deviceHasNoStoredCredentials(device)) {
            password =
                await vscode.window.showInputBox({
                    prompt: "Device Password",
                    password: true
                });

            if (!password) {
                return;
            }
        }

        try {

            await this.deviceManager.addDevice(
                device,
                password
            );

            this.treeProviders.forEach(provider => provider.refresh());

        } catch (error) {

            vscode.window.showErrorMessage(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        }

        vscode.window.showInformationMessage(
            `Successfully added: '${name}'`
        );

    };

    private selectDeviceFromNetwork = async (): Promise<CircuitPythonDevice | undefined> => {

        let discovered: CircuitPythonDevice[] = [];

        await showBusy(
            `Searching network for Circuit Python devices...`,
            async () => {
                discovered = await this.deviceManager
                    .retrieveNetworkDevices();
            }
        );

        if (discovered.length === 0) {
            vscode.window.showInformationMessage(
                'No Circuit Python devices found on network.'
            );
            return;
        }

        const selected =
            await vscode.window.showQuickPick(
                discovered.map(
                    device => ({
                        label: device.name,
                        description: device.url,
                        device
                    })
                )
            );

        return selected?.device;
    };

    private openDeviceWebPage = async (
        item?: ICircuitPythonNode
    ): Promise<void> => {
        if (!item?.device) {
            vscode.window.showErrorMessage(
                "Select a device to open its web page."
            );
            return;
        }

        let url: URL;
        try {
            url = new URL(item.device.url);
        } catch {
            vscode.window.showErrorMessage(
                `The web address for '${item.device.name}' is invalid.`
            );
            return;
        }

        if (url.protocol !== "http:" && url.protocol !== "https:") {
            vscode.window.showErrorMessage(
                `The web address for '${item.device.name}' must use HTTP or HTTPS.`
            );
            return;
        }

        const opened = await vscode.env.openExternal(
            vscode.Uri.parse(url.toString())
        );
        if (!opened) {
            vscode.window.showErrorMessage(
                `Could not open the web page for '${item.device.name}'.`
            );
        }
    };

    private selectDeviceFromStore = async (
        allowNewDevice?: boolean,
        placeHolder?: string
    ): Promise<CircuitPythonDevice | undefined> => {

        while (true) {

            const devices =
                await this.deviceManager.retrieveStoreDevices();

            const addItem = {
                label: "$(add) Add New Device",
                add: true
            };

            const items = [

                ...(allowNewDevice
                    ? [addItem]
                    : []),

                ...devices.map(device => ({
                    label: device.name,
                    description: device.url,
                    device
                }))
            ];

            const selected =
                await vscode.window.showQuickPick(
                    items,
                    { placeHolder: placeHolder }
                );

            if (!selected) {
                return undefined;
            }

            if ("add" in selected) {

                await vscode.commands.executeCommand(
                    "circuitpython-studio.AddManualDevice"
                );

                continue;
            }

            return selected.device;
        }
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

    private mountDevice = async (
        item?: ICircuitPythonNode
    ): Promise<void> => {

        var device: CircuitPythonDevice | undefined;

        if (!item || !item.device) {
            const selected = await this.selectDeviceFromNetwork();

            if (!selected) { return; }

            device = selected;
        }
        else {
            device = item.device;
        }


        vscode.workspace.updateWorkspaceFolders(
            vscode.workspace.workspaceFolders?.length ?? 0,
            0,
            {
                uri: device.getRootUri(),
                name: device.name
            }
        );
    };

    private openSerialSimple = async (
        node: ICircuitPythonNode
    ): Promise<void> => {

        try {
            const device = node.device!;

            const client =
                await this.deviceManager.getSerialClientByDevice(device);

            const panel = new CircuitPythonSerialPanel(
                device,
                client
            );

            await panel.connect();

        } catch (error) {
            vscode.window.showErrorMessage(
                `Failed to open serial console: ${error instanceof Error
                    ? error.message
                    : String(error)
                }`
            );
        }
    };

    private openSerialTerminal = async (
        node: ICircuitPythonNode
    ): Promise<void> => {

        try {

            const device = node.device!;

            // Use the workspace folder name when available
            const displayName = generateDeviceFolderName(device.name, device.id);

            await CircuitPythonSerialTerminal.openOrShow(
                device,
                displayName,
                () => this.deviceManager.getSerialClientByDevice(device)
            );

        } catch (error) {

            vscode.window.showErrorMessage(
                `Failed to open serial console: ${error instanceof Error
                    ? error.message
                    : String(error)
                }`
            );
        }
    };
}