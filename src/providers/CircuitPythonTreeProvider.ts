import * as vscode from 'vscode';

import { CircuitPythonDeviceManager } from '../managers/DeviceManager';
import { ICircuitPythonNode } from '../models/nodes/ICircuitPythonNode';
import { DeviceNode } from '../models/nodes/DeviceNode';
import { MessageNode } from '../models/nodes/MessageNode';
import { CircuitPythonDevice } from '../models/CircuitPythonDevice';

export class CircuitPythonTreeProvider
    implements
        vscode.TreeDataProvider<ICircuitPythonNode>,
        vscode.TreeDragAndDropController<ICircuitPythonNode> {

    public readonly dragMimeTypes: readonly string[] = [];
    public readonly dropMimeTypes: readonly string[] = [
        "text/uri-list",
        "files"
    ];

    private readonly _onDidChangeTreeData =
        new vscode.EventEmitter<ICircuitPythonNode | undefined>();

    public readonly onDidChangeTreeData = this._onDidChangeTreeData.event;


    constructor(
        private readonly deviceManager: CircuitPythonDeviceManager,
        private readonly showNetworkDevices: boolean
    ) { }

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(
        element: ICircuitPythonNode
    ): vscode.TreeItem {

        return element.getTreeItem();
    }

    async handleDrop(
        target: ICircuitPythonNode | undefined,
        dataTransfer: vscode.DataTransfer,
        token: vscode.CancellationToken
    ): Promise<void> {
        if (token.isCancellationRequested) {
            return;
        }

        if (!target?.device || !target.isDirectory) {
            vscode.window.showInformationMessage(
                "Drop files or folders onto a device or directory."
            );
            return;
        }

        const uriList = await dataTransfer
            .get("text/uri-list")
            ?.asString();
        const sourceUris = (uriList ?? "")
            .split(/\r?\n/)
            .map(uri => uri.trim())
            .filter(uri => uri.length > 0 && !uri.startsWith("#"))
            .map(uri => vscode.Uri.parse(uri));

        const droppedFile = dataTransfer.get("files")?.asFile();
        if (droppedFile?.uri) {
            sourceUris.push(droppedFile.uri);
        }

        const uniqueSourceUris = [
            ...new Map(sourceUris.map(uri => [uri.toString(), uri])).values()
        ];
        if (uniqueSourceUris.length === 0) {
            vscode.window.showInformationMessage(
                "The dropped items could not be read. Drag files or folders from the Explorer."
            );
            return;
        }

        await vscode.commands.executeCommand(
            "circuitpython-studio.uploadWorkspaceItems",
            target,
            uniqueSourceUris
        );
    }

    async getChildren(
        element?: ICircuitPythonNode
    ): Promise<ICircuitPythonNode[]> {

        if (!element) {

            // root element children are the devices.
            var devices: CircuitPythonDevice[];
            if (this.showNetworkDevices) {
                devices = await this.deviceManager.retrieveNetworkDevices();
            }
            else {
                devices = await this.deviceManager.retrieveStoreDevices();
            }

            devices.sort(
                (a, b) =>
                    a.name.localeCompare(
                        b.name,
                        undefined,
                        {
                            sensitivity: "base"
                        }
                    )
            );

            if (devices.length === 0) {
                return [
                    new MessageNode(
                        (this.showNetworkDevices) ?
                            'No network devices found' :
                            `No ${this.deviceManager.storeName} devices found.`)
                ];
            }

            return devices.map(
                device =>
                    new DeviceNode(
                        this.deviceManager,
                        device,
                        "/",
                        undefined,
                        !this.showNetworkDevices
                    )
            );
        } else {
            //Only return children for network discovery trees
            if (this.showNetworkDevices) {
                // All other elements have their own children
                return element.getChildren();
            } 
            return [
                    new MessageNode("View device files in explorer", undefined, true)
            ];
        }

    }

}