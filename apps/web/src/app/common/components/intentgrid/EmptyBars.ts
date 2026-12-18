'use strict';

/**
 * The bars of a lane that nothing plays in, where a finger's tap adds a block
 * a bar long. A bar any block reaches into, even by an eighth, is not empty:
 * a tap there adds a block cut short to the room left, or none, and not the
 * bar-long block that an empty bar's hint shows.
 *
 * `blocks` are the lane's blocks, [start, end] in eighth notes, as the grid
 * row keeps them; `eighthsPerBar` is a bar's length in eighths, and `bars`
 * how many bars the section has.
 */
export function emptyBars(blocks : number[][], eighthsPerBar : number, bars : number) : number[] {
    const empty : number[] = [];

    if (eighthsPerBar <= 0) {
        return empty;
    }

    for (let bar = 0; bar < bars; bar++) {
        const barStart = bar * eighthsPerBar;
        const barEnd = barStart + eighthsPerBar;
        const isHeld = blocks.some(([start, end]) => start < barEnd && end > barStart);

        if (!isHeld) {
            empty.push(bar);
        }
    }

    return empty;
}
