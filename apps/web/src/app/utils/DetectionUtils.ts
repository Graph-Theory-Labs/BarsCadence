'use strict';

/** The short side of a screen, in CSS pixels, below which a touch screen is a phone rather than a tablet. */
const PHONE_SHORT_SIDE_IN_PIXELS = 600;

export class DetectionUtils {

    private constructor() {
    }

    /**
     * A phone: a touch screen whose short side is too narrow for the desktop
     * editor, whichever way up it is held. Asked of the input and the screen
     * rather than the user agent, so a tablet, or a phone asking for the
     * desktop site, is judged by what it can actually show.
     */
    public static isPhone() : boolean {
        const isTouch = window.matchMedia('(pointer: coarse)').matches;
        const shortSide = Math.min(window.screen.width, window.screen.height);

        return isTouch && shortSide < PHONE_SHORT_SIDE_IN_PIXELS;
    }

    /** Whether the system is set to reduce motion, so what would move into place is put there at once. */
    public static prefersReducedMotion() : boolean {
        return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    }
}
