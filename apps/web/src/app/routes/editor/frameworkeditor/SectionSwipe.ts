'use strict';

/**
 * How far a finger moves over the lanes before which way it is going is settled: a tap slips no further. Past
 * it, a finger going more across than up or down is a swipe, and one going up or down is the grid's scroll.
 */
export const SWIPE_LOCK_IN_PIXELS = 10;

/**
 * How many times further across than up or down a finger goes to be swiping: more across than down, within 45°
 * of level, as a browser itself tells a sideways pan from an upright one. It is asked of a finger as which way it
 * is going is settled, and again, all told, as it lets go, so the lanes follow only a finger that letting go
 * can take on to another section; one that wanders further than that by the time it lets go goes back.
 */
export const SWIPE_ACROSS_RATIO = 1;

/** How far across a swipe goes to change section, however slowly it goes. */
export const SWIPE_COMMIT_IN_PIXELS = 60;

/** Or how far a flick goes: shorter, if it is let go quickly enough. */
export const SWIPE_FLICK_IN_PIXELS = 30;

/** How fast a finger lets go, in pixels a millisecond, for a short swipe to be a flick. */
export const SWIPE_FLICK_SPEED = 0.4;

/** The furthest the lanes give past either end of the arrangement, however far the finger goes. */
const RUBBER_BAND_LIMIT_IN_PIXELS = 48;

/** How much the lanes give past an end for the first pixels a finger goes, falling off from there. */
const RUBBER_BAND_GIVE = 0.55;

/**
 * Which way a finger that went down on the lanes is going, from how far it
 * has gone across, to the right for a positive distance, and down: sideways,
 * a swipe the lanes follow; up or down, a scroll left to the grid. Null while
 * it is still within a tap's slip, which settles nothing yet.
 */
export function swipeDirection(across : number, down : number) : 'sideways' | 'vertical' | null {
    if (Math.hypot(across, down) <= SWIPE_LOCK_IN_PIXELS) {
        return null;
    }
    return Math.abs(across) > SWIPE_ACROSS_RATIO * Math.abs(down) ? 'sideways' : 'vertical';
}

/**
 * Where letting go of a sideways swipe takes the focus, after it has gone a
 * distance across, to the right for a positive one, and down, at a velocity
 * across, to the right for a positive one too: one section on for a swipe to
 * the left, as a page is turned, and one back for a swipe to the right. It
 * counts once it has gone 60 px, or 30 px as a flick, still within 45° of
 * level, as the lanes followed it; and a flick back against the drag, as a
 * finger changing its mind does, takes it nowhere. Null for one that goes
 * nowhere.
 */
export function swipeStep(across : number, down : number, velocity : number) : 1 | -1 | null {
    const distance = Math.abs(across);
    if (distance <= SWIPE_ACROSS_RATIO * Math.abs(down)) {
        return null;
    }
    const isFlick = Math.abs(velocity) >= SWIPE_FLICK_SPEED;
    if (isFlick && Math.sign(velocity) !== Math.sign(across)) {
        return null;
    }
    if (distance < SWIPE_COMMIT_IN_PIXELS && !(isFlick && distance >= SWIPE_FLICK_IN_PIXELS)) {
        return null;
    }
    return across < 0 ? 1 : -1;
}

/** The section a step from the focused one lands on, or null past either end of an arrangement this long. */
export function swipeTarget(focusedIndex : number, step : 1 | -1, sectionCount : number) : number | null {
    const index = focusedIndex + step;
    return index >= 0 && index < sectionCount ? index : null;
}

/**
 * How far the lanes follow a finger that has dragged them a distance
 * across, to the right for a positive one, from the section in focus: all
 * the way where there is a section that way to come in, and past either end
 * only a little, less the further it goes and never more than 48 px, as a
 * page held at its last gives.
 */
export function swipeFollow(distance : number, focusedIndex : number, sectionCount : number) : number {
    if (distance === 0 || swipeTarget(focusedIndex, distance < 0 ? 1 : -1, sectionCount) !== null) {
        return distance;
    }
    const give = RUBBER_BAND_LIMIT_IN_PIXELS
        * (1 - 1 / (1 + RUBBER_BAND_GIVE * Math.abs(distance) / RUBBER_BAND_LIMIT_IN_PIXELS));
    return Math.sign(distance) * give;
}
