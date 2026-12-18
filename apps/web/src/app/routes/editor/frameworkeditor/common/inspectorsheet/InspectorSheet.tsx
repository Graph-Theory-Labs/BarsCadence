'use strict';

import styles from './InspectorSheet.module.css';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import XSymbol from '../../../../../../assets/icons/XSymbol.svg';
import { FingerSample, GRABBER_DRAG_THRESHOLD_IN_PIXELS, grabberRelease, releaseVelocity } from './SheetGrabber';

export type SheetHeight = 'half' | 'full';

export interface InspectorSheetProps extends React.PropsWithChildren {
    /** Whether the sheet is up. Put down, it slides away before it is gone. */
    open : boolean;
    height : SheetHeight;
    onHeightChange : (height : SheetHeight) => void;
    onClose : () => void;
}

/** Longer than the sheet takes to slide away, in case its animation never says it has ended. */
const LEAVE_TIMEOUT_IN_MILLISECONDS = 400;

/**
 * The inspector for a layout that has no room to dock it: a sheet over the
 * bottom of the grid, above the transport, so a setting can be changed and
 * played with the section still in view. It slides up when opened and down
 * when closed, and sits at half the screen, or nearly all of it for a long
 * form. The grabber switches between the two with a tap. The bar it is on is
 * dragged, as it looks it can be, by the grabber or anywhere else beside the
 * close button: the sheet follows the finger up or down, and once let go goes
 * up to the taller height, down to the shorter, or down from half away, if
 * it was dragged far enough or flicked; otherwise it goes back. Where the
 * sheet has one height, and no grabber shows, the bar is not dragged.
 * Whatever is inside is the inspector the desktop docks, unchanged.
 *
 * On a phone on its side the same sheet is a panel beside the grid, which
 * makes room for it (InspectorSheet.module.css): it slides in from the right
 * and back out, at the one height the screen has, so it shows no grabber.
 * Turning the phone turns one into the other where it stands, showing what
 * it showed.
 */
export const InspectorSheet = React.forwardRef<HTMLElement, InspectorSheetProps>(function InspectorSheet(props, ref) {
    const { open, height, onHeightChange, onClose } = props;

    const sheetRef = useRef<HTMLElement | null>(null);
    const setSheet = useCallback((sheet : HTMLElement | null) => {
        sheetRef.current = sheet;
        if (typeof ref === 'function') {
            ref(sheet);
        } else if (ref) {
            ref.current = sheet;
        }
    }, [ref]);
    const grabberRef = useRef<HTMLButtonElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    // How far a finger has pulled the sheet by its bar, down for a positive distance, which it follows: down, the
    // sheet slides down; up, it grows taller, as far as its full height. It goes back, or on, on release.
    const [dragOffset, setDragOffset] = useState<number>(0);
    /** Where the finger went down, while it is down. */
    const dragStartRef = useRef<number | null>(null);
    /** How tall the sheet was as the finger went down, which a drag up grows it from. */
    const dragFromHeightRef = useRef<number>(0);
    /** Where the finger has been as it dragged, to tell how fast it was going as it let go. */
    const dragSamplesRef = useRef<FingerSample[]>([]);
    /** Whether the finger went far enough to drag, so the click a tap on the grabber sends after it does not also toggle. */
    const draggedRef = useRef<boolean>(false);

    // Closed, it stays on screen until it has slid away, at the height it had, though it will come up at another;
    // and if it comes up again on its way down from a drag, it comes up whole.
    const [isLeaving, setIsLeaving] = useState<boolean>(false);
    const [wasOpen, setWasOpen] = useState<boolean>(open);
    const [heldHeight, setHeldHeight] = useState<SheetHeight>(height);
    if (open !== wasOpen) {
        setWasOpen(open);
        setIsLeaving(!open);
        if (open) {
            setDragOffset(0);
        }
    }
    if (open && height !== heldHeight) {
        setHeldHeight(height);
    }
    const shownHeight = open ? height : heldHeight;

    const leave = useCallback(() => setIsLeaving(false), []);
    useEffect(() => {
        if (!isLeaving) {
            return;
        }
        const timeout = window.setTimeout(leave, LEAVE_TIMEOUT_IN_MILLISECONDS);
        return () => window.clearTimeout(timeout);
    }, [isLeaving, leave]);

    const onBarPointerDown = useCallback((event : React.PointerEvent<HTMLDivElement>) => {
        if (!event.isPrimary || event.button !== 0 || !sheetRef.current) {
            return;
        }
        // the close button is pressed, not dragged; and a sheet of one height, its grabber hidden, is not dragged
        if (closeButtonRef.current?.contains(event.target as Node)
            || (grabberRef.current && getComputedStyle(grabberRef.current).visibility === 'hidden')) {
            return;
        }
        dragStartRef.current = event.clientY;
        dragFromHeightRef.current = sheetRef.current.offsetHeight;
        dragSamplesRef.current = [{ at: event.clientY, time: event.timeStamp }];
        draggedRef.current = false;
    }, []);

    const onBarPointerMove = useCallback((event : React.PointerEvent<HTMLDivElement>) => {
        if (dragStartRef.current === null) {
            return;
        }
        const distance = event.clientY - dragStartRef.current;
        dragSamplesRef.current.push({ at: event.clientY, time: event.timeStamp });
        if (!draggedRef.current && Math.abs(distance) > GRABBER_DRAG_THRESHOLD_IN_PIXELS) {
            draggedRef.current = true;
            // held from here on, wherever the finger goes; a tap is left to land on the grabber, and toggle
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch (error) {
                // a pointer the browser no longer knows of; the events still come to the bar
            }
        }
        if (draggedRef.current) {
            setDragOffset(distance);
        }
    }, []);

    const onBarPointerUp = useCallback((event : React.PointerEvent<HTMLDivElement>) => {
        const start = dragStartRef.current;
        if (start === null) {
            return;
        }
        dragStartRef.current = null;
        dragSamplesRef.current.push({ at: event.clientY, time: event.timeStamp });
        const release = draggedRef.current
            ? grabberRelease(event.clientY - start, releaseVelocity(dragSamplesRef.current), height, dragFromHeightRef.current)
            : null;
        if (release === 'closed') {
            // it slides the rest of the way down from where the finger let go
            onClose();
            return;
        }
        setDragOffset(0);
        if (release && release !== height) {
            onHeightChange(release);
        }
    }, [height, onHeightChange, onClose]);

    const onBarPointerCancel = useCallback(() => {
        dragStartRef.current = null;
        setDragOffset(0);
    }, []);

    const onGrabberClick = useCallback((event : React.MouseEvent<HTMLButtonElement>) => {
        // the click a pointer sends after dragging, not a key's
        if (draggedRef.current && event.detail !== 0) {
            draggedRef.current = false;
            return;
        }
        onHeightChange(height === 'half' ? 'full' : 'half');
    }, [height, onHeightChange]);

    if (!open && !isLeaving) {
        return null;
    }

    const isDragging = dragOffset !== 0;
    const className = [
        styles.inspectorSheet,
        shownHeight === 'full' ? styles.full : styles.half,
        open ? '' : styles.leaving,
        isDragging ? styles.dragging : '',
    ].join(' ');
    // down, it slides; up, it grows from where it was, its bottom staying on the transport
    let dragStyle : React.CSSProperties | undefined = undefined;
    if (dragOffset > 0) {
        dragStyle = { transform: `translateY(${dragOffset}px)` };
    } else if (dragOffset < 0) {
        dragStyle = { height: `${dragFromHeightRef.current - dragOffset}px` };
    }

    return (
    <section
        ref={ setSheet }
        className={ className }
        style={ dragStyle }
        data-dragging={ isDragging ? '' : undefined }
        onAnimationEnd={ (event) => {
            if (!open && event.target === event.currentTarget) {
                leave();
            }
        }}
        aria-label='Inspector'>
        <div
            className={ styles.sheetBar }
            onPointerDown={ onBarPointerDown }
            onPointerMove={ onBarPointerMove }
            onPointerUp={ onBarPointerUp }
            onPointerCancel={ onBarPointerCancel }>
            <button
                ref={ grabberRef }
                type='button'
                className={ styles.grabber }
                aria-label={ height === 'half' ? 'Expand' : 'Shrink' }
                onClick={ onGrabberClick }>
                <span className={ styles.grabberLine } />
            </button>
            <button
                ref={ closeButtonRef }
                type='button'
                className={ styles.closeButton }
                aria-label='Close'
                onClick={ onClose }>
                <XSymbol />
            </button>
        </div>
        <div className={ styles.sheetBody }>
            { props.children }
        </div>
    </section>
    );
});
