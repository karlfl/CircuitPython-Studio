import * as vscode from "vscode";

import { DirectoryContainerNode } from "./DirectoryContainerNode";
import { CircuitPythonDeviceManager } from "../../managers/DeviceManager";
import { CircuitPythonDevice } from "../CircuitPythonDevice";
import { ICircuitPythonNode } from "./ICircuitPythonNode";

export class DirectoryNode extends DirectoryContainerNode {

    public get label(): string {
        return this.uri.path.split("/").pop() ?? "";
    }

    public get name(): string {
        return this.label;
    }

    public getTreeItem(): vscode.TreeItem {
        const item = new vscode.TreeItem(
            this.label,
            vscode.TreeItemCollapsibleState.Collapsed
        );

        item.resourceUri = this.uri;

        item.contextValue = "directory";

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