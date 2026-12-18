'use strict';

import { RefObject, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { DetectionUtils } from '../../../utils/DetectionUtils';
import { useLatestRef } from '../../contexteditor/common/UseLatestRef';
import { FingerSample, releaseVelocity } from './common/inspectorsheet/SheetGrabber';
import { swipeDirection, swipeFollow, swipeStep, swipeTarget } from './SectionSwipe';

export interface SectionSwipeOptions {
    /** Whether a finger's swipe over the lanes changes section: a layout held to one section, used by a finger. */
    enabled : boolean;
    /**
     * Whether something is up over the grid whose own the gesture is instead: Arrange, or the sheet where it
     * stands over the grid. The panel beside the grid on its side covers none of it, and a swipe there changes
     * section as a chip does, the panel going on to the new section's settings.
     */
    isCovered : () => boolean;
    focusedIndex : number;
    sectionCount : number;
    /** Moves the focus to a section, as a chip in the rail does. */
    choose : (index : number) => void;
    /** The selected blocks, which a finger drags rather than swipes. */
    selectedIntentIds : string[];
    trackHeadWidthInPixels : number;
    /** The element the grid scrolls in, which a finger is listened for on. */
    gridViewRef : RefObject<HTMLDivElement>;
    /** What holds the lanes of every section and slides across under the track heads. */
    lanesRef : RefObject<HTMLDivElement>;
}

/** A finger on the lanes, from where it went down until it lifts or turns out to be scrolling. */
interface Swipe {
    pointerId : number;
    x : number;
    y : number;
    /**
     * Where the finger has been across the lanes, to tell how fast it was going as it let go: kept as the sheet's
     * grabber keeps a finger's track, for the same reckoning, though across rather than down.
     */
    samples : FingerSample[];
    /** Whether it has gone far enough sideways to be swiping, and is followed. */
    isSideways : boolean;
    /** How far the lanes have been moved to follow it. */
    offset : number;
}

/**
 * How far past where the finger let go the section going out slides as it fades, as a share of the lanes'
 * width, and how far on the other side the one coming in slides in from.
 */
const SLIDE_FRACTION = 0.3;

/** Together about 200 ms: the section going out goes quickly, on from the finger, and the one coming in settles. */
const SLIDE_OUT_MILLISECONDS = 80;
const SLIDE_IN_MILLISECONDS = 120;

/** As long as the lanes take to go back where they were from a swipe that changed nothing. */
const SETTLE_MILLISECONDS = 200;

/** The inspector sheet's own curve for coming up (InspectorSheet.module.css): quick, then settling. */
const EASE_OUT = 'cubic-bezier(0.33, 1, 0.68, 1)';

const translate = (pixels : number) => `translate3d(${pixels}px, 0, 0)`;

/**
 * Changes section with a finger swiped sideways over the lanes, on a layout
 * held to one section: to the left, on to the next section, and to the
 * right, back to the one before, by the same choice a chip in the rail
 * makes, so the playhead, the counter and the rail follow, and a song that
 * is playing plays on from the section's start. A swipe counts once it has
 * gone 60 px, or 30 px as a flick, within 45° of level.
 *
 * Which way the finger is going is settled in its first 10 px, at the same
 * 45°: up or down, it is left to scroll the grid, and the lanes take no
 * sideways pan from the browser, so across, it is the swipe's. As it goes, the lanes follow it,
 * the next section showing beside the one going; let go, the one going
 * slides on out and fades, and the new one, fitted to the lanes, slides in
 * from the other side, in about 200 ms. Short of a swipe, or past either
 * end of the arrangement, where the lanes give only a little, they go back.
 * Asked for less motion, the lanes stay still and the section changes once
 * the finger lifts.
 *
 * A finger on a selected block drags it instead, and one on the ruler, the
 * chords or the track heads, or with Arrange up or the sheet up over the
 * grid, does nothing here. Beside the inspector's panel, on a phone on its
 * side, the grid is all in view and a swipe changes section, as a chip does
 * there, and the panel shows the new section's settings. The click a
 * browser may send after a swipe is held back, so it neither selects the
 * block it started on, nor adds one to an empty lane, nor, beside the
 * panel, puts the panel away.
 */
export function useSectionSwipe(options : SectionSwipeOptions) : void {
    const { enabled, gridViewRef, lanesRef } = options;
    const optionsRef = useLatestRef(options);
    const swipeRef = useRef<Swipe | null>(null);
    /**
     * The slide or settle under way, with how to end it at once, as a finger coming down again does; and for a
     * section sliding out, the focus it is going from.
     */
    const motionRef = useRef<{ animation : Animation, endNow : () => void, leaving? : number } | null>(null);
    /** Whether the finger last on the lanes swiped, so the click it may send after it lands nowhere. */
    const swipedRef = useRef<boolean>(false);

    // The focus moved by a chip, or by playback, while a section slides out: the slide is for a section no longer
    // coming, so it ends there, and the lanes show the focus as it now is at once.
    useEffect(() => {
        const motion = motionRef.current;
        if (motion?.leaving !== undefined && motion.leaving !== options.focusedIndex) {
            motionRef.current = null;
            motion.animation.cancel();
            motion.endNow();
        }
    }, [options.focusedIndex]);

    useEffect(() => {
        const gridView = gridViewRef.current;
        if (!enabled || !gridView) {
            return;
        }

        const laneWidth = () => gridView.clientWidth - optionsRef.current.trackHeadWidthInPixels;
        const isStill = () => DetectionUtils.prefersReducedMotion();

        /** Leaves the lanes where they belong, with nothing moving them. */
        const rest = (lanes : HTMLElement) => {
            lanes.style.transform = '';
            lanes.style.willChange = '';
        };

        /** Ends whatever slide is under way where it would have ended, so a new finger starts from a still grid. */
        const endMotion = () => {
            const motion = motionRef.current;
            motionRef.current = null;
            motion?.animation.cancel();
            motion?.endNow();
        };

        /**
         * Runs a motion of the lanes, held where it ends until what follows it takes over, in the same frame; ended
         * early, the lanes are left where it would have left them at once. One that starts after the next frame is
         * held at its start until then. The frame that draws the grid for a new section is a long one, and is timed
         * from when it began: started in it, the slide was found all but over when it was done, and in WebKit it
         * showed one frame of its 120 ms.
         */
        const run = (lanes : HTMLElement, keyframes : Keyframe[], duration : number, easing : string,
            then : () => void, endNow : () => void = then, startsAfterNextFrame : boolean = false) => {
            const animation = lanes.animate(keyframes, { duration, easing, fill: 'forwards' });
            const motion : NonNullable<typeof motionRef.current> = { animation, endNow };
            motionRef.current = motion;
            animation.onfinish = () => {
                if (motionRef.current === motion) {
                    motionRef.current = null;
                    animation.cancel();
                    then();
                }
            };
            if (startsAfterNextFrame) {
                animation.pause();
                window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
                    if (motionRef.current === motion) {
                        animation.play();
                    }
                }));
            }
            return motion;
        };

        /** Takes the lanes back from where a finger left them, with the focus where it was. */
        const settle = (lanes : HTMLElement, offset : number) => {
            rest(lanes);
            if (offset === 0 || isStill()) {
                return;
            }
            run(lanes, [{ transform: translate(offset) }, { transform: translate(0) }], SETTLE_MILLISECONDS, EASE_OUT,
                () => rest(lanes));
        };

        /**
         * Moves the focus a step, from lanes a finger left an offset across: the section going slides on out of
         * them, and the one coming slides in, fitted to them, from the other side. The focus moves between the
         * two, with nothing showing, so the new section's fit never shows on the old one's. A chip tapped while
         * the section goes out has the last word: the focus stays where the chip put it, and shows at once.
         */
        const slide = (lanes : HTMLElement, offset : number, step : 1 | -1, target : number) => {
            const from = optionsRef.current.focusedIndex;
            /** Moves the focus on, unless something else has moved it since the finger let go; whether it did. */
            const choose = () : boolean => {
                const { focusedIndex, sectionCount } = optionsRef.current;
                if (focusedIndex !== from || target >= sectionCount) {
                    return false;
                }
                // drawn fitted and held to the new section before the next frame, which slides it in
                flushSync(() => optionsRef.current.choose(target));
                return true;
            };
            rest(lanes);
            if (isStill() || typeof lanes.animate !== 'function') {
                choose();
                return;
            }
            lanes.style.willChange = 'transform, opacity';
            const distance = laneWidth() * SLIDE_FRACTION;
            const leaving = run(lanes, [
                { transform: translate(offset), opacity: 1 },
                { transform: translate(offset - step * distance), opacity: 0 },
            ], SLIDE_OUT_MILLISECONDS, 'linear', () => {
                if (!choose()) {
                    rest(lanes);
                    return;
                }
                run(lanes, [
                    { transform: translate(step * distance), opacity: 0 },
                    { transform: translate(0), opacity: 1 },
                ], SLIDE_IN_MILLISECONDS, EASE_OUT, () => rest(lanes), () => rest(lanes), true);
            }, () => {
                choose();
                rest(lanes);
            });
            leaving.leaving = from;
        };

        /** Whether a finger coming down here may be swiping: on the lanes, off the selected blocks, nothing up. */
        const maySwipe = (event : PointerEvent) : boolean => {
            const { isCovered, selectedIntentIds } = optionsRef.current;
            if (event.pointerType === 'mouse' || !event.isPrimary || event.button !== 0 || isCovered()) {
                return false;
            }
            const target = event.target as Element | null;
            if (!target?.closest('[data-lanes]')) {
                return false;
            }
            const block = target.closest<HTMLElement>('[data-intent-id]');
            return !block || !selectedIntentIds.includes(block.dataset.intentId ?? '');
        };

        const onPointerDown = (event : PointerEvent) => {
            const swipe = swipeRef.current;
            // a second finger, to pinch, ends a swipe under way
            if (swipe && !event.isPrimary) {
                swipeRef.current = null;
                if (swipe.isSideways && lanesRef.current) {
                    settle(lanesRef.current, swipe.offset);
                }
                return;
            }
            swipeRef.current = null;
            swipedRef.current = false;
            if (!maySwipe(event)) {
                return;
            }
            endMotion();
            swipeRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY,
                samples: [{ at: event.clientX, time: event.timeStamp }], isSideways: false, offset: 0 };
        };

        const onPointerMove = (event : PointerEvent) => {
            const swipe = swipeRef.current;
            const lanes = lanesRef.current;
            if (!swipe || swipe.pointerId !== event.pointerId || !lanes) {
                return;
            }
            const across = event.clientX - swipe.x;
            swipe.samples.push({ at: event.clientX, time: event.timeStamp });
            if (!swipe.isSideways) {
                const direction = swipeDirection(across, event.clientY - swipe.y);
                if (direction === 'vertical') {
                    // the grid's to scroll
                    swipeRef.current = null;
                    return;
                }
                if (direction === null) {
                    return;
                }
                swipe.isSideways = true;
                swipedRef.current = true;
                // held from here on, wherever the finger goes
                try {
                    gridView.setPointerCapture(event.pointerId);
                } catch (error) {
                    // a pointer the browser no longer knows of; the events still come to the grid
                }
                if (!isStill()) {
                    lanes.style.willChange = 'transform';
                }
            }
            if (isStill()) {
                return;
            }
            const { focusedIndex, sectionCount } = optionsRef.current;
            swipe.offset = swipeFollow(across, focusedIndex, sectionCount);
            lanes.style.transform = translate(swipe.offset);
        };

        const onPointerUp = (event : PointerEvent) => {
            const swipe = swipeRef.current;
            const lanes = lanesRef.current;
            if (!swipe || swipe.pointerId !== event.pointerId) {
                return;
            }
            swipeRef.current = null;
            if (!swipe.isSideways || !lanes) {
                return;
            }
            swipe.samples.push({ at: event.clientX, time: event.timeStamp });
            const { focusedIndex, sectionCount } = optionsRef.current;
            const step = swipeStep(event.clientX - swipe.x, event.clientY - swipe.y, releaseVelocity(swipe.samples));
            const target = step === null ? null : swipeTarget(focusedIndex, step, sectionCount);
            if (step === null || target === null) {
                settle(lanes, swipe.offset);
                return;
            }
            slide(lanes, swipe.offset, step, target);
        };

        const onPointerCancel = (event : PointerEvent) => {
            const swipe = swipeRef.current;
            if (!swipe || swipe.pointerId !== event.pointerId) {
                return;
            }
            swipeRef.current = null;
            if (swipe.isSideways && lanesRef.current) {
                settle(lanesRef.current, swipe.offset);
            }
        };

        // the click a browser may send after a swipe, a pointer's rather than a key's, is the swipe's
        const onClick = (event : MouseEvent) => {
            if (swipedRef.current && event.detail !== 0) {
                swipedRef.current = false;
                event.stopPropagation();
                event.preventDefault();
            }
        };

        gridView.addEventListener('pointerdown', onPointerDown);
        gridView.addEventListener('pointermove', onPointerMove);
        gridView.addEventListener('pointerup', onPointerUp);
        gridView.addEventListener('pointercancel', onPointerCancel);
        gridView.addEventListener('click', onClick, true);
        return () => {
            gridView.removeEventListener('pointerdown', onPointerDown);
            gridView.removeEventListener('pointermove', onPointerMove);
            gridView.removeEventListener('pointerup', onPointerUp);
            gridView.removeEventListener('pointercancel', onPointerCancel);
            gridView.removeEventListener('click', onClick, true);
            swipeRef.current = null;
            const motion = motionRef.current;
            motionRef.current = null;
            motion?.animation.cancel();
            if (lanesRef.current) {
                rest(lanesRef.current);
            }
        };
    }, [enabled]);
}
