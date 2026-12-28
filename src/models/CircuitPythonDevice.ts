import * as vscode from 'vscode';

import { CircuitPythonWebClient } from "../clients/CircuitPythonWebClient";
import { ICircuitPythonDeviceDefinition } from "./store/ICircuitPythonDeviceDefinition";
import { ICircuitPythonClientDeviceInfo } from './client/ICircuitPythonClientDeviceInfo';
import { generateDeviceFolderName } from '../utils/DeviceFolderName';

export class CircuitPythonDevice implements ICircuitPythonDeviceDefinition {

    private client?: CircuitPythonWebClient = undefined;

    constructor(
        public readonly id: string,
        public readonly name: string,
        public readonly hostname: string,
        public readonly url: string,
        public readonly autoConnect?: boolean
    ) { }

    public getRootUri(): vscode.Uri {

        return vscode.Uri.from({
            scheme: "circuitpython",
            authority: this.id,
            path: "/"
        });
    }

    public getStorageDefinition(): ICircuitPythonDeviceDefinition {
        return {
            id: this.id,
            name: this.name,
            url: this.url,
            hostname: this.hostname,
            autoConnect: this.autoConnect,
            folder: generateDeviceFolderName(this.name, this.id)
        };
    }

    public configureClient(
        password: string
    ): void {

        this.client = new CircuitPythonWebClient(
            this.url,
            password
        );
    }

    public getClient(): CircuitPythonWebClient | undefined {
        return this.client;
    }

    public static fromDeviceInfo(deviceInfo: ICircuitPythonClientDeviceInfo): CircuitPythonDevice {
        return new CircuitPythonDevice(
            deviceInfo.UID,
            deviceInfo.board_name,
            deviceInfo.hostname,
            `http://${deviceInfo.ip}:${deviceInfo.port}`, //url
            true //autoconnect
        );
    }


}