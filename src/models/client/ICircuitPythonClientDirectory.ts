import { ICircuitPythonClientDirectoryEntry } from "./ICircuitPythonClientDirectoryEntry";

export interface ICircuitPythonClientDirectory {
    free: number;
    total: number;
    block_size: number;
    writable: boolean;
    files: ICircuitPythonClientDirectoryEntry[];
}
