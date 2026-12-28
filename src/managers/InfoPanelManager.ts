import * as vscode from 'vscode';
import { ICircuitPythonClientDeviceInfo } from '../models/client/ICircuitPythonClientDeviceInfo';
import { ICircuitPythonClientDiskInfo } from '../models/client/ICircuitPythonClientDiskInfo';


export class InfoPanelManager {

    private readonly panels =
        new Map<
            string,
            vscode.WebviewPanel
        >();

    private showPanel(
        panelType: string,
        panelName: string,
        panelContent: string
    ): void {

        const existing = this.panels.get(panelName);

        if (existing) {
            existing.reveal();
            // Update the contents
            existing.webview.html = panelContent;
            return;
        }

        const panel =
            vscode.window.createWebviewPanel(
                panelType,
                panelName,
                vscode.ViewColumn.One,
                {
                    enableScripts: true
                }
            );

        this.panels.set(
            panelName,
            panel
        );

        panel.onDidDispose(() => {
            this.panels.delete(panelName);
        });

        panel.webview.html = panelContent;
    }

    public showDeviceInfoPanel(
        deviceName: string,
        deviceInfo: ICircuitPythonClientDeviceInfo,
        diskInfo: ICircuitPythonClientDiskInfo[]
    ): void {
        const panelContent = this.GetDevicePanelContent(
            deviceInfo,
            diskInfo
        );
        this.showPanel(
            'deviceInfo',
            `Device Info - ${deviceName}`,
            panelContent
        );
    }

    private GetDevicePanelContent(
        context: ICircuitPythonClientDeviceInfo,
        diskInfo: ICircuitPythonClientDiskInfo[]
    ): string {
        const deviceUri = vscode.Uri.from({
            scheme: "circuitpython",
            authority: context.UID,
            path: "/"
        });
        // Build disk information rows
        const diskRows = diskInfo.map(disk => {

            const totalBytes = disk.total * disk.block_size;
            const freeBytes = disk.free * disk.block_size;
            const usedBytes = totalBytes - freeBytes;

            const usagePercent = totalBytes > 0
                ? (usedBytes / totalBytes) * 100
                : 0;

            return `
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td>Folder:</td>
                    <td >${disk.root}</td>
                </tr>
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td><span class="label">Total Capacity:</span></td>
                    <td>${this.formatBytes(totalBytes)}</td>
                </tr>
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td><span class="label">Used Space:</span></td>
                    <td>${this.formatBytes(usedBytes)}</td>
                </tr>
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td><span class="label">Free Space:</span></td>
                    <td>${this.formatBytes(freeBytes)}</td>
                </tr>
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td><span class="label">Usage:</span></td>
                    <td>${usagePercent.toFixed(1)}%</td>
                </tr>
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td><span class="label">Block Size:</span></td>
                    <td>${disk.block_size} bytes</td>
                </tr>
                <tr>
                    <td>&nbsp;&nbsp;</td>
                    <td><span class="label">Writable:</span></td>
                    <td>${disk.writable ? "Yes" : "No"}</td>
                </tr>
            `;
        }).join("");


        const html = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: sans-serif; padding: 20px; }
                        h2 { color: #007acc; }
                        ul { list-style-type: none; padding: 0; }
                        li { margin-bottom: 8px; }
                        .label { font-weight: bold; }
                    </style>
                </head>
                <body>
                    <table>
                        <thead>
                            <tr>
                                <th colspan="3"><h2>Circuit Python Device Info</h2></th>
                            </tr>
                        </thead>
                        <tr>
                            <td colspan="3">
                                <h3>Board Information</h3>
                            </td>
                        </tr>
                        <tr style="width: 300px;">
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">API Version:</span></td>
                            <td>${context.web_api_version}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">Board:</span></td>
                            <td> <a id="board" target = "_blank" href = "https://circuitpython.org/board/${context.board_id}/">${context.board_id}</a></td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">Version:</span></td>
                            <td>${context.version}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">Build Date:</span></td>
                            <td>${context.build_date}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">Hostname:</span></td>
                            <td>${context.hostname}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">IP/Port:</span></td>
                            <td><a href='http://${context.ip}:${context.port}'>${context.ip}:${context.port}</a></td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">MCU Name:</span></td>
                            <td>${context.mcu_name}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">Creator ID:</span></td>
                            <td>${context.creator_id}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">Creation ID:</span></td>
                            <td>${context.creation_id}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">UID:</span></td>
                            <td>${context.UID}</td>
                        </tr>
                        <tr>
                            <td>&nbsp;&nbsp;</td>
                            <td><span class="label">VS Code URI:</span></td>
                            <td>${deviceUri.toString()}</td>
                        </tr>
                        <tr>
                            <td colspan="3">
                                <h3>Disk Information</h3>
                            </td>
                        </tr>

                        ${diskRows}
                    </table>
                </body>
                </html>
            `;

        return html;
    }

    // Convert bytes into a readable size
    private formatBytes = (bytes: number): string => {

        if (bytes === 0) {
            return "0 B";
        }

        const units = ["B", "KB", "MB", "GB"];
        const index = Math.min(
            Math.floor(Math.log(bytes) / Math.log(1024)),
            units.length - 1
        );

        return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`;
    };

}