export interface VisibleFavorite {
    readonly index: number;
    readonly center: number;
}

export function visibleGapIndex(
    position: number, favorites: readonly VisibleFavorite[], totalFavorites: number, reversed: boolean,
): number {
    return favorites.find(slot => reversed ? position > slot.center : position < slot.center)?.index ?? totalFavorites;
}
