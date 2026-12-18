'use strict';

import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { FrameworkStoreContext } from '../../../routes/editor/frameworkeditor/FrameworkStoreContext';
import { isAsTakeLeftIt, NEW_TAKE_MESSAGE_MS, songPartsOf, SongParts } from './NewTake';

export interface NewTakeMessage {
    isOpen : boolean;
    /** Shows it, straight after the new seeds are in the store, recording the song as the take left it. */
    show : () => void;
    /** The take is ready, rendered and playing if it plays on: it goes after NEW_TAKE_MESSAGE_MS. */
    settle : () => void;
    close : () => void;
}

/**
 * The message a new take leaves, with its Undo. It shows from the tap, and
 * goes NEW_TAKE_MESSAGE_MS after the take is ready, so a slow render does
 * not use up its time before the take is heard; and at once when anything
 * changes the song after the take, an undo included, so that its Undo never
 * undoes something else.
 */
export function useNewTakeMessage() : NewTakeMessage {
    const store = useContext(FrameworkStoreContext);
    // the song as the take left it, while the message is up
    const [take, setTake] = useState<SongParts | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    const close = useCallback(() => {
        clearTimer();
        setTake(null);
    }, []);

    const show = useCallback(() => {
        if (!store) {
            return;
        }
        clearTimer();
        setTake(songPartsOf(store.getState()));
    }, [store]);

    const settle = useCallback(() => {
        clearTimer();
        timerRef.current = setTimeout(() => {
            timerRef.current = null;
            setTake(null);
        }, NEW_TAKE_MESSAGE_MS);
    }, []);

    useEffect(() => {
        if (!store || !take) {
            return;
        }
        return store.subscribe((state) => {
            if (!isAsTakeLeftIt(take, songPartsOf(state))) {
                close();
            }
        });
    }, [store, take, close]);

    useEffect(() => clearTimer, []);

    return { isOpen: take !== null, show, settle, close };
}
