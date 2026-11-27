const EDGE_FRACTION = 0.2;

export function isGroupDropCenter(
    x: number, y: number, width: number, height: number, horizontal: boolean,
): boolean {
    const position = horizontal ? x : y;
    const length = horizontal ? width : height;
    const edge = length * EDGE_FRACTION;
    return position > edge && position < length - edge;
}
