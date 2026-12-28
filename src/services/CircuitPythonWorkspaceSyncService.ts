import * as vscode from "vscode";

import { CircuitPythonDevice } from "../models/CircuitPythonDevice";
import { ICircuitPythonClient } from "../models/client/ICircuitPythonClient";
import { CircuitPythonClientError } from "../models/client/CircuitPythonClientError";
import { CircuitPythonDeviceManager } from "../managers/DeviceManager";
import { generateDeviceFolderName } from "../utils/DeviceFolderName";
import { combinePath } from "../utils/combinePath";
import { CircuitPythonWebClient } from "../clients/CircuitPythonWebClient";

export class CircuitPythonWorkspaceSyncService {

    constructor() { }

    async downloadDevice(
        device: CircuitPythonDevice,
        client: CircuitPythonWebClient
    ): Promise<void> {

        const workspaceFolder =
            vscode.workspace.workspaceFolders?.[0];

        if (!workspaceFolder) {

            throw new Error(
                "A workspace folder must be open."
            );
        }

        const rootUri =
            vscode.Uri.joinPath(
                workspaceFolder.uri,
                "CPDevices",
                generateDeviceFolderName(device.name, device.id)
            );

        await vscode.workspace.fs.createDirectory(
            rootUri
        );

        await this.downloadDirectory(
            client,
            "/",
            rootUri
        );
    }

    async uploadWorkspaceItems(
        client: ICircuitPythonClient,
        sourceUris: vscode.Uri[],
        remoteDirectory: string
    ): Promise<void> {
        for (const sourceUri of sourceUris) {
            const name = sourceUri.path.replace(/\/+$/, "").split("/").pop();
            if (!name) {
                throw new Error(`Unable to determine the name of '${sourceUri.fsPath}'.`);
            }

            await this.uploadItem(
                client,
                sourceUri,
                combinePath(remoteDirectory, name)
            );
        }
    }

    watchWorkspace(deviceManager: CircuitPythonDeviceManager): vscode.Disposable {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (!workspaceFolder) {
            return new vscode.Disposable(() => { });
        }

        const devicesRoot = vscode.Uri.joinPath(workspaceFolder.uri, "CPDevices");
        const watcher = vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(workspaceFolder, "CPDevices/**/*")
        );
        const disposables: vscode.Disposable[] = [watcher];
        const timers = new Map<string, ReturnType<typeof setTimeout>>();
        let pending = Promise.resolve();

        const schedule = (uri: vscode.Uri, deleted: boolean): void => {
            const key = uri.toString();
            const existingTimer = timers.get(key);
            if (existingTimer) {
                clearTimeout(existingTimer);
            }

            timers.set(key, setTimeout(() => {
                timers.delete(key);
                pending = pending
                    .then(() => this.syncWorkspaceChange(
                        deviceManager,
                        devicesRoot,
                        uri,
                        deleted
                    ))
                    .catch(error => {
                        vscode.window.showErrorMessage(
                            `Failed to sync '${uri.fsPath}' to the device: ${this.errorMessage(error)}`
                        );
                    });
            }, 200));
        };

        disposables.push(
            watcher.onDidCreate(uri => schedule(uri, false)),
            watcher.onDidChange(uri => schedule(uri, false)),
            watcher.onDidDelete(uri => schedule(uri, true)),
            new vscode.Disposable(() => {
                for (const timer of timers.values()) {
                    clearTimeout(timer);
                }
                timers.clear();
            })
        );

        return vscode.Disposable.from(...disposables);
    }

    private async syncWorkspaceChange(
        deviceManager: CircuitPythonDeviceManager,
        devicesRoot: vscode.Uri,
        uri: vscode.Uri,
        deleted: boolean
    ): Promise<void> {
        const relativePath = uri.path.slice(devicesRoot.path.length).replace(/^\/+/, "");
        const [deviceFolder, ...segments] = relativePath.split("/");

        if (!deviceFolder || segments.length === 0 ||
            segments.some(segment => this.isExcluded(segment))) {
            return;
        }

        const devices = await deviceManager.retrieveStoreDevices();
        const device = devices.find(
            candidate =>
                generateDeviceFolderName(candidate.name, candidate.id) === deviceFolder
        );

        if (!device) {
            return;
        }

        if (await deviceManager.deviceHasNoStoredCredentials(device)) {
            throw new Error(
                `No credentials found for '${device.name}'. Store the device password before syncing workspace changes.`
            );
        }

        const client = await deviceManager.getClientByDevice(device);
        const remotePath = `/${segments.join("/")}`;

        if (deleted) {
            await this.deleteRemoteItemIfExists(client, remotePath);
            return;
        }

        let stat: vscode.FileStat;
        try {
            stat = await vscode.workspace.fs.stat(uri);
        } catch (error) {
            if (error instanceof vscode.FileSystemError && error.code === "FileNotFound") {
                await this.deleteRemoteItemIfExists(client, remotePath);
                return;
            }
            throw error;
        }

        if ((stat.type & vscode.FileType.SymbolicLink) !== 0) {
            throw new Error(`Symbolic links are not supported for device sync: '${uri.fsPath}'.`);
        }

        if ((stat.type & vscode.FileType.Directory) !== 0) {
            await this.ensureRemoteDirectory(client, remotePath);
            return;
        }

        if ((stat.type & vscode.FileType.File) !== 0) {
            await this.uploadFile(client, uri, remotePath);
            return;
        }

        throw new Error(`Unsupported workspace file type: '${uri.fsPath}'.`);
    }

    private async uploadItem(
        client: ICircuitPythonClient,
        localUri: vscode.Uri,
        remotePath: string
    ): Promise<void> {
        const name = localUri.path.replace(/\/+$/, "").split("/").pop() ?? "";
        if (this.isExcluded(name)) {
            return;
        }

        const stat = await vscode.workspace.fs.stat(localUri);
        if ((stat.type & vscode.FileType.SymbolicLink) !== 0) {
            throw new Error(`Symbolic links are not supported for upload: '${localUri.fsPath}'.`);
        }

        if ((stat.type & vscode.FileType.Directory) !== 0) {
            await this.ensureRemoteDirectory(client, remotePath);
            const entries = await vscode.workspace.fs.readDirectory(localUri);

            for (const [entryName] of entries) {
                await this.uploadItem(
                    client,
                    vscode.Uri.joinPath(localUri, entryName),
                    combinePath(remotePath, entryName)
                );
            }
            return;
        }

        if ((stat.type & vscode.FileType.File) !== 0) {
            await this.uploadFile(client, localUri, remotePath);
            return;
        }

        throw new Error(`Unsupported workspace file type: '${localUri.fsPath}'.`);
    }

    private async uploadFile(
        client: ICircuitPythonClient,
        localUri: vscode.Uri,
        remotePath: string
    ): Promise<void> {
        const separator = remotePath.lastIndexOf("/");
        const remoteDirectory = separator <= 0
            ? "/"
            : remotePath.slice(0, separator);
        const fileName = remotePath.slice(separator + 1);

        await this.ensureRemoteDirectory(client, remoteDirectory);

        const existing = (await client.listDirectory(remoteDirectory))
            .find(entry => entry.name === fileName);
        if (existing?.directory) {
            throw new Error(`A directory already exists at '${remotePath}'.`);
        }

        const content = await vscode.workspace.fs.readFile(localUri);
        if (existing) {
            try {
                const remoteContent = await client.readFile(remotePath);
                if (this.bytesEqual(content, remoteContent)) {
                    return;
                }
            } catch (error) {
                if (!(error instanceof CircuitPythonClientError) || error.status !== 404) {
                    throw error;
                }
            }
        }

        await client.writeFile(remotePath, content);
    }

    private async ensureRemoteDirectory(
        client: ICircuitPythonClient,
        remotePath: string
    ): Promise<void> {
        const normalizedPath = remotePath.replace(/\/+$/, "") || "/";
        if (normalizedPath === "/") {
            return;
        }

        const separator = normalizedPath.lastIndexOf("/");
        const parentPath = separator <= 0
            ? "/"
            : normalizedPath.slice(0, separator);
        const name = normalizedPath.slice(separator + 1);

        await this.ensureRemoteDirectory(client, parentPath);
        const existing = (await client.listDirectory(parentPath))
            .find(entry => entry.name === name);

        if (existing?.directory) {
            return;
        }
        if (existing) {
            throw new Error(`A file already exists at '${normalizedPath}'.`);
        }

        await client.newDirectory(normalizedPath);
    }

    private async deleteRemoteItemIfExists(
        client: ICircuitPythonClient,
        remotePath: string
    ): Promise<void> {
        const separator = remotePath.lastIndexOf("/");
        const parentPath = separator <= 0
            ? "/"
            : remotePath.slice(0, separator);
        const name = remotePath.slice(separator + 1);

        try {
            const existing = (await client.listDirectory(parentPath))
                .some(entry => entry.name === name);
            if (existing) {
                await client.deleteItem(remotePath);
            }
        } catch (error) {
            if (!(error instanceof CircuitPythonClientError) || error.status !== 404) {
                throw error;
            }
        }
    }

    private async downloadDirectory(
        client: ICircuitPythonClient,
        remotePath: string,
        localUri: vscode.Uri
    ): Promise<void> {

        const entries =
            await client.listDirectory(
                remotePath
            );

        for (const entry of entries) {
            if (this.isExcluded(entry.name)) {
                continue;
            }

            const remoteChildPath =
                remotePath === "/"
                    ? `/${entry.name}`
                    : `${remotePath}/${entry.name}`;

            const localChildUri =
                vscode.Uri.joinPath(
                    localUri,
                    entry.name
                );

            if (entry.directory) {

                await vscode.workspace.fs.createDirectory(
                    localChildUri
                );

                await this.downloadDirectory(
                    client,
                    remoteChildPath,
                    localChildUri
                );

                continue;
            }

            const content =
                await client.readFile(
                    remoteChildPath
                );

            await vscode.workspace.fs.writeFile(
                localChildUri,
                content
            );
        }
    }

    private isExcluded(name: string): boolean {

        const exclusions = vscode.workspace
            .getConfiguration("circuitpython-studio")
            .get<string[]>("downloadExclusions", []);

        return exclusions.some(pattern => {

            const regex = new RegExp(
                "^" +
                pattern
                    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
                    .replace(/\*/g, ".*") +
                "$"
            );

            return regex.test(name);
        });
    }

    private bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
        return left.length === right.length &&
            left.every((byte, index) => byte === right[index]);
    }

    private errorMessage(error: unknown): string {
        return error instanceof Error ? error.message : String(error);
    }
}
