'use strict';

import React, { useCallback, useEffect, useRef } from 'react';

export interface PointerDragHandlers {
    /** Once a frame at most while the pointer moves. */
    move : (event : PointerEvent) => void;
    /** When the pointer is released. */
    end : (event : PointerEvent) => void;
    /** When the browser takes the pointer away, a touch turned into a scroll for one; `end` when not given. */
    cancel? : (event : PointerEvent) => void;
}

/**
 * Follows one pointer from the press that starts a drag to its release,
 * whatever it is: a mouse, a finger or a pen. The listeners go on the window,
 * so the drag keeps going when the pointer leaves the element it started on,
 * and they come off when it ends or when the component unmounts mid-drag.
 * Moves are batched to animation frames, and none lands after the drag ends.
 */
export function usePointerDrag() : (event : React.PointerEvent, handlers : PointerDragHandlers) => void {
    const stopRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        return () => {
            stopRef.current?.();
        };
    }, []);

    return useCallback((startEvent : React.PointerEvent, handlers : PointerDragHandlers) => {
        stopRef.current?.();

        const pointerId = startEvent.pointerId;
        let active = true;

        const onMove = (event : PointerEvent) => {
            if (event.pointerId !== pointerId) {
                return;
            }
            event.preventDefault();

            requestAnimationFrame(() => {
                if (active) {
                    handlers.move(event);
                }
            });
        };

        const finish = (event : PointerEvent, handler : (event : PointerEvent) => void) => {
            if (event.pointerId !== pointerId) {
                return;
            }
            stop();

            // after any move already waiting for this frame
            requestAnimationFrame(() => {
                handler(event);
            });
        };
        const onUp = (event : PointerEvent) => finish(event, handlers.end);
        const onCancel = (event : PointerEvent) => finish(event, handlers.cancel ?? handlers.end);

        const stop = () => {
            active = false;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onCancel);
            stopRef.current = null;
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        stopRef.current = stop;
    }, []);
}
