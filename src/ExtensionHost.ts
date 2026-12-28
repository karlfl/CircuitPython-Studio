import * as vscode from 'vscode';

import { DeviceStore_Workspace } from './clients/DeviceStore_Workspace';
import { CircuitPythonDeviceManager } from './managers/DeviceManager';
import { CircuitPythonFileSystemProvider } from './providers/CircuitPythonFileSystemProvider';
import { CircuitPythonTreeProvider } from './providers/CircuitPythonTreeProvider';

import { InfoPanelManager } from './managers/InfoPanelManager';

import { DeviceCommands } from './commands/DeviceCommands';
import { ItemCommands } from './commands/ItemCommands';

import { CircuitPythonDiscoveryService } from './services/CircuitPythonDiscoveryService';
import { CircuitPythonWorkspaceSyncService } from './services/CircuitPythonWorkspaceSyncService';

export class ExtensionHost implements vscode.Disposable {

    private readonly deviceCommands: DeviceCommands;
    private readonly itemCommands: ItemCommands;

    public readonly deviceManager: CircuitPythonDeviceManager;

    public readonly discoveryService: CircuitPythonDiscoveryService;

    public readonly treeProviderWorkspace: CircuitPythonTreeProvider;
    public readonly treeProviderNetwork: CircuitPythonTreeProvider;
    public readonly treeProviders: CircuitPythonTreeProvider[];
    public readonly fileSystemProvider: CircuitPythonFileSystemProvider;
    public readonly infoPanelManager: InfoPanelManager;


    private constructor(
        context: vscode.ExtensionContext,
    ) {
        //
        // Infrastructure
        //
        this.discoveryService = new CircuitPythonDiscoveryService();

        const deviceStore = new DeviceStore_Workspace(context);

        //
        // Domain
        //
        this.deviceManager = new CircuitPythonDeviceManager(deviceStore, this.discoveryService);

        context.subscriptions.push(
            new CircuitPythonWorkspaceSyncService().watchWorkspace(this.deviceManager)
        );

        //
        // VS Code Services
        //
        this.fileSystemProvider =
            new CircuitPythonFileSystemProvider(
                this.deviceManager
            );

        this.treeProviderWorkspace =
            new CircuitPythonTreeProvider(
                this.deviceManager, false  //use device store
            );

        this.treeProviderNetwork =
            new CircuitPythonTreeProvider(
                this.deviceManager, true //scan for devices
            );

        this.treeProviders = [
            this.treeProviderWorkspace,
            this.treeProviderNetwork
        ];

        this.infoPanelManager = new InfoPanelManager();

        //
        // File System Provider
        //
        context.subscriptions.push(
            vscode.workspace.registerFileSystemProvider(
                "circuitpython",
                this.fileSystemProvider,
                {
                    isCaseSensitive: true
                }
            )
        );

        //
        // Tree View Providers
        //
        context.subscriptions.push(
            //Workspace Devices
            vscode.window.createTreeView(
                "circuitpythonExplorer",
                {
                    treeDataProvider: this.treeProviderWorkspace
                }
            ),
            //Network Scan
            vscode.window.createTreeView(
                "circuitpythonDiscovery",
                {
                    treeDataProvider: this.treeProviderNetwork,
                    dragAndDropController: this.treeProviderNetwork
                }
            )
        );

        // Define and register the extension commands
        this.deviceCommands = new DeviceCommands(
            context,
            this.deviceManager,
            this.treeProviders,
            this.infoPanelManager,
            this.discoveryService
        );

        this.itemCommands = new ItemCommands(
            context,
            this.deviceManager,
            this.treeProviders
        );

        // Refresh the tree providers if the editable file extensions config changes
        context.subscriptions.push(
            vscode.workspace.onDidChangeConfiguration(event => {
                if (event.affectsConfiguration("circuitpython-studio.editableFileExtensions")) {
                    this.treeProviderNetwork.refresh();
                    this.treeProviderWorkspace.refresh();
                }

            })
        );

    }

    public static async create(
        context: vscode.ExtensionContext
    ): Promise<ExtensionHost> {

        //
        // Create and Return the Host
        //
        return new ExtensionHost(
            context,
        );

    }

    public dispose(): void {
    }
}