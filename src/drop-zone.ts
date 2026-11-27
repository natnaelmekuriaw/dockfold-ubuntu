const EDGE_FRACTION = 0.2;

export function isGroupDropCenter(
    x: number, y: number, width: number, height: number, horizontal: boolean,
): boolean {
    if (![x, y, width, height].every(Number.isFinite) ||
        width <= 0 || height <= 0 || x < 0 || y < 0 || x >= width || y >= height)
        return false;

    const position = horizontal ? x : y;
    const length = horizontal ? width : height;
    const edge = length * EDGE_FRACTION;
    return position > edge && position < length - edge;
}
