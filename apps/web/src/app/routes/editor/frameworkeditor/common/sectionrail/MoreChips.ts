'use strict';

/** The side or sides of a row of chips that have more of them scrolled out of sight past it; none where all are in view. */
export type MoreChips = 'before' | 'after' | 'both' | undefined;

/** Where a scrolled row has more chips than show: a pixel's leeway, since a scroll position need not be whole. */
export function moreChips(row : { scrollLeft : number, clientWidth : number, scrollWidth : number }) : MoreChips {
    const before = row.scrollLeft > 1;
    const after = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
    if (before && after) {
        return 'both';
    }
    return before ? 'before' : (after ? 'after' : undefined);
}
