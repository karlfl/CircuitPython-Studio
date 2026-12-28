import { ICircuitPythonClientDirectoryEntry } from "../models/client/ICircuitPythonClientDirectoryEntry";
import { ICircuitPythonClientDirectory } from "../models/client/ICircuitPythonClientDirectory";
import { ICircuitPythonClientDeviceInfo } from "../models/client/ICircuitPythonClientDeviceInfo";
import { ICircuitPythonClient } from "../models/client/ICircuitPythonClient";
import { ICircuitPythonClientOtherDevice } from "../models/client/ICircuitPythonClientOtherDevice";
import { ICircuitPythonClientOtherDeviceList } from "../models/client/ICircuitPythonClientOtherDeviceList";
import { CircuitPythonClientError } from "../models/client/CircuitPythonClientError";
import { ICircuitPythonClientDiskInfo } from "../models/client/ICircuitPythonClientDiskInfo";


//***************************************************************************************/
//* Circuit Python Web Workflow client for communicating with CircuitPython devices 
//*  over the network using the Web API.  This client supports v4 of the Web API, 
//*  which is available in CircuitPython 8.0 and later.
//*   https://docs.circuitpython.org/en/latest/docs/workflows.html
//***************************************************************************************/
export class CircuitPythonWebClient implements ICircuitPythonClient {

    constructor(
        private readonly baseUrl: string,
        private readonly password: string | undefined
    ) { }

    private assembleHeaders(
        acceptJson = false
    ): Record<string, string> {

        const headers: Record<string, string> = {};

        // Don't include authorization if password is undefined
        // several web workflow endpoints do not require authorization
        if (this.password !== undefined) {
            const token = Buffer
                .from(`:${this.password}`)
                .toString("base64");
            headers.Authorization = `Basic ${token}`;
        }

        if (acceptJson) {
            headers.Accept = "application/json";
        }

        return headers;
    }

    private normalizePath(path: string): string {

        if (!path.startsWith('/')) {
            path = '/' + path;
        }
        return path;
    }

    // Checks the HTTP response status and throws a CircuitPythonClientError with a 
    // user friendly message so the caller can handle it appropriately
    private checkResponse(
        response: Response,
        path: string
    ): void {

        if (response.ok) {
            return;
        }

        let message: string;

        switch (response.status) {

            case 401:
                message = "Incorrect Web API password.";
                break;

            case 403:
                message = "CircuitPython Web API password is not configured.";
                break;

            case 404:
                message = `File or directory not found: ${path}`;
                break;

            case 409:
                message = "Device filesystem is read-only. USB may have control of the filesystem.";
                break;

            case 412:
                message = `Destination already exists: ${path}`;
                break;

            case 413:
            case 417:
                message = `File is too large: ${path}`;
                break;

            case 500:
                message = "CircuitPython device reported an internal server error.";
                break;

            default:
                message = `HTTP ${response.status}: ${response.statusText}`;
                break;
        }

        throw new CircuitPythonClientError(
            response.status,
            path,
            message
        );
    }

    private async fetchAndCheck<T>(
        url: string,
        options: RequestInit,
        readResponse: (response: Response) => Promise<T>,
        timeoutMs: number = 5000
    ): Promise<T> {

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(),
            timeoutMs
        );

        try {

            const response = await fetch(
                url,
                {
                    ...options,
                    signal: controller.signal
                }
            );

            // Check the response status and throw an error if it's not OK.
            this.checkResponse(response, url);

            // Read and return the response body using the provided readResponse callback function.
            return await readResponse(response);

        } catch (error) {

            // Preserve HTTP errors and their status codes.
            if (error instanceof CircuitPythonClientError) {
                throw error;
            }

            // Handle request timeout.
            if (controller.signal.aborted) {
                throw new Error(
                    `Request timed out after ${timeoutMs} ms`,
                    { cause: error }
                );
            }

            // Handle network/connection failures. TODO: Add more specific error handling for network errors if needed.
            // throw new Error(
            //     `Failed to connect to ${this.baseUrl}: ${error instanceof Error
            //         ? error.message
            //         : String(error)
            //     }`,
            //     { cause: error }
            // );

            throw error;

        } finally {

            clearTimeout(timeout);
        }
    }

    async getDeviceInfo(): Promise<ICircuitPythonClientDeviceInfo> {

        return this.fetchAndCheck(
            `${this.baseUrl}/cp/version.json`,
            {},
            async (response) => response.json() as Promise<ICircuitPythonClientDeviceInfo>,
            3000 //timeout ms
        );
    }

    async getDiskInfo(): Promise<ICircuitPythonClientDiskInfo[]> {
        return this.fetchAndCheck(
            `${this.baseUrl}/cp/diskinfo.json`,
            {
                method: "GET"
            },
            response =>
                response.json() as Promise<ICircuitPythonClientDiskInfo[]>,
            3000
        );
    }

    async isFilesystemWritable(): Promise<boolean> {

        //Use the OPTIONS method to check if the filesystem is writable. If the device allows PUT requests, it is writable.
        return this.fetchAndCheck(
            `${this.baseUrl}/fs/`,
            {
                method: "OPTIONS",
                headers: this.assembleHeaders()
            },
            async response => {
                const methods = response.headers.get(
                    "Access-Control-Allow-Methods"
                );

                if (!methods) {
                    throw new Error(
                        "Device did not return allowed filesystem methods."
                    );
                }

                return methods
                    .split(",")
                    .map(method => method.trim().toUpperCase())
                    .includes("PUT");
            }
        );
    }

    async listDirectory(path = '/'): Promise<ICircuitPythonClientDirectoryEntry[]> {

        path = this.normalizePath(path);

        if (!path.endsWith('/')) {
            path = path + '/';
        }

        const json = await this.fetchAndCheck(
            `${this.baseUrl}/fs${path}`,
            {
                headers: this.assembleHeaders(true)
            },
            async (response) => response.json() as Promise<ICircuitPythonClientDirectory>,
            9000 //timeout ms
        );

        return json.files;
    }

    async newDirectory(path: string): Promise<void> {

        path = this.normalizePath(path);

        if (!path.endsWith('/')) {
            path = path + '/';
        }

        await this.fetchAndCheck(
            `${this.baseUrl}/fs${path}`,
            {
                method: 'PUT',
                headers: this.assembleHeaders()
            },
            async () => { }
        );
    }

    async readFile(
        path: string
    ): Promise<Uint8Array> {

        path = this.normalizePath(path);

        return await this.fetchAndCheck(
            `${this.baseUrl}/fs${path}`,
            {
                method: "GET",
                headers: this.assembleHeaders()
            },
            async (response) =>
                new Uint8Array(await response.arrayBuffer())
        );
    }

    async writeFile(
        path: string,
        content: Uint8Array
    ): Promise<void> {

        path = this.normalizePath(path);

        await this.fetchAndCheck(
            `${this.baseUrl}/fs${path}`,
            {
                method: "PUT",
                headers: {
                    ...this.assembleHeaders(),
                    "Content-Type": "application/octet-stream"
                },
                body: content
            },
            async () => { },
            10000
        );
    }

    async deleteItem(path: string): Promise<void> {

        path = this.normalizePath(path);

        await this.fetchAndCheck(
            `${this.baseUrl}/fs${path}`,
            {
                method: 'DELETE',
                headers: this.assembleHeaders()
            },
            async () => { },
            5000 //timeout ms
        );
    }

    async renameItem(path: string, newPath: string): Promise<void> {

        path = this.normalizePath(path);
        newPath = this.normalizePath(newPath);

        const headers = this.assembleHeaders();
        headers['X-Destination'] = `/fs${newPath}`;

        await this.fetchAndCheck(
            `${this.baseUrl}/fs${path}`,
            {
                method: 'MOVE',
                headers: headers
            },
            async () => { },
            5000 //timeout ms
        );
    }

    async getOtherNetworkDevices(): Promise<ICircuitPythonClientOtherDevice[]> {

        const otherDevices = await this.fetchAndCheck(
            `${this.baseUrl}/cp/devices.json`,
            {
                method: 'GET',
                headers: this.assembleHeaders()
            },
            async (response) => response.json() as Promise<ICircuitPythonClientOtherDeviceList>,
            3000 //timeout ms   
        );

        return otherDevices.devices;
    }

}
