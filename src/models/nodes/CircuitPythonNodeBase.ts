import * as vscode from 'vscode';

import { CircuitPythonDevice } from "../CircuitPythonDevice";
import { ICircuitPythonNode } from "./ICircuitPythonNode";

export abstract class CircuitPythonNodeBase implements ICircuitPythonNode {

    constructor(
        public readonly device: CircuitPythonDevice,
        public readonly path: string,
        public readonly parent?: ICircuitPythonNode
    ) {}

    abstract get label(): string;
    abstract get name(): string;
    abstract get isDirectory(): boolean;

    
    abstract getTreeItem(): vscode.TreeItem ;

    abstract getChildren(): Promise<ICircuitPythonNode[]>;

    public get uri(): vscode.Uri {

        return vscode.Uri.from({
            scheme: "circuitpython",
            authority: this.device.id,
            path: this.path
        });
    }
}