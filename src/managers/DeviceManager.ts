import * as vscode from 'vscode';

import { CircuitPythonWebClient } from '../clients/CircuitPythonWebClient';
import { CircuitPythonWebSerialClient } from "../clients/CircuitPythonWebSerialClient";

import { CircuitPythonDevice } from '../models/CircuitPythonDevice';
import { ICircuitPythonDeviceStore } from '../models/store/ICircuitPythonDeviceStore';
import { CircuitPythonDiscoveryService } from '../services/CircuitPythonDiscoveryService';
import { ICircuitPythonClientDeviceInfo } from '../models/client/ICircuitPythonClientDeviceInfo';

export class CircuitPythonDeviceManager {
    private readonly SCAN_TIMEOUT_MS: number = 3000;
    private readonly discoveredDevices =
        new Map<string, CircuitPythonDevice>();

    constructor(
        private readonly deviceStore: ICircuitPythonDeviceStore,
        private readonly discoveryService: CircuitPythonDiscoveryService
    ) {
    }

    public get storeName(): string {
        return this.deviceStore.storageName;
    }

    private async updateStoreHasDevices() {
        await vscode.commands.executeCommand(
            'setContext',
            'circuitpython-studio.hasDevices',
            this.deviceStore.hasDevices()
        );
    }

    async retrieveStoreDevices(): Promise<CircuitPythonDevice[]> {

        const devices = await this.deviceStore.getDevices();
        this.updateStoreHasDevices();

        return devices;

    }

    async retrieveNetworkDevices(): Promise<CircuitPythonDevice[]> {

        // Use the discovery service to scan the network for 'circuitpython' device types
        const networkDevices = await this.discoveryService.discoverDevices(
            this.SCAN_TIMEOUT_MS
        );

        //Get device info for each discovered device and convert to CircuitPythonDevice
        //  If device info cannot be retrieved, the device is ignored
        const devices = (
            await Promise.all(
                networkDevices.map(
                    async device => {
                        try {
                            const deviceInfo =
                                await this.getDeviceInfo(
                                    `http://${device.ip}:${device.port}`
                                );

                            return deviceInfo
                                ? CircuitPythonDevice.fromDeviceInfo(deviceInfo)
                                : null;

                        }
                        catch (error) {
                            console.error(
                                `Failed to retrieve device info for '${device.instance_name}' at ${device.ip}:${device.port}:`,
                                error
                            );
                            return null;
                        }
                    })
            )
        ).filter(
            (d): d is CircuitPythonDevice => d !== null
        );

        this.discoveredDevices.clear();
        for (const device of devices) {
            this.discoveredDevices.set(
                device.id.toLowerCase(),
                device
            );
        }

        return devices;
    }

    async retrieveAllUniqueDevices(): Promise<CircuitPythonDevice[]> {
        const configuredDevices =
            await this.retrieveStoreDevices();

        const discoveredDevices =
            await this.retrieveNetworkDevices();

        // combine duplicates by name, preferring configured devices over discovered devices
        const devicesByName =
            new Map(
                [
                    ...configuredDevices,
                    ...discoveredDevices
                ].map(
                    device => [
                        device.name.toLowerCase(),
                        device
                    ]
                )
            );

        return [...devicesByName.values()];

    }

    async addDevice(
        device: CircuitPythonDevice,
        password?: string
    ): Promise<void> {

        const existingDevice = await this.deviceStore.getDeviceById(device.id);

        if (existingDevice) {
            return;
            // throw new Error(
            //     `A device named '${device.name}' already exists.`
            // );
        }

        await this.deviceStore.addDeviceToStore(device, password);

        this.updateStoreHasDevices();
    }

    async removeDevice(
        device: CircuitPythonDevice,
        deleteFolder: boolean
    ): Promise<void> {

        const existingDevice = await this.deviceStore.getDeviceById(device.id);

        if (!existingDevice) {
            throw new Error(
                `'${device.name}' doesn't exist in the device store.`
            );
        }

        await this.deviceStore.removeDeviceFromStore(existingDevice);

        if (deleteFolder) {
            await this.deviceStore.removeLocalDeviceFiles(device);
        }

        this.updateStoreHasDevices();
    }

    async supportsLocalDeviceFiles(): Promise<boolean> {
        return this.deviceStore.supportsLocalDeviceFiles();
    }

    async hasLocalDeviceFiles(device: CircuitPythonDevice): Promise<boolean> {
        return this.deviceStore.hasLocalDeviceFiles(device);
    }

    async getLocalFolderPath(device: CircuitPythonDevice): Promise<string> {
        return this.deviceStore.getLocalFolderPath(device);
    }

    async downloadDeviceFiles(
        device: CircuitPythonDevice,
    ): Promise<void> {

        // Ensure device exists in store
        if (!await this.getDeviceById(device.id)) {
            throw new Error(
                "Device doesn't exist in device store"
            );
        }
        // Ensure device has password
        if (await this.deviceHasNoStoredCredentials(device)) {
            throw new Error(
                "No credentials found for device"
            );
        }

        await this.deviceStore.downloadDeviceFiles(
            device,
            await this.getClientByDevice(device),
        );
    }

    async getDeviceInfo(
        URL: string
    ): Promise<ICircuitPythonClientDeviceInfo | undefined> {

        const client = new CircuitPythonWebClient(
            URL,
            undefined //password
        );

        const deviceInfo = await client.getDeviceInfo();
        return deviceInfo;
    }

    async getDeviceById(
        id: string
    ): Promise<CircuitPythonDevice | undefined> {

        const key = id.toLowerCase();

        const discovered = this.discoveredDevices.get(key);

        if (discovered) { return discovered; }

        return this.deviceStore.getDeviceById(id);
    }

    async getDeviceByUrl(
        url: string
    ): Promise<CircuitPythonDevice | undefined> {

        const normalizedUrl = url.trim();
        const devices = await this.retrieveStoreDevices();
        const device = devices.find(
            d => d.url === normalizedUrl
        );
        return device;
    }

    async setDevicePassword(
        device: CircuitPythonDevice,
        password: string
    ): Promise<void> {

        // const existingDevice = await this.getDeviceById(device.id);
        // if (!existingDevice) {
        //     throw new Error(
        //         `'${device.id}' doesn't exist in the device store.`
        //     );
        // }

        await this.deviceStore.updateDevicePassword(
            device.id,
            password
        );
    }

    async removeDevicePassword(
        device: CircuitPythonDevice
    ): Promise<void> {

        await this.deviceStore.removeDevicePassword(device.id);
    }

    async deviceHasNoStoredCredentials(
        device: CircuitPythonDevice
    ): Promise<boolean> {
        const devicePwd = await this.getDevicePassword(device.id);
        return (devicePwd === undefined);
    }

    private async getDevicePassword(
        deviceId: string
    ): Promise<string | undefined> {

        return this.deviceStore.getDevicePassword(deviceId);
    }

    async getClientByDeviceId(
        deviceId: string
    ): Promise<CircuitPythonWebClient> {

        const device =
            await this.getDeviceById(deviceId);

        if (!device) {
            throw new Error(
                `'${deviceId}' doesn't exist in the device store ${this.storeName}.`
            );
        }

        return await this.getClientByDevice(device);
    }

    async getClientByDevice(device: CircuitPythonDevice) {

        const password = await this.getDevicePassword(device.id);
        // if (!password) {
        //     throw new Error(
        //         `Could not retrieve password for '${device.name}'.`
        //     );
        // }

        const client = new CircuitPythonWebClient(
            device.url,
            password
        );

        return client;
    }

    async getSerialClientByDevice(
        device: CircuitPythonDevice
    ): Promise<CircuitPythonWebSerialClient> {

        // Retrieve the device's stored Web API password
        const password = await this.getDevicePassword(device.id);

        // Create a serial client using the existing device connection
        return new CircuitPythonWebSerialClient(
            device.url,
            password
        );
    }
}