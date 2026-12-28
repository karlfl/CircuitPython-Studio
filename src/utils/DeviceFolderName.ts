export function generateDeviceFolderName(
    deviceName: string,
    deviceId: string
): string {

    // Normalize and shorten the device name
    const name = deviceName
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 24)
        .replace(/-+$/g, "");

    // Validate and shorten the device UID
    const id = deviceId.toLowerCase();

    if (!/^[a-f0-9]{6,}$/.test(id)) {
    throw new Error("Invalid CircuitPython device UID, expecting 6 or more characters.");
}
    if (!/^[a-f0-9]{12}$/.test(id)) {
        throw new Error("Invalid CircuitPython device UID.");
    }

    return `${name || "device"}-${id.slice(-6)}`;
}