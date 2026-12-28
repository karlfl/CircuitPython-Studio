import * as vscode from "vscode";

import { DirectoryContainerNode } from "./DirectoryContainerNode";
import { CircuitPythonDeviceManager } from "../../managers/DeviceManager";
import { CircuitPythonDevice } from "../CircuitPythonDevice";
import { DirectoryNode } from "./DirectoryNode";
import { ICircuitPythonNode } from "./ICircuitPythonNode";

export class DeviceNode extends DirectoryContainerNode {
    constructor(
        deviceManager: CircuitPythonDeviceManager,
        device: CircuitPythonDevice,
        path: string,
        parent?: ICircuitPythonNode,
        public readonly isWorkspaceDevice: boolean = false
    ) {
        super(deviceManager, device, path, parent);
    }

    public get label(): string {
        return "/";
    }

    public get name(): string {
        return this.device.name;
    }

    public getTreeItem(): vscode.TreeItem {

        const item = new vscode.TreeItem(
            this.device.name,
            this.isWorkspaceDevice
                ? vscode.TreeItemCollapsibleState.None
                : vscode.TreeItemCollapsibleState.Collapsed
        );

        //Set the icon for the device node to the Blinka logo
        const extension = vscode.extensions.getExtension(
            "karlfl.circuitpython-studio"
        );
        if (extension) {
            item.iconPath = vscode.Uri.joinPath(
                extension.extensionUri,
                "resources",
                "blinka.png"
            );
        }
        item.contextValue = "device";
        item.tooltip = `${this.device.name}\n${this.device.url}`;

        if (this.isWorkspaceDevice) {
            item.command = {
                command: "circuitpython-studio.openWorkspaceDeviceFolder",
                title: "Open Workspace Device Folder",
                arguments: [this.device]
            };
        }

        return item;
    }

    public buildDirectoryNode(
        deviceManager: CircuitPythonDeviceManager,
        device: CircuitPythonDevice,
        path: string,
        parent?: ICircuitPythonNode
    ): DirectoryNode {
        return new DirectoryNode(
            deviceManager,
            device,
            path,
            parent
        );
    }
}