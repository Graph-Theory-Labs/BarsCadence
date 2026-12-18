'use strict';

/** Half the width of the marker on top of the playhead's line, which it is centred on. */
const MARKER_HALF_WIDTH_IN_PIXELS = 3.5;

/**
 * How far right of the playhead's line its marker is drawn, given how far right the line is of where the lanes
 * start to show beside the track heads, for a grid held to the section the playhead is in. Centred on the line,
 * as it usually is, the marker would have half of itself under the track heads at the start of the section, at
 * the lanes' very edge; it stands beside the line there instead, and comes back over it as the line moves on,
 * by the time the whole of it would show anyway.
 *
 * The line itself can be a few pixels short of the edge there, under the track heads, a pixel more for each
 * section before: each section's grid is a pixel wider than its beats, and the playhead counts only beats. The
 * marker still shows at the edge, so a section's start always shows the playhead there.
 */
export function markerShiftInPixels(lineFromLanesStartInPixels : number) : number {
    return Math.max(MARKER_HALF_WIDTH_IN_PIXELS - lineFromLanesStartInPixels, 0);
}

/**
 * A distance in CSS pixels, rounded down to the screen's own pixels, of which a phone has two or three to each
 * CSS pixel. The playhead's line is drawn there, a whole number of them wide and so as sharp as at a whole CSS
 * pixel, and moves in steps that small rather than a CSS pixel at a time.
 */
export function toDevicePixels(pixels : number, devicePixelRatio : number) : number {
    const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
    return Math.floor(pixels * ratio) / ratio;
}
