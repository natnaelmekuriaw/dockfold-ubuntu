export interface VisibleFavorite {
    readonly index: number;
    readonly center: number;
}

export function visibleGapIndex(
    position: number, favorites: readonly VisibleFavorite[], totalFavorites: number,
): number {
    return favorites.find(slot => position < slot.center)?.index ?? totalFavorites;
}
