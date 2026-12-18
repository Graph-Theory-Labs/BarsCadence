'use strict';

import type { SheetHeight } from './InspectorSheet';

/** How far a finger moves the sheet's bar before it is dragging it rather than tapping it. */
export const GRABBER_DRAG_THRESHOLD_IN_PIXELS = 10;

/**
 * How far the sheet is dragged before letting go takes it on to the next
 * height, unless it is flicked: far enough that a tap that slips, or a scroll
 * that starts on the bar, leaves it where it was.
 */
export const GRABBER_COMMIT_IN_PIXELS = 60;

/** Or a quarter of the sheet's height, where that is less. */
export const GRABBER_COMMIT_FRACTION = 0.25;

/** How fast a finger lets go, in pixels a millisecond, to flick the sheet on to the next height however short the drag. */
export const GRABBER_FLICK_SPEED = 0.5;

/**
 * What letting go of the sheet's bar does, after dragging it a distance,
 * down for a positive one, at a velocity, down for a positive one too, on a
 * sheet at a height and this tall: up takes it to full, and down takes it
 * from full to half and from half away, once it has been dragged far enough
 * or is flicked that way as it is let go; short of that it goes back to the
 * height it had. Null for a finger that ends where it started, give or take
 * the threshold, as a tap does; a tap is the grabber's click, and toggles.
 */
export function grabberRelease(distance : number, velocity : number, height : SheetHeight,
    sheetHeightInPixels : number) : SheetHeight | 'closed' | null {
    if (Math.abs(distance) <= GRABBER_DRAG_THRESHOLD_IN_PIXELS) {
        return null;
    }
    const commit = Math.min(GRABBER_COMMIT_IN_PIXELS, sheetHeightInPixels * GRABBER_COMMIT_FRACTION);
    // a flick goes the way it is flicked, even back against the drag
    const isFlicked = Math.abs(velocity) >= GRABBER_FLICK_SPEED;
    const isUp = isFlicked ? velocity < 0 : distance < -commit;
    const isDown = isFlicked ? velocity > 0 : distance > commit;
    if (isUp) {
        return 'full';
    }
    if (isDown) {
        return height === 'full' ? 'half' : 'closed';
    }
    return height;
}

/** How long before letting go a finger's moves count towards how fast it was going. */
const VELOCITY_WINDOW_IN_MILLISECONDS = 100;

/** Where a finger was along the one way a drag is measured, down the sheet or across the lanes, and when. */
export interface FingerSample {
    at : number;
    time : number;
}

/**
 * How fast a finger was moving as it let go, in pixels a millisecond, down
 * or to the right for a positive one, from where it was over the last
 * moments of a drag: nothing for a finger that stopped before it let go.
 */
export function releaseVelocity(samples : FingerSample[]) : number {
    if (samples.length < 2) {
        return 0;
    }
    const last = samples[samples.length - 1];
    const first = samples.find((sample) => last.time - sample.time <= VELOCITY_WINDOW_IN_MILLISECONDS) ?? last;
    const elapsed = last.time - first.time;
    return elapsed > 0 ? (last.at - first.at) / elapsed : 0;
}
