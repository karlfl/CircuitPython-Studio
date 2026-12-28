import * as vscode from "vscode";

import { CircuitPythonDeviceManager } from "../managers/DeviceManager";
import { ICircuitPythonClientDirectoryEntry } from "../models/client/ICircuitPythonClientDirectoryEntry";

import { showBusy } from "../utils/status";

export class CircuitPythonFileSystemProvider
    implements vscode.FileSystemProvider, vscode.Disposable {

    private readonly emitter = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
    readonly onDidChangeFile = this.emitter.event;

    private readonly directoryCache =
        new Map<
            string,
            ICircuitPythonClientDirectoryEntry[]
        >();

    private readonly missingPaths = new Set<string>();
    private readonly ignoredRoots = [
        "/.claude",
        "/.github",
        "/.agents",
        "/.mcp.json"
    ];

    private readonly output = vscode.window.createOutputChannel("CircuitPython Studio FS");

    constructor(
        private readonly deviceManager:
            CircuitPythonDeviceManager
    ) {
    }

    public dispose(): void {

        this.output.dispose();
    }

    watch(
        _uri: vscode.Uri,
        _options: {
            readonly recursive: boolean;
            readonly excludes: readonly string[];
        }
    ): vscode.Disposable {

        return new vscode.Disposable(
            () => { }
        );
    }

    async stat(
        uri: vscode.Uri
    ): Promise<vscode.FileStat> {

        return this.execute(
            "Stat",
            uri,
            async () => {

                if (
                    this.isIgnoredPath(
                        uri.path
                    )
                ) {
                    throw vscode.FileSystemError
                        .FileNotFound(uri);
                }

                if (
                    uri.path === "/" ||
                    uri.path === ""
                ) {

                    return {
                        type:
                            vscode.FileType
                                .Directory,
                        ctime: 0,
                        mtime: Date.now(),
                        size: 0
                    };
                }

                const parentPath =
                    uri.path.substring(
                        0,
                        uri.path.lastIndexOf("/")
                    ) || "/";

                const name =
                    uri.path.split("/")
                        .pop();

                const entries =
                    await this.getDirectoryEntries(
                        uri,
                        parentPath
                    );

                const entry =
                    entries.find(
                        e =>
                            e.name ===
                            name
                    );

                if (!entry) {
                    throw vscode
                        .FileSystemError
                        .FileNotFound(uri);
                }

                return {
                    type:
                        entry.directory
                            ? vscode.FileType
                                .Directory
                            : vscode.FileType
                                .File,

                    ctime: 0,

                    mtime:
                        Math.floor(
                            entry.modified_ns /
                            1_000_000
                        ),

                    size:
                        entry.file_size
                };
            }
        );
    }

    async readDirectory(
        uri: vscode.Uri
    ): Promise<
        [string, vscode.FileType][]
    > {

        return this.execute(
            "ReadDirectory",
            uri,
            async () => {

                if (
                    this.isIgnoredPath(
                        uri.path
                    )
                ) {
                    return [];
                }

                const files =
                    await this.getDirectoryEntries(
                        uri,
                        uri.path
                    );

                return files.map(
                    f => [
                        f.name,
                        f.directory
                            ? vscode.FileType
                                .Directory
                            : vscode.FileType
                                .File
                    ]
                );
            }
        );
    }

    async createDirectory(
        uri: vscode.Uri
    ): Promise<void> {

        return this.execute(
            "CreateDirectory",
            uri,
            async () => {

                const client =
                    await this.getClient(
                        uri
                    );

                await showBusy(
                    `Creating ${uri.path}...`,
                    async () => {

                        await client
                            .newDirectory(
                                uri.path
                            );
                    }
                );

                this.invalidateCache(
                    uri
                );

                this.fire(
                    vscode
                        .FileChangeType
                        .Created,
                    uri
                );
            }
        );
    }

    async readFile(
        uri: vscode.Uri
    ): Promise<Uint8Array> {

        return this.execute(
            "ReadFile",
            uri,
            async () => {

                const client =
                    await this.getClient(
                        uri
                    );

                return await client.readFile(
                    uri.path
                );
            }
        );
    }

    async writeFile(
        uri: vscode.Uri,
        content: Uint8Array,
        options: {
            readonly create: boolean;
            readonly overwrite: boolean;
        }
    ): Promise<void> {

        return this.execute(
            "WriteFile",
            uri,
            async () => {

                const exists =
                    await this.pathExists(
                        uri
                    );

                if (
                    exists &&
                    !options.overwrite
                ) {
                    throw vscode
                        .FileSystemError
                        .FileExists(uri);
                }

                if (
                    !exists &&
                    !options.create
                ) {
                    throw vscode
                        .FileSystemError
                        .FileNotFound(uri);
                }

                const client =
                    await this.getClient(
                        uri
                    );

                await client.writeFile(
                    uri.path,
                    content
                );

                this.invalidateCache(
                    uri
                );

                this.fire(
                    exists
                        ? vscode
                            .FileChangeType
                            .Changed
                        : vscode
                            .FileChangeType
                            .Created,
                    uri
                );
            }
        );
    }

    async delete(
        uri: vscode.Uri,
        options: {
            readonly recursive: boolean;
        }
    ): Promise<void> {

        return this.execute(
            "Delete",
            uri,
            async () => {

                const stat =
                    await this.stat(
                        uri
                    );

                if (
                    stat.type ===
                    vscode.FileType.
                        Directory
                ) {

                    const children =
                        await this
                            .readDirectory(
                                uri
                            );

                    if (
                        children.length >
                        0 &&
                        !options
                            .recursive
                    ) {
                        throw vscode
                            .FileSystemError
                            .NoPermissions(
                                "Directory is not empty."
                            );
                    }
                }

                const client =
                    await this.getClient(
                        uri
                    );

                await client
                    .deleteItem(
                        uri.path
                    );

                this.invalidateCache(
                    uri
                );

                this.fire(
                    vscode
                        .FileChangeType
                        .Deleted,
                    uri
                );
            }
        );
    }
    
    async rename(
        oldUri: vscode.Uri,
        newUri: vscode.Uri,
        options: {
            readonly overwrite: boolean;
        }
    ): Promise<void> {

        return this.execute(
            "Rename",
            oldUri,
            async () => {

                if (
                    await this.pathExists(
                        newUri
                    ) &&
                    !options
                        .overwrite
                ) {
                    throw vscode
                        .FileSystemError
                        .FileExists(
                            newUri
                        );
                }

                if (
                    oldUri.authority !==
                    newUri.authority
                ) {

                    await this.copy(
                        oldUri,
                        newUri,
                        {
                            overwrite:
                                true
                        }
                    );

                    await this.delete(
                        oldUri,
                        {
                            recursive:
                                false
                        }
                    );

                    return;
                }

                const client =
                    await this.getClient(
                        oldUri
                    );

                await client
                    .renameItem(
                        oldUri.path,
                        newUri.path
                    );

                this.invalidateCache(
                    oldUri
                );

                this.invalidateCache(
                    newUri
                );

                this.emitter.fire([
                    {
                        type:
                            vscode
                                .FileChangeType
                                .Deleted,
                        uri: oldUri
                    },
                    {
                        type:
                            vscode
                                .FileChangeType
                                .Created,
                        uri: newUri
                    }
                ]);
            }
        );
    }

    async copy(
        source: vscode.Uri,
        destination: vscode.Uri,
        options: {
            readonly overwrite: boolean;
        }
    ): Promise<void> {

        return this.execute(
            "Copy",
            source,
            async () => {

                const exists =
                    await this.pathExists(
                        destination
                    );

                if (
                    exists &&
                    !options
                        .overwrite
                ) {
                    throw vscode
                        .FileSystemError
                        .FileExists(
                            destination
                        );
                }

                const sourceClient =
                    await this.getClient(
                        source
                    );

                const destinationClient =
                    await this.getClient(
                        destination
                    );

                const content =
                    await sourceClient
                        .readFile(
                            source.path
                        );

                await destinationClient
                    .writeFile(
                        destination.path,
                        content
                    );

                this.invalidateCache(
                    destination
                );

                this.fire(
                    vscode
                        .FileChangeType
                        .Created,
                    destination
                );
            }
        );
    }

    private async getClient(
        uri: vscode.Uri
    ) {

        const deviceId =
            decodeURIComponent(
                uri.authority
            );

        const client =
            await this.deviceManager
                .getClientByDeviceId(
                    deviceId
                );

        if (!client) {

            throw vscode
                .FileSystemError
                .Unavailable(
                    `No device found for '${deviceId}'`
                );
        }

        return client;
    }

    private async pathExists(
        uri: vscode.Uri
    ): Promise<boolean> {

        try {

            await this.stat(uri);
            return true;

        } catch {

            return false;
        }
    }

    private async getDirectoryEntries(
        uri: vscode.Uri,
        path: string
    ): Promise<
        ICircuitPythonClientDirectoryEntry[]
    > {

        const key =
            `${uri.authority}:${path}`;

        if (
            this.missingPaths.has(
                key
            )
        ) {
            throw vscode
                .FileSystemError
                .FileNotFound(uri);
        }

        const cached =
            this.directoryCache.get(
                key
            );

        if (cached) {
            return cached;
        }

        const client =
            await this.getClient(
                uri
            );

        try {

            const entries =
                await client
                    .listDirectory(
                        path
                    );

            this.directoryCache.set(
                key,
                entries
            );

            return entries;

        } catch (error) {

            /*
             * Only cache paths
             * that truly do not exist.
             */

            if (
                error instanceof
                vscode.FileSystemError
            ) {
                this.missingPaths.add(
                    key
                );
            }

            throw error;
        }
    }

    private invalidateCache(
        uri: vscode.Uri
    ): void {

        for (
            const key
            of this.directoryCache.keys()
        ) {

            if (
                key.startsWith(
                    `${uri.authority}:`
                )
            ) {

                this.directoryCache
                    .delete(key);
            }
        }

        for (
            const key
            of this.missingPaths
        ) {

            if (
                key.startsWith(
                    `${uri.authority}:`
                )
            ) {

                this.missingPaths
                    .delete(key);
            }
        }
    }

    private isIgnoredPath(
        path: string
    ): boolean {

        return this.ignoredRoots
            .some(
                ignored =>
                    path ===
                    ignored ||
                    path.startsWith(
                        `${ignored}/`
                    )
            );
    }

    private fire(
        type: vscode.FileChangeType,
        uri: vscode.Uri
    ): void {

        this.emitter.fire([
            {
                type,
                uri
            }
        ]);
    }

    private async execute<T>(
        operation: string,
        uri: vscode.Uri,
        action: () => Promise<T>
    ): Promise<T> {

        try {

            this.output.appendLine(
                `${operation}: ${uri}`
            );

            return await action();

        } catch (error) {

            this.output.appendLine(
                `${operation} failed: ${uri}`
            );

            this.output.appendLine(
                error instanceof Error
                    ? error.stack ??
                    error.message
                    : String(error)
            );

            if (
                error instanceof
                vscode.FileSystemError
            ) {
                throw error;
            }

            throw vscode
                .FileSystemError
                .Unavailable(
                    `${operation} failed: ${error instanceof
                        Error
                        ? error.message
                        : String(error)
                    }`
                );
        }
    }
}