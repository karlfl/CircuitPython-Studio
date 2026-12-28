import * as vscode from 'vscode';

import { CircuitPythonDevice } from '../models/CircuitPythonDevice';
import { ICircuitPythonDeviceStore } from '../models/store/ICircuitPythonDeviceStore';
import { CircuitPythonWebClient } from './CircuitPythonWebClient';

export class DeviceStore_VSCode implements ICircuitPythonDeviceStore {

    // Devices are currently stored globally.
    // When workspace/project support is implemented,
    // this can move to Workspace.
    // private static readonly CONFIGURATION_TARGET = vscode.ConfigurationTarget.Workspace;
    private static readonly CONFIGURATION_TARGET = vscode.ConfigurationTarget.Global;
    private static readonly DEVICES_KEY = 'devices';
    private devices: CircuitPythonDevice[] = [];

    public readonly storageName = "vscode config";

    constructor(
        private readonly context: vscode.ExtensionContext
    ) {
        //populate on instantiation
        this.retrieveDeviceStore();
    }

    private getStoreConfig() {

        return vscode.workspace.getConfiguration('circuitpython-studio');
    }

    private async updateDeviceStore(): Promise<void> {

        await this.getStoreConfig().update(
            DeviceStore_VSCode.DEVICES_KEY,
            this.devices.map(
                device => device.getStorageDefinition()
            ),
            DeviceStore_VSCode.CONFIGURATION_TARGET
        );
    }

    private async retrieveDeviceStore(): Promise<void> {
        // Get the device list from the current config

        const rawDevices = this.getStoreConfig().get<CircuitPythonDevice[]>
            (DeviceStore_VSCode.DEVICES_KEY, []);

        this.devices = rawDevices.map(
            device => new CircuitPythonDevice(
                device.id,
                device.name,
                device.hostname,
                device.url
            )
        );

        // If password is available configure the client on the device
        this.devices.forEach(async device => {

            const password = await this.getDevicePassword(device.id);
            if (password) {
                device.configureClient(password);
            }
        });
    }

    async getDevices(): Promise<CircuitPythonDevice[]> {
        return this.devices;
    }

    async getDeviceById(
        deviceId: string
    ): Promise<CircuitPythonDevice | undefined> {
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

        //add to local device list
        this.devices.push(device);

        // Persist device list
        await this.updateDeviceStore();

        // Persist password to secure store
        if (password) {
            await this.updateDevicePassword(
                device.name,
                password
            );
        }
    }

    async removeDeviceFromStore(
        device: CircuitPythonDevice
    ): Promise<void> {

        // Remove from local device list
        this.devices = this.devices.filter(
            d => d.name !== device.name
        );

        // Persist device list
        await this.updateDeviceStore();

        // Remove device password from secure store
        this.removeDevicePassword(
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
        // Remove device password from secure store
        await this.context.secrets.delete(
            deviceId
        );

    }

    async supportsLocalDeviceFiles(): Promise<boolean> {
        return false;
    }
    async hasLocalDeviceFiles(device: CircuitPythonDevice): Promise<boolean> {
        return false;
    }

    async getLocalFolderPath(device: CircuitPythonDevice): Promise<string> {
        return "";
    }

    async removeLocalDeviceFiles(device: CircuitPythonDevice): Promise<void> {
        return;
    }

    async downloadDeviceFiles(
        device: CircuitPythonDevice,
        client: CircuitPythonWebClient,
    ): Promise<void> {
        return;
    }
}