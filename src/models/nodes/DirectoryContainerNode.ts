import * as vscode from "vscode";

import { combinePath } from "../../utils/combinePath";

import { ICircuitPythonNode } from "./ICircuitPythonNode";
import { CircuitPythonNodeBase } from "./CircuitPythonNodeBase";
import { FileNode } from "./FileNode";

import { CircuitPythonDeviceManager } from "../../managers/DeviceManager";
import { CircuitPythonDevice } from "../CircuitPythonDevice";
import { MessageNode } from "./MessageNode";

export abstract class DirectoryContainerNode extends CircuitPythonNodeBase {
    constructor(
        protected readonly deviceManager: CircuitPythonDeviceManager,
        public readonly device: CircuitPythonDevice,
        path: string,
        parent?: ICircuitPythonNode
    ) {
        super(device, path, parent);
    }

    public get isDirectory(): boolean {
        return true;
    }

    public async getChildren(): Promise<ICircuitPythonNode[]> {

        if (await this.deviceManager.deviceHasNoStoredCredentials(this.device)) {
            return [
                new MessageNode("No device credentials found.", this)
            ];
        }

        const client =
            await this.deviceManager.getClientByDevice(this.device);

        const entries =
            await client.listDirectory(this.uri.path);

        entries.sort((a, b) => {

            if (a.directory && !b.directory) {
                return -1;
            }

            if (!a.directory && b.directory) {
                return 1;
            }

            return a.name.localeCompare(
                b.name,
                undefined,
                { sensitivity: "base" }
            );
        });

        return entries.map(entry => {

            const childPath = combinePath(
                this.uri.path,
                entry.name
            );

            return entry.directory
                ? this.buildDirectoryNode(
                    this.deviceManager,
                    this.device,
                    childPath,
                    this
                )
                : new FileNode(
                    this.device,
                    childPath,
                    this
                );
        });
    }

    public abstract getTreeItem(): vscode.TreeItem;

    /**
     * Creates a concrete directory node for a child path.
     */
    public abstract buildDirectoryNode(
        deviceManager: CircuitPythonDeviceManager,
        device: CircuitPythonDevice,
        path: string,
        parent?: ICircuitPythonNode
    ): ICircuitPythonNode;

}
