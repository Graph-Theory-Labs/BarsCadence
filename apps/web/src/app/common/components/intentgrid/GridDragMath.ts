'use strict';

/**
 * Where a dragged intent block may go, worked out from where the pointer is.
 * Nothing here knows about the DOM or which input moved it: a mouse, a finger
 * and a pen all arrive as a column, and every layout of the grid shares one
 * set of rules for what that column allows.
 *
 * Positions and the section's length are grid columns (beats). The other
 * blocks' boundaries are eighth notes, as the grid row keeps them, and
 * `multiplier` is eighths per column.
 */

/** A block's span in columns: from its left edge to its right edge. */
export interface BlockSpan {
    left : number;
    right : number;
}

export interface DragLimits {
    /** Eighth notes per column. */
    multiplier : number;
    /** The section's length in columns: no block reaches past its end. */
    sectionLengthInColumns : number;
    /** Every block on this row, [start, end] in eighth notes, in order. */
    restrictedBoundaries : number[][];
    /** Which of those is the block being dragged. */
    index : number;
    /** The narrowest a block may be, in columns. */
    minWidthInColumns : number;
}

export interface PointerGeometry {
    /** The pointer's viewport x. */
    clientX : number;
    /**
     * The viewport x of the lane's first column, as the browser laid it out (its getBoundingClientRect().left).
     * The scroll, the track heads and every section before this one are already in it. Worked out instead, from
     * the track heads' width and the bars before the section, it missed the spacer beside the track heads, the
     * lanes' border and a pixel for each section before, and a block dragged in a beat's last few pixels landed
     * a beat to the right.
     */
    laneLeft : number;
    beatWidthInPixels : number;
}

/** The column under the pointer, counted from the start of the section. */
export function pointerColumn(geometry : PointerGeometry) : number {
    return Math.floor((geometry.clientX - geometry.laneLeft) / geometry.beatWidthInPixels);
}

/** The column within the block that the pointer took hold of, so a move keeps it under the pointer. */
export function anchorColumn(pointerClientX : number, blockClientLeft : number, beatWidthInPixels : number) : number {
    return Math.floor((pointerClientX - blockClientLeft) / beatWidthInPixels);
}

/** The new left edge for a drag of the left handle to `column`, or null to leave it where it is. */
export function resizeLeftEdge(column : number, span : BlockSpan, limits : DragLimits) : number | null {
    if (column < 0) {
        return null;
    }
    if (span.right - limits.minWidthInColumns < column) {
        return null;
    }

    // not past the block to the left
    if (limits.restrictedBoundaries.length > 1 && limits.index !== 0) {
        const leftBoundary = limits.restrictedBoundaries[limits.index - 1][1];
        if (column * limits.multiplier < leftBoundary) {
            return null;
        }
    }

    return column;
}

/** The new right edge for a drag of the right handle to `column`, or null to leave it where it is. */
export function resizeRightEdge(column : number, span : BlockSpan, limits : DragLimits) : number | null {
    if (column < limits.minWidthInColumns || span.left + limits.minWidthInColumns > column) {
        return null;
    }
    if (column > limits.sectionLengthInColumns && column > 0) {
        return null;
    }

    // not past the block to the right
    if (limits.restrictedBoundaries.length > 1 && limits.index !== limits.restrictedBoundaries.length - 1) {
        const rightBoundary = limits.restrictedBoundaries[limits.index + 1][0];
        if (column * limits.multiplier > rightBoundary) {
            return null;
        }
    }

    return column;
}

export interface MovedSpan extends BlockSpan {
    /** Whether the block would sit on another one here. It still follows the pointer, and drops back to its last clear spot. */
    overlaps : boolean;
}

/**
 * Where the whole block goes when the pointer, holding it at `anchor`
 * columns in, is over `column`; null to leave it where it is.
 */
export function moveBlock(column : number, anchor : number, span : BlockSpan, limits : DragLimits) : MovedSpan | null {
    if (column < 0) {
        return null;
    }

    // already at the end and still pushing right
    if (span.right >= limits.sectionLengthInColumns && column >= span.right) {
        return null;
    }

    const left = column - anchor;
    const right = left + (span.right - span.left);
    if (left < 0 || right > limits.sectionLengthInColumns) {
        return null;
    }

    return { left, right, overlaps: overlapsAnother(left, right, limits) };
}

function overlapsAnother(left : number, right : number, limits : DragLimits) : boolean {
    const leftInEighths = left * limits.multiplier;
    const rightInEighths = right * limits.multiplier;

    const others = [...limits.restrictedBoundaries];
    others.splice(limits.index, 1);

    // the boundaries are sorted, so everything after one that starts past the block is clear of it too
    for (const [start, end] of others) {
        if (rightInEighths <= start) {
            break;
        }
        if (leftInEighths >= end) {
            continue;
        }
        return true;
    }

    return false;
}

/**
 * A column moved to the nearest multiple of `unit` columns: a whole bar where
 * the layout snaps to bars, left alone where the unit is a single beat.
 */
export function snapToUnit(column : number, unit : number) : number {
    return unit <= 1 ? column : Math.round(column / unit) * unit;
}
