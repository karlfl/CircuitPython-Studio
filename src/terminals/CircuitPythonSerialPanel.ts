import * as vscode from "vscode";
import { randomBytes } from "crypto";

import { CircuitPythonDevice } from "../models/CircuitPythonDevice";
import { CircuitPythonWebSerialClient } from "../clients/CircuitPythonWebSerialClient";

export class CircuitPythonSerialPanel {

    private readonly panel: vscode.WebviewPanel;
    private disposed = false;
    private ready = false;

    constructor(
        private readonly device: CircuitPythonDevice,
        private readonly client: CircuitPythonWebSerialClient
    ) {

        // Create the serial console window
        this.panel = vscode.window.createWebviewPanel(
            "circuitpython-studio.serial",
            `Serial: ${device.name}`,
            vscode.ViewColumn.Active,
            {
                enableScripts: true,
                retainContextWhenHidden: true
            }
        );

        this.panel.webview.html = this.getHtml();

        // Handle messages from the Webview
        this.panel.webview.onDidReceiveMessage(
            message => this.handleMessage(message)
        );

        // Disconnect when the panel closes
        this.panel.onDidDispose(() => {
            this.disposed = true;
            this.client.disconnect();
        });
    }

    /**
     * Opens the WebSocket connection to the device.
     */
    public async connect(): Promise<void> {

        this.setStatus("Connecting...");

        try {

            await this.client.connect(
                data => {
                    this.postMessage({
                        type: "output",
                        data
                    });
                },
                () => {
                    this.setStatus("Disconnected");
                }
            );

            if (this.disposed) {
                this.client.disconnect();
                return;
            }

            this.setStatus("Connected");

        } catch (error) {

            const message = error instanceof Error
                ? error.message
                : String(error);

            this.setStatus(`Connection failed: ${message}`);

            throw error;
        }
    }

    /**
     * Processes messages sent from the Webview.
     */
    private handleMessage(message: {
        type: string;
        data?: string;
    }): void {

        switch (message.type) {

            case "ready":
                this.ready = true;
                this.setStatus(
                    this.client.isConnected
                        ? "Connected"
                        : "Disconnected"
                );
                break;

            case "input":
                if (typeof message.data !== "string") {
                    return;
                }

                try {
                    this.client.send(message.data);
                } catch (error) {
                    this.setStatus(
                        error instanceof Error
                            ? error.message
                            : String(error)
                    );
                }
                break;

            case "disconnect":
                this.client.disconnect();
                break;
        }
    }

    /**
     * Updates the connection status.
     */
    private setStatus(status: string): void {
        this.postMessage({
            type: "status",
            data: status
        });
    }

    /**
     * Sends a message to the Webview.
     */
    private postMessage(message: {
        type: string;
        data: string;
    }): void {

        if (!this.disposed && this.ready) {
            void this.panel.webview.postMessage(message);
        }
    }

    /**
     * Creates the serial console HTML.
     */
    private getHtml(): string {

        const nonce = randomBytes(16).toString("base64");
        const csp = this.panel.webview.cspSource;

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">

    <meta
        http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';"
    >

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    >

    <style nonce="${nonce}">
        body {
            padding: 12px;
            color: var(--vscode-foreground);
            background: var(--vscode-editor-background);
            font-family: var(--vscode-editor-font-family);
        }

        #status {
            margin-bottom: 10px;
            color: var(--vscode-descriptionForeground);
        }

        #output {
            height: calc(100vh - 140px);
            overflow-y: auto;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            font-family: monospace;
            border: 1px solid var(--vscode-panel-border);
            padding: 8px;
        }

        #input {
            width: 100%;
            box-sizing: border-box;
            margin-top: 10px;
            padding: 8px;
            color: var(--vscode-input-foreground);
            background: var(--vscode-input-background);
            border: 1px solid var(--vscode-input-border);
            font-family: monospace;
        }

        button {
            margin-top: 8px;
            padding: 6px 12px;
            cursor: pointer;
        }
    </style>
</head>

<body>

    <div id="status">Disconnected</div>

    <pre id="output"></pre>

    <input
        id="input"
        type="text"
        placeholder="Enter Python command..."
        autocomplete="off"
        spellcheck="false"
    >

    <button id="interrupt">Ctrl+C</button>
    <button id="reload">Ctrl+D</button>
    <button id="disconnect">Disconnect</button>

    <script nonce="${nonce}">
        const vscode = acquireVsCodeApi();

        const output = document.getElementById("output");
        const input = document.getElementById("input");
        const status = document.getElementById("status");

        function send(data) {
            vscode.postMessage({
                type: "input",
                data
            });
        }

        // Send commands to the REPL
        input.addEventListener("keydown", event => {

            if (event.ctrlKey && event.key.toLowerCase() === "c") {
                event.preventDefault();
                send("\\x03");
                return;
            }

            if (event.ctrlKey && event.key.toLowerCase() === "d") {
                event.preventDefault();
                send("\\x04");
                return;
            }

            if (event.key === "Enter") {
                event.preventDefault();

                send(input.value + "\\r");
                input.value = "";
            }
        });

        document.getElementById("interrupt")
            .addEventListener("click", () => send("\\x03"));

        document.getElementById("reload")
            .addEventListener("click", () => send("\\x04"));

        document.getElementById("disconnect")
            .addEventListener("click", () => {
                vscode.postMessage({ type: "disconnect" });
            });

        // Receive serial output and connection status
        window.addEventListener("message", event => {

            const message = event.data;

            switch (message.type) {

                case "output":
                    output.textContent += message.data;
                    output.scrollTop = output.scrollHeight;
                    break;

                case "status":
                    status.textContent = message.data;
                    break;
            }
        });

        // Tell the extension the Webview is ready
        vscode.postMessage({ type: "ready" });

        input.focus();
    </script>

</body>
</html>`;
    }
}