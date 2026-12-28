export class CircuitPythonClientError extends Error {

    constructor(
        public readonly status: number,
        public readonly path: string,
        message: string
    ) {
        super(message);

        this.name = "CircuitPythonClientError";
    }
}