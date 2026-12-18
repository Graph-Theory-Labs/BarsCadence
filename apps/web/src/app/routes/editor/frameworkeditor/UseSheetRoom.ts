'use strict';

import { RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import Scrollbar from 'react-scrollbars-custom';
import { DetectionUtils } from '../../../utils/DetectionUtils';
import { useLatestRef } from '../../contexteditor/common/UseLatestRef';

export interface SheetRoomOptions {
    /** Whether the layout's inspector is a sheet that comes up over the grid at all. */
    enabled : boolean;
    /** Whether the sheet is up. Closed, it is on screen a moment longer, going down. */
    isOpen : boolean;
    /** The block the sheet shows, if it shows one. */
    selectedIntentId : string | undefined;
    /** The track the sheet shows, if it shows one. */
    selectedInstrumentId : string | undefined;
    scrollbarRef : RefObject<Scrollbar>;
    /** The editor's root, which holds the room the grid is given as a custom property. */
    editorRef : RefObject<HTMLDivElement>;
}

export interface SheetRoom {
    /** The ref for the sheet's element. */
    ref : (sheet : HTMLElement | null) => void;
    /**
     * Whether the sheet is laid out over the grid, as on a phone held upright, rather than beside it, as the panel
     * on its side, or not there at all.
     */
    isOverGrid : () => boolean;
}

/** The custom property on the editor's root the grid's room below its last track is read from. */
const ROOM_PROPERTY = '--inspector-sheet-room';

/** What a block kept in view leaves between itself and the sheet's top edge. */
const GAP_IN_PIXELS = 12;

/** The section's title, chords and ruler, and the track heads' title beside them, held at the top of the grid. */
const STICKY_HEADER_HEIGHT_IN_PIXELS = 64;

/**
 * As long as the sheet takes to come up, and to go down, so the grid moves with it, and on the same curves: its
 * slides are these, as cubic-bezier(0.33, 1, 0.68, 1) and cubic-bezier(0.32, 0, 0.67, 0) (InspectorSheet.module.css).
 */
const OPEN_MILLISECONDS = 250;
const CLOSE_MILLISECONDS = 200;

const easeOut = (progress : number) => 1 - Math.pow(1 - progress, 3);
const easeIn = (progress : number) => Math.pow(progress, 3);

/** Whether the sheet is on its way between two heights, half and full or as the screen turns, rather than at one. */
function isChangingHeight(sheet : HTMLElement) : boolean {
    return sheet.getAnimations?.().some((animation) =>
        (animation as CSSTransition).transitionProperty === 'height' && animation.playState === 'running') ?? false;
}

/**
 * What the sheet asks of the grid, from where the two are laid out. Over the bottom of the grid, as on a phone
 * held upright, the grid needs room under its last track as tall as the sheet, and what the sheet shows is kept
 * above the sheet's top edge. Beside the grid, as the panel a phone on its side has, the sheet covers none of
 * it: the grid needs no room, and what the sheet shows need only be above the grid's own bottom edge.
 */
export function sheetPlacement(sheet : { top : number, left : number, height : number }, grid : { right : number, bottom : number }) :
    { room : number, keepAbove : number } {
    // a pixel's grace for edges that meet at a fraction of one
    if (sheet.left >= grid.right - 1) {
        return { room: 0, keepAbove: grid.bottom };
    }
    return { room: sheet.height, keepAbove: sheet.top };
}

/**
 * How far to scroll the grid, down for a positive distance, to bring a row into view between the top of the
 * lanes, under the section's sticky header, and the edge it is kept above, the sheet's top edge or the grid's
 * bottom, less a gap: by as little as brings all of it in, or, for a row taller than the space there is, so that
 * it shows from its top. Null where the row is in view already, or where the sheet leaves no space at all.
 */
export function scrollToClearSheet(row : { top : number, bottom : number }, lanesTop : number, keepAbove : number) : number | null {
    const clearOfSheet = keepAbove - GAP_IN_PIXELS;
    if (clearOfSheet <= lanesTop) {
        return null;
    }
    if (row.top < lanesTop || row.bottom - row.top > clearOfSheet - lanesTop) {
        return row.top - lanesTop;
    }
    if (row.bottom > clearOfSheet) {
        return row.bottom - clearOfSheet;
    }
    return null;
}

/** Where the sheet is laid out, as it will be once it has come up: wherever its slide has it now. */
function settledBox(sheet : HTMLElement) : { top : number, left : number, height : number } {
    const transform = getComputedStyle(sheet).transform;
    const matrix = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform) : null;
    const box = sheet.getBoundingClientRect();
    return { top: box.top - (matrix?.m42 ?? 0), left: box.left - (matrix?.m41 ?? 0), height: sheet.offsetHeight };
}

/**
 * Keeps what the inspector sheet shows in view above it, on a layout where
 * the sheet comes up over the bottom of the grid. While the sheet is on
 * screen, the grid has room below its last track as tall as the sheet, so
 * any track can be scrolled up clear of it; and as it comes up for a block or
 * a track, the grid scrolls that row to just above the sheet's top edge,
 * grips and all, unless it is in view there already; and again once the
 * sheet has a new height, from half to full and back or as the screen turns,
 * though not while a finger drags it. As the sheet goes down the grid
 * scrolls back within the room it has without it, and the room goes with
 * the sheet.
 *
 * Where the sheet stands beside the grid instead, as the panel on a phone on
 * its side, the grid has no room under it, and the row is only kept in view
 * in the grid, as when the phone is turned on its side with the sheet up.
 * Where the sheet takes the whole height above the transport, at full,
 * nothing can be shown above it, and the grid is left where it is.
 *
 * Returns the ref for the sheet's element, and a way to tell whether it is
 * over the grid or beside it where it now stands.
 */
export function useSheetRoom(options : SheetRoomOptions) : SheetRoom {
    const { enabled, isOpen, selectedIntentId, selectedInstrumentId, scrollbarRef, editorRef } = options;
    const sheetRef = useRef<HTMLElement | null>(null);
    const roomRef = useRef<number>(0);
    const observerRef = useRef<ResizeObserver | null>(null);
    const glideFrameRef = useRef<number>(0);
    /** What the sheet shows, for a height it comes to after it has come up. */
    const shownRef = useLatestRef({ enabled, isOpen, selectedIntentId, selectedInstrumentId });

    const setRoom = useCallback((room : number) => {
        roomRef.current = room;
        if (room > 0) {
            editorRef.current?.style.setProperty(ROOM_PROPERTY, `${room}px`);
        } else {
            editorRef.current?.style.removeProperty(ROOM_PROPERTY);
        }
    }, [editorRef]);

    /** What the sheet asks of the grid where it is now laid out, over it or beside it. */
    const placement = useCallback(() => {
        const sheet = sheetRef.current;
        const grid = scrollbarRef.current?.wrapperElement;
        return sheet && grid ? sheetPlacement(settledBox(sheet), grid.getBoundingClientRect()) : null;
    }, [scrollbarRef]);

    // the sheet's height, as it changes between half and full, and whether it is over the grid at all, as the
    // screen turns and it changes between a sheet and a panel; its slide changes neither
    const measure = useCallback(() => {
        const placed = placement();
        if (placed) {
            setRoom(placed.room);
        }
    }, [placement, setRoom]);

    const glide = useCallback((scroller : HTMLElement, to : number, milliseconds : number, ease : (progress : number) => number) => {
        window.cancelAnimationFrame(glideFrameRef.current);
        const from = scroller.scrollTop;
        if (Math.abs(to - from) < 1) {
            return;
        }
        if (DetectionUtils.prefersReducedMotion()) {
            scroller.scrollTop = to;
            return;
        }
        // timed from the frame the sheet starts to move in, not from the render that put it there
        let start : number | null = null;
        const step = (now : number) => {
            start = start ?? now;
            const progress = Math.min((now - start) / milliseconds, 1);
            scroller.scrollTop = from + (to - from) * ease(progress);
            if (progress < 1) {
                glideFrameRef.current = window.requestAnimationFrame(step);
            }
        };
        glideFrameRef.current = window.requestAnimationFrame(step);
    }, []);

    /**
     * Scrolls the grid, over as long as the sheet takes to come up, to bring the row of what the sheet shows clear
     * of it, if it is not clear already, or, beside the grid, into view in it; on a screen the sheet leaves no room
     * above, it leaves the grid be.
     */
    const keepClear = useCallback(() => {
        const scroller = scrollbarRef.current?.scrollerElement;
        const shown = shownRef.current;
        const placed = placement();
        if (!shown.enabled || !shown.isOpen || !placed || !scroller) {
            return;
        }
        const row = shown.selectedIntentId
            ? scroller.querySelector<HTMLElement>(`[data-intent-id="${shown.selectedIntentId}"]`)
            : shown.selectedInstrumentId ? document.getElementById('instrument_sidebar_' + shown.selectedInstrumentId) : null;
        if (!row) {
            return;
        }
        const lanesTop = scroller.getBoundingClientRect().top + STICKY_HEADER_HEIGHT_IN_PIXELS;
        const distance = scrollToClearSheet(row.getBoundingClientRect(), lanesTop, placed.keepAbove);
        if (distance !== null) {
            glide(scroller, scroller.scrollTop + distance, OPEN_MILLISECONDS, easeOut);
        }
    }, [glide, placement]);

    // A new height, once the sheet is at it: what it shows may have gone under it, as when the screen turns back
    // upright, or out of view, as when it turns on its side and the sheet becomes a panel beside the grid. Not
    // each height on the way there, nor a finger's drag, which it is not kept at.
    const onResize = useCallback(() => {
        const sheet = sheetRef.current;
        const before = roomRef.current;
        measure();
        if (sheet && roomRef.current !== before && !sheet.hasAttribute('data-dragging') && !isChangingHeight(sheet)) {
            keepClear();
        }
    }, [measure, keepClear]);
    const onTransitionEnd = useCallback((event : TransitionEvent) => {
        if (event.target === sheetRef.current && event.propertyName === 'height') {
            keepClear();
        }
    }, [keepClear]);

    const setSheet = useCallback((sheet : HTMLElement | null) => {
        sheetRef.current?.removeEventListener('transitionend', onTransitionEnd);
        sheetRef.current = sheet;
        observerRef.current?.disconnect();
        observerRef.current = null;
        if (!sheet) {
            // gone, and the grid it covered has no more need of the room
            setRoom(0);
            return;
        }
        measure();
        observerRef.current = new ResizeObserver(onResize);
        observerRef.current.observe(sheet);
        sheet.addEventListener('transitionend', onTransitionEnd);
    }, [measure, setRoom, onResize, onTransitionEnd]);

    useLayoutEffect(() => {
        const sheet = sheetRef.current;
        const scroller = scrollbarRef.current?.scrollerElement;
        if (!enabled || !sheet || !scroller) {
            return;
        }

        if (!isOpen) {
            const maximum = Math.max(scroller.scrollHeight - scroller.clientHeight - roomRef.current, 0);
            if (scroller.scrollTop > maximum) {
                glide(scroller, maximum, CLOSE_MILLISECONDS, easeIn);
            }
            return;
        }

        // the room is there before the grid is scrolled into it
        measure();
        // read now, before the effect that would hand it to keepClear has run
        shownRef.current = { enabled, isOpen, selectedIntentId, selectedInstrumentId };
        keepClear();
    }, [enabled, isOpen, selectedIntentId, selectedInstrumentId]);

    useEffect(() => () => {
        window.cancelAnimationFrame(glideFrameRef.current);
        observerRef.current?.disconnect();
        sheetRef.current?.removeEventListener('transitionend', onTransitionEnd);
    }, []);

    const isOverGrid = useCallback(() => (placement()?.room ?? 0) > 0, [placement]);

    return useMemo(() => ({ ref: setSheet, isOverGrid }), [setSheet, isOverGrid]);
}
