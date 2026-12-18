'use strict';

/**
 * The shape of a line over its whole block: it starts a quarter of the way
 * up its range, rises to a climax about two thirds of the way through, and
 * settles back. Structural tones are pulled toward this, so a four-bar
 * melody has one shape instead of four.
 */
export function arcTarget(position: number, low: number, high: number, climax: number = 0.62): number {
    const t = Math.min(1, Math.max(0, position));
    const height = t < climax
        ? Math.sin((t / climax) * Math.PI / 2)
        : Math.cos(((t - climax) / (1 - climax)) * Math.PI / 2);
    return low + (high - low) * (0.25 + 0.75 * height);
}
