import WebSocket from "ws";

export class CircuitPythonWebSerialClient {

    private socket?: WebSocket;

    constructor(
        private readonly baseUrl: string,
        private readonly password: string | undefined
    ) { }

    /**
     * Connects to the CircuitPython Web Serial endpoint.
     */
    public async connect(
        onData: (data: string) => void,
        onClose?: () => void
    ): Promise<void> {

        if (this.socket) {
            throw new Error("Serial connection already exists.");
        }

        const url = new URL("/cp/serial/", this.baseUrl);
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

        const headers: Record<string, string> = {};

        // Add HTTP Basic authentication when a password is available
        if (this.password !== undefined) {
            const token = Buffer
                .from(`:${this.password}`)
                .toString("base64");

            headers.Authorization = `Basic ${token}`;
        } else {
            throw new Error("No device credentials found.");
        }

        const socket = new WebSocket(
            url.toString(),
            { headers, handshakeTimeout: 5000 }
        );

        this.socket = socket;

        // Forward incoming serial data to the caller
        socket.on("message", data => {
            onData(data.toString());
        });

        // Handle connection closure and cleanup
        socket.on("close", () => {
            if (this.socket === socket) {
                this.socket = undefined;
            }

            onClose?.();
        });

        // Wait for the connection to open
        try {
            await new Promise<void>((resolve, reject) => {

                socket.once("open", resolve);

                socket.once("error", reject);
            });
        } catch (error) {
            socket.terminate();

            if (this.socket === socket) {
                this.socket = undefined;
            }

            throw error;
        }

        // Handle errors after the connection is established
        socket.on("error", error => {
            console.error("CircuitPython serial error:", error);
        });
    }

    /**
     * Sends text or control characters to the device.
     */
    public send(data: string): void {

        if (!this.socket ||
            this.socket.readyState !== WebSocket.OPEN) {

            throw new Error("Serial connection is not open.");
        }

        this.socket.send(data);
    }

    /**
     * Disconnects the Web Serial connection.
     */
    public disconnect(): void {

        if (!this.socket) {
            return;
        }

        const socket = this.socket;
        this.socket = undefined;

        socket.close();
    }

    /**
     * Returns whether the serial connection is open.
     */
    public get isConnected(): boolean {
        return this.socket?.readyState === WebSocket.OPEN;
    }
}