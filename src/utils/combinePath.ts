
export function combinePath(
    parent: string,
    name: string
): string {

    return parent === "/"
        ? `/${name}`
        : `${parent}/${name}`;
}