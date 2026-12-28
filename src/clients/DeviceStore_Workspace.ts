import * as vscode from "vscode";

import { CircuitPythonDevice } from "../models/CircuitPythonDevice";
import { ICircuitPythonDeviceStore } from "../models/store/ICircuitPythonDeviceStore";
import { ICircuitPythonDeviceDefinition } from "../models/store/ICircuitPythonDeviceDefinition";
import { CircuitPythonWorkspaceSyncService } from "../services/CircuitPythonWorkspaceSyncService";
import { CircuitPythonWebClient } from "./CircuitPythonWebClient";
import { generateDeviceFolderName } from "../utils/DeviceFolderName";

interface ICircuitPythonWorkspaceFile {
    devices: ICircuitPythonDeviceDefinition[];
}

export class DeviceStore_Workspace implements ICircuitPythonDeviceStore {

    private readonly syncService: CircuitPythonWorkspaceSyncService;

    private devices: CircuitPythonDevice[] = [];

    private static readonly FILE_NAME = ".circuitpython-studio.json";
    public readonly storageName = "workspace";

    constructor(
        private readonly context: vscode.ExtensionContext,
    ) {
        this.syncService = new CircuitPythonWorkspaceSyncService();
    }

    private async getWorkspaceFileUri():
        Promise<vscode.Uri | undefined> {

        const workspaceFolder =
            vscode.workspace.workspaceFolders?.[0];

        if (!workspaceFolder) {
            return undefined;
            // throw new Error(
            //     "No workspace folder is open."
            // );
        }

        return vscode.Uri.joinPath(
            workspaceFolder.uri,
            DeviceStore_Workspace.FILE_NAME
        );
    }

    private async readWorkspaceFile():
        Promise<ICircuitPythonWorkspaceFile | undefined> {

        const uri = await this.getWorkspaceFileUri();

        if (!uri) {
            return undefined;
        }

        try {

            const bytes =
                await vscode.workspace.fs.readFile(
                    uri
                );

            return JSON.parse(
                Buffer
                    .from(bytes)
                    .toString("utf8")
            ) as ICircuitPythonWorkspaceFile;

        } catch {

            const emptyFile: ICircuitPythonWorkspaceFile = {
                devices: []
            };

            await vscode.workspace.fs.writeFile(
                uri,
                Buffer.from(
                    JSON.stringify(
                        emptyFile,
                        null,
                        2
                    ),
                    "utf8"
                )
            );

            return emptyFile;
        }
    }

    private async writeWorkspaceFile():
        Promise<void> {

        const uri =
            await this.getWorkspaceFileUri();

        if (!uri) {
            return;
        }

        const data: ICircuitPythonWorkspaceFile = {
            devices: this.devices.map(
                d => d.getStorageDefinition()
            )
        };

        await vscode.workspace.fs.writeFile(
            uri,
            Buffer.from(
                JSON.stringify(
                    data,
                    null,
                    2
                ),
                "utf8"
            )
        );
    }

    private async retrieveDeviceStore():
        Promise<void> {

        const file =
            await this.readWorkspaceFile();

        if (!file) {
            this.devices = [];
            return;
        }

        this.devices =
            file.devices.map(
                device =>
                    new CircuitPythonDevice(
                        device.id,
                        device.name,
                        device.hostname,
                        device.url
                    )
            );

        for (const device of this.devices) {

            const password =
                await this.getDevicePassword(
                    device.id
                );

            if (password) {

                device.configureClient(
                    password
                );
            }
        }
    }

    private async ensureLoaded():
        Promise<void> {

        await this.retrieveDeviceStore();
    }

    async getDevices():
        Promise<CircuitPythonDevice[]> {

        await this.ensureLoaded();


        return [...this.devices];
    }

    async getDeviceById(
        deviceId: string
    ): Promise<CircuitPythonDevice | undefined> {

        await this.ensureLoaded();

        return this.devices.find(
            d =>
                d.id === deviceId
        );
    }

    hasDevices(): boolean {

        return this.devices.length > 0;
    }

    async addDeviceToStore(
        device: CircuitPythonDevice,
        password?: string
    ): Promise<void> {

        await this.ensureLoaded();

        if (!await this.getDeviceById(device.id)) {
            this.devices.push(device);

            await this.writeWorkspaceFile();
        }

        if (password) {
            await this.updateDevicePassword(
                device.id,
                password
            );
        }
    }

    async removeDeviceFromStore(
        device: CircuitPythonDevice
    ): Promise<void> {

        await this.ensureLoaded();

        this.devices =
            this.devices.filter(
                d => d.id !== device.id
            );

        await this.writeWorkspaceFile();

        await this.removeDevicePassword(
            device.id
        );
    }

    async getDevicePassword(
        deviceId: string
    ): Promise<string | undefined> {

        return this.context.secrets.get(
            deviceId
        );
    }

    async updateDevicePassword(
        deviceId: string,
        password: string
    ): Promise<void> {

        await this.context.secrets.store(
            deviceId,
            password
        );
    }

    async removeDevicePassword(
        deviceId: string
    ): Promise<void> {

        await this.context.secrets.delete(
            deviceId
        );
    }

    async supportsLocalDeviceFiles(): Promise<boolean> {
        return true;
    }

    async hasLocalDeviceFiles(device: CircuitPythonDevice): Promise<boolean> {

        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (workspaceFolder) {
            try {
                // Workspace is open check for device folder
                const rootUri =
                    vscode.Uri.joinPath(
                        workspaceFolder.uri,
                        "CPDevices",
                        generateDeviceFolderName(device.name, device.id)
                    );
                const stat = await vscode.workspace.fs.stat(rootUri);
                const folderExists =
                    (stat.type & vscode.FileType.Directory) !== 0 &&
                    (stat.type & vscode.FileType.SymbolicLink) === 0;
                return folderExists;
            } catch (error) {
                // rethrow any error except "File Not Found"
                if (!(
                    error instanceof vscode.FileSystemError &&
                    error.code === "FileNotFound"
                )) {
                    throw error;
                }
            }
        }
        return false;
    }

    async getLocalFolderPath(device: CircuitPythonDevice): Promise<string> {

        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (workspaceFolder) {
            const rootUri =
                vscode.Uri.joinPath(
                    workspaceFolder.uri,
                    "CPDevices",
                    generateDeviceFolderName(device.name, device.id)
                );
            return rootUri.fsPath;
        }

        return "";
    }

    async removeLocalDeviceFiles(device: CircuitPythonDevice): Promise<void> {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (workspaceFolder) {
            const rootUri =
                vscode.Uri.joinPath(
                    workspaceFolder.uri,
                    "CPDevices",
                    generateDeviceFolderName(device.name, device.id)
                );
            await vscode.workspace.fs.delete(rootUri, { recursive: true });
        }
    }

    async downloadDeviceFiles(
        device: CircuitPythonDevice,
        client: CircuitPythonWebClient
    ): Promise<void> {

        if (device) {

            await this.syncService
                .downloadDevice(
                    device,
                    client
                );
        }

        return;
    }
}