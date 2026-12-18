'use strict';

import { useEffect, useRef } from 'react';
import { useLatestRef } from '../routes/contexteditor/common/UseLatestRef';

/** Marks a history entry put in for something covering the page. */
const COVER_ENTRY = 'barsCover';

/** Whether the page is on a history entry put in for something covering it. */
export function isOnCoverEntry() : boolean {
    return window.history.state?.[COVER_ENTRY] === true;
}

/**
 * Lets going back close something that covers the page, such as a sheet,
 * as going back does in an app on a phone, rather than leave the page under
 * it. While it is open the history has an entry of its own, on top of the
 * page's and at the same address, and going back from it closes it. Closed
 * any other way, it takes its entry out again. An entry arrived at with
 * nothing open, by a reload or by going forward to it, is stepped back from
 * at once, so the next Back leaves the page, as it looks it should, rather
 * than only taking the page from an entry of its own to the one under it.
 */
export function useCloseOnBack(enabled : boolean, open : boolean, close : () => void) : void {
    const closeRef = useLatestRef(close);
    /** Whether what covers the page has its entry, put in or found there, as the one the page is on. */
    const hasEntryRef = useRef<boolean>(false);
    /** Whether a step back taken to take the entry out is still on its way. */
    const steppingBackRef = useRef<boolean>(false);

    const putEntryIn = () => {
        // a copy of the router's own state, so it still knows the entry as the page's
        window.history.pushState({ ...window.history.state, [COVER_ENTRY]: true }, '');
    };

    useEffect(() => {
        if (!enabled) {
            return;
        }
        if (open && !hasEntryRef.current) {
            hasEntryRef.current = true;
            // opened before a step back, from closing it or from an entry found with nothing open, has arrived:
            // the entry goes in once it has
            if (!steppingBackRef.current && !isOnCoverEntry()) {
                putEntryIn();
            }
        } else if (!open && hasEntryRef.current) {
            hasEntryRef.current = false;
            if (isOnCoverEntry() && !steppingBackRef.current) {
                steppingBackRef.current = true;
                window.history.back();
            }
        }
    }, [enabled, open]);

    useEffect(() => {
        if (!enabled) {
            return;
        }
        const stepBackFromEmptyEntry = () => {
            if (isOnCoverEntry() && !hasEntryRef.current && !steppingBackRef.current) {
                steppingBackRef.current = true;
                window.history.back();
            }
        };
        const onPopState = () => {
            if (steppingBackRef.current) {
                steppingBackRef.current = false;
                if (hasEntryRef.current && !isOnCoverEntry()) {
                    putEntryIn();
                }
                return;
            }
            if (hasEntryRef.current && !isOnCoverEntry()) {
                hasEntryRef.current = false;
                closeRef.current();
                return;
            }
            // gone forward to an entry left by something since closed
            stepBackFromEmptyEntry();
        };
        window.addEventListener('popstate', onPopState);
        // reloaded on one, or come back to one from another page, with nothing open over this one
        stepBackFromEmptyEntry();
        return () => window.removeEventListener('popstate', onPopState);
    }, [enabled]);
}
