import { ICircuitPythonClientDeviceInfo } from "./ICircuitPythonClientDeviceInfo";
import { ICircuitPythonClientDirectoryEntry } from "./ICircuitPythonClientDirectoryEntry";
import { ICircuitPythonClientDiskInfo } from "./ICircuitPythonClientDiskInfo";

export interface ICircuitPythonClient {
    getDeviceInfo(): Promise<ICircuitPythonClientDeviceInfo>;

    getDiskInfo(): Promise<ICircuitPythonClientDiskInfo[]>;

    isFilesystemWritable(): Promise<boolean>;

    listDirectory(path: string): Promise<ICircuitPythonClientDirectoryEntry[]>;

    newDirectory(path: string): Promise<void>;

    readFile(path: string): Promise<Uint8Array>;

    writeFile(path: string, content: Uint8Array): Promise<void>;

    deleteItem(path: string): Promise<void>;

    renameItem(path: string, newPath: string): Promise<void>;

}