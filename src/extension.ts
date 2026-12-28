import * as vscode from 'vscode';

import { ExtensionHost } from './ExtensionHost';


export async function activate(context: vscode.ExtensionContext) {

	console.log("CircuitPython Studio activating...");
	context.subscriptions.push((await ExtensionHost.create(context)));
	console.log("CircuitPython Studio activated");

}

export function deactivate() {
}