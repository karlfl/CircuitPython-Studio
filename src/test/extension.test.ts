import * as assert from 'assert';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

// You can import and use all API from the 'vscode' module
// as well as import your extension to test it
import * as vscode from 'vscode';
import { CircuitPythonWorkspaceSyncService } from '../services/CircuitPythonWorkspaceSyncService';
import { ICircuitPythonClient } from '../models/client/ICircuitPythonClient';
import { ICircuitPythonClientDirectoryEntry } from '../models/client/ICircuitPythonClientDirectoryEntry';
import { ICircuitPythonClientDeviceInfo } from '../models/client/ICircuitPythonClientDeviceInfo';
import { ICircuitPythonClientDiskInfo } from '../models/client/ICircuitPythonClientDiskInfo';

class MemoryCircuitPythonClient implements ICircuitPythonClient {
	readonly files = new Map<string, Uint8Array>();
	readonly directories = new Set<string>(['/']);

	async getDeviceInfo(): Promise<ICircuitPythonClientDeviceInfo> {
		throw new Error('Not used in this test.');
	}

	async getDiskInfo(): Promise<ICircuitPythonClientDiskInfo[]> {
		return [];
	}

	async isFilesystemWritable(): Promise<boolean> {
		return true;
	}

	async listDirectory(directoryPath: string): Promise<ICircuitPythonClientDirectoryEntry[]> {
		const parent = this.normalize(directoryPath);
		const entries = new Map<string, ICircuitPythonClientDirectoryEntry>();

		for (const directory of this.directories) {
			if (directory !== '/' && this.parent(directory) === parent) {
				const name = directory.slice(directory.lastIndexOf('/') + 1);
				entries.set(name, this.entry(name, true));
			}
		}
		for (const filePath of this.files.keys()) {
			if (this.parent(filePath) === parent) {
				const name = filePath.slice(filePath.lastIndexOf('/') + 1);
				entries.set(name, this.entry(name, false));
			}
		}

		return [...entries.values()];
	}

	async newDirectory(directoryPath: string): Promise<void> {
		this.directories.add(this.normalize(directoryPath));
	}

	async readFile(filePath: string): Promise<Uint8Array> {
		const content = this.files.get(this.normalize(filePath));
		if (!content) {
			throw new Error(`File not found: ${filePath}`);
		}
		return content;
	}

	async writeFile(filePath: string, content: Uint8Array): Promise<void> {
		this.files.set(this.normalize(filePath), content);
	}

	async deleteItem(itemPath: string): Promise<void> {
		const normalized = this.normalize(itemPath);
		this.files.delete(normalized);
		this.directories.delete(normalized);
	}

	async renameItem(): Promise<void> {
		throw new Error('Not used in this test.');
	}

	private normalize(value: string): string {
		return `/${value.split('/').filter(Boolean).join('/')}`;
	}

	private parent(value: string): string {
		const separator = value.lastIndexOf('/');
		return separator <= 0 ? '/' : value.slice(0, separator);
	}

	private entry(name: string, directory: boolean): ICircuitPythonClientDirectoryEntry {
		return {
			name,
			directory,
			modified_ns: 0,
			file_size: 0
		};
	}
}

suite('Extension Test Suite', () => {
	vscode.window.showInformationMessage('Start all tests.');

	test('Sample test', () => {
		assert.strictEqual(-1, [1, 2, 3].indexOf(5));
		assert.strictEqual(-1, [1, 2, 3].indexOf(0));
	});

	test('uploads files and nested folders to the selected device directory', async () => {
		const temporaryDirectory = await fs.mkdtemp(
			path.join(os.tmpdir(), 'circuitpython-studio-upload-')
		);

		try {
			const standaloneFile = path.join(temporaryDirectory, 'boot.py');
			const nestedFile = path.join(
				temporaryDirectory,
				'lib',
				'driver',
				'main.py'
			);
			await fs.mkdir(path.dirname(nestedFile), { recursive: true });
			await fs.writeFile(standaloneFile, 'print("boot")');
			await fs.writeFile(nestedFile, 'print("driver")');

			const client = new MemoryCircuitPythonClient();
			const service = new CircuitPythonWorkspaceSyncService();
			await service.uploadWorkspaceItems(
				client,
				[
					vscode.Uri.file(standaloneFile),
					vscode.Uri.file(path.join(temporaryDirectory, 'lib'))
				],
				'/device'
			);

			assert.deepStrictEqual(
				Buffer.from(client.files.get('/device/boot.py') ?? []),
				Buffer.from('print("boot")')
			);
			assert.deepStrictEqual(
				Buffer.from(client.files.get('/device/lib/driver/main.py') ?? []),
				Buffer.from('print("driver")')
			);
		} finally {
			await fs.rm(temporaryDirectory, { recursive: true, force: true });
		}
	});
});
