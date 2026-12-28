import * as vscode from "vscode";

import { CircuitPythonDevice } from "../models/CircuitPythonDevice";
import { CircuitPythonWebSerialClient } from "../clients/CircuitPythonWebSerialClient";

export class CircuitPythonSerialTerminal implements vscode.Pseudoterminal {

    private readonly writeEmitter = new vscode.EventEmitter<string>();
    private readonly closeEmitter = new vscode.EventEmitter<void>();

    public readonly onDidWrite = this.writeEmitter.event;
    public readonly onDidClose = this.closeEmitter.event;

    private terminal?: vscode.Terminal;
    private disposed = false;
    private lastDeviceTitle = "";
    private titleBuffer = "";

    private static readonly terminals =
        new Map<string, CircuitPythonSerialTerminal>();

    constructor(
        private readonly device: CircuitPythonDevice,
        private readonly client: CircuitPythonWebSerialClient,
        private readonly displayName: string
    ) { }

    public static async openOrShow(
        device: CircuitPythonDevice,
        displayName: string,
        createClient: () => Promise<CircuitPythonWebSerialClient>
    ): Promise<void> {

        const id = device.id.toLowerCase();

        // Reuse an existing terminal for this device
        const existing = this.terminals.get(id);

        if (existing && existing.terminal) {
            existing.terminal.show();
            return;
        }

        // Create a new terminal
        const client = await createClient();

        const serialTerminal = new CircuitPythonSerialTerminal(
            device,
            client,
            displayName
        );

        this.terminals.set(id, serialTerminal);

        try {
            serialTerminal.show();
        } catch (error) {
            this.terminals.delete(id);
            throw error;
        }
    }

    /**
     * Creates and displays the VS Code terminal.
     */
    public show(): void {

        this.terminal = vscode.window.createTerminal({
            name: this.displayName,
            pty: this
        });

        this.terminal.show();
    }

    /**
     * Called by VS Code when the terminal opens.
     */
    public async open(): Promise<void> {

        this.writeEmitter.fire(
            "\r\nConnecting to CircuitPython...\r\n"
        );

        try {

            await this.client.connect(
                data => {
                    if (!this.disposed) {
                        this.processSerialOutput(data);
                    }
                },
                () => {

                    if (!this.disposed) {
                        this.writeEmitter.fire(
                            "\r\n[Disconnected]\r\n"
                        );
                    }
                }
            );

            if (this.disposed) {
                this.client.disconnect();
                return;
            }

            this.writeEmitter.fire(
                "\r\n[Connected]\r\n"
            );

        } catch (error) {

            if (this.disposed) {
                return;
            }

            const message = error instanceof Error
                ? error.message
                : String(error);

            this.writeEmitter.fire(
                `\r\n[Connection failed: ${message}]\r\n`
            );
        }
    }

    /**
     * Sends keyboard input to CircuitPython.
     */
    public handleInput(data: string): void {

        if (!this.client.isConnected) {
            return;
        }

        try {
            this.client.send(data);
        } catch (error) {
            console.error(
                "CircuitPython serial input failed:",
                error
            );
        }
    }

    /**
     * Called when VS Code closes the terminal.
     */
    public close(): void {

        if (this.disposed) {
            return;
        }

        this.disposed = true;

        this.client.disconnect();

        // Remove this terminal from the active registry
        CircuitPythonSerialTerminal.terminals.delete(
            this.device.id.toLowerCase()
        );

        this.writeEmitter.dispose();
        this.closeEmitter.dispose();
    }

    private processSerialOutput(data: string): void {

        // Combine incoming data with any incomplete escape sequence
        const input = this.titleBuffer + data;
        this.titleBuffer = "";

        const titlePattern = /\x1b\]0;([^\x07\x1b]*)(?:\x07|\x1b\\)/g;

        let output = "";
        let position = 0;
        let match: RegExpExecArray | null;

        while ((match = titlePattern.exec(input)) !== null) {

            output += input.slice(position, match.index);

            const title = match[1];

            // Display only when the device title changes
            if (title !== this.lastDeviceTitle) {
                this.lastDeviceTitle = title;

                output += `\r\n[ ${title.replace("🐍", "🐍 ")} ]\r\n\r\n`;
            }

            position = titlePattern.lastIndex;
        }

        output += input.slice(position);

        // Buffer incomplete title sequences across WebSocket messages
        const incomplete = output.lastIndexOf("\x1b]");

        if (incomplete !== -1) {
            this.titleBuffer = output.slice(incomplete);
            output = output.slice(0, incomplete);
        }

        if (output) {
            this.writeEmitter.fire(output);
        }
    }

}