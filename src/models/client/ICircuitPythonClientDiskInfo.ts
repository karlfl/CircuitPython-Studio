export interface ICircuitPythonClientDiskInfo {
    root: string;
    free: number;
    total: number;
    block_size: number;
    writable: boolean;
}