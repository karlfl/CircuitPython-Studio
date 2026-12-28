import Bonjour from "bonjour-service";

import { ICircuitPythonClientOtherDevice } from "../models/client/ICircuitPythonClientOtherDevice";

type DiscoveredDevices = Map<string, ICircuitPythonClientOtherDevice>;

export class CircuitPythonDiscoveryService {

    public async discoverDevices(
        timeoutMs: number = 2000
    ): Promise<ICircuitPythonClientOtherDevice[]> {

        const devices: DiscoveredDevices = new Map();

        // discover devices on the network using Bonjour
        // with an async function to add the discovered services
        // to the map of discovered devices
        await this.browseServices(
            timeoutMs,
            service => {
                this.addDevice(
                    service,
                    devices
                );
            }
        );

        console.log(
            `Discovery complete. Found ${devices.size} device(s).`
        );

        // return the discovered CircuitPython devices as an array
        return [...devices.values()];
    }

    /**
     * Handles Bonjour setup, discovery,
     * timeout and cleanup.
     */
    private async browseServices(
        timeoutMs: number,
        onService: (service: Bonjour.Service) => void
    ): Promise<void> {

        return new Promise((resolve, reject) => {

            let browser: Bonjour.Browser | undefined;
            let timer: ReturnType<typeof setTimeout> | undefined;
            let finished = false;

            // setup Bonjour with an error callback
            const bonjour = new Bonjour(
                {},
                (error: Error) => { finish(error); }
            );

            /**
             * Stops discovery, cleans up resources,
             * and resolves or rejects the promise.
             */
            function finish(error?: Error): void {

                // prevent multiple completions
                if (finished) {
                    return;
                }

                finished = true;

                // clear the discovery timeout
                if (timer) {
                    clearTimeout(timer);
                }

                // stop discovery and cleanup Bonjour
                browser?.stop();
                bonjour.destroy();

                // resolve or reject the promise
                if (error) {
                    reject(error);
                } else {
                    resolve();
                }
            }

            try {

                // define the service type to search for
                browser = bonjour.find({
                    type: "circuitpython"
                });

                // setup the listener for discovered services
                browser.on("up", onService);

                // define a timeout to stop discovery, cleanup and resolve the promise
                timer = setTimeout(
                    () => finish(),
                    timeoutMs
                );

            } catch (error) {

                // handle errors during discovery setup
                finish(
                    error instanceof Error
                        ? error
                        : new Error(String(error))
                );
            }
        });
    }

    /**
     * Converts a discovered Bonjour service
     * into a CircuitPython device record.
     */
    private addDevice(
        service: Bonjour.Service,
        devices: DiscoveredDevices
    ): void {

        const ip = service.addresses?.find(
            address => address.includes(".")
        );

        if (!ip) {
            return;
        }

        //Add the device to the map of discovered devices
        devices.set(
            service.fqdn ?? service.name,
            {
                instance_name: service.name,
                hostname: service.host ?? service.name,
                ip,
                port: service.port
            }
        );
    }
}