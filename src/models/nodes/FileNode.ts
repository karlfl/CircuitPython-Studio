import * as vscode from "vscode";

import { ICircuitPythonNode } from "./ICircuitPythonNode";
import { CircuitPythonDevice } from "../CircuitPythonDevice";
import { CircuitPythonNodeBase } from "./CircuitPythonNodeBase";

export class FileNode extends CircuitPythonNodeBase {

    constructor(
        public readonly device: CircuitPythonDevice,
        public readonly path: string,
        public readonly parent?: ICircuitPythonNode
    ) {
        super(device, path, parent);
    }

    public get label(): string {
        return this.uri.path.split("/").pop() ?? "";
    }

    public get name(): string {
        return this.label;
    }

    public get isDirectory(): boolean {
        return false;
    }

    public getTreeItem(): vscode.TreeItem {

        const item = new vscode.TreeItem(
            this.name,
            vscode.TreeItemCollapsibleState.None
        );

        item.resourceUri = this.uri;

        item.contextValue = "file";
        // item.contextValue = this.isEditable()
        //     ? "editableFile"
        //     : "binaryFile";

        if (this.isEditable()) {
            item.command = {
                command: "circuitpython-studio.openItem",
                title: "Open",
                arguments: [this.uri]
            };
        }

        return item;
    }

    public async getChildren(): Promise<ICircuitPythonNode[]> {
        return [];
    }

    private isEditable(): boolean {

        const extension = this.uri.path
            .split(".")
            .pop()
            ?.toLowerCase();

        const editableExtensions = vscode.workspace
            .getConfiguration("circuitpython-studio")
            .get<string[]>("editableFileExtensions", []);

        return editableExtensions.some(
            ext => ext.toLowerCase().replace(/^\./, "") === extension
        );
    }
}