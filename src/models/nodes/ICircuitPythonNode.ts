import * as vscode from 'vscode';
import { CircuitPythonDevice } from '../CircuitPythonDevice';

export interface ICircuitPythonNode {

    readonly device?: CircuitPythonDevice;
    readonly parent?: ICircuitPythonNode;

    readonly uri?: vscode.Uri;
    
    readonly label: string;
    readonly name: string;
    readonly isDirectory: boolean;

    getTreeItem(): vscode.TreeItem;
    getChildren(): Promise<ICircuitPythonNode[]>;
}