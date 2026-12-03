export interface VisibleFavorite {
    readonly index: number;
    readonly center: number;
}

export function visibleGapIndex(
    position: number, favorites: readonly VisibleFavorite[], totalFavorites: number, reversed: boolean,
): number {
    return favorites.find(slot => reversed ? position > slot.center : position < slot.center)?.index ?? totalFavorites;
}

export function nativeGapCoordinate(index: number, childCount: number, extent: number, rtl: boolean): number | null {
    if (!Number.isInteger(index) || !Number.isInteger(childCount) || index < 0 || index > childCount ||
        childCount === 0 || !Number.isFinite(extent) || extent <= 0)
        return null;

    const bucket = rtl ? childCount - index : index;
    // Stay within the requested index bucket in the native floor-based calculation.
    return (bucket + 0.5) * (extent / childCount);
}
