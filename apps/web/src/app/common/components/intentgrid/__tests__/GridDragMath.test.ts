import { anchorColumn, DragLimits, moveBlock, pointerColumn, resizeLeftEdge, resizeRightEdge, snapToUnit } from '../GridDragMath';

/** A 4/4 row: two eighths a column, a four-bar section of sixteen columns, blocks as given. */
function limits(restrictedBoundaries : number[][], index : number) : DragLimits {
    return { multiplier: 2, sectionLengthInColumns: 16, restrictedBoundaries, index, minWidthInColumns: 1 };
}

describe('pointerColumn', () => {
    it('counts columns from the lane\'s left edge', () => {
        // the lane laid out 285 in, 20 a beat: 195 into it is 9 columns in
        expect(pointerColumn({ clientX: 480, laneLeft: 285, beatWidthInPixels: 20 })).toBe(9);
    });

    it('takes the pointer\'s beat right to the end of it, in any section', () => {
        // the last Chorus of the Latin template, as the desktop lays it out: 2529 in, past the spacer beside the
        // track heads, the lanes' border and a pixel of border for each of the four sections before it
        for (let px = 0; px < 20; px++) {
            expect(pointerColumn({ clientX: 2529 + 60 + px + 0.5, laneLeft: 2529, beatWidthInPixels: 20 })).toBe(3);
        }
    });

    it('rounds down, so the pointer is in the column it is over', () => {
        expect(pointerColumn({ clientX: 299, laneLeft: 280, beatWidthInPixels: 20 })).toBe(0);
        expect(pointerColumn({ clientX: 279, laneLeft: 280, beatWidthInPixels: 20 })).toBe(-1);
    });

    it('takes a fitted beat\'s fraction of a pixel as it is', () => {
        // a phone's Intro, 16 beats fitted to 293px
        expect(pointerColumn({ clientX: 96 + 18.3125 * 5 - 0.01, laneLeft: 96, beatWidthInPixels: 18.3125 })).toBe(4);
        expect(pointerColumn({ clientX: 96 + 18.3125 * 5, laneLeft: 96, beatWidthInPixels: 18.3125 })).toBe(5);
    });
});

describe('anchorColumn', () => {
    it('is the column within the block the pointer took hold of', () => {
        expect(anchorColumn(345, 300, 20)).toBe(2);
    });
});

describe('resizeLeftEdge', () => {
    const span = { left: 4, right: 8 };

    it('follows the pointer', () => {
        expect(resizeLeftEdge(2, span, limits([[8, 16]], 0))).toBe(2);
    });

    it('stops at the start of the section and one column short of the right edge', () => {
        expect(resizeLeftEdge(-1, span, limits([[8, 16]], 0))).toBeNull();
        expect(resizeLeftEdge(7, span, limits([[8, 16]], 0))).toBe(7);
        expect(resizeLeftEdge(8, span, limits([[8, 16]], 0))).toBeNull();
    });

    it('stops at the block to its left', () => {
        // the block to the left ends at eighth 4, which is column 2
        expect(resizeLeftEdge(2, span, limits([[0, 4], [8, 16]], 1))).toBe(2);
        expect(resizeLeftEdge(1, span, limits([[0, 4], [8, 16]], 1))).toBeNull();
    });
});

describe('resizeRightEdge', () => {
    const span = { left: 4, right: 8 };

    it('follows the pointer and keeps the block at least a column wide', () => {
        expect(resizeRightEdge(10, span, limits([[8, 16]], 0))).toBe(10);
        expect(resizeRightEdge(5, span, limits([[8, 16]], 0))).toBe(5);
        expect(resizeRightEdge(4, span, limits([[8, 16]], 0))).toBeNull();
    });

    it('stops at the block to its right', () => {
        // the block to the right starts at eighth 24, which is column 12
        expect(resizeRightEdge(12, span, limits([[8, 16], [24, 28]], 0))).toBe(12);
        expect(resizeRightEdge(13, span, limits([[8, 16], [24, 28]], 0))).toBeNull();
    });

    it('stops at the end of the section', () => {
        expect(resizeRightEdge(16, span, limits([[8, 16]], 0))).toBe(16);
        expect(resizeRightEdge(17, span, limits([[8, 16]], 0))).toBeNull();
    });
});

describe('moveBlock', () => {
    const span = { left: 4, right: 8 };

    it('keeps the block under the pointer where it was picked up', () => {
        expect(moveBlock(7, 1, span, limits([[8, 16]], 0))).toEqual({ left: 6, right: 10, overlaps: false });
    });

    it('stops at the start of the section', () => {
        expect(moveBlock(0, 1, span, limits([[8, 16]], 0))).toBeNull();
        expect(moveBlock(-1, 0, span, limits([[8, 16]], 0))).toBeNull();
    });

    it('follows the pointer over another block, flagged so it can drop back', () => {
        expect(moveBlock(8, 0, span, limits([[8, 16], [20, 24]], 0))).toEqual({ left: 8, right: 12, overlaps: true });
        expect(moveBlock(12, 0, span, limits([[8, 16], [20, 24]], 0))).toEqual({ left: 12, right: 16, overlaps: false });
    });
});

describe('snapToUnit', () => {
    it('moves a column to the nearest whole bar', () => {
        expect(snapToUnit(5, 4)).toBe(4);
        expect(snapToUnit(6, 4)).toBe(8);
        expect(snapToUnit(15, 4)).toBe(16);
        expect(snapToUnit(1, 4)).toBe(0);
    });

    it('leaves a column alone where the unit is a beat', () => {
        expect(snapToUnit(5, 1)).toBe(5);
    });
});

/**
 * The drag rules as GridBlock wrote them inline before they moved here, kept
 * word for word apart from reading their inputs as arguments. The extracted
 * functions have to agree with them everywhere.
 */
const legacy = {
    left(actualColumns : number, right : number, l : DragLimits) : number | null {
        if (actualColumns < 0) {
            return null;
        }
        if ((right - 1) < actualColumns) {
            return null;
        }
        const actualColumnsAsEightNotes = actualColumns * l.multiplier;
        if (l.restrictedBoundaries.length > 1 && l.index != 0) {
            const leftBoundary = l.restrictedBoundaries[l.index - 1][1];
            if (actualColumnsAsEightNotes < leftBoundary) {
                return null;
            }
        }
        return actualColumns;
    },
    right(actualColumns : number, left : number, l : DragLimits) : number | null {
        if (actualColumns < 1 || left + 1 > actualColumns) {
            return null;
        } else if (actualColumns > l.sectionLengthInColumns && actualColumns > 0) {
            return null;
        }
        const actualColumnsAsEightNotes = actualColumns * l.multiplier;
        if (l.restrictedBoundaries.length > 1 && l.index != l.restrictedBoundaries.length - 1) {
            const rightBoundary = l.restrictedBoundaries[l.index + 1][0];
            if (actualColumnsAsEightNotes > rightBoundary) {
                return null;
            }
        }
        return actualColumns;
    },
    center(actualColumns : number, anchor : number, leftPosition : number, rightPosition : number, l : DragLimits) {
        if (actualColumns < 0) {
            return null;
        }
        if (rightPosition >= l.sectionLengthInColumns && actualColumns >= rightPosition) {
            return null;
        }
        const newLeftPosition = actualColumns - anchor;
        const newRightPosition = newLeftPosition + (rightPosition - leftPosition);
        if (newLeftPosition < 0) {
            return null;
        } else if (newRightPosition > l.sectionLengthInColumns) {
            return null;
        }
        const newLeftPositionAsEightNotes = newLeftPosition * l.multiplier;
        const newRightPositionAsEightNotes = newRightPosition * l.multiplier;
        const clonedBoundaries = [...l.restrictedBoundaries];
        clonedBoundaries.splice(l.index, 1);
        let overlaps = false;
        for (let i = 0; i < clonedBoundaries.length; i++) {
            if (newRightPositionAsEightNotes <= clonedBoundaries[i][0]) {
                break;
            }
            if (newLeftPositionAsEightNotes >= clonedBoundaries[i][1] ) {
               continue;
            }
            overlaps = true;
        }
        return { left: newLeftPosition, right: newRightPosition, overlaps };
    },
};

/** A small seeded generator, so a failure names a case that can be replayed. */
function random(seed : number) : () => number {
    let state = seed;
    return () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
    };
}

describe('agrees with the rules GridBlock had inline', () => {
    const next = random(20260920);
    const int = (low : number, high : number) => low + Math.floor(next() * (high - low + 1));

    /** A row of non-overlapping blocks in eighths, with one of them picked out as the one being dragged. */
    function row() {
        const multiplier = [1, 2, 3][int(0, 2)];
        const sectionColumns = int(4, 24);
        const boundaries : number[][] = [];
        let cursor = 0;
        while (boundaries.length < 5) {
            const start = cursor + int(0, 3) * multiplier;
            const end = start + int(1, 4) * multiplier;
            if (end > sectionColumns * multiplier) {
                break;
            }
            boundaries.push([start, end]);
            cursor = end;
        }
        if (boundaries.length === 0) {
            boundaries.push([0, multiplier]);
        }
        const index = int(0, boundaries.length - 1);
        const l : DragLimits = {
            multiplier,
            sectionLengthInColumns: sectionColumns,
            restrictedBoundaries: boundaries,
            index,
            minWidthInColumns: 1,
        };
        const span = { left: boundaries[index][0] / multiplier, right: boundaries[index][1] / multiplier };
        return { l, span, sectionColumns };
    }

    it('for every drag of the left handle', () => {
        for (let i = 0; i < 5000; i++) {
            const { l, span, sectionColumns } = row();
            const column = int(-3, sectionColumns * 3);
            expect([i, resizeLeftEdge(column, span, l)]).toEqual([i, legacy.left(column, span.right, l)]);
        }
    });

    it('for every drag of the right handle', () => {
        for (let i = 0; i < 5000; i++) {
            const { l, span, sectionColumns } = row();
            const column = int(-3, sectionColumns * 3);
            expect([i, resizeRightEdge(column, span, l)]).toEqual([i, legacy.right(column, span.left, l)]);
        }
    });

    it('for every move of the whole block', () => {
        for (let i = 0; i < 5000; i++) {
            const { l, span, sectionColumns } = row();
            const column = int(-3, sectionColumns * 3);
            const anchor = int(0, span.right - span.left - 1);
            expect([i, moveBlock(column, anchor, span, l)]).toEqual([i, legacy.center(column, anchor, span.left, span.right, l)]);
        }
    });
});
