import * as vscode from "vscode";

import { ICircuitPythonNode } from "./ICircuitPythonNode";
import { CircuitPythonDevice } from "../CircuitPythonDevice";

export class MessageNode implements ICircuitPythonNode {

    public readonly uri: vscode.Uri;

    constructor(
        public readonly message: string,
        public readonly parent?: ICircuitPythonNode,
        public readonly informational: boolean = true
    ) {
        this.uri = vscode.Uri.from({
            scheme: "circuitpython",
            path: `/message/${encodeURIComponent(message)}`
        });
    }

    public get device() {
        return undefined;
    }

    public get label() {
        return this.uri.toString();
    };

    public get name() {
        return this.message;
    };

    public get isDirectory(): boolean {
        return false;
    }

    public getTreeItem(): vscode.TreeItem {

        const item = new vscode.TreeItem(
            this.message,
            vscode.TreeItemCollapsibleState.None
        );

        item.contextValue = "message";
        if (this.informational) {
            item.iconPath = new vscode.ThemeIcon(
                "info"
            );
        } else {
            item.iconPath = new vscode.ThemeIcon(
                "warning"
            );
        }

        return item;
    }

    public async getChildren(): Promise<ICircuitPythonNode[]> {
        return [];
    }

}