import { CircuitPythonWebClient } from "../../clients/CircuitPythonWebClient";
import { CircuitPythonDevice } from "../CircuitPythonDevice";

export interface ICircuitPythonDeviceStore {
    storageName: string;

    getDevices(): Promise<CircuitPythonDevice[]>;

    getDeviceById(deviceId: string): Promise<CircuitPythonDevice | undefined>;

    hasDevices(): boolean;

    addDeviceToStore(
        device: CircuitPythonDevice,
        password?: string
    ): Promise<void>;

    removeDeviceFromStore(device: CircuitPythonDevice): Promise<void>;

    getDevicePassword(deviceId: string): Promise<string | undefined>;

    updateDevicePassword(
        deviceId: string,
        password: string
    ): Promise<void>;

    removeDevicePassword(deviceId: string): Promise<void>;

    supportsLocalDeviceFiles(): Promise<boolean>;

    hasLocalDeviceFiles(device: CircuitPythonDevice): Promise<boolean>;

    getLocalFolderPath(ddevice: CircuitPythonDevice): Promise<string>;

    removeLocalDeviceFiles(device: CircuitPythonDevice): Promise<void>;

    downloadDeviceFiles(
        device: CircuitPythonDevice,
        client: CircuitPythonWebClient
    ): Promise<void>;
}